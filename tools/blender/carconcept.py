"""Rút gọn 'Car Concept' (Eric Chadwick, Darmstadt Graphics Group GmbH, CC BY 4.0) thành xe trong game: bỏ nội thất khuất, logo, texture; giảm lưới; gộp theo vật liệu."""
import bpy, sys, math
from mathutils import Matrix, Vector
src, out, png = sys.argv[-3:]
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=src); D = bpy.data
MAP = {'Paint 1 Carmine': 'paint', 'Paint 2 Carmine': 'trim', 'Glass': 'glass', 'Disc': 'rim', 'Brake': 'caliper', 'Material_2': 'dark', 'Mechanical': 'dark', 'Panel Sides': 'dark', 'Interior 1': 'dark', 'Interior 2': 'dark', 'Interior 3 Carmine': 'seat'}
def mat(n, c, r, m, e=None):
    M = D.materials.new(n); M.use_nodes = True; b = M.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*c, 1); b.inputs['Roughness'].default_value = r; b.inputs['Metallic'].default_value = m
    if e: b.inputs['Emission Color'].default_value = (*e, 1); b.inputs['Emission Strength'].default_value = 1
    return M
print({m.name: sum(len(p.vertices) - 2 for o in D.objects if o.type == 'MESH' for p in o.data.polygons if o.data.materials[p.material_index] == m) for m in D.materials})
old = {m.name for m in D.materials}
NEW = {'paint': mat('paint', (.5, .01, .02), .3, .4), 'trim': mat('trim', (.012, .013, .016), .28, .5), 'glass': mat('glass', (.01, .012, .016), .03, .6), 'rim': mat('rim', (.35, .36, .39), .2, 1), 'tyre': mat('tyre', (.012, .012, .013), .8, 0), 'caliper': mat('caliper', (.7, .3, .02), .4, .2), 'dark': mat('dark', (.015, .016, .018), .6, .2), 'seat': mat('seat', (.25, .01, .015), .7, 0), 'tail': mat('tail', (.3, 0, 0), .3, 0, (1, .04, .015)), 'head': mat('head', (.8, .85, 1), .2, 0, (.85, .92, 1))}
wheels = {}; body = []; WM = {o.name: o.matrix_world.copy() for o in D.objects if o.name.startswith('Wheel')}
for o in list(D.objects):
    if o.type != 'MESH': continue
    par = o.parent
    while par and not par.name.startswith('Wheel'): par = par.parent
    n = o.name; tris = sum(len(p.vertices) - 2 for p in o.data.polygons); mw = o.matrix_world.copy(); o.data = o.data.copy(); o.data.transform(mw)
    if par: W = WM[par.name]; o.data.transform(Matrix.Translation(W.translation) @ W.to_quaternion().inverted().to_matrix().to_4x4() @ Matrix.Translation(-W.translation)) 
    c = sum((Vector(v) for v in o.bound_box), Vector()) / 8
    keep = not any(k in n for k in ('Wiper', 'Steering', 'Cage', 'Logo', 'logo', 'HoodInterior', 'SeatsFrame', 'BrakePad', 'Pedal', 'InteriorPillar', 'InteriorRear')) 
    ms = [m.name for m in o.data.materials]
    if keep and tris < 60 and not any(k in ' '.join(ms) for k in ('Light', 'light', 'Lamp')) and 'Wheel' not in n and not n.startswith('Body'): keep = False
    if not keep: D.objects.remove(o); continue
    for i, m in enumerate(ms):
        l = m.lower(); t = MAP.get(m) or ('tyre' if m == 'Rim2' and par else 'rim' if m == 'Rim1' and par else 'tail' if 'red' in l or 'tail' in l or 'brake' in l else 'head' if 'headlight' in l else 'dark')
        if t == 'dark' and m not in MAP: print('?', n, m, tris, [round(v, 2) for v in c])
        o.data.materials[i] = NEW[t]
    o.parent = None; o.matrix_world = Matrix(); (wheels.setdefault(par.name, []) if par else body).append(o)
def join(obs, name):
    for q in D.objects: q.select_set(False)
    for q in obs: q.select_set(True)
    bpy.context.view_layer.objects.active = obs[0]; bpy.ops.object.join(); o = obs[0]; o.name = name; return o
def reduce(o, target):
    bpy.context.view_layer.objects.active = o; w = o.modifiers.new('w', 'WELD'); w.merge_threshold = .0004; bpy.ops.object.modifier_apply(modifier='w'); n = sum(len(p.vertices) - 2 for p in o.data.polygons)
    if n > target: d = o.modifiers.new('d', 'DECIMATE'); d.ratio = target / n; d.use_collapse_triangulate = True; bpy.ops.object.modifier_apply(modifier='d')
    if o.data.has_custom_normals: bpy.ops.mesh.customdata_custom_splitnormals_clear()
    for p in o.data.polygons: p.use_smooth = True
    o.data.set_sharp_from_angle(angle=math.radians(38)); return sum(len(p.vertices) - 2 for p in o.data.polygons)
tot = 0
groups = {}
for o in body: groups.setdefault(o.data.materials[0].name if o.data.materials else 'dark', []).append(o)
B = {'paint': 11000, 'trim': 4500, 'glass': 1400, 'dark': 2000, 'seat': 700, 'tail': 900, 'head': 900}
for k, l in groups.items(): o = join(l, 'b_' + k); r = reduce(o, B.get(k, 1500)); tot += r; print(k, r)
# --- đuôi xe: camera luôn nhìn phía này nên làm kỹ hơn bản gốc
pa = D.objects['b_paint']; bpy.context.view_layer.update()
def back(x, z):
    ok, p, n, _ = pa.ray_cast(Vector((x, 3, z)), Vector((0, -1, 0))); return p if ok and p.y > 1 else None
def mesh(name, V, F, k):
    me = D.meshes.new(name); me.from_pydata(V, [], F); me.materials.append(NEW[k]); o = D.objects.new('b_' + name, me); bpy.context.scene.collection.objects.link(o); return o
def strip(name, z0, z1, xm, k, out, n=40, bow=0):
    V = []; F = []
    for i in range(n + 1):
        x = -xm + 2 * xm * i / n; q = bow * (x / xm) ** 2; P = [back(x, z0 + q), back(x, z1 + q)]
        if None in P: continue
        for p in P: V.append((p.x, p.y + out, p.z))
    m = len(V) // 2; V += [(x, y - out - .03, z) for x, y, z in V]; h = 2 * m
    for i in range(m - 1): a = 2 * i; F += [(a, a + 1, a + 3, a + 2), (a + 1, a + 1 + h, a + 3 + h, a + 3), (a, a + 2, a + 2 + h, a + h)]
    return mesh(name, V, F, k)
strip('panel', .56, .80, .93, 'trim', .012); strip('bar', .735, .765, .90, 'tail', .026); strip('bar2', .60, .612, .5, 'tail', .024)
def box(name, c, s, k, tilt=0, taper=0):
    x, y, z = [q / 2 for q in s]; V = [Vector((a * x, b * y, d * z * (1 - taper * (b > 0)))) for a in (-1, 1) for b in (-1, 1) for d in (-1, 1)]; R = Matrix.Rotation(tilt, 3, 'X'); return mesh(name, [R @ v + Vector(c) for v in V], [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)], k)
box('wing', (0, 1.84, 1.235), (1.94, .36, .035), 'trim', math.radians(8), .7); box('lip', (0, 2.0, 1.27), (1.9, .02, .05), 'paint', math.radians(8))
for sd in (-1, 1):
    box('end%d' % sd, (sd * .97, 1.84, 1.22), (.025, .42, .17), 'trim', math.radians(4)); box('post%d' % sd, (sd * .52, 1.72, 1.1), (.035, .17, .28), 'trim', math.radians(-14))
    for q in (0, 1): box('fin%d%d' % (sd, q), (sd * (.2 + q * .24), 1.86, .2), (.02, .34, .17), 'trim', math.radians(10))
yb = max(v.co.y for v in pa.data.vertices)
for sd in (-1, 1):
    V = []; F = []; N = 20
    for r_, y_ in ((.085, yb - .15), (.085, yb + .035), (.066, yb + .035), (.06, yb - .12)):
        for i in range(N): a = i * 2 * math.pi / N; V.append((sd * .2 + r_ * math.cos(a), y_, .43 + r_ * math.sin(a)))
    for k in range(3):
        for i in range(N): F.append((k * N + i, k * N + (i + 1) % N, (k + 1) * N + (i + 1) % N, (k + 1) * N + i))
    mesh('exh%d' % sd, V, F, 'rim'); mesh('hole%d' % sd, [(sd * .2 + .064 * math.cos(i * 2 * math.pi / N), yb - .02, .43 + .064 * math.sin(i * 2 * math.pi / N)) for i in range(N)], [tuple(range(N))], 'tyre')
print('duoi', yb)
for k in ('trim', 'tail', 'paint', 'rim', 'tyre', 'head', 'dark', 'glass', 'seat'):
    l = [o for o in D.objects if o.type == 'MESH' and o.name.startswith('b_') and o.data.materials and o.data.materials[0].name == k]
    if len(l) > 1: join(l, 'b_' + k)
turn = Matrix.Rotation(math.pi, 4, 'Z')        # mũi xe về -Z của game
for n, l in wheels.items():
    o = join(l, 'wheel' + ('F' if 'Front' in n else 'R') + ('L' if n.endswith('L') else 'R')); r = reduce(o, 1700); tot += r
    V = [v.co for v in o.data.vertices]; c = Vector([(max(v[i] for v in V) + min(v[i] for v in V)) / 2 for i in range(3)]); rad = (max(v.z for v in V) - min(v.z for v in V)) / 2; print(o.name, r, [round(q, 2) for q in c], 'r', round(rad, 3)); o.data.transform(Matrix.Translation(-c)); o.location = turn @ c; o.data.transform(turn)
for o in D.objects:
    if o.name.startswith('b_'): o.data.transform(turn)
for o in list(D.objects):
    if o.type != 'MESH': D.objects.remove(o)
for o in D.objects:
    for a in list(o.data.uv_layers): o.data.uv_layers.remove(a)
    for a in list(o.data.color_attributes): o.data.color_attributes.remove(a)
print('tong', tot)
bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_yup=True, export_animations=False, export_texcoords=False, export_tangents=False)
if png != '-':
    s = bpy.context.scene; s.render.engine = 'CYCLES'; s.cycles.samples = 24; s.render.resolution_x = 900; s.render.resolution_y = 480; s.view_settings.view_transform = 'Standard'
    w = D.worlds.new('w'); s.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.55, .62, .75, 1)
    L = D.lights.new('s', 'SUN'); L.energy = 3; lo = D.objects.new('s', L); lo.rotation_euler = (.7, .3, 1); s.collection.objects.link(lo)
    for i, p in enumerate([(3.4, -5.2, 2), (3.6, 4.8, 1.7)]):
        c = D.cameras.new('c'); c.lens = 45; co = D.objects.new('c', c); co.location = p; co.rotation_euler = (Vector((0, 0, .5)) - Vector(p)).to_track_quat('-Z', 'Y').to_euler(); s.collection.objects.link(co); s.camera = co; s.render.filepath = png + str(i) + '.png'; bpy.ops.render.render(write_still=True)
