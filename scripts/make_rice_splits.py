"""
Build grouped train/val/test splits for the rice leaf photos (Hugging Face Project-AgML/rice_disease_classification_bangladesh,
"raw" config, CC BY 4.0; a mirror of Rifat et al. "Rice Leaf Disease and Pest Dataset", Bangladesh).
Used classes: Healthy, Rice Blast, Leaf Scald, Rice Stripes, Rice Tungro. NOT used: Insect and Rice Leaffolder (pests, not
diseases) and the 16 "Rice" photos (grain panicles, not leaves).

IMPORTANT LIMIT: every photo is a single leaf cut out against a plain WHITE background (lab style), not a field photo.
File numbers were assigned by us in dataset order, so "same capture session" is only ASSUMED from neighbouring numbers
(blocks of 10 within a class). Val/test photos that look almost identical (dHash identical, i.e. distance 0) to a train photo are dropped.
70/15/15 per class. Output: <data root>/training_artifacts/experiments/phase_k_20261218_rice/rice_splits.json
Never reads data/benchmark/. Usage: py -I -u scripts/make_rice_splits.py
"""
import importlib.util, json, os, random, re, sys
from collections import Counter, defaultdict

import numpy as np
from PIL import Image

if hasattr(sys.stdout, 'reconfigure'):
    sys.stdout.reconfigure(encoding='utf-8')

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
_parts = HERE.replace('\\', '/').split('/.claude/worktrees/')
DATA = os.environ.get('AGRIVISION_DATA_ROOT', _parts[0] if len(_parts) > 1 else HERE)
spec = importlib.util.spec_from_file_location('pf', os.path.join(DATA, 'scripts', 'train_potato_field_model.py'))
pf = importlib.util.module_from_spec(spec)
spec.loader.exec_module(pf)

RAW = os.path.join(DATA, 'data', 'external_field', 'rice_hf_agml_extracted')
OUT = os.path.join(DATA, 'training_artifacts', 'experiments', 'phase_k_20261218_rice')
FOLDERS = {'Rice_Blast': 0, 'Leaf_Scald': 1, 'Healthy': 2, 'Rice_Stripes': 3, 'Rice_Tungro': 4}
NAMES = ['Rice Blast', 'Leaf Scald', 'Healthy', 'Rice Stripes', 'Rice Tungro']
SEED, BLOCK, NEAR = 42, 10, 0


def main():
    os.makedirs(OUT, exist_ok=True)
    items, seen, dup = [], set(), 0
    for folder, c in FOLDERS.items():
        for f in sorted(os.listdir(os.path.join(RAW, folder))):
            p = os.path.join(RAW, folder, f)
            h = pf.sha256(p)
            if h in seen:
                dup += 1
                continue
            seen.add(h)
            if not f.lower().endswith(('.jpg', '.png')):
                continue
            with Image.open(p) as im:
                size = im.size
            items.append({'path': os.path.relpath(p, DATA).replace(chr(92), '/'), 'class_index': c, 'sha256': h,
                          'num': int(re.search(r'(\d+)', f).group(1)), 'width': size[0], 'height': size[1], '_dh': pf.dhash(p)})
    print(f'photos {len(items)} after removing {dup} byte-identical copies', flush=True)
    parent = list(range(len(items)))
    def find(i):
        while parent[i] != i:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i
    block = {}
    for i, it in enumerate(items):
        key = (it['class_index'], it['num'] // BLOCK)
        if key in block:
            parent[find(i)] = find(block[key])
        else:
            block[key] = i
    H = np.array([it['_dh'] for it in items], np.uint64)
    pc = lambda a: np.unpackbits(a.view(np.uint8).reshape(-1, 8), axis=1).sum(1)
    # Near-duplicate LINKING is not used: smooth leaf close-ups look alike to dHash, and linking chained the file-number
    # blocks into groups of 1,000+ (one giant group put 2,630 healthy photos into test). Near-duplicate LEAKS are removed
    # instead, after splitting: a validation/test photo with dHash <= NEAR to any training photo is dropped.
    groups = defaultdict(list)
    for i in range(len(items)):
        groups[find(i)].append(i)
    rng = random.Random(SEED)
    for c in range(5):
        gs = [g for g, m in groups.items() if Counter(items[i]['class_index'] for i in m).most_common(1)[0][0] == c]
        rng.shuffle(gs)
        total = sum(len(groups[g]) for g in gs)
        got = {'test': 0, 'val': 0}
        for g in gs:
            split = 'test' if got['test'] < 0.15 * total else 'val' if got['val'] < 0.15 * total else 'train'
            if split != 'train':
                got[split] += len(groups[g])
            for i in groups[g]:
                items[i]['split'] = split
    split_arr = np.array([it['split'] for it in items])
    train_H = H[split_arr == 'train']
    dropped = Counter()
    for i, it in enumerate(items):
        if it['split'] != 'train' and int(pc(train_H ^ H[i]).min()) <= NEAR:
            dropped[(it['split'], NAMES[it['class_index']])] += 1
            it['split'] = 'dropped_near_duplicate_of_train'
    split_arr = np.array([it['split'] for it in items])
    min_cross = 64
    for i in range(len(items)):
        if split_arr[i] == 'train':
            continue
        min_cross = min(min_cross, int(pc(H[split_arr == 'train'] ^ H[i]).min())) if split_arr[i] in ('val', 'test') else min_cross
    for it in items:
        it['dhash'] = f"{it.pop('_dh'):016x}"
    counts = {s: dict(sorted(Counter(NAMES[it['class_index']] for it in items if it['split'] == s).items())) for s in ('train', 'val', 'test', 'dropped_near_duplicate_of_train')}
    shape = Counter((NAMES[it['class_index']], f"{it['width']}x{it['height']}") for it in items)
    shortcut = {}
    for (cn, s), n in shape.items():
        shortcut.setdefault(s, {})[cn] = n
    only_one_class = {s: d for s, d in shortcut.items() if len(d) == 1 and sum(d.values()) >= 50}
    with open(os.path.join(OUT, 'rice_splits.json'), 'w', encoding='utf-8') as fh:
        json.dump({'seed': SEED, 'block': BLOCK, 'near_dhash': NEAR, 'groups': len(groups), 'byte_identical_removed': dup,
                   'counts': counts, 'dropped_near_duplicates': {f'{a}|{b}': n for (a, b), n in dropped.items()}, 'min_dhash_val_test_to_train': min_cross, 'class_names': NAMES,
                   'image_shapes_seen_in_only_one_class': only_one_class, 'items': items}, fh, indent=1)
    print(f'groups {len(groups)} | closest val/test photo to any train photo: dHash {min_cross} | dropped {dict(dropped)}')
    for s, c in counts.items():
        print(f'  {s:5s} {c}')
    print('image shapes (>=50 photos) found in only one class (shortcut risk):')
    for s, d in sorted(only_one_class.items(), key=lambda x: -sum(x[1].values())):
        print(f'  {s}: {d}')


if __name__ == '__main__':
    main()
