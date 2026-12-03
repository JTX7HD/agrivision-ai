"""
Step 2 of the tomato domain-shift plan: fine-tune a CANDIDATE tomato model for real field photos.

Safety:
  - Reads the baseline checkpoint training_artifacts/baseline_tomato_mobilenetv3_v2.pth (never modified; hash checked).
  - Writes ONLY to training_artifacts/experiments/phase_d_20261203_tomato_field/.
  - Uses only 'train' items from splits.json for training and only 'val' items for choosing the best epoch.
    'test' items are never opened by this script. data/benchmark/ is never read.

What is different from earlier attempts:
  1. Background randomisation: lab (PlantVillage) leaves are cut out and pasted onto varied backgrounds,
     so the backdrop stops being a shortcut.
  2. Realistic phone-photo augmentation: zoom/partial framing, rotation, tilt, light and colour temperature,
     cast shadows, glare, blur, noise, JPEG compression, low resolution, small occlusions.
  3. Balanced sampling per (domain, class), with extra weight on Healthy.

Usage: py -I scripts/train_tomato_field_candidate.py [--epochs2 20] [--workers 2]
"""
import argparse, hashlib, io, json, math, os, random, sys, time
from datetime import datetime, timezone

import numpy as np
import torch
import torch.nn as nn
from PIL import Image, ImageDraw, ImageEnhance, ImageFilter
from torch.utils.data import DataLoader, Dataset, WeightedRandomSampler
from torchvision import models, transforms

if hasattr(sys.stdout, 'reconfigure'):
    sys.stdout.reconfigure(encoding='utf-8')

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
EXP = os.path.join(REPO, 'training_artifacts', 'experiments', 'phase_d_20261203_tomato_field')
BASELINE = os.path.join(REPO, 'training_artifacts', 'baseline_tomato_mobilenetv3_v2.pth')
BASELINE_SHA = '3c4b7ffad883f88b065e9e1e67bad3f875ab3b48cf9be5b2e4f324318287a771'
MEAN, STD = [0.485, 0.456, 0.406], [0.229, 0.224, 0.225]
HEALTHY, N_CLASSES, SEED = 9, 10, 42


def sha256(path):
    h = hashlib.sha256()
    with open(path, 'rb') as f:
        for chunk in iter(lambda: f.read(1 << 20), b''):
            h.update(chunk)
    return h.hexdigest()


def load_rgb(path, max_side=512):
    im = Image.open(path)
    if im.format == 'JPEG':
        im.draft('RGB', (max_side, max_side))
    im = im.convert('RGB')
    im.thumbnail((max_side, max_side), Image.BILINEAR)
    return im


def centre_square(im):
    w, h = im.size
    s = min(w, h)
    return im.crop(((w - s) // 2, (h - s) // 2, (w - s) // 2 + s, (h - s) // 2 + s))


# ---------------- Background randomisation ----------------

def leaf_mask(im):
    """Lab photos have a plain backdrop. Backdrop = pixels close to the edge colour AND connected to the photo edge.
    Everything else (including dark or brown lesions inside the leaf) is kept as leaf."""
    arr = np.asarray(im, np.int16)
    border = np.concatenate([arr[0], arr[-1], arr[:, 0], arr[:, -1]])
    bg = np.median(border, axis=0)
    close = (np.abs(arr - bg).max(axis=2) < 38).astype(np.uint8) * 255
    # Pad with a backdrop-coloured frame so every edge-touching backdrop region is one connected area, then flood it.
    h, w = close.shape
    canvas = Image.new('L', (w + 2, h + 2), 255)
    canvas.paste(Image.fromarray(close), (1, 1))
    ImageDraw.floodfill(canvas, (0, 0), 128, thresh=0)
    background = np.asarray(canvas)[1:-1, 1:-1] == 128
    # Interior "holes" (lesions, dark spots) were never reached by the flood, so they stay part of the leaf.
    leaf = Image.fromarray((~background).astype(np.uint8) * 255)
    leaf = leaf.filter(ImageFilter.MinFilter(5)).filter(ImageFilter.MaxFilter(5))  # remove specks
    return leaf.filter(ImageFilter.GaussianBlur(1.2))


def procedural_background(size, rng):
    w, h = size
    kind = rng.choice(['soil', 'foliage', 'sky', 'mulch', 'mixed'])
    if kind == 'sky':
        top = np.array([rng.randint(120, 200), rng.randint(160, 220), rng.randint(200, 255)], np.float32)
        bottom = np.array([rng.randint(180, 240)] * 3, np.float32)
        t = np.linspace(0, 1, h, dtype=np.float32)[:, None, None]
        arr = (top * (1 - t) + bottom * t) * np.ones((h, w, 3), np.float32)
        return Image.fromarray(arr.clip(0, 255).astype(np.uint8))
    palette = {
        'soil': [(110, 80, 55), (85, 60, 40), (140, 105, 75)],
        'foliage': [(50, 95, 40), (80, 130, 50), (30, 60, 25), (110, 150, 70)],
        'mulch': [(160, 130, 80), (120, 95, 60), (190, 165, 110)],
        'mixed': [(110, 80, 55), (60, 110, 45), (150, 140, 120), (90, 70, 50)],
    }[kind]
    cells = rng.randint(6, 24)
    small = np.zeros((cells, cells, 3), np.uint8)
    for y in range(cells):
        for x in range(cells):
            base = np.array(rng.choice(palette), np.int16) + rng.randint(-25, 25)
            small[y, x] = base.clip(0, 255)
    im = Image.fromarray(small).resize((w, h), Image.BICUBIC)
    return im.filter(ImageFilter.GaussianBlur(rng.uniform(2, 10)))


class BackgroundBank:
    """Procedural textures + heavily blurred crops of FIELD TRAIN photos (never val/test)."""

    def __init__(self, field_train_paths, rng):
        self.paths = field_train_paths
        self.rng = rng

    def sample(self, size):
        rng = self.rng
        if self.paths and rng.random() < 0.5:
            im = load_rgb(os.path.join(REPO, rng.choice(self.paths)), 384)
            w, h = im.size
            s = int(min(w, h) * rng.uniform(0.4, 0.9))
            x, y = rng.randint(0, w - s), rng.randint(0, h - s)
            im = im.crop((x, y, x + s, y + s)).resize(size, Image.BILINEAR)
            return im.filter(ImageFilter.GaussianBlur(rng.uniform(6, 14)))
        return procedural_background(size, rng)


def randomise_background(im, bank):
    mask = leaf_mask(im)
    bg = bank.sample(im.size)
    return Image.composite(im, bg, mask)


# ---------------- Phone-photo augmentation ----------------

def colour_temperature(im, rng):
    t = rng.uniform(-0.12, 0.12)
    arr = np.asarray(im, np.float32)
    arr[..., 0] *= 1 + t
    arr[..., 2] *= 1 - t
    return Image.fromarray(arr.clip(0, 255).astype(np.uint8))


def gamma(im, rng):
    g = rng.uniform(0.7, 1.4)
    lut = [int(255 * (i / 255) ** g) for i in range(256)] * 3
    return im.point(lut)


def cast_shadow(im, rng):
    w, h = im.size
    pts = [(rng.randint(-w // 2, w), rng.randint(-h // 2, h)) for _ in range(rng.randint(3, 6))]
    mask = Image.new('L', im.size, 0)
    ImageDraw.Draw(mask).polygon(pts, fill=255)
    mask = mask.filter(ImageFilter.GaussianBlur(rng.uniform(8, 25)))
    dark = ImageEnhance.Brightness(im).enhance(rng.uniform(0.4, 0.8))
    return Image.composite(dark, im, mask)


def glare(im, rng):
    w, h = im.size
    r = int(min(w, h) * rng.uniform(0.15, 0.4))
    cx, cy = rng.randint(0, w), rng.randint(0, h)
    mask = Image.new('L', im.size, 0)
    ImageDraw.Draw(mask).ellipse((cx - r, cy - r, cx + r, cy + r), fill=int(255 * rng.uniform(0.3, 0.7)))
    mask = mask.filter(ImageFilter.GaussianBlur(r / 2))
    return Image.composite(Image.new('RGB', im.size, (255, 255, 245)), im, mask)


def motion_blur(im, rng):
    k = 5
    kern = [0.0] * (k * k)
    if rng.random() < 0.5:
        for i in range(k):
            kern[2 * k + i] = 1.0
    else:
        for i in range(k):
            kern[i * k + i] = 1.0
    return im.filter(ImageFilter.Kernel((k, k), kern, scale=k))


def jpeg(im, rng):
    buf = io.BytesIO()
    im.save(buf, 'JPEG', quality=rng.randint(30, 90))
    buf.seek(0)
    return Image.open(buf).convert('RGB')


def low_res(im, rng):
    w, h = im.size
    f = rng.uniform(0.3, 0.7)
    return im.resize((max(16, int(w * f)), max(16, int(h * f))), Image.BILINEAR).resize((w, h), Image.BILINEAR)


def noise(im, rng):
    arr = np.asarray(im, np.float32)
    arr += np.random.default_rng(rng.randint(0, 2**31)).normal(0, rng.uniform(2, 8), arr.shape)
    return Image.fromarray(arr.clip(0, 255).astype(np.uint8))


def rotate(im, rng):
    im = im.rotate(90 * rng.randint(0, 3), expand=True)
    angle = rng.uniform(-25, 25)
    fill = tuple(int(v) for v in np.asarray(im).reshape(-1, 3).mean(0))
    return im.rotate(angle, resample=Image.BILINEAR, fillcolor=fill)


class TrainTransform:
    def __init__(self, bank, seed):
        self.bank = bank
        self.rng = random.Random(seed)
        self.rrc = transforms.RandomResizedCrop(224, scale=(0.35, 1.0), ratio=(0.75, 1.33))
        self.persp = transforms.RandomPerspective(distortion_scale=0.25, p=0.25)
        self.jitter = transforms.ColorJitter(brightness=0.4, contrast=0.3, saturation=0.3, hue=0.03)
        self.tail = transforms.Compose([transforms.ToTensor(), transforms.Normalize(MEAN, STD),
                                        transforms.RandomErasing(p=0.2, scale=(0.02, 0.08), value=0)])

    def __call__(self, im, domain):
        r = self.rng
        if domain == 'lab' and r.random() < 0.65:
            im = randomise_background(im, self.bank)
        im = rotate(im, r)
        if r.random() < 0.5:
            im = im.transpose(Image.FLIP_LEFT_RIGHT)
        im = self.rrc(im)
        im = self.persp(im)
        im = self.jitter(im)
        if r.random() < 0.4: im = gamma(im, r)
        if r.random() < 0.5: im = colour_temperature(im, r)
        if r.random() < 0.35: im = cast_shadow(im, r)
        if r.random() < 0.12: im = glare(im, r)
        if r.random() < 0.25: im = im.filter(ImageFilter.GaussianBlur(r.uniform(0.5, 2.0)))
        if r.random() < 0.10: im = motion_blur(im, r)
        if r.random() < 0.25: im = low_res(im, r)
        if r.random() < 0.30: im = noise(im, r)
        if r.random() < 0.50: im = jpeg(im, r)
        return self.tail(im)


EVAL_TF = transforms.Compose([transforms.Lambda(centre_square),
                              transforms.Resize((224, 224), interpolation=transforms.InterpolationMode.BILINEAR),
                              transforms.ToTensor(), transforms.Normalize(MEAN, STD)])


class SplitDataset(Dataset):
    def __init__(self, items, train_tf=None):
        self.items = items
        self.train_tf = train_tf

    def __len__(self):
        return len(self.items)

    def __getitem__(self, i):
        it = self.items[i]
        im = load_rgb(os.path.join(REPO, it['path']))
        if it.get('crop_bottom'):  # remove camera date stamps printed along the bottom edge
            w, h = im.size
            im = im.crop((0, 0, w, int(h * (1 - it['crop_bottom']))))
        x = self.train_tf(im, it['domain']) if self.train_tf else EVAL_TF(im)
        return x, it['class_index'], i


def worker_init(wid):
    info = torch.utils.data.get_worker_info()
    info.dataset.train_tf.rng = random.Random(SEED * 1000 + wid + int(time.time()))
    info.dataset.train_tf.bank.rng = random.Random(SEED * 2000 + wid + int(time.time()))


# ---------------- Model ----------------

def convert_to_fused(module):
    for name, child in module.named_children():
        if isinstance(child, nn.Conv2d):
            setattr(module, name, nn.Conv2d(child.in_channels, child.out_channels, child.kernel_size, stride=child.stride,
                                            padding=child.padding, dilation=child.dilation, groups=child.groups, bias=True))
        elif isinstance(child, nn.BatchNorm2d):
            setattr(module, name, nn.Identity())
        else:
            convert_to_fused(child)


def build_model():
    model = models.mobilenet_v3_large(weights=None)
    model.classifier[3] = nn.Linear(model.classifier[3].in_features, N_CLASSES)
    convert_to_fused(model)
    model.load_state_dict(torch.load(BASELINE, map_location='cpu', weights_only=True), strict=True)
    return model


# ---------------- Metrics ----------------

def macro_f1(y, p, classes):
    f1s = []
    for c in classes:
        tp = sum(1 for a, b in zip(y, p) if a == c and b == c)
        fp = sum(1 for a, b in zip(y, p) if a != c and b == c)
        fn = sum(1 for a, b in zip(y, p) if a == c and b != c)
        prec = tp / (tp + fp) if tp + fp else 0.0
        rec = tp / (tp + fn) if tp + fn else 0.0
        f1s.append(2 * prec * rec / (prec + rec) if prec + rec else 0.0)
    return float(np.mean(f1s)) if f1s else 0.0


@torch.no_grad()
def evaluate(model, loader, items):
    model.eval()
    logits_all, idx_all = [], []
    for x, _, idx in loader:
        logits_all.append(model(x))
        idx_all.append(idx)
    logits = torch.cat(logits_all)
    order = torch.cat(idx_all).tolist()
    preds = logits.argmax(1).tolist()
    out = {}
    for dom in ('field', 'lab'):
        sel = [k for k, i in enumerate(order) if items[i]['domain'] == dom]
        y = [items[order[k]]['class_index'] for k in sel]
        p = [preds[k] for k in sel]
        present = sorted(set(y))
        out[dom] = {'n': len(y), 'acc': float(np.mean([a == b for a, b in zip(y, p)])) if y else 0.0,
                    'macro_f1': macro_f1(y, p, present)}
        if dom == 'field':
            hy = [b for a, b in zip(y, p) if a == HEALTHY]
            out[dom]['healthy_recall'] = float(np.mean([b == HEALTHY for b in hy])) if hy else 0.0
    return out, logits, order


def selection_score(m):
    ok = m['lab']['acc'] >= 0.95
    return ok, 0.7 * m['field']['macro_f1'] + 0.3 * m['field']['healthy_recall']


# ---------------- Main ----------------

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--epochs1', type=int, default=3)
    ap.add_argument('--epochs2', type=int, default=20)
    ap.add_argument('--patience', type=int, default=6)
    ap.add_argument('--workers', type=int, default=2)
    ap.add_argument('--batch', type=int, default=24)
    ap.add_argument('--with-pakistan', action='store_true',
                    help='add the 323 usable Pakistan phone photos (external_pakistan_results.json) as extra field TRAINING photos')
    ap.add_argument('--pakistan-skip-classes', default='',
                    help='comma-separated class indices of Pakistan photos to leave out, e.g. 3 (Leaf Mold, doubtful labels)')
    ap.add_argument('--out', default='', help='sub-folder of the experiment folder for checkpoint and logs')
    args = ap.parse_args()
    out_dir = os.path.join(EXP, args.out) if args.out else EXP
    os.makedirs(out_dir, exist_ok=True)

    random.seed(SEED); np.random.seed(SEED); torch.manual_seed(SEED)
    torch.set_num_threads(max(1, (os.cpu_count() or 4) - args.workers))
    assert sha256(BASELINE) == BASELINE_SHA, 'Baseline checkpoint hash mismatch'
    prod_onnx = os.path.join(REPO, 'public', 'models', 'tomato_mobilenetv3_v2.onnx')
    prod_hash = sha256(prod_onnx)

    manifest = json.load(open(os.path.join(EXP, 'splits.json'), encoding='utf-8'))
    items = manifest['items']
    assert not any('benchmark' in it['path'] for it in items)
    train = [it for it in items if it['split'] == 'train']
    val = [it for it in items if it['split'] == 'val']
    bank_paths = [it['path'] for it in train if it['domain'] == 'field']
    if args.with_pakistan:
        # These photos had every exact / near (dHash <= 5) copy of any splits.json photo removed, so none of them
        # duplicates a validation or test photo. Labels are the dataset authors' (not expert-checked).
        pak = json.load(open(os.path.join(EXP, 'external_pakistan_results.json'), encoding='utf-8'))['items']
        skip = {int(c) for c in args.pakistan_skip_classes.split(',') if c.strip()}
        pak = [p for p in pak if p['class_index'] not in skip]
        train = train + [{'path': 'data/external_field/tomato_pakistan_v2/raw/' + p['path'], 'domain': 'field',
                          'class_index': p['class_index'], 'crop_bottom': 0.1, 'source': 'pakistan'} for p in pak]
    print(f'train {len(train)} | val {len(val)} | test items are not loaded by this script')

    # Balanced sampling: field 60% / lab 40% of draws, equal per class within a domain, Healthy x1.5.
    counts = {}
    for it in train:
        counts[(it['domain'], it['class_index'])] = counts.get((it['domain'], it['class_index']), 0) + 1
    dom_share = {'field': 0.6, 'lab': 0.4}
    n_cls = {d: len({c for (dd, c) in counts if dd == d}) for d in dom_share}
    weights = []
    for it in train:
        w = dom_share[it['domain']] / n_cls[it['domain']] / counts[(it['domain'], it['class_index'])]
        if it['class_index'] == HEALTHY:
            w *= 1.5
        weights.append(w)
    sampler = WeightedRandomSampler(weights, num_samples=len(train), replacement=True,
                                    generator=torch.Generator().manual_seed(SEED))

    bank = BackgroundBank(bank_paths, random.Random(SEED))
    train_ds = SplitDataset(train, TrainTransform(bank, SEED))
    train_dl = DataLoader(train_ds, batch_size=args.batch, sampler=sampler, num_workers=args.workers,
                          worker_init_fn=worker_init if args.workers else None, persistent_workers=args.workers > 0)
    val_dl = DataLoader(SplitDataset(val), batch_size=48, shuffle=False, num_workers=args.workers)

    model = build_model()
    criterion = nn.CrossEntropyLoss(label_smoothing=0.1)

    base_m, _, _ = evaluate(model, val_dl, val)
    print('baseline on validation:', json.dumps(base_m))
    logs = [{'epoch': 0, 'stage': 'baseline', 'val': base_m}]
    best = {'score': -1.0, 'epoch': None}
    best_path = os.path.join(out_dir, 'candidate_best.pth')

    def run_epoch(opt, sched, stage, ep):
        model.train()
        t0, tot, correct, loss_sum = time.time(), 0, 0, 0.0
        for x, y, _ in train_dl:
            opt.zero_grad()
            out = model(x)
            loss = criterion(out, y)
            loss.backward()
            opt.step()
            loss_sum += loss.item() * len(y)
            correct += (out.argmax(1) == y).sum().item()
            tot += len(y)
        if sched:
            sched.step()
        m, _, _ = evaluate(model, val_dl, val)
        ok, score = selection_score(m)
        rec = {'epoch': ep, 'stage': stage, 'train_loss': round(loss_sum / tot, 4), 'train_acc': round(correct / tot, 4),
               'val': m, 'lab_ok': ok, 'selection_score': round(score, 4), 'seconds': round(time.time() - t0, 1)}
        logs.append(rec)
        improved = ok and score > best['score']
        if improved:
            best.update(score=score, epoch=ep)
            torch.save(model.state_dict(), best_path)
        print(f"ep {ep:2d} [{stage}] loss {rec['train_loss']:.3f} | field acc {m['field']['acc']:.3f} F1 {m['field']['macro_f1']:.3f} "
              f"healthy {m['field']['healthy_recall']:.3f} | lab acc {m['lab']['acc']:.3f} | score {score:.4f}{' *' if improved else ''} "
              f"| {rec['seconds']}s", flush=True)
        with open(os.path.join(out_dir, 'training_log.json'), 'w', encoding='utf-8') as fh:
            json.dump(logs, fh, indent=1)
        return improved

    # Stage 1: train only the classifier head.
    for p in model.features.parameters():
        p.requires_grad = False
    opt = torch.optim.AdamW([p for p in model.parameters() if p.requires_grad], lr=1e-3, weight_decay=1e-4)
    ep = 0
    for _ in range(args.epochs1):
        ep += 1
        run_epoch(opt, None, 'head', ep)

    # Stage 2: also train the last feature blocks.
    for name, p in model.features.named_parameters():
        p.requires_grad = int(name.split('.')[0]) >= 10
    head = [p for p in model.classifier.parameters()]
    body = [p for p in model.features.parameters() if p.requires_grad]
    opt = torch.optim.AdamW([{'params': body, 'lr': 5e-5}, {'params': head, 'lr': 3e-4}], weight_decay=1e-4)
    sched = torch.optim.lr_scheduler.CosineAnnealingLR(opt, T_max=args.epochs2)
    since = 0
    for _ in range(args.epochs2):
        ep += 1
        since = 0 if run_epoch(opt, sched, 'finetune', ep) else since + 1
        if since >= args.patience:
            print(f'early stop: no validation improvement for {args.patience} epochs')
            break

    assert sha256(BASELINE) == BASELINE_SHA and sha256(prod_onnx) == prod_hash, 'A protected file changed!'
    summary = {'finished_utc': datetime.now(timezone.utc).isoformat(timespec='seconds'), 'best_epoch': best['epoch'],
               'best_selection_score': best['score'], 'best_checkpoint': os.path.relpath(best_path, REPO),
               'best_checkpoint_sha256': sha256(best_path) if best['epoch'] else None,
               'baseline_sha256': BASELINE_SHA, 'production_onnx_sha256_unchanged': prod_hash,
               'selection_rule': '0.7 * field macro-F1 + 0.3 * field healthy recall on VALIDATION, only if lab validation accuracy >= 95%',
               'args': vars(args)}
    with open(os.path.join(out_dir, 'training_summary.json'), 'w', encoding='utf-8') as fh:
        json.dump(summary, fh, indent=1)
    print('DONE', json.dumps(summary))


if __name__ == '__main__':
    main()
