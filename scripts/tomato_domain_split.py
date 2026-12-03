"""
Step 1 of the tomato domain-shift plan: build leak-free train / validation / test splits.

Read-only on all images. Writes one manifest JSON + a short leakage report into the experiment folder.
Never reads data/benchmark/.

Sources:
  field: data/field_training_audit/plantdoc_train_raw  (PlantDoc *train* split only; 5 known leaked files excluded)
  lab:   data/field_training_audit/plantvillage_anchor_raw

Method:
  1. SHA-256 + 64-bit difference hash for every photo.
  2. Photos that are identical or near-identical (dHash distance <= NEAR) are grouped (union-find), across both sources,
     so a group always lands in a single split.
  3. Per (source, class): groups are shuffled with a fixed seed and assigned to test (15%), validation (15%), train (rest).
     Classes with fewer than MIN_SPLIT photos go to train only (they cannot be tested honestly).

Usage: py -I scripts/tomato_domain_split.py
"""
import hashlib, json, os, random, sys
from datetime import datetime, timezone
from PIL import Image

if hasattr(sys.stdout, 'reconfigure'):
    sys.stdout.reconfigure(encoding='utf-8')

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
EXP = os.path.join(REPO, 'training_artifacts', 'experiments', 'phase_d_20261203_tomato_field')
SEED, NEAR, MIN_SPLIT = 42, 3, 10
TEST_FRAC, VAL_FRAC = 0.15, 0.15

CLASSES = ['Tomato___Bacterial_spot', 'Tomato___Early_blight', 'Tomato___Late_blight', 'Tomato___Leaf_Mold',
           'Tomato___Septoria_leaf_spot', 'Tomato___Spider_mites Two-spotted_spider_mite', 'Tomato___Target_Spot',
           'Tomato___Tomato_Yellow_Leaf_Curl_Virus', 'Tomato___Tomato_mosaic_virus', 'Tomato___healthy']
PLANTDOC = {'Tomato leaf bacterial spot': 0, 'Tomato Early blight leaf': 1, 'Tomato leaf late blight': 2, 'Tomato mold leaf': 3,
            'Tomato Septoria leaf spot': 4, 'Tomato two spotted spider mites leaf': 5, 'Tomato leaf yellow virus': 7,
            'Tomato leaf mosaic virus': 8, 'Tomato leaf': 9}
SOURCES = [('field', 'data/field_training_audit/plantdoc_train_raw', PLANTDOC),
           ('lab', 'data/field_training_audit/plantvillage_anchor_raw', {c: i for i, c in enumerate(CLASSES)})]
IMG_EXT = ('.jpg', '.jpeg', '.png')


def excluded_names():
    names = set()
    def walk(o):
        if isinstance(o, dict):
            for v in o.values():
                walk(v)
        elif isinstance(o, list):
            for v in o:
                walk(v)
        elif isinstance(o, str) and o.lower().endswith(IMG_EXT):
            names.add(os.path.basename(o.replace(chr(92), '/')))
    walk(json.load(open(os.path.join(REPO, 'data/field_training_audit/benchmark_exclusion_list.json'), encoding='utf-8')))
    return names


def fingerprint(path):
    with open(path, 'rb') as fh:
        sha = hashlib.sha256(fh.read()).hexdigest()
    px = list(Image.open(path).convert('L').resize((9, 8), Image.BILINEAR).tobytes())
    bits = 0
    for r in range(8):
        for c in range(8):
            bits = (bits << 1) | int(px[r * 9 + c] > px[r * 9 + c + 1])
    return sha, bits


def main():
    skip = excluded_names()
    items = []
    for domain, root, mapping in SOURCES:
        assert 'benchmark' not in root
        for folder, cls in mapping.items():
            d = os.path.join(REPO, root, folder)
            for f in sorted(os.listdir(d)):
                if not f.lower().endswith(IMG_EXT):
                    continue
                if domain == 'field' and f in skip:
                    continue
                sha, dh = fingerprint(os.path.join(d, f))
                items.append({'path': f'{root}/{folder}/{f}', 'domain': domain, 'class_index': cls,
                              'class_name': CLASSES[cls], 'sha256': sha, 'dhash': f'{dh:016x}', '_dh': dh})

    # Union-find over identical / near-identical photos.
    parent = list(range(len(items)))
    def find(i):
        while parent[i] != i:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i
    links = []
    for i in range(len(items)):
        for j in range(i + 1, len(items)):
            a, b = items[i], items[j]
            dist = bin(a['_dh'] ^ b['_dh']).count('1')
            if a['sha256'] == b['sha256'] or dist <= NEAR:
                parent[find(i)] = find(j)
                links.append({'a': a['path'], 'b': b['path'], 'dhash_distance': dist, 'same_bytes': a['sha256'] == b['sha256'],
                              'cross_class': a['class_index'] != b['class_index']})
    for i, it in enumerate(items):
        it['group'] = find(i)

    # A group whose members disagree on the class is a label conflict: drop it entirely.
    conflicts = set()
    by_group = {}
    for it in items:
        by_group.setdefault(it['group'], []).append(it)
    for g, members in by_group.items():
        if len({m['class_index'] for m in members}) > 1:
            conflicts.add(g)

    rng = random.Random(SEED)
    for domain, _, _ in SOURCES:
        for cls in range(len(CLASSES)):
            groups = sorted({it['group'] for it in items if it['domain'] == domain and it['class_index'] == cls and it['group'] not in conflicts})
            members = lambda g: [it for it in by_group[g] if it['domain'] == domain]
            total = sum(len(members(g)) for g in groups)
            rng.shuffle(groups)
            n_test = round(total * TEST_FRAC) if total >= MIN_SPLIT else 0
            n_val = round(total * VAL_FRAC) if total >= MIN_SPLIT else 0
            got = {'test': 0, 'val': 0}
            for g in groups:
                split = 'test' if got['test'] < n_test else 'val' if got['val'] < n_val else 'train'
                if split != 'train':
                    got[split] += len(members(g))
                for m in members(g):
                    m['split'] = split
    for it in items:
        if it['group'] in conflicts:
            it['split'] = 'dropped_label_conflict'

    # Leakage check: no group may span two splits; report closest cross-split pair.
    spans = [g for g, ms in by_group.items() if len({m['split'] for m in ms}) > 1]
    assert not spans, f'{len(spans)} groups span several splits'
    min_cross = 64
    for i in range(len(items)):
        for j in range(i + 1, len(items)):
            if items[i]['split'] != items[j]['split'] and 'dropped' not in items[i]['split'] + items[j]['split']:
                min_cross = min(min_cross, bin(items[i]['_dh'] ^ items[j]['_dh']).count('1'))

    table = {}
    for it in items:
        key = (it['domain'], it['class_name'])
        table.setdefault(key, {'train': 0, 'val': 0, 'test': 0, 'dropped_label_conflict': 0})
        table[key][it['split']] += 1
    for it in items:
        del it['_dh']

    os.makedirs(EXP, exist_ok=True)
    manifest = {
        'created_utc': datetime.now(timezone.utc).isoformat(timespec='seconds'),
        'seed': SEED, 'near_duplicate_dhash_max_distance': NEAR, 'test_frac': TEST_FRAC, 'val_frac': VAL_FRAC,
        'min_photos_to_split': MIN_SPLIT,
        'sources': {d: r for d, r, _ in SOURCES},
        'excluded_known_leaks': sorted(skip),
        'near_duplicate_links': links,
        'label_conflict_groups_dropped': len(conflicts),
        'min_dhash_distance_between_splits': min_cross,
        'counts': [{'domain': d, 'class': c, **v} for (d, c), v in sorted(table.items())],
        'items': items,
    }
    with open(os.path.join(EXP, 'splits.json'), 'w', encoding='utf-8') as fh:
        json.dump(manifest, fh, indent=1)

    print(f'Photos: {len(items)}  |  near-duplicate links: {len(links)} (cross-class: {sum(l["cross_class"] for l in links)})  '
          f'|  label-conflict groups dropped: {len(conflicts)}  |  closest photos in different splits: dHash distance {min_cross}')
    print(f'{"domain":6s} {"class":46s} train  val test drop')
    for (d, c), v in sorted(table.items()):
        print(f'{d:6s} {c:46s} {v["train"]:5d} {v["val"]:4d} {v["test"]:4d} {v["dropped_label_conflict"]:4d}')
    tot = {s: sum(1 for it in items if it['split'] == s) for s in ('train', 'val', 'test', 'dropped_label_conflict')}
    print('Totals:', tot)
    print('Saved', os.path.relpath(os.path.join(EXP, 'splits.json'), REPO))


if __name__ == '__main__':
    main()
