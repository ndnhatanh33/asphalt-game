# Ghép ảnh cây, mặt đất, mặt đường, đá từ tài nguyên CC0 của Poly Haven. Dùng: python bake.py <thư mục ph> <public/assets>
import sys, os, numpy as np
from PIL import Image, ImageFilter
from scipy.ndimage import gaussian_filter as G, distance_transform_edt as E
ph, out = sys.argv[1:3]; L = [.2126, .7152, .0722]
def tree(src, name, gain=1.5, tint=(1, 1, 1), layers=((1, .94, 0),), hue=None):
    im = Image.open(f'{ph}/r/{src}.png').convert('RGBA'); a = np.asarray(im)[..., 3]; xs = np.where(a.max(0) > 40)[0]; ys = np.where(a.max(1) > 40)[0]; b = Image.new('RGBA', (640, 640)); 
    for fl, k, dx in layers:                                   # lớp sau lật gương, tối hơn: tán dày hơn mà không tốn đa giác
        c = im.transpose(Image.FLIP_LEFT_RIGHT) if fl else im; c = c.resize((int(640 * k), int(640 * k)), Image.LANCZOS); q = np.asarray(c).astype(float); q[..., :3] *= .72; c = Image.fromarray(q.astype('uint8')); b.alpha_composite(c, (max(0, int(320 - 320 * k + dx)), int(640 - 640 * k)))
    b.alpha_composite(im); q = np.asarray(b.resize((512, 512), Image.LANCZOS)).astype(float) / 255; rgb = q[..., :3]; al = q[..., 3]
    if hue is not None:                                        # đổi màu lá, giữ màu thân
        l = rgb @ L; g = np.clip((rgb[..., 1] - rgb[..., 0] * .86) * 14, 0, 1) * (np.mgrid[0:512, 0:512][0] < 420); rgb = rgb * (1 - g[..., None]) + (l[..., None] * np.array(hue) * 1.9) * g[..., None]
    rgb = np.clip(rgb * gain * np.array(tint), 0, 1); al = np.clip(al * 1.5, 0, 1); i = E(al < .35, return_indices=True)[1]; rgb = rgb[i[0], i[1]]
    Image.fromarray((np.dstack([rgb, al]) * 255).astype('uint8')).save(f'{out}/{name}.webp', quality=82, method=6, exact=True)
tree('tree_small_02', 'tr0', 1.6, (1, 1.04, .8), ((1, .97, 0), (0, .85, 24)))
tree('island_tree_01', 'tr1', 1.75, (.95, 1.08, .75), ((1, .96, 0), (0, .8, -20)))
tree('pine_sapling_medium', 'tr2', 1.9, (.72, 1.12, .8), ((1, .97, 4), (0, .9, -8), (1, .82, 6)))
tree('fir_sapling_medium', 'tr3', 1.5, (.95, 1.05, .95), ((1, .95, 0), (0, .86, 6)))
tree('jacaranda_tree', 'tr4', 1.45, (1, 1, 1), ((1, .96, 0), (0, .82, 14)), (.92, .62, 1.35))
tree('jacaranda_tree', 'tr5', 1.5, (1, 1, 1), ((1, .96, 0), (0, .82, 14)), (1.75, .42, .2))
def lum(n): return np.asarray(Image.open(f'{ph}/t/{n}.jpg').convert('RGB').resize((1024, 1024))).astype(float) / 255
def flat(a, s=70): return a / np.maximum(G(a, (s, s) + (0,) * (a.ndim - 2), mode='wrap'), .02)
g = flat(lum('leafy_grass') @ L) * .45 + flat(lum('sparse_grass') @ L) * .3 + flat(lum('aerial_grass_rock') @ L) * .25; Image.fromarray((np.clip(.8 * g ** .9, 0, 1) * 255).astype('uint8')).resize((768, 768), Image.LANCZOS).save(f'{out}/ground.jpg', quality=80)
r = flat(lum('marble_cliff_01'), 160); r = r @ L; Image.fromarray((np.clip(.74 * r, 0, 1) * 255).astype('uint8')).resize((768, 768), Image.LANCZOS).save(f'{out}/rock.jpg', quality=78)
# mặt đường: vạch kẻ cũ + hạt nhựa thật
old = np.asarray(Image.open(sys.argv[3]).convert('RGB')).astype(float) / 255; H, W = old.shape[:2]; a = flat(lum('asphalt_track') @ L, 40); c = flat(lum('clean_asphalt') @ L, 90); a = np.clip(a, .4, 2.2)
t = np.asarray(Image.fromarray((a * 90).astype('uint8')).resize((512, 512), Image.LANCZOS)).astype(float) / 90; t = np.tile(t, (4, 2)); c = np.tile(c, (2, 1)); mark = np.clip((old.max(-1) - .52) * 5, 0, 1); base = G(old @ L, (14, 5), mode='wrap')
n = G(np.random.default_rng(4).normal(size=(H, W)), (90, 12), mode='wrap'); n /= n.std(); X = np.mgrid[0:H, 0:W][1] / W; wheel = sum(np.exp(-((X - k) * 34) ** 2) for k in (.13, .27, .42, .57, .73, .86))
v = (.30 + .035 * n - .05 * wheel) * (1 + (t - 1) * .75) * (.75 + .25 * c); wear = np.clip(.95 - np.clip(t - 1.05, 0, 1) * 1.2, .55, 1)
o = v[..., None] * np.array([.98, 1, 1.05]) * (1 - (mark * wear)[..., None]) + np.minimum(old * 1.12, 1) * (mark * wear)[..., None]; Image.fromarray((o.clip(0, 1) * 255).astype('uint8')).save(f'{out}/road.jpg', quality=80)
