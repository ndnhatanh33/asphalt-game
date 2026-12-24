"""Xe cộ, vật thể húc được và cảnh vật dọc đường. Chạy: python street.py out.glb [preview.png]"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib import *; import random
random.seed(4); s = reset(16)
M = {n: mat(n, c, r, m) for n, c, r, m in [('body', '#ffffff', .3, .1), ('glass', '#10151c', .1, .3), ('rub', '#16171a', .8, 0), ('chr', '#b9bec6', .3, .8), ('emT', '#ff2a18', .4, 0), ('emH', '#fff2d0', .4, 0), ('org', '#ff6a1a', .5, 0), ('wht', '#f4f1ea', .5, 0), ('red', '#d02a20', .5, 0), ('blu', '#1f6fc4', .5, 0), ('wood', '#b07a42', .8, 0), ('woodd', '#7c5228', .8, 0), ('skin', '#c98f66', .7, 0), ('jean', '#2c3c5c', .8, 0), ('ylw', '#ffc12e', .5, 0), ('emL', '#ff8a3a', .5, 0), ('stone', '#8f8c82', .9, 0), ('moss', '#5f6e4a', .9, 0), ('gold', '#e0a63a', .35, .7), ('tile', '#b2472e', .7, 0), ('emW', '#ffd98a', .5, 0)]}
root = {}
def grp(n):
    e = bpy.data.objects.new(n, None); s.collection.objects.link(e); root[n] = e; return e
def side(name, prof, w, m, bev, par, seg=2, taper=0):   # extrude mặt bên (y,z) theo x
    n = len(prof); V = []
    for x in (-1, 1): V += [(x * (w / 2 - taper * max(0, z - prof[0][1])), y, z) for y, z in prof]
    F = [tuple(range(n)), tuple(range(2 * n - 1, n - 1, -1))] + [(i, (i + 1) % n, (i + 1) % n + n, i + n) for i in range(n)]
    o = obj(name, V, F, m, True, par); mod(o, 'BEVEL', width=bev, segments=seg, limit_method='ANGLE', angle_limit=.4); mod(o, 'WEIGHTED_NORMAL', keep_sharp=False); return o
def wheel(par, x, y, r, w):
    a = lathe('w', [(0, -w / 2), (r * .9, -w / 2), (r, -w / 3), (r, w / 3), (r * .9, w / 2), (0, w / 2)], M['rub'], 14); a.location = (x, y, r); a.parent = par
    b = lathe('h', [(0, 0), (r * .6, 0)], M['chr'], 10); b.location = (x + math.copysign(w / 2 + .01, x), y, r); b.parent = par
def bx(par, size, loc, m, bev=.015, rot=(0, 0, 0)):
    o = box('b', size, loc, M[m], bev, rot, 1); o.parent = par; return o
# trong Blender mũi xe hướng +Y => -Z trong game
def lights(g, w, yf, yb, z, zb):
    for d in (-1, 1): bx(g, (.36, .06, .14), (d * (w / 2 - .27), yf, z), 'emH', 0); bx(g, (.34, .06, .16), (d * (w / 2 - .25), yb, zb), 'emT', 0)
def sedan():
    g = grp('sedan'); W = 1.8
    side('a', [(-2.2, .3), (-2.25, .62), (-2.15, .92), (-1.5, .98), (1.0, .93), (2.05, .74), (2.2, .5), (2.12, .28)], W, M['body'], .09, g)
    side('g', [(-1.75, .94), (-1.15, 1.4), (.15, 1.42), (1.05, .92)], W - .2, M['glass'], .06, g, taper=.32); side('r', [(-1.12, 1.385), (-1.05, 1.44), (.08, 1.455), (.16, 1.4)], W - .5, M['body'], .02, g)
    lights(g, W, 2.13, -2.19, .62, .78); bx(g, (.55, .04, .14), (0, -2.22, .55), 'wht', 0)
    for x in (-.82, .82):
        for y in (-1.35, 1.35): wheel(g, x, y, .33, .22)
def van():
    g = grp('van'); W = 1.95
    side('a', [(-2.7, .35), (-2.75, 1.1), (-2.65, 2.2), (-2.4, 2.32), (1.2, 2.32), (1.6, 2.2), (2.35, 1.2), (2.7, 1.0), (2.75, .5), (2.65, .35)], W, M['body'], .1, g)
    side('ws', [(1.33, 2.12), (1.52, 2.14), (2.27, 1.26), (2.05, 1.22)], W - .22, M['glass'], .03, g)
    for d in (-1, 1):
        for i in range(4): bx(g, (.03, .95, .62), (d * (W / 2 + .003), -2.0 + i * 1.04, 1.68), 'glass', 0)
        bx(g, (.02, 5.1, .1), (d * (W / 2 + .004), 0, .95), 'red', 0)
    bx(g, (1.5, .04, .7), (0, -2.71, 1.72), 'glass', 0); lights(g, W, 2.72, -2.74, .82, 1.0)
    for x in (-.88, .88):
        for y in (-1.75, 1.75): wheel(g, x, y, .36, .24)
def bus():
    g = grp('bus'); W = 2.5
    side('a', [(-5.3, .4), (-5.35, 2.9), (-5.15, 3.12), (5.0, 3.12), (5.3, 2.9), (5.4, 1.3), (5.35, .4)], W, M['body'], .12, g)
    for d in (-1, 1):
        for i in range(7): bx(g, (.03, 1.3, .95), (d * (W / 2 + .004), -4.45 + i * 1.42, 2.15), 'glass', 0)
        bx(g, (.02, 10.4, .3), (d * (W / 2 + .004), 0, 1.0), 'ylw', 0)
    bx(g, (2.2, .05, 1.35), (0, 5.36, 2.1), 'glass', 0, (.03, 0, 0)); bx(g, (2.0, .05, .9), (0, -5.36, 2.2), 'glass', 0); bx(g, (1.5, .06, .26), (0, 5.28, 2.92), 'emW', 0); lights(g, W, 5.39, -5.36, .85, 1.0)
    for x in (-1.12, 1.12):
        for y in (-3.3, 3.4): wheel(g, x, y, .48, .28)
def moto():
    g = grp('moto')
    for y in (-.62, .62): wheel(g, .001, y, .29, .1)
    side('b', [(-.75, .62), (-.7, .8), (-.05, .78), (.1, .42), (.4, .45), (.55, .95), (.68, .92), (.55, .35), (-.3, .3)], .26, M['body'], .04, g, 1); bx(g, (.2, .06, .1), (0, -.76, .72), 'emT', 0); bx(g, (.16, .06, .12), (0, .66, .86), 'emH', 0)
    bx(g, (.62, .04, .04), (0, .45, 1.02), 'rub', 0); side('s', [(-.72, .8), (-.7, .9), (-.05, .86), (0, .78)], .24, M['rub'], .02, g, 1)
def cone():
    g = grp('cone'); lathe('c', [(0, .75), (.05, .75), (.105, .52)], M['org'], 12, 'z').parent = g; lathe('c', [(.105, .52), (.15, .33)], M['wht'], 12, 'z').parent = g; lathe('c', [(.15, .33), (.21, .05)], M['org'], 12, 'z').parent = g; bx(g, (.52, .52, .05), (0, 0, .025), 'org', 0)
def barrel():
    g = grp('barrel')
    for a, b, m in ((0, .3, 'org'), (.3, .5, 'wht'), (.5, .72, 'org'), (.72, .9, 'wht')): lathe('c', [(.33, a), (.35, (a + b) / 2), (.33, b)], M[m], 14, 'z').parent = g
    lathe('t', [(0, .9), (.33, .9)], M['org'], 14, 'z').parent = g
def crate():
    g = grp('crate'); bx(g, (.86, .86, .86), (0, 0, .45), 'wood', 0)
    for a in (-1, 1):
        for z in (.08, .82):
            bx(g, (.94, .07, .12), (0, a * .43, z), 'woodd', 0); bx(g, (.07, .94, .12), (a * .43, 0, z), 'woodd', 0)
        for b in (-1, 1): bx(g, (.12, .12, .86), (a * .41, b * .41, .45), 'woodd', 0)
def barrier():
    g = grp('barrier')
    for z in (.55, .92):
        for i in range(6): bx(g, (.36, .05, .24), (-.9 + i * .36, 0, z), 'red' if i % 2 else 'wht', 0)
    for d in (-1, 1): bx(g, (.07, .07, 1.05), (d * .85, .06, .53), 'chr', 0); bx(g, (.08, .8, .06), (d * .85, 0, .04), 'chr', 0)
def umb():
    g = grp('umb'); lathe('p', [(.035, 0), (.035, 2.3)], M['wht'], 6, 'z').parent = g; V = [(0, 0, 2.55)]; n = 10
    for i in range(n): a = i * 2 * math.pi / n; V += [(1.35 * math.cos(a), 1.35 * math.sin(a), 2.0), (1.35 * math.cos(a + math.pi / n), 1.35 * math.sin(a + math.pi / n), 2.04)]
    m = 2 * n; o = obj('u', V, [(0, 1 + i, 1 + (i + 1) % m) for i in range(m)], [M['red'], M['wht']], False, g)
    for i, p in enumerate(o.data.polygons): p.material_index = (i // 2) % 2
def stall():      # quầy trái cây
    g = grp('stall'); bx(g, (1.5, .8, .1), (0, 0, .75), 'wood', 0); bx(g, (1.7, 1.1, .06), (0, 0, 2.0), 'red', 0)
    for i in range(5): bx(g, (.17, 1.12, .064), (-.68 + i * .34, 0, 2.0), 'wht', 0)
    for a in (-1, 1):
        for b in (-1, 1): bx(g, (.06, .06, 2), (a * .72, b * .37, 1), 'woodd', 0)
    for i in range(12): o = lathe('f', [(0, -.12), (.1, -.07), (.13, 0), (.1, .07), (0, .12)], M[('org', 'ylw', 'red')[i // 4]], 7, 'z'); o.location = (-.6 + (i % 6) * .24, -.18 + (i // 6) * .34, .92); o.parent = g
def lantern():
    g = grp('lantern'); lathe('l', [(.1, -.42), (.3, -.3), (.42, 0), (.3, .3), (.1, .42)], M['wht'], 10, 'z').parent = g; lathe('t', [(.0, .42), (.12, .42), (.12, .5), (0, .5)], M['woodd'], 8, 'z').parent = g; lathe('k', [(.05, -.42), (.03, -.85)], M['gold'], 5, 'z').parent = g
def boat():       # thuyền thúng + tàu cá
    g = grp('boat'); side('h', [(-4.6, .9), (-4.2, -.3), (3.2, -.3), (5.4, 1.9), (3.2, 1.25), (-4.4, 1.3)], 2.9, M['blu'], .2, g); side('s', [(-4.5, 1.12), (3.2, 1.05), (5.2, 1.7), (3.2, 1.3), (-4.5, 1.36)], 3.0, M['red'], .04, g); bx(g, (2.1, 2.6, 1.9), (0, -2.4, 2.1), 'wht', .08); bx(g, (2.14, 2.0, .5), (0, -2.4, 2.45), 'glass', 0); bx(g, (2.5, 3.1, .12), (0, -2.4, 3.1), 'org', .03); lathe('m', [(.06, 1), (.05, 6)], M['wht'], 6, 'z').parent = g; bx(g, (.02, 1.3, .8), (0, -.75, 5.4), 'red', 0)
def pagoda():
    g = grp('pagoda')
    for i in range(6):
        r = 3.4 - i * .42; z = i * 3; lathe('w', [(r * .74, z), (r * .74, z + 2.1)], M['ylw' if i % 2 else 'wht'], 8, 'z').parent = g; lathe('r', [(r * .7, z + 2.95), (r * .85, z + 2.4), (r * 1.18, z + 2.05), (r * .7, z + 2.05)], M['tile'], 8, 'z').parent = g
    lathe('t', [(.7, 18), (.25, 18.8), (.3, 19.4), (0, 21.5)], M['gold'], 8, 'z').parent = g
def hand():       # bàn tay đá nâng Cầu Vàng: lòng bàn tay ở z=0, cẳng tay cắm xuống
    g = grp('hand'); mb = bpy.data.metaballs.new('m'); mb.resolution = .55; mb.threshold = .35; o = bpy.data.objects.new('mb', mb); s.collection.objects.link(o)
    def cap(a, b, r0, r1, k=None):
        a, b = Vector(a), Vector(b); k = k or max(2, int((b - a).length / (min(r0, r1) * .45)))
        for i in range(k + 1): e = mb.elements.new(); e.co = a.lerp(b, i / k); e.radius = (r0 + (r1 - r0) * i / k) * 1.5
    cap((-3, 0, -52), (-1, 0, -16), 5.2, 3.6); cap((-1, 0, -16), (0, 0, -8), 3.6, 4.4)
    for y in (-3.3, -1.1, 1.1, 3.2): cap((-1, y * .7, -9), (1.2, y * 1.1, -2.2), 2.2, 1.9)
    for y, L, dz in ((-3.9, 6.6, .3), (-1.4, 8, .9), (1.2, 7.7, .8), (3.7, 6.2, .1)):
        a = Vector((1.6, y * 1.12, -1.5)); b = a + Vector((L * .42, y * .05, 1.3 + dz)); c = b + Vector((L * .36, 0, .1)); d = c + Vector((L * .26, 0, -.9)); cap(a, b, 1.55, 1.35); cap(b, c, 1.35, 1.2); cap(c, d, 1.2, .95)
    cap((-1, -3.6, -8), (1.2, -7.2, -4), 2.0, 1.6); cap((1.2, -7.2, -4), (4.6, -8.4, -.4), 1.55, 1.1)
    bpy.context.view_layer.update(); dg = C.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); bpy.data.objects.remove(o); h = bpy.data.objects.new('hand_m', me); s.collection.objects.link(h); h.parent = g; me.materials.clear(); me.materials.append(M['stone']); me.materials.append(M['moss'])
    t = bpy.data.textures.new('n', 'CLOUDS'); t.noise_scale = 1.6; mod(h, 'DISPLACE', texture=t, strength=.45, mid_level=.5); n = len(me.polygons); mod(h, 'DECIMATE', ratio=min(1, 2600 / (2 * n))); bake_mods(h)
    for p in h.data.polygons: p.use_smooth = True; p.material_index = int(p.normal.z > .55 and random.random() < .7 or p.center.z < -30 and random.random() < .4)
    print('hand', n, len(h.data.polygons))
for f in (sedan, van, bus, moto, cone, barrel, crate, barrier, umb, stall, lantern, boat, pagoda, hand): f()
for o in list(bpy.data.objects):
    if o.type == 'MESH' and o.modifiers: bake_mods(o)
for n, g in root.items(): print(n, sum(len(p.vertices) - 2 for o in g.children for p in o.data.polygons), end='  ')
bpy.ops.export_scene.gltf(filepath=sys.argv[1], export_format='GLB', export_yup=True, export_texcoords=False, export_animations=False)
if len(sys.argv) > 2:
    X = 0; W = {'sedan': 3, 'van': 3, 'bus': 4, 'moto': 1.6, 'cone': 1, 'barrel': 1.2, 'crate': 1.4, 'barrier': 2.6, 'umb': 3, 'stall': 2.4, 'lantern': 1.2, 'boat': 4.5, 'pagoda': 8}
    for n, w in W.items(): root[n].location = (X + w / 2, 0, 1 if n == 'lantern' else 0); root[n].rotation_euler = (0, 0, 2.6); X += w
    root['hand'].location = (X + 8, 3, 14)
    w = s.world; w.use_nodes = True; w.node_tree.nodes.clear(); b = w.node_tree.nodes.new('ShaderNodeBackground'); b.inputs[0].default_value = (.6, .68, .8, 1); q = w.node_tree.nodes.new('ShaderNodeOutputWorld'); w.node_tree.links.new(b.outputs[0], q.inputs[0]); L = bpy.data.lights.new('s', 'SUN'); L.energy = 3; l = bpy.data.objects.new('s', L); l.rotation_euler = (.8, .2, .5); s.collection.objects.link(l)
    c = bpy.data.cameras.new('c'); c.type = 'ORTHO'; c.ortho_scale = X + 20; co = bpy.data.objects.new('c', c); co.location = (X / 2 + 8, -40, 14); co.rotation_euler = (1.35, 0, 0); s.collection.objects.link(co); s.camera = co; s.render.resolution_x = 1800; s.render.resolution_y = 800; s.render.filepath = sys.argv[2]; bpy.ops.render.render(write_still=True)
