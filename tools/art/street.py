# Mặt tiền nhà phố Việt Nam: từng ô 4 x 4 m, mỗi cột một kiểu nhà. Tường gần trắng để game nhuộm màu riêng từng căn.
# up0, up1: tầng lầu (8 kiểu x 4 tầng). shop: tầng trệt (16 kiểu). wall: tường hông loang ố. Dùng: python street.py <thư mục ra>
import sys, random, numpy as np
from PIL import ImageDraw
src = open(__file__.replace('street.py', 'facade.py')).read(); exec(src[:src.index("# 0: khách sạn")])
R = random.uniform; C = random.choice; LEAF = ['#4f7a34', '#6b9440', '#3c6430', '#86a94e']; W0 = '#f3efe6'
def dot(w, x, y, rx, ry, col, z): b = [(x - rx) * M, N - (y + ry) * M, (x + rx) * M, N - (y - ry) * M]; w.d[0].ellipse(b, col); w.d[1].ellipse(b, float(z)); w.d[2].ellipse(b, 0); w.d[3].ellipse(b, 0)
def plant(w, x, y, k=1):
    w.box(x - .16 * k, y, .32 * k, .26 * k, C(['#b5623c', '#e8e4da', '#7a7f82']), .95)
    for _ in range(9): dot(w, x + R(-.24, .24) * k, y + R(.3, .75) * k, .13 * k, .11 * k, C(LEAF), .97)
def vine(w, x, y, W, H):
    for _ in range(int(W * H * 26)): dot(w, x + R(0, W), y - R(0, 1) ** 1.6 * H, .12, .1, C(LEAF), .9)
def bars(w, x, y, W, H, col, st=.2, z=.5, hor=.55):
    for i in range(int(W / st) + 1): w.box(x + i * W / int(W / st), y, .03, H, col, z)
    for i in range(int(H / hor) + 1): w.box(x, y + i * H / int(H / hor), W, .035, col, z)
def laundry(w, x, y, W):
    w.box(x, y, W, .02, '#666', .6); q = x
    while q < x + W - .3: k = R(.22, .42); w.box(q, y - R(.45, .8), k, R(.45, .8), C(['#c94b4b', '#4f7fb8', '#f0ede4', '#e0b34a', '#6a6f78', '#8fb7a0', '#d98fa8']), .62); q += k + .07
def door(w, x, y, W, H, lit, fr):
    w.win(x, y, W, H, lit, fr, 2); w.box(x, y, W, .45, C(['#8b5e3c', '#e6e2d8', '#59656c']), -.05)
def base(w, x, y, band='#fbf8f0'):
    w.box(x, y, 4, 4, W0, 0); w.box(x, y, 4, .26, band, .35); w.box(x, y, .1, 4, '#c9c3b8', -.05); w.box(x + 3.9, y, .1, 4, '#d8d2c6', .05)
def cell(w, k, x, y, f):
    base(w, x, y)
    if k == 0:   # ban công sắt, cửa hai cánh, chậu cây
        door(w, x + .5, y + .3, 1.5, 2.6, .5, '#efece4'); w.win(x + 2.4, y + 1.1, 1.15, 1.7, .5, '#efece4', 2); rail(w, x + .15, y + .22, 3.7, '#33383c'); [plant(w, x + q, y + 1.0, .9) for q in random.sample([.5, 1.1, 1.8, 2.5, 3.1, 3.6], random.randint(1, 4))]; f % 2 and ac(w, x + 2.6, y + 3.05)
    elif k == 1:   # chuồng cọp
        w.box(x + .3, y + .3, 3.4, 3.1, '#6f6a62', -.35); w.win(x + .6, y + .6, 2.6, 2.1, .6, '#d9d6cf', 3); random.random() < .7 and laundry(w, x + .6, y + 2.75, 2.4); [plant(w, x + q, y + .32, .85) for q in random.sample([.6, 1.2, 1.9, 2.6, 3.2], random.randint(1, 4))]; bars(w, x + .3, y + .28, 3.4, 3.15, C(['#e4e4e0', '#c9d2d6', '#9fb0a6']), .19, .75, .8); w.box(x + .2, y + 3.4, 3.6, .14, '#8d9496', .9)
    elif k == 2:   # ban công con tiện, cửa vòm
        w.box(x + .25, y, .3, 4, '#fffaf0', .3); w.box(x + 3.45, y, .3, 4, '#fffaf0', .3); door(w, x + 1.1, y + .3, 1.8, 2.5, .5, '#f8f4ea'); dot(w, x + 2, y + 2.8, .9, .55, '#3a444c', -.1); w.box(x + .9, y + 3.35, 2.2, .14, '#fffaf0', .4); w.box(x + .1, y + 1.05, 3.8, .13, '#fffaf0', .85)
        for i in range(13): w.box(x + .22 + i * .28, y + .26, .15, .8, '#fdf8ec', .8); w.box(x + .19 + i * .28, y + .5, .21, .2, '#fdf8ec', .84)
    elif k == 3:   # cửa sổ mái che, máy lạnh, ống nước
        for q in (.45, 2.25): w.win(x + q, y + .95, 1.3, 1.6, .55, C(['#efece4', '#7c5a3c', '#5d7f96']), 2); w.box(x + q - .15, y + 2.72, 1.6, .3, C(['#3f7f6a', '#a8503a', '#4c6f9c', '#8d9496']), .8); w.box(x + q - .1, y + .82, 1.5, .1, '#fffaf0', .3)
        ac(w, x + C([.2, 1.6, 2.9]), y + .3); w.box(x + 3.78, y, .09, 4, '#a9a59a', .3)
    elif k == 4:   # vách kính nhôm
        w.box(x + .12, y + .5, 3.76, 3.1, '#9aa4aa', .1); b = random.random() < .5
        for i in range(4): g = random.randint(46, 74); lit = random.random() < .5; w.box(x + .2 + i * .93, y + .58, .85, 2.1, (g - 8, g + 16, g + 34), -.1, (255, 220, 160) if lit else None, True); w.box(x + .2 + i * .93, y + 2.76, .85, .76, (g, g + 20, g + 34), -.1, (200, 175, 130) if lit else None, True)
        b and [w.box(x + .2 + i * .93, y + .58, .85, R(.6, 2), '#d8d4c8', -.08) for i in random.sample(range(4), 2)]
    elif k == 5:   # hiện đại: lam đứng, bồn cây
        w.box(x + .2, y + .4, 3.6, 3.3, '#5a5650', -.4); w.win(x + .4, y + .5, 2, 2.6, .6, '#3b3f42', 2); [w.box(x + 2.3 + i * .22, y + .3, .1, 3.45, C(['#a9764a', '#b8875a', '#9c6b42']), .5) for i in range(7)]; w.box(x + .1, y + .2, 3.8, .5, '#e9e5da', .8); [plant(w, x + .3 + i * .38, y + .5, .95) for i in range(10)]; random.random() < .6 and vine(w, x + .2, y + .5, 1.8, .7)
    elif k == 6:   # nhà cũ cửa chớp, gờ chỉ
        w.box(x, y + 3.55, 4, .16, '#fffaf0', .5); w.box(x, y + 3.75, 4, .1, '#fffaf0', .35); cl = C(['#4d7f73', '#5f8f9c', '#7a5636', '#6d8a5a'])
        for q in (.75, 2.5): w.win(x + q, y + .8, .8, 2, .5, '#fbf6ea', 2); shutters(w, x + q, y + .8, .8, 2, cl); w.box(x + q - .1, y + 2.95, 1, .16, '#fffaf0', .45)
        w.box(x + .5, y + .55, 3, .1, '#fffaf0', .3)
    else:   # ban công kính, phơi đồ, ốp đá
        w.box(x, y, .55, 4, '#b9ada0', .1); [w.box(x, y + i * .33, .55, .03, '#8f857a', .0) for i in range(12)]; w.win(x + .85, y + .35, 2.8, 2.7, .55, '#4a4f52', 3); random.random() < .65 and laundry(w, x + 1, y + 2.6, 2.2); w.box(x + .6, y + .26, 3.35, .95, (128, 158, 168), .8, None, True); w.box(x + .6, y + 1.2, 3.35, .07, '#dfe3e4', .85); random.random() < .5 and plant(w, x + 3.4, y + 1.05)
for v in (0, 1):
    w = Wall(W0, 40 + v)
    for b in range(4):
        for f in range(4): cell(w, v * 4 + b, b * 4, f * 4, f)
    w.save('up%d' % v, .2)
# tầng trệt
w = Wall('#e9e4d8', 77)
def room(x, y, back='#cfc4ae', lit=(255, 214, 150)): w.box(x + .15, y, 3.7, 3.3, back, -.6, lit); w.box(x + .15, y, 3.7, .5, '#a89a86', -.6, tuple(int(q * .6) for q in lit)); w.box(x + .15, y + 2.9, 3.7, .4, '#8d8474', -.5, lit); [w.box(x + .7 + i * 1.3, y + 2.86, .7, .07, '#fff', -.45, (255, 250, 235)) for i in range(3)]
def frame(x, y): w.box(x, y, 4, 4, '#e9e4d8', 0); w.box(x, y + 3.3, 4, .7, '#d9d2c4', .1); w.box(x, y, .15, 4, '#b5aea0', .15); w.box(x + 3.85, y, .15, 4, '#cbc4b6', .15); w.box(x, y, 4, .14, '#8d877c', .3)
def rolling(x, y, W, H, col, H0=3.3):
    w.box(x, y + H0 - H, W, H, col, -.15)
    for i in range(int(H / .11)): w.box(x, y + H0 - H + i * .11, W, .035, tuple(int(v * .78) for v in rgb(col)), -.2)
    w.box(x, y + H0 - .25, W, .28, '#7d8487', .15)
def goods(x, y, W, H, cols, r=3, g=.0):
    for j in range(r):
        w.box(x, y + j * H / r, W, .05, '#d8d2c4', -.2); q = x + .03
        while q < x + W - .12: k = R(.09, .24); c = C(cols); w.box(q, y + j * H / r + .05, k, R(.45, .85) * H / r, c, -.25, tuple(int(v * .8) for v in rgb(c))); q += k + .02
BR = ['#d9342b', '#f0b429', '#2f7fd0', '#3aa05a', '#f2eee2', '#e8792a', '#8a3f9a', '#e9d36a']; CL = ['#e6dfd2', '#2f3b52', '#c86a7a', '#7fa3b8', '#dcb35a', '#4a4a4c', '#b9d0bf', '#a8432f']
def moto(x, y, col): dot(w, x, y + .28, .28, .28, '#1c1d1f', .6); dot(w, x + 1.15, y + .28, .28, .28, '#1c1d1f', .6); dot(w, x, y + .28, .14, .14, '#9a9a9a', .62); dot(w, x + 1.15, y + .28, .14, .14, '#9a9a9a', .62); w.box(x + .15, y + .3, .85, .3, col, .65); w.box(x + .05, y + .62, .65, .13, '#1a1a1c', .7); w.box(x + .92, y + .5, .13, .5, col, .66); w.box(x + .85, y + 1.0, .3, .06, '#222', .7)
def stool(x, y, col): w.box(x, y + .3, .32, .06, col, .7); w.box(x + .03, y, .05, .3, col, .68); w.box(x + .24, y, .05, .3, col, .68)
for k in range(16):
    x, y = k % 4 * 4, k // 4 * 4; frame(x, y)
    if k == 0: rolling(x + .15, y, 3.7, 3.3, '#a9b2b6')
    elif k == 1: room(x, y); goods(x + .3, y + .6, 1.5, 2.1, BR, 4); goods(x + 2.2, y + .6, 1.5, 2.1, BR, 4); w.box(x + .5, y, 2.2, .85, '#c9a06a', .1); goods(x + .5, y + .1, 2.2, .7, BR, 1); rolling(x + .15, y, 3.7, .5, '#8fa3a8')
    elif k == 2: room(x, y, '#d9c7a0'); w.box(x + .3, y + .1, 1.6, 1.0, '#d5dadb', .5); w.box(x + .35, y + 1.1, 1.5, .8, (170, 196, 200), .5, (255, 225, 170), True); w.box(x + .3, y + .55, 1.6, .28, '#c8281e', .52); [w.box(x + 2.1 + i * .85, y + .1, .7, .75, '#b9c2c5', .2) for i in range(2)]; [stool(x + 2.15 + i * .42, y + .1, C(['#d23b30', '#2b62b8'])) for i in range(4)]
    elif k == 3: [w.box(x + .15, y, 3.7, 3.3, (52, 64, 72), -.2, (255, 206, 140), True), w.box(x + 1.45, y, .06, 3.3, '#3a2f26', .05), w.box(x + 2.55, y, .06, 3.3, '#3a2f26', .05), w.box(x + .15, y + 2.4, 3.7, .06, '#3a2f26', .05)]; [plant(w, x + q, y + .1, 1.3) for q in (.5, 1.1, 3.4)]; w.box(x + 1.75, y + 1.4, .55, .7, '#e9ddc2', .02)
    elif k == 4:   # cửa sắt xếp
        w.box(x + .15, y, 3.7, 3.3, '#5a5348', -.5, (120, 90, 50)); w.box(x + .5, y + .2, 1.2, 1.6, '#7f7566', -.4)
        for i in range(24): w.box(x + .17 + i * .154, y, .05, 3.3, '#3f6f8f', -.05)
        [w.box(x + .15, y + q, 3.7, .05, '#345d78', -.02) for q in (.5, 1.2, 1.9, 2.6)]
    elif k == 5: room(x, y, '#e9e6de', (255, 240, 220)); [w.box(x + .3 + (i % 9) * .38, y + 1.0 + (i // 9) * .85, .32, .7, C(CL), -.2) for i in range(18)]; [w.box(x + q, y + .1, .42, 1.55, C(CL), .1) for q in (.5, 1.2, 2.9)]; [dot(w, x + q + .21, y + 1.78, .11, .14, '#e9cdb0', .1) for q in (.5, 1.2, 2.9)]
    elif k == 6: room(x, y, '#8f8a80'); goods(x + .3, y + 1.3, 3.3, 1.4, ['#3a3d42', '#8d9498', '#c8281e', '#d9b25a'], 3); moto(x + .6, y + .1, '#b5281e'); moto(x + 2.3, y + .1, '#1f4fa0'); [dot(w, x + 3.5, y + .3 + i * .22, .26, .14, '#1f2022', .3) for i in range(4)]
    elif k == 7: rolling(x + .15, y, 3.7, 3.3, '#6f93a8'); w.box(x + 1.2, y + 1.3, 1.6, .5, '#f2eee2', 0); w.d[0].text(((x + 2) * M, N - (y + 1.55) * M), 'CHO THUÊ', '#c8281e', ImageFont.truetype(F, 18), 'mm')
    elif k == 8: w.box(x + .15, y, 3.7, 3.3, (150, 176, 180), -.25, (225, 245, 255), True); goods(x + .4, y + .9, 3.2, 1.9, ['#ffffff', '#cfe6ea', '#7fc0a8', '#e9e2c9', '#8fb8dd'], 5); w.box(x + .3, y, 3.4, .85, '#eef3f3', .05, (180, 200, 200)); w.box(x + 1.95, y, .05, 3.3, '#dfe6e8', .1)
    elif k == 9: room(x, y, '#e6d8b8'); [stool(x + .3 + i * .5, y + .12 + (i % 2) * .1, '#2f8f5a') for i in range(7)]; w.box(x + .5, y + .5, 1, .07, '#cfd6d8', .3); w.box(x + 2.3, y + .5, 1, .07, '#cfd6d8', .3); w.box(x + .4, y + 1.9, 3.2, .7, '#f4ecd6', -.4, (200, 180, 140)); [w.box(x + .5 + i * .62, y + 1.95, .5, .55, C(['#b5502e', '#d9a441', '#7f9a4a']), -.38) for i in range(5)]
    elif k == 10:   # cổng nhà ở có mái và cây
        w.box(x + .15, y, 3.7, 3.3, '#cfc6b6', -.4); w.box(x + 2.3, y + .1, 1.2, 2.6, '#7a4f30', -.35); w.win(x + .5, y + .9, 1.3, 1.6, .6, '#efece4', 2); bars(w, x + .15, y, 3.7, 2.1, '#2d3133', .16, .3, 1.0); vine(w, x + .1, y + 3.3, 3.8, .9)
    elif k == 11: room(x, y, '#dfe9ee', (230, 245, 255)); goods(x + .3, y + .2, 3.4, .8, ['#16181b', '#2a2d33', '#e9eef0', '#5a7fb8'], 1); [w.box(x + .4 + i * 1.12, y + 1.35, .95, 1.1, C(['#1763c6', '#d9342b', '#f0b429', '#16a085']), -.3, (170, 190, 210)) for i in range(3)]
    elif k == 12: w.box(x + .15, y, 3.7, 3.3, '#5f584c', -.5); w.box(x + .15, y, 1.85, 3.2, '#8a5a34', -.05); w.box(x + 2, y, 1.85, 3.2, '#8a5a34', -.05); [w.box(x + .3 + i * .92, y + j, .72, 1.25, '#744827', 0) for i in range(4) for j in (.25, 1.75)]
    elif k == 13: room(x, y, '#c9d8b0'); [dot(w, x + .4 + (i % 9) * .39, y + .55 + (i // 9) * .3, .17, .15, C(['#e8792a', '#d9342b', '#8fb23a', '#f0c63a', '#6d3f8a']), .3 - (i // 9) * .1) for i in range(27)]; w.box(x + .2, y + .1, 3.6, .35, '#7f6a48', .35); goods(x + .4, y + 1.6, 3.2, 1.1, BR, 2)
    elif k == 14: rolling(x + .15, y, 1.8, 3.3, '#c9c2b2'); w.box(x + 2, y, 1.85, 3.3, '#8d8474', -.6, (255, 214, 150)); moto(x + 2.15, y + .1, '#2b2d30'); w.box(x + 2.1, y + 1.5, 1.6, 1.2, '#a5937a', -.55, (200, 160, 110))
    else: w.box(x + .15, y, 3.7, 3.3, (60, 78, 88), -.2, (214, 232, 255), True); [w.box(x + .15 + i * 1.23, y, .06, 3.3, '#c9ced0', .05) for i in range(4)]; w.box(x + .15, y + 1.2, 3.7, .5, '#e9eef0', -.1); w.box(x + .15, y + 2.5, 3.7, .06, '#c9ced0', .05)
w.save('shop', .2)
# tường hông
w = Wall('#e8e3d8', 91)
for f in range(4):
    w.box(0, f * 4, 16, .12, '#d6d0c4', .06)
    for b in range(4):
        if random.random() < .3: w.win(b * 4 + R(.8, 2.4), f * 4 + 1.3, .8, 1.1, .3, '#d9d6cf', 1)
        if random.random() < .16: ac(w, b * 4 + R(.4, 2.8), f * 4 + 2.4)
w.box(9.2, 0, .1, 16, '#b9b4a8', .3)
for _ in range(14): x = R(0, 15); w.box(x, R(0, 14), R(.3, 1.8), R(.2, .9), C(['#ddd7ca', '#cfc9bc', '#efe9dd']), 0)
w.save('wall', .24)
