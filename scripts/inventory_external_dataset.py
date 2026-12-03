"""
Unpack (safely) and take stock of a downloaded external field dataset. Read-only on every existing dataset.

  1. Extract the zip into <root>/raw (refuses absolute paths and '..' entries; skips if already extracted).
  2. Per class folder: photo count, image sizes, unreadable files.
  3. Duplicates inside the dataset: identical bytes (SHA-256) and near-identical (64-bit dHash, distance <= NEAR).
  4. Augmented copies: a photo whose flipped / rotated version matches another photo.
  5. Overlap with photos already used for tomato (PlantDoc train + PlantVillage anchors, from the experiment's splits.json).

Never reads data/benchmark/.
Usage: py -I scripts/inventory_external_dataset.py data/external_field/tomato_pakistan_v2
"""
import hashlib, json, os, sys, zipfile
from collections import Counter, defaultdict
from datetime import datetime, timezone

import numpy as np
from PIL import Image

if hasattr(sys.stdout, 'reconfigure'):
    sys.stdout.reconfigure(encoding='utf-8')

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SPLITS = os.path.join(REPO, 'training_artifacts', 'experiments', 'phase_d_20261203_tomato_field', 'splits.json')
IMG_EXT = ('.jpg', '.jpeg', '.png', '.bmp', '.webp')
NEAR = 3


def safe_extract(zpath, dest):
    dest_abs = os.path.abspath(dest)
    with zipfile.ZipFile(zpath) as z:
        for info in z.infolist():
            name = info.filename.replace(chr(92), '/')
            if name.startswith('/') or ':' in name or '..' in name.split('/'):
                raise SystemExit(f'Unsafe path in zip, refusing: {info.filename}')
            target = os.path.abspath(os.path.join(dest_abs, name))
            if not target.startswith(dest_abs + os.sep) and target != dest_abs:
                raise SystemExit(f'Unsafe path in zip, refusing: {info.filename}')
        z.extractall(dest_abs)


def dhash(im):
    px = np.asarray(im.convert('L').resize((9, 8), Image.BILINEAR), np.int16)
    bits = (px[:, :-1] > px[:, 1:]).flatten()
    return int(''.join('1' if b else '0' for b in bits), 2)


def popcount64(a):
    a = a.view(np.uint8).reshape(*a.shape, 8)
    return np.unpackbits(a, axis=-1).sum(-1)


def near_pairs(h_a, h_b, same):
    """Pairs (i, j, distance) with distance <= NEAR between hash arrays (chunked)."""
    out = []
    for s in range(0, len(h_a), 512):
        d = popcount64(h_a[s:s + 512, None] ^ h_b[None, :])
        for i, j in zip(*np.nonzero(d <= NEAR)):
            i += s
            if same and j <= i:
                continue
            out.append((int(i), int(j), int(d[i - s, j])))
    return out


def main():
    root = os.path.abspath(sys.argv[1])
    assert 'benchmark' not in root.replace(chr(92), '/').split('/'), 'refusing data/benchmark'
    raw = os.path.join(root, 'raw')
    zips = [os.path.join(root, 'download', f) for f in os.listdir(os.path.join(root, 'download')) if f.endswith('.zip')]
    if not os.path.isdir(raw):
        os.makedirs(raw)
        for z in zips:
            safe_extract(z, raw)

    items, bad, sizes = [], [], defaultdict(Counter)
    for dp, _, files in os.walk(raw):
        for f in sorted(files):
            if not f.lower().endswith(IMG_EXT):
                continue
            p = os.path.join(dp, f)
            rel = os.path.relpath(p, raw).replace(chr(92), '/')
            cls = os.path.relpath(dp, raw).replace(chr(92), '/')
            try:
                with open(p, 'rb') as fh:
                    sha = hashlib.sha256(fh.read()).hexdigest()
                im = Image.open(p)
                im.draft('RGB', (256, 256))
                im = im.convert('RGB')
                full = Image.open(p).size
                hs = [dhash(im), dhash(im.transpose(Image.FLIP_LEFT_RIGHT)), dhash(im.transpose(Image.FLIP_TOP_BOTTOM)),
                      dhash(im.transpose(Image.ROTATE_90)), dhash(im.transpose(Image.ROTATE_180)), dhash(im.transpose(Image.ROTATE_270))]
            except Exception as e:  # unreadable image
                bad.append({'path': rel, 'error': str(e)[:120]})
                continue
            sizes[cls][f'{full[0]}x{full[1]}'] += 1
            items.append({'path': rel, 'class_folder': cls, 'sha256': sha, 'dhash': hs[0], '_t': hs[1:]})

    n = len(items)
    H = np.array([it['dhash'] for it in items], np.uint64)
    by_sha = defaultdict(list)
    for i, it in enumerate(items):
        by_sha[it['sha256']].append(i)
    exact = [g for g in by_sha.values() if len(g) > 1]
    near = near_pairs(H, H, same=True)
    T = np.array([t for it in items for t in it['_t']], np.uint64)
    aug = [(i // 5, j, d) for i, j, d in near_pairs(T, H, same=False) if i // 5 != j]
    aug_pairs = {tuple(sorted((a, b))) for a, b, _ in aug}

    # Overlap with photos already used in the tomato experiment.
    prev = json.load(open(SPLITS, encoding='utf-8'))['items']
    P = np.array([int(it['dhash'], 16) for it in prev], np.uint64)
    prev_sha = {it['sha256'] for it in prev}
    cross = near_pairs(H, P, same=False)
    cross_exact = sum(1 for it in items if it['sha256'] in prev_sha)

    def cls_of(i):
        return items[i]['class_folder']
    cross_class_near = sum(1 for i, j, _ in near if cls_of(i) != cls_of(j))

    counts = Counter(it['class_folder'] for it in items)
    report = {
        'created_utc': datetime.now(timezone.utc).isoformat(timespec='seconds'),
        'root': os.path.relpath(root, REPO), 'zip_files': [os.path.basename(z) for z in zips],
        'photos': n, 'unreadable': bad, 'per_class_folder': dict(sorted(counts.items())),
        'image_sizes_per_class': {k: dict(v.most_common(5)) for k, v in sorted(sizes.items())},
        'exact_duplicate_groups': len(exact), 'photos_in_exact_duplicate_groups': sum(len(g) for g in exact),
        'near_duplicate_pairs': len(near), 'near_duplicate_pairs_across_classes': cross_class_near,
        'flipped_or_rotated_copy_pairs': len(aug_pairs),
        'photos_in_flip_rotate_pairs': len({x for p in aug_pairs for x in p}),
        'overlap_with_previous_tomato_photos': {'exact': cross_exact, 'near': len(cross),
                                                 'examples': [{'new': items[i]['path'], 'previous': prev[j]['path'], 'dhash_distance': d} for i, j, d in cross[:20]]},
        'near_duplicate_examples': [{'a': items[i]['path'], 'b': items[j]['path'], 'dhash_distance': d} for i, j, d in near[:30]],
        'flip_rotate_examples': [{'a': items[a]['path'], 'b': items[b]['path']} for a, b in list(aug_pairs)[:30]],
    }
    for it in items:
        it['dhash'] = f"{it['dhash']:016x}"
        del it['_t']
    with open(os.path.join(root, 'inventory.json'), 'w', encoding='utf-8') as fh:
        json.dump({'report': report, 'items': items}, fh, indent=1)

    print(f'Photos: {n}   unreadable: {len(bad)}')
    for k, v in sorted(counts.items()):
        print(f'  {k:55s} {v:5d}   sizes: {dict(sizes[k].most_common(3))}')
    print(f'Exact duplicate groups: {len(exact)} ({report["photos_in_exact_duplicate_groups"]} photos)')
    print(f'Near-duplicate pairs (dHash <= {NEAR}): {len(near)}  of which across classes: {cross_class_near}')
    print(f'Flipped/rotated copy pairs: {len(aug_pairs)} ({report["photos_in_flip_rotate_pairs"]} photos involved)')
    print(f'Overlap with previous tomato photos: exact {cross_exact}, near {len(cross)}')
    print('Saved', os.path.relpath(os.path.join(root, 'inventory.json'), REPO))


if __name__ == '__main__':
    main()
