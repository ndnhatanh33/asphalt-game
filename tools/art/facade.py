# Vẽ mặt tiền nhà (ban ngày) và bản đồ cửa sổ sáng đèn (ban đêm). Mỗi ảnh phủ 16 x 16 m. Dùng: python facade.py <thư mục ra>
import sys, random, numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy.ndimage import gaussian_filter as G, shift
N = 1024; M = N / 16; F = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'; out = sys.argv[1]
class Wall:
    def __init__(s, base, seed):
        random.seed(seed); np.random.seed(seed); s.c = Image.new('RGB', (N, N), base); s.h = Image.new('F', (N, N), 0.); s.e = Image.new('RGB', (N, N), 0); s.g = Image.new('L', (N, N), 0); s.d = [ImageDraw.Draw(i) for i in (s.c, s.h, s.e, s.g)]
    def box(s, x, y, w, h, col=None, z=None, glow=None, glass=False):   # mét, y tính từ mặt đất
        r = [x * M, N - (y + h) * M, (x + w) * M - 1, N - y * M - 1]
        if col: s.d[0].rectangle(r, col)
        if z is not None: s.d[1].rectangle(r, float(z))
        s.d[2].rectangle(r, glow or (0, 0, 0)); s.d[3].rectangle(r, 255 if glass else 0)
    def text(s, x, y, w, h, t, bg, fg, glow=True):
        s.box(x, y, w, h, bg, .3, tuple(int(v * .75) for v in rgb(bg)) if glow else None); k = int(h * M * .72); f = ImageFont.truetype(F, k)
        while f.getlength(t) > w * M * .9: k -= 1; f = ImageFont.truetype(F, k)
        for i in (0, 2) if glow else (0,): s.d[i].text(((x + w / 2) * M, N - (y + h / 2) * M), t, fg, f, 'mm')
    def win(s, x, y, w, h, lit, frame='#e9e6de', cols=2, warm=None):
        s.box(x - .08, y - .08, w + .16, h + .16, frame, .06); g = random.randint(22, 48); q = None
        if random.random() < lit: q = warm or random.choice([(255, 196, 112), (255, 214, 150), (255, 176, 88), (214, 228, 255), (255, 206, 130)]); k = random.uniform(.55, 1); q = tuple(int(v * k) for v in q)
        s.box(x, y, w, h, (g, g + 8, g + 18), -.14, q, True)
        if random.random() < .5: cw = w * random.uniform(.2, .42); s.box(x, y, cw, h, (150, 142, 128), -.1, q and tuple(int(v * .7) for v in q), False)
        for i in range(1, cols): s.box(x + w * i / cols - .03, y, .06, h, frame, .02)
    def save(s, name, dirt=.16):
        c = np.asarray(s.c, float) / 255; h = np.asarray(s.h); gl = np.asarray(s.g, float)[..., None] / 255; Y, X = np.mgrid[0:N, 0:N] / N
        sh = np.zeros((N, N))
        for k in range(2, 40, 3): sh = np.maximum(sh, np.clip((np.roll(h, (k, k // 2), (0, 1)) - h - k / M * .55) * 9, 0, 1))
        ao = np.clip((G(h, 14, mode='wrap') - h) * 1.7, 0, .55); gy, gx = np.gradient(G(h, .8, mode='wrap')); li = np.clip(1 + (gy * -3.4 + gx * -1.6), .62, 1.35)
        n = sum(G(np.random.randn(N, N), (a, b), mode='wrap') * m for a, b, m in ((60, 60, 60), (40, 3, 11), (2, 2, 1.1))); st = 1 - dirt * np.clip(n * .9 + .35, 0, 1.4)
        cl = G(np.random.randn(N, N), (20, 60), mode='wrap'); cl = np.clip(cl / cl.std() * .5 + .35, 0, 1)[..., None]; sky = (np.array([.2, .34, .52]) * (1 - cl) + np.array([.82, .86, .9]) * cl) * (.55 + .5 * (1 - Y * 4 % 1)[..., None])
        wall = c * st[..., None] * li[..., None] * (1 - ao[..., None]) * (1 - .52 * sh[..., None]); glass = c * .55 + sky * .5 * (1 - .6 * sh[..., None])
        o = (wall * (1 - gl) + glass * gl) * 1.32; o = o / (1 + np.clip(o - .8, 0, 9) * .7); Image.fromarray((o.clip(0, 1) * 255).astype('uint8')).save(f'{out}/{name}.jpg', quality=84)
        e = np.asarray(s.e, float); e = e + G(e, (9, 9, 0), mode='wrap') * .55; Image.fromarray(e.clip(0, 255).astype('uint8')).resize((512, 512), Image.LANCZOS).save(f'{out}/{name}n.jpg', quality=80)
def rgb(h): return tuple(int(h[i:i + 2], 16) for i in (1, 3, 5))
def ac(w, x, y): w.box(x, y, .8, .55, '#d8d8d4', .35); w.box(x + .1, y + .08, .4, .4, '#8d9090', .3)
def rail(w, x, y, W, col):
    w.box(x, y - .16, W, .16, '#cfc9bd', .8); w.box(x, y + .86, W, .06, col, .8)
    for i in range(int(W / .16)): w.box(x + i * .16 + .05, y, .035, .86, col, .78)
def shutters(w, x, y, W, H, col):
    for q in (x - W * .52, x + W * 1.02):
        w.box(q, y, W * .5, H, col, .1)
        for i in range(int(H / .13)): w.box(q + .05, y + i * .13 + .03, W * .5 - .1, .035, tuple(int(v * .62) for v in rgb(col)), .06)
# 0: khách sạn, chung cư có ban công
w = Wall('#e4ddd0', 3)
for f in range(5):
    y = f * 3.2; w.box(0, y, 16, .28, '#f2ede3', .25)
    for b in range(4):
        x = b * 4; w.box(x, y, .42, 3.2, '#c7a887', .5); w.win(x + .8, y + .5, 2.9, 2.3, .55, '#d9d6cf', 3); w.box(x + .42, y + .28, 3.58, .95, (112, 150, 166), .75, None, True); w.box(x + .42, y + 1.22, 3.58, .08, '#e9e9e6', .8)
        if random.random() < .4: ac(w, x + 3.1, y + 2.2)
w.save('fac0')
# 1: tháp kính
w = Wall('#3c4a58', 5)
for f in range(4):
    y = f * 4
    for b in range(8): x = b * 2; g = random.randint(34, 62); lit = random.random() < .42; k = random.uniform(.35, .95); w.box(x, y + .7, 2, 3.3, (g, g + 16, g + 30), 0, tuple(int(v * k) for v in random.choice([(255, 226, 176), (206, 226, 255), (255, 206, 140)])) if lit else None, True)
    w.box(0, y, 16, .7, '#55626f', .08)
    for b in range(8): w.box(b * 2, y, .1, 4, '#aeb8c0', .22)
    w.box(0, y + .68, 16, .07, '#c3ccd2', .2)
w.save('fac1', .05)
# 2, 3: nhà ống
SH = [['PHỞ BÒ', 'NHÀ THUỐC', 'CÀ PHÊ', 'TẠP HÓA'], ['BÁNH MÌ', 'ĐIỆN THOẠI', 'KHÁCH SẠN', 'TRÀ SỮA']]; SC = [['#c8281e', '#0f8a4c', '#5b3a24', '#1d5fb4'], ['#e08a12', '#1763c6', '#7a1f6b', '#0d8f86']]
for v, cols in enumerate((['#e9c27c', '#a9cbbf', '#ece5d8', '#d99a7e'], ['#d8d5cf', '#e8dcb0', '#9fb7cf', '#c9d3c2'])):
    w = Wall('#ddd', 11 + v)
    for b in range(4):
        x = b * 4; w.box(x, 0, 4, 16, cols[b], 0); w.box(x, 0, .14, 16, '#8b867c', -.05); w.box(x + .1, 0, 3.8, 3, '#4a4038', -.3, (255, 206, 140), False)
        for i in range(6): q = random.choice(['#b9573a', '#d9b25a', '#6f8f5a', '#7f97b0', '#e4dccb']); w.box(x + .35 + i * .56, .3, .42, random.uniform(.6, 1.9), q, -.25, tuple(int(k * .8) for k in rgb(q)))
        if random.random() < .5: w.box(x + .1, .0, 1.2, 3, '#9aa0a4', -.1)
        w.box(x, 2.85, 4, .22, SC[v][b], 1.1); w.text(x + .15, 3.1, 3.7, .85, SH[v][b], SC[v][b], '#fff6e0')
        n = [4, 3, 4, 4][(b + v) % 4]
        for f in range(n):
            y = 4.2 + f * 2.9; two = (b + f + v) % 3 != 0
            if y + 2.6 > 16: break
            for q in ([.55, 2.3] if two else [1.0]): w.win(x + q, y + .1, 1.15 if two else 2.1, 2.05, .5)
            if (b + v) % 2 == 0 or f == 0: rail(w, x + .2, y, 3.6, '#3a3f44' if b % 2 else '#e8e6e0')
            if random.random() < .5: ac(w, x + random.choice([.2, 2.9]), y + 2.05)
        w.box(x, 15.5, 4, .5, '#efe9dc', .4)
        if v and b % 2: w.text(x + 3.3, 6, .62, 6.5, '', SC[v][(b + 1) % 4], '#fff'); [w.d[i].text(((x + 3.61) * M, N - (11.6 - j * 1.5) * M), ch, '#fff', ImageFont.truetype(F, 34), 'mm') for j, ch in enumerate('HOTEL'[:4] if b == 1 else 'SPA') for i in (0, 2)]
    w.save('fac%d' % (2 + v))
# 4: nhà cũ tường vàng cửa chớp, mái ngói (Hội An, Đà Lạt)
w = Wall('#e8b75a', 23)
for b in range(4):
    x = b * 4; c = ['#e8b75a', '#efd08a', '#e2a94c', '#f0e2c0'][b]; w.box(x, 0, 4, 16, c, 0)
    for f in range(2):
        y = f * 8; w.box(x + .5, y, 3, 2.7, '#5a3a22', -.2, (255, 190, 104)); [w.box(x + .5 + i * .75, y, .68, 2.7, '#6d4526' if i % 3 else '#3a2a1e', -.08, None if i % 3 else (255, 180, 90)) for i in range(4)]
        w.box(x, y + 3, 4, .9, '#a4512e', .9)
        for i in range(16): w.box(x + i * .25, y + 3, .07, .9, '#7d3a20', .95)
        w.text(x + 1, y + 2.35, 2, .5, ['TRÀ', 'LỤA', 'CÀ PHÊ', 'MỨT'][(b + f) % 4], '#4a2414', '#ffd98a')
        w.win(x + 1.35, y + 4.7, 1.3, 1.9, .7, '#f1e6cc', 2, (255, 190, 104)); shutters(w, x + 1.35, y + 4.7, 1.3, 1.9, ['#3f6b58', '#5a4632', '#3e6a7a', '#6b4a2e'][b]); w.box(x, y + 7.2, 4, .8, '#a4512e', .8)
        for i in range(16): w.box(x + i * .25, y + 7.2, .07, .8, '#7d3a20', .86)
w.save('fac4', .26)
