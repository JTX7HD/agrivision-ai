"""
Dataset for the SECOND attempt at the "is this a leaf?" gate (v1 failed its test: 93.7% of real leaves accepted, rule 98%;
weakest on photo styles it had not trained on: the D:/Images library and the website test photos). Writes D:/agrivision_leafgate_v2/.

What changed from v1 (decided before any v2 training):
  * The library, website (tomato, potato, chilli) and guide-demo photos now go into TRAINING (v1 never saw those styles).
  * Leaf photos are split by sorted-file BLOCKS (20 consecutive files stay together), 1 block in 5 held out for test,
    so near-identical neighbouring photos do not leak between train and test. Banana and rice use their own existing
    train/val/test splits. Library and guide demos are all training (too few to hold out), so the library style is NOT
    independently tested; the website photos and every crop source are.
  * OTHER photos: COCO val shards 0 and 1 (all of them) for train/val; a NEW shard never used before
    (train-00000-of-00040) for the test. COCO is mixed-licence Flickr photos, used only to train an internal filter.
Every photo is centre-cropped square, resized to 256 px and re-saved as JPEG q85 so leaf and non-leaf photos pass through the
same processing. Nothing from data/benchmark/ is read.

Usage: py -I -u scripts/make_leafgate_dataset_v2.py
"""
import glob, hashlib, io, json, os, random
import pyarrow.parquet as pq
from PIL import Image

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
_parts = HERE.replace('\\', '/').split('/.claude/worktrees/')
REPO = os.environ.get('AGRIVISION_DATA_ROOT', _parts[0] if len(_parts) > 1 else HERE).replace('\\', '/') + '/'
OUT = 'D:/agrivision_leafgate_v2/'
COCO = 'D:/agrivision_leafgate_coco/raw/'
MAIZE = 'D:/agrivision_newcrops/maize_dl/'
EXT = REPO + 'data/external_field/'
SZ = 256
rng = random.Random(11)
meta, seen = [], {}
count = {}


def square(im):
    im = im.convert('RGB')
    w, h = im.size
    s = min(w, h)
    im = im.crop(((w - s) // 2, (h - s) // 2, (w - s) // 2 + s, (h - s) // 2 + s)).resize((SZ, SZ), Image.LANCZOS)
    b = io.BytesIO()
    im.save(b, 'JPEG', quality=85)
    return b.getvalue()


def add(split, label, source, data, extra=None):
    h = hashlib.sha256(data).hexdigest()
    if h in seen:
        return False                       # identical pixels already used somewhere: never leak across splits
    seen[h] = split
    d = f'{OUT}{split}/{label}/'
    os.makedirs(d, exist_ok=True)
    k = (source, split)
    count[k] = count.get(k, 0) + 1
    name = f'{source}_{count[k]:05d}.jpg'
    open(d + name, 'wb').write(data)
    meta.append({'split': split, 'label': label, 'source': source, 'file': f'{split}/{label}/{name}', 'sha256': h, **(extra or {})})
    return True


def files(pattern):
    return sorted(p for p in glob.glob(pattern, recursive=True)
                  if p.lower().endswith(('.jpg', '.jpeg', '.png', '.webp')) and os.path.isfile(p))


def tv():
    return 'val' if rng.random() < 0.15 else 'train'


def block_split(i):
    return 'test' if (i // 20) % 5 == 0 else tv()


def from_files(paths, source, n_train, n_test, blocks=True):
    """paths sorted; block-split into train/val vs test; take up to n_train train/val and n_test test photos."""
    idx = list(range(len(paths)))
    rng.shuffle(idx)
    got = {'train': 0, 'val': 0, 'test': 0}
    for i in idx:
        sp = block_split(i) if blocks else tv()
        if sp == 'test' and got['test'] >= n_test:
            continue
        if sp != 'test' and got['train'] + got['val'] >= n_train:
            continue
        try:
            data = square(Image.open(paths[i]))
        except Exception:
            continue
        if add(sp, 'leaf', source, data):
            got[sp] += 1
    print(f'  {source}: train {got["train"]} val {got["val"]} test {got["test"]}')


def from_splits_json(path, source, n_train, n_test):
    its = json.load(open(path, encoding='utf-8'))['items']
    tr = [REPO + i['path'] for i in its if i['split'] in ('train', 'val')]
    te = [REPO + i['path'] for i in its if i['split'] == 'test']
    rng.shuffle(tr); rng.shuffle(te)
    g = {'tv': 0, 'te': 0}
    for p in tr:
        if g['tv'] >= n_train:
            break
        try:
            if add(tv(), 'leaf', source, square(Image.open(p))):
                g['tv'] += 1
        except Exception:
            pass
    for p in te:
        if g['te'] >= n_test:
            break
        try:
            if add('test', 'leaf', source, square(Image.open(p))):
                g['te'] += 1
        except Exception:
            pass
    print(f'  {source}: train/val {g["tv"]} test {g["te"]}')


def from_parquet(path, source, n_train, n_test):
    pf = pq.ParquetFile(path)
    n = pf.metadata.num_rows
    order = list(range(n))
    rng.shuffle(order)
    sp_of = {i: block_split(i) for i in range(n)}
    want = {'test': set(), 'tv': set()}
    for i in order:
        if sp_of[i] == 'test' and len(want['test']) < n_test:
            want['test'].add(i)
        elif sp_of[i] != 'test' and len(want['tv']) < n_train:
            want['tv'].add(i)
    got, row = {'tv': 0, 'te': 0}, 0
    for batch in pf.iter_batches(batch_size=16):
        for r in batch.to_pylist():
            key = 'test' if row in want['test'] else 'tv' if row in want['tv'] else None
            if key:
                try:
                    sp = 'test' if key == 'test' else sp_of[row]
                    if add(sp, 'leaf', source, square(Image.open(io.BytesIO(r['image']['bytes'])))):
                        got['te' if key == 'test' else 'tv'] += 1
                except Exception:
                    pass
            row += 1
    print(f'  {source}: train/val {got["tv"]} test {got["te"]}')


print('LEAF')
from_splits_json(REPO + 'training_artifacts/experiments/phase_j_20261218_banana/banana_splits.json', 'banana', 700, 250)
from_splits_json(REPO + 'training_artifacts/experiments/phase_k_20261218_rice/rice_splits.json', 'rice', 500, 150)
from_files(files(EXT + 'tomato_pakistan_v2/**/*.*'), 'pakistan_tomato', 900, 250)
from_files(files(EXT + 'plantvillage_potato_github/**/*.*'), 'plantvillage_potato', 400, 150)
from_files(files(EXT + 'potato_tanzania_zenodo8286529/**/*.*'), 'tanzania_potato', 500, 150)
from_files(files(EXT + 'plantdoc_potato_train/**/*.*'), 'plantdoc_potato', 160, 40)
from_files(files(EXT + 'tomato_test_photos_for_website/**/*.*'), 'website_tomato', 330, 90)
from_files(files(EXT + 'potato_test_photos_for_website/**/*.*'), 'website_potato', 210, 60)
from_files(files(EXT + 'chilli_test_photos_for_website/**/*.*'), 'website_chilli', 60, 15)
from_files(files('D:/Images/*/*/*'), 'library_images', 400, 0, blocks=False)       # all training
from_files(files(EXT + 'demo_photos_for_guides/**/*.*'), 'guide_demos', 80, 0, blocks=False)
from_parquet(MAIZE + 'Project-AgML__corn_maize_leaf_disease/data/train-00000-of-00001.parquet', 'maize_leafset', 450, 150)
for sh in sorted(glob.glob(MAIZE + 'Project-AgML__maize_disease_classification/data/*.parquet'))[:3]:
    from_parquet(sh, 'maize_tanzania', 100, 25)

print('OTHER (COCO)')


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


ctr = {'n': 0}


def sixth():
    ctr['n'] += 1
    return 'val' if ctr['n'] % 6 == 0 else 'train'


for nm in ('val-00000-of-00002-c4f2e391ee4aba11.parquet', 'val-00001-of-00002-7af5414a3b178949.parquet'):
    print('  ', nm[:14], coco(COCO + nm, sixth, 'coco_val', 3000))
print('   fresh test shard', coco(COCO + 'train-00000-of-00040-67e35002d152155c.parquet', lambda: 'test', 'coco_fresh', 2500))

json.dump(meta, open(OUT + 'meta.json', 'w'))
from collections import Counter
print(Counter((m['split'], m['label']) for m in meta))
