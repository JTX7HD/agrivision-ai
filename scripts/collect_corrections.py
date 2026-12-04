"""Collect the user's own corrections for one crop into a safe training list (read-only on data/corrections).

Rules applied:
  * only corrections for --crop saved on or after --since (older records include fake ones from test scripts);
  * the photo file must exist and open as an image, and the label must be one of the crop's classes;
  * any photo that looks like a held-out photo is left out (exact copy or near look-alike), so the checks stay fair.
    Held out = the crop's validation/test split photos used for model selection, plus every photo in
    data/external_field/<crop>_test_photos_for_website/ (the folders given to the user for testing);
  * repeated photos are counted once; if the same photo got two different answers, all copies are left out.

Output: training_artifacts/user_corrections/<crop>_corrections.json

Usage:  py -I scripts/collect_corrections.py --crop potato|tomato|chilli [--since 2026-12-04]
"""
import argparse, hashlib, json, os, sys
from collections import Counter, defaultdict

import numpy as np
from PIL import Image

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MANIFEST = os.path.join(REPO, 'data', 'corrections', 'manifest.json')
EXPS = os.path.join(REPO, 'training_artifacts', 'experiments')
OUT_DIR = os.path.join(REPO, 'training_artifacts', 'user_corrections')
NEAR = 8  # look-alike distance (0-64); generous on purpose, because the website may re-save the photo

CLASSES = {  # className exactly as the website saves it -> class index (same order as the website's models)
    'potato': ['Potato__Early_Blight', 'Potato__Healthy_Leaf', 'Potato__Late_Blight'],
    'tomato': ['Tomato___Bacterial_spot', 'Tomato___Early_blight', 'Tomato___Late_blight', 'Tomato___Leaf_Mold',
               'Tomato___Septoria_leaf_spot', 'Tomato___Spider_mites Two-spotted_spider_mite', 'Tomato___Target_Spot',
               'Tomato___Tomato_Yellow_Leaf_Curl_Virus', 'Tomato___Tomato_mosaic_virus', 'Tomato___healthy'],
    'chilli': ['Chili__Bacterial_Spot', 'Chili__Cercospora_Leaf_Spot', 'Chili__Curl_Virus', 'Chili__Healthy_Leaf',
               'Chili__Nutrition_Deficiency', 'Others', 'Chili__Powdery_Mildew', 'Chili__White_Spot'],
}
SPLIT_FILES = {  # validation/test photos used to choose and check models
    'potato': ['phase_e_20261203_potato_field/potato_splits.json',
               'phase_e_20261203_potato_field/potato_plantdoc_splits.json'],
    'tomato': ['phase_d_20261203_tomato_field/splits.json'],
    'chilli': [],
}


def sha256(p):
    h = hashlib.sha256()
    with open(p, 'rb') as f:
        for chunk in iter(lambda: f.read(1 << 20), b''):
            h.update(chunk)
    return h.hexdigest()


def dhash_img(im):
    px = np.asarray(im.convert('L').resize((9, 8), Image.BILINEAR), np.int16)
    return int(''.join('1' if b else '0' for b in (px[:, :-1] > px[:, 1:]).flatten()), 2)


def dhash_file(p):
    with Image.open(p) as im:
        im.draft('L', (64, 64))
        return dhash_img(im)


def held_out_photos(crop):
    """sha256 set and dHash list of every held-out photo for this crop."""
    shas, hashes = set(), []
    for rel in SPLIT_FILES[crop]:
        for it in json.load(open(os.path.join(EXPS, rel)))['items']:
            if it['split'] in ('val', 'test'):
                shas.add(it['sha256'])
                hashes.append(int(it['dhash'], 16))
    folder = os.path.join(REPO, 'data', 'external_field', f'{crop}_test_photos_for_website')
    for root, _, files in os.walk(folder):
        for f in files:
            if f.lower().endswith(('.jpg', '.jpeg', '.png', '.webp', '.bmp')):
                p = os.path.join(root, f)
                shas.add(sha256(p))
                hashes.append(dhash_file(p))
    return shas, hashes


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--crop', required=True, choices=sorted(CLASSES))
    ap.add_argument('--since', default='2026-12-04', help='only corrections saved on/after this date (UTC)')
    args = ap.parse_args()
    names = CLASSES[args.crop]

    records = json.load(open(MANIFEST, encoding='utf-8'))
    held_sha, held_hash = held_out_photos(args.crop)
    print(f'{args.crop}: {len(held_hash)} held-out photos to keep out of training')
    skipped = Counter()
    candidates = []
    for r in records:
        if r.get('crop_id') != args.crop:
            continue
        if (r.get('created_at') or '') < args.since:
            skipped['older than --since (may be fake test records)'] += 1
            continue
        if r.get('status') == 'rejected':
            skipped['marked rejected'] += 1
            continue
        name = r.get('corrected_class_name')
        path = os.path.join(REPO, r.get('image_path') or '')
        if name not in names or not r.get('image_path') or not os.path.isfile(path):
            skipped['missing label or photo file'] += 1
            continue
        try:
            with Image.open(path) as im:
                im.load()
                h = dhash_img(im)
        except Exception:
            skipped['photo will not open'] += 1
            continue
        s = sha256(path)
        if s in held_sha:
            skipped['exact copy of a held-out photo'] += 1
            continue
        if min((bin(h ^ hh).count('1') for hh in held_hash), default=99) <= NEAR:
            skipped['looks like a held-out photo'] += 1
            continue
        candidates.append({'path': os.path.relpath(path, REPO).replace(os.sep, '/'),
                           'class_index': names.index(name), 'class_name': name,
                           'sha256': s, 'dhash': f'{h:016x}', 'created_at': r['created_at'],
                           'model_said': r.get('predicted_class_name'), 'model_version': r.get('model_version')})

    # Same photo saved more than once: keep one; conflicting answers -> drop all copies.
    by_sha = defaultdict(list)
    for c in candidates:
        by_sha[c['sha256']].append(c)
    kept = []
    for group in by_sha.values():
        if len({c['class_index'] for c in group}) > 1:
            skipped['same photo given different answers'] += len(group)
        else:
            kept.append(group[0])
            if len(group) > 1:
                skipped['repeat of the same photo'] += len(group) - 1

    os.makedirs(OUT_DIR, exist_ok=True)
    out = os.path.join(OUT_DIR, f'{args.crop}_corrections.json')
    json.dump({'crop': args.crop, 'since': args.since, 'near_dhash_limit': NEAR, 'items': kept,
               'skipped': dict(skipped)}, open(out, 'w'), indent=1)

    counts = Counter(c['class_name'] for c in kept)
    print(f'usable {args.crop} corrections: {len(kept)}')
    for n in names:
        if counts.get(n):
            print(f'  {counts[n]:4d}  {n}')
    for why, n in skipped.most_common():
        print(f'  left out {n:4d}: {why}')
    print('saved list ->', os.path.relpath(out, REPO))


if __name__ == '__main__':
    sys.exit(main())
