"""
Download a random sample of images from a large remote zip file without downloading the whole zip,
using HTTP range requests (the server must support them, e.g. Zenodo).

Usage: py -I scripts/sample_remote_zip.py <zip url> <output folder> <number of images> [seed]
Only image files are written, flattened to their base name (no paths from inside the zip are used).
Writes <output folder>/_sample_manifest.json with the zip entry names, sizes and SHA-256 of what was saved.
"""
import hashlib, io, json, os, random, struct, sys, time, urllib.error, urllib.request, zipfile, zlib
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone

IMG_EXT = ('.jpg', '.jpeg', '.png')
CHUNK = 1 << 18


class RangeFile(io.RawIOBase):
    def __init__(self, url):
        self.url = url
        req = urllib.request.Request(url, headers={'Range': 'bytes=0-0', 'User-Agent': 'python-sample-downloader'})
        with urllib.request.urlopen(req, timeout=60) as r:
            self.size = int(r.headers['Content-Range'].split('/')[-1])
        self.pos = 0
        self.buf_start, self.buf = 0, b''
        self.requests = 0

    def seekable(self): return True
    def readable(self): return True
    def tell(self): return self.pos

    def seek(self, off, whence=0):
        self.pos = off if whence == 0 else self.pos + off if whence == 1 else self.size + off
        return self.pos

    def _fetch(self, start, n):
        end = min(self.size - 1, start + n - 1)
        req = urllib.request.Request(self.url, headers={'Range': f'bytes={start}-{end}', 'User-Agent': 'python-sample-downloader'})
        for attempt in range(10):
            try:
                with urllib.request.urlopen(req, timeout=120) as r:
                    self.requests += 1
                    return r.read()
            except Exception as e:
                if attempt == 9:
                    raise
                # Be polite: honour Retry-After on 429 (too many requests), otherwise back off exponentially.
                wait = min(120, 5 * 2 ** attempt)
                if isinstance(e, urllib.error.HTTPError) and e.headers.get('Retry-After', '').isdigit():
                    wait = max(wait, int(e.headers['Retry-After']))
                time.sleep(wait)

    def read(self, n=-1):
        if n is None or n < 0:
            n = self.size - self.pos
        n = min(n, self.size - self.pos)
        if n <= 0:
            return b''
        if not (self.buf_start <= self.pos and self.pos + n <= self.buf_start + len(self.buf)):
            self.buf_start, self.buf = self.pos, self._fetch(self.pos, max(n, CHUNK))
        off = self.pos - self.buf_start
        out = self.buf[off:off + n]
        self.pos += len(out)
        return out

    def readinto(self, b):
        data = self.read(len(b))
        b[:len(data)] = data
        return len(data)


def main():
    url, out, n = sys.argv[1], sys.argv[2], int(sys.argv[3])
    seed = int(sys.argv[4]) if len(sys.argv) > 4 else 42
    assert 'benchmark' not in os.path.abspath(out).replace(chr(92), '/').split('/')
    os.makedirs(out, exist_ok=True)
    rf = RangeFile(url)
    z = zipfile.ZipFile(rf)
    entries = [i for i in z.infolist() if not i.is_dir() and i.filename.lower().endswith(IMG_EXT)]
    print(f'{len(entries)} images in zip ({rf.size / 1e9:.2f} GB); sampling {n}', flush=True)
    pick = sorted(random.Random(seed).sample(entries, min(n, len(entries))), key=lambda i: i.header_offset)

    def fetch(info):
        """One range request per image: local header + data. Skips images already saved in full."""
        name = os.path.basename(info.filename.replace(chr(92), '/'))
        if not name or name.startswith('.'):
            return None
        path = os.path.join(out, name)
        if os.path.exists(path) and os.path.getsize(path) == info.file_size:
            with open(path, 'rb') as fh:
                data = fh.read()
        else:
            raw = rf._fetch(info.header_offset, 30 + len(info.orig_filename.encode()) + 1024 + info.compress_size)
            assert raw[:4] == b'PK\x03\x04', 'bad local header'
            n_name, n_extra = struct.unpack('<HH', raw[26:30])
            start = 30 + n_name + n_extra
            comp = raw[start:start + info.compress_size]
            if info.compress_type == zipfile.ZIP_STORED:
                data = comp
            elif info.compress_type == zipfile.ZIP_DEFLATED:
                data = zlib.decompress(comp, -15)
            else:
                raise ValueError(f'unsupported compression {info.compress_type}')
            assert len(data) == info.file_size and (zlib.crc32(data) & 0xffffffff) == info.CRC, f'corrupt {name}'
            with open(path + '.part', 'wb') as fh:
                fh.write(data)
            os.replace(path + '.part', path)
        return {'zip_entry': info.filename, 'file': name, 'bytes': len(data), 'sha256': hashlib.sha256(data).hexdigest()}

    saved, total = [], 0
    with ThreadPoolExecutor(max_workers=3) as pool:
        for k, rec in enumerate(pool.map(fetch, pick)):
            if rec:
                saved.append(rec)
                total += rec['bytes']
            if (k + 1) % 100 == 0:
                print(f'  {k + 1}/{len(pick)}  ({total / 1e6:.0f} MB)', flush=True)
    with open(os.path.join(out, '_sample_manifest.json'), 'w', encoding='utf-8') as fh:
        json.dump({'source_url': url, 'created_utc': datetime.now(timezone.utc).isoformat(timespec='seconds'), 'seed': seed,
                   'images_in_zip': len(entries), 'sampled': len(saved), 'bytes': total, 'http_requests': rf.requests,
                   'files': saved}, fh, indent=1)
    print(f'saved {len(saved)} images, {total / 1e6:.0f} MB, {rf.requests} requests')


if __name__ == '__main__':
    main()
