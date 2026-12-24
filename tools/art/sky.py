# HDRI Poly Haven (CC0) -> ảnh trời JPEG nén theo đường cong mà shader bầu trời mở lại được. Dùng: python sky.py <x.hdr> <ra.jpg> <độ sáng> <bão hòa>
import sys, numpy as np
from PIL import Image
src, out, ex, sat = sys.argv[1], sys.argv[2], float(sys.argv[3]), float(sys.argv[4]); f = open(src, 'rb'); l = f.readline()
while l.strip(): l = f.readline()
_, h, _, w = f.readline().split(); h = int(h); w = int(w); d = np.frombuffer(f.read(), 'uint8'); im = np.zeros((h, 4, w), 'uint8'); p = 0
for y in range(h):
    p += 4
    for c in range(4):
        x = 0
        while x < w:
            n = int(d[p]); p += 1
            if n > 128: im[y, c, x:x + n - 128] = d[p]; p += 1; x += n - 128
            else: im[y, c, x:x + n] = d[p:p + n]; p += n; x += n
a = im[:, :3].transpose(0, 2, 1).astype(float) * np.exp2(im[:, 3].astype(float) - 136)[..., None]
L = a @ [.2126, .7152, .0722]; k = np.unravel_index(np.argmax(L[:h // 2]), L[:h // 2].shape); print(src.split('/')[-1], 'mặt trời cao', 90 - k[0] / h * 180, 'trung vị', np.median(L[:h // 2]))
a = np.roll(a, int(round((38 + 180) / 360 * w)) - k[1], 1); a = a[int((90 - 62) / 180 * h):int((90 + 4) / 180 * h)] * ex; L = (a @ [.2126, .7152, .0722])[..., None]; a = np.clip(L + (a - L) * sat, 0, None)
m = sys.argv[5] if len(sys.argv) > 5 else ''; Y = np.linspace(1, 0, a.shape[0])[:, None, None]
if m == 'dusk': a = a * (np.array([1.5, .82, .5]) * (1 - Y ** .6) + np.array([.62, .7, 1.15]) * Y ** .6)
if m == 'night':
    a = a * np.array([.75, .9, 1.55]); r = np.random.default_rng(2); st = np.zeros(a.shape[:2]); n = 2600; st[r.integers(0, int(a.shape[0] * .86), n), r.integers(0, w, n)] = r.pareto(1.6, n).clip(0, 9) * .5; a += (np.maximum(st, np.roll(st, 1, 1)))[..., None] * np.array([.8, .9, 1.])
o = np.clip(1.1 * a / (a + .5), 0, 1); o = np.where(o <= .0031308, o * 12.92, 1.055 * o ** (1 / 2.4) - .055); Image.fromarray((o * 255).astype('uint8')).resize((3072, 1126 * 3072 // 4096 // 4 * 4), Image.LANCZOS).save(out, quality=80)
