"""
Build the dataset for the "is this a leaf?" gate (leaf vs other), written to D:/agrivision_leafgate/.

LEAF photos come from sources we already hold (tomato, potato, chilli, maize, banana, rice). OTHER photos are ordinary
everyday photos (people, rooms, objects, food, animals, streets) from COCO val2017 as mirrored on Hugging Face
(detection-datasets/coco, two val shards; COCO photos are Flickr images under mixed licences, used here only to train an
internal filter and never redistributed).

Splits (decided here, before any model is trained):
  train/val  leaf: banana train+val splits, rice train+val splits, Pakistan tomato, PlantVillage potato, Tanzania potato,
             PlantDoc potato, maize (PlantDoc-style leaf set + Tanzania maize shards), tomato leaf_fruit.   85% / 15%
             other: COCO shard 0 (2,500 train, 500 val)
  test       leaf: SOURCES NEVER USED FOR TRAINING: D:/Images library, the *_test_photos_for_website folders, banana and
             rice test splits (their own held-out test photos), demo_photos_for_guides. Anything byte-identical to a
             training photo is dropped.
             other: all of COCO shard 1 (never seen).
Every photo is centre-cropped to a square (what the app does), resized to 256 px and re-saved as JPEG quality 85 so leaf and
other photos go through the same pipeline (no file-format or size shortcut). Nothing from data/benchmark/ is read.

Usage: py -I -u scripts/make_leafgate_dataset.py
"""
import glob, hashlib, io, json, os, random, sys
import pyarrow.parquet as pq
from PIL import Image

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
_parts = HERE.replace('\\', '/').split('/.claude/worktrees/')
REPO = os.environ.get('AGRIVISION_DATA_ROOT', _parts[0] if len(_parts) > 1 else HERE).replace('\\', '/') + '/'
OUT = 'D:/agrivision_leafgate/'
COCO = 'D:/agrivision_leafgate_coco/raw/'
MAIZE = 'D:/agrivision_newcrops/maize_dl/'
EXT = REPO + 'data/external_field/'
SZ = 256
rng = random.Random(7)
meta, seen_hash = [], {}


def square(im):
    im = im.convert('RGB')
    w, h = im.size
    s = min(w, h)
    im = im.crop(((w - s) // 2, (h - s) // 2, (w - s) // 2 + s, (h - s) // 2 + s)).resize((SZ, SZ), Image.LANCZOS)
    b = io.BytesIO()
    im.save(b, 'JPEG', quality=85)
    return b.getvalue()


def add(split, label, source, data, extra=None, forbid_hash_in=None):
    h = hashlib.sha256(data).hexdigest()
    if h in seen_hash and seen_hash[h] != split:
        return False                       # same pixels already used in another split: never leak
    if forbid_hash_in is not None and h in forbid_hash_in:
        return False
    if h in seen_hash:
        return False
    seen_hash[h] = split
    d = f'{OUT}{split}/{label}/'
    os.makedirs(d, exist_ok=True)
    name = f'{source}_{len([1 for m in meta if m["source"] == source and m["split"] == split]):05d}.jpg'
    open(d + name, 'wb').write(data)
    meta.append({'split': split, 'label': label, 'source': source, 'file': f'{split}/{label}/{name}', 'sha256': h, **(extra or {})})
    return True


def files(pattern):
    return sorted(p for p in glob.glob(pattern, recursive=True)
                  if p.lower().endswith(('.jpg', '.jpeg', '.png', '.webp')) and os.path.isfile(p))


def from_files(paths, source, n, split_fn):
    rng.shuffle(paths)
    got = 0
    for p in paths:
        if got >= n:
            break
        try:
            data = square(Image.open(p))
        except Exception:
            continue
        if add(split_fn(), 'leaf', source, data):
            got += 1
    print(f'  {source}: {got}')


def trainval():
    return 'val' if rng.random() < 0.15 else 'train'


def from_splits_json(path, source, want_split, n, split_fn):
    items = [i for i in json.load(open(path, encoding='utf-8'))['items'] if i['split'] in want_split]
    ps = [REPO + i['path'] for i in items]
    from_files(ps, source, n, split_fn)


def from_parquet_images(path, source, n, split_fn, label_ok=None):
    pf = pq.ParquetFile(path)
    labs = pf.read(columns=['label']).column('label').to_pylist() if 'label' in pf.schema_arrow.names else None
    idx = [i for i in range(pf.metadata.num_rows) if labs is None or label_ok is None or labs[i] in label_ok]
    rng.shuffle(idx)
    want, got, row = set(idx[:n * 2]), 0, 0
    for batch in pf.iter_batches(batch_size=16):
        for r in batch.to_pylist():
            if row in want and got < n:
                try:
                    if add(split_fn(), 'leaf', source, square(Image.open(io.BytesIO(r['image']['bytes'])))):
                        got += 1
                except Exception:
                    pass
            row += 1
        if got >= n:
            break
    print(f'  {source}: {got}')


print('LEAF train/val sources')
from_splits_json(REPO + 'training_artifacts/experiments/phase_j_20261218_banana/banana_splits.json', 'banana', ('train', 'val'), 450, trainval)
from_splits_json(REPO + 'training_artifacts/experiments/phase_k_20261218_rice/rice_splits.json', 'rice', ('train', 'val'), 350, trainval)
from_files(files(EXT + 'tomato_pakistan_v2/**/*.*'), 'pakistan_tomato', 600, trainval)
from_files(files(EXT + 'plantvillage_potato_github/**/*.*'), 'plantvillage_potato', 300, trainval)
from_files(files(EXT + 'potato_tanzania_zenodo8286529/**/*.*'), 'tanzania_potato', 400, trainval)
from_files(files(EXT + 'plantdoc_potato_train/**/*.*'), 'plantdoc_potato', 150, trainval)
from_files(files('D:/agrivision_tomato_dl/leaf_fruit/extracted/**/*.*'), 'tomato_leaf_fruit', 250, trainval)
from_parquet_images(MAIZE + 'Project-AgML__corn_maize_leaf_disease/data/train-00000-of-00001.parquet', 'maize_leafset', 400, trainval)
for sh in sorted(glob.glob(MAIZE + 'Project-AgML__maize_disease_classification/data/*.parquet'))[:3]:
    from_parquet_images(sh, 'maize_tanzania', 100, trainval)

print('OTHER (COCO) train/val: shard 0')
sh0 = COCO + 'val-00000-of-00002-c4f2e391ee4aba11.parquet'
sh1 = COCO + 'val-00001-of-00002-7af5414a3b178949.parquet'


def coco(path, split_fn, source, limit):
    pf = pq.ParquetFile(path)
    got = 0
    for batch in pf.iter_batches(batch_size=16):
        for r in batch.to_pylist():
            if got >= limit:
                return got
            try:
                im = Image.open(io.BytesIO(r['image']['bytes']))
                w, h = im.size
                s = min(w, h)
                # share of the centre square covered by people (for reporting how the gate does on faces and selfies)
                person = 0.0
                for cat, (bx, by, bw, bh) in zip(r['objects']['category'], r['objects']['bbox']):
                    if cat == 0:
                        x0, y0 = (w - s) / 2, (h - s) / 2
                        ox = max(0, min(bx + bw, x0 + s) - max(bx, x0))
                        oy = max(0, min(by + bh, y0 + s) - max(by, y0))
                        person += ox * oy
                person = round(min(1.0, person / (s * s)), 3)
                if add(split_fn(), 'other', source, square(im), {'person_frac': person, 'coco_id': r['image_id']}):
                    got += 1
            except Exception:
                pass
    return got


counter = {'n': 0}


def coco_split0():
    counter['n'] += 1
    return 'val' if counter['n'] % 6 == 0 else 'train'      # about 5/6 train, 1/6 val


print('  coco_shard0:', coco(sh0, coco_split0, 'coco0', 3000))

print('LEAF test sources (never trained on)')
tst = lambda: 'test'
from_files(files('D:/Images/*/*/*'), 'library_images', 400, tst)
for name in ('tomato', 'potato', 'chilli'):
    from_files(files(EXT + f'{name}_test_photos_for_website/**/*.*'), f'website_{name}', 300, tst)
from_files(files(EXT + 'demo_photos_for_guides/**/*.*'), 'guide_demos', 80, tst)
from_splits_json(REPO + 'training_artifacts/experiments/phase_j_20261218_banana/banana_splits.json', 'banana_test', ('test',), 250, tst)
from_splits_json(REPO + 'training_artifacts/experiments/phase_k_20261218_rice/rice_splits.json', 'rice_test', ('test',), 150, tst)

print('OTHER test: COCO shard 1 (never seen)')
print('  coco_shard1:', coco(sh1, tst, 'coco1', 3000))

json.dump(meta, open(OUT + 'meta.json', 'w'))
from collections import Counter
print(Counter((m['split'], m['label']) for m in meta))
