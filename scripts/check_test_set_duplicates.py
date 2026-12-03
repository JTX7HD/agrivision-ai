"""
Check new test photos for copies of photos we already have, before they are used as an honest test set.

Read-only. Compares every photo in --candidates against reference folders using
  - SHA-256 (byte-identical files), and
  - a 64-bit difference hash (near-duplicates: same photo resized, re-saved or lightly edited).
It refuses to read data/benchmark/ (protected).

Limits: it can only compare against photos that exist in this project. The potato and chilli models were
trained on Kaggle datasets that are NOT here, so overlap with those cannot be checked by this script.

Usage:
    py -I scripts/check_test_set_duplicates.py --candidates data/honest_test
    py -I scripts/check_test_set_duplicates.py --candidates data/honest_test --max-distance 6 --json out.json
"""
import argparse, hashlib, json, os, sys
from PIL import Image

if hasattr(sys.stdout, 'reconfigure'):
    sys.stdout.reconfigure(encoding='utf-8')

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PROTECTED = os.path.normcase(os.path.join(REPO, 'data', 'benchmark'))
DEFAULT_REFS = ['Leaves', 'Images', 'data/field_training_audit', 'data/corrections/images', 'quarantined_audit', 'public/samples']
IMG_EXT = ('.jpg', '.jpeg', '.png', '.webp', '.bmp')


def guard(path):
    p = os.path.normcase(os.path.abspath(path))
    if p.startswith(PROTECTED) or PROTECTED.startswith(p + os.sep):
        sys.exit(f'Refusing: {path} is or contains data/benchmark/ (protected).')


def photos(root):
    for dirpath, dirnames, files in os.walk(root):
        dirnames[:] = [d for d in dirnames if os.path.normcase(os.path.join(dirpath, d)) != PROTECTED]
        for f in files:
            if f.lower().endswith(IMG_EXT):
                yield os.path.join(dirpath, f)


def fingerprints(path):
    with open(path, 'rb') as fh:
        sha = hashlib.sha256(fh.read()).hexdigest()
    im = Image.open(path).convert('L').resize((9, 8), Image.BILINEAR)
    px = [int(v) for v in im.tobytes()]
    bits = 0
    for row in range(8):
        for col in range(8):
            bits = (bits << 1) | int(px[row * 9 + col] > px[row * 9 + col + 1])
    return sha, bits


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--candidates', required=True)
    ap.add_argument('--refs', nargs='*', default=DEFAULT_REFS)
    ap.add_argument('--max-distance', type=int, default=6, help='dHash bits that may differ for a near-duplicate (0-64)')
    ap.add_argument('--json')
    args = ap.parse_args()

    guard(args.candidates)
    cand_root = os.path.abspath(args.candidates)
    refs = []
    for r in args.refs:
        guard(r)
        rp = os.path.join(REPO, r)
        if os.path.isdir(rp):
            refs += [p for p in photos(rp) if not os.path.abspath(p).startswith(cand_root + os.sep)]

    ref_fp = []
    for p in refs:
        try:
            ref_fp.append((p, *fingerprints(p)))
        except Exception:
            pass
    by_sha = {}
    for p, sha, _ in ref_fp:
        by_sha.setdefault(sha, p)

    report, cands = [], list(photos(cand_root))
    for p in cands:
        try:
            sha, h = fingerprints(p)
        except Exception as e:
            report.append({'file': os.path.relpath(p, REPO), 'status': 'unreadable', 'detail': str(e)[:80]})
            continue
        if sha in by_sha:
            report.append({'file': os.path.relpath(p, REPO), 'status': 'exact-copy', 'matches': os.path.relpath(by_sha[sha], REPO)})
            continue
        best = min(((bin(h ^ rh).count('1'), rp) for rp, _, rh in ref_fp), default=(65, None))
        if best[0] <= args.max_distance:
            report.append({'file': os.path.relpath(p, REPO), 'status': 'near-duplicate', 'distance': best[0],
                           'matches': os.path.relpath(best[1], REPO)})
        else:
            report.append({'file': os.path.relpath(p, REPO), 'status': 'ok'})

    # Duplicates inside the candidate set itself (the same photo twice inflates results).
    seen = {}
    for r in report:
        if r['status'] in ('ok', 'near-duplicate', 'exact-copy'):
            sha, h = fingerprints(os.path.join(REPO, r['file']))
            for (s2, h2), other in seen.items():
                if s2 == sha or bin(h ^ h2).count('1') <= args.max_distance:
                    r['also_inside_test_set'] = other
                    break
            seen[(sha, h)] = r['file']

    counts = {}
    for r in report:
        counts[r['status']] = counts.get(r['status'], 0) + 1
    inner = sum(1 for r in report if 'also_inside_test_set' in r)
    print(f'Candidates: {len(cands)}  |  reference photos: {len(ref_fp)} from {", ".join(args.refs)}')
    print('Result:', counts, f'| repeated inside the test set: {inner}')
    for r in report:
        if r['status'] != 'ok' or 'also_inside_test_set' in r:
            print(' ', r)
    print('\nNote: overlap with the Kaggle datasets the potato/chilli models were trained on cannot be checked here.')
    if args.json:
        with open(args.json, 'w', encoding='utf-8') as fh:
            json.dump({'counts': counts, 'repeated_inside': inner, 'items': report}, fh, indent=2)


if __name__ == '__main__':
    main()
