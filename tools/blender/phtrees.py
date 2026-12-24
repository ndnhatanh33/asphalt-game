# Render cây Poly Haven (CC0) thành ảnh trong suốt để dựng billboard. Dùng: python phtrees.py <file.blend> <ra.png> [xoay độ] [cỡ px]
import bpy, sys, math
from mathutils import Vector
src, out = sys.argv[1:3]; rot = float(sys.argv[3]) if len(sys.argv) > 3 else 0; px = int(sys.argv[4]) if len(sys.argv) > 4 else 640
bpy.ops.wm.open_mainfile(filepath=src); s = bpy.context.scene
for o in [o for o in s.objects if o.type in ('LIGHT', 'CAMERA')]: bpy.data.objects.remove(o)
ms = [o for o in s.objects if o.type == 'MESH']; roots = {}
for o in ms:
    r = o
    while r.parent: r = r.parent
    roots.setdefault(r.name, []).append(o)
dg = bpy.context.evaluated_depsgraph_get()
def box(os):
    P = [o.matrix_world @ Vector(c) for o in os for c in o.evaluated_get(dg).bound_box]; return Vector(map(min, *P)), Vector(map(max, *P))
best = max(roots.values(), key=lambda os: box(os)[1].z - box(os)[0].z); print(src, len(roots), [o.name for o in best][:6])
for o in ms: o.hide_render = o not in best
a, b = box(best); c = (a + b) / 2; h = b.z - a.z; w = 2 * max((Vector((x, y)) - Vector((c.x, c.y))).length for x in (a.x, b.x) for y in (a.y, b.y)) * .8; k = max(h, w) * 1.02
A = math.radians(rot); d = Vector((math.sin(A), -math.cos(A), 0)); cd = bpy.data.cameras.new('c'); cd.type = 'ORTHO'; cd.ortho_scale = k; cam = bpy.data.objects.new('c', cd); s.collection.objects.link(cam)
cam.location = Vector((c.x, c.y, a.z + k / 2)) + d * 60; cam.rotation_euler = (math.pi / 2, 0, A); cd.clip_end = 500; s.camera = cam
L = bpy.data.lights.new('s', 'SUN'); L.energy = 3.4; L.angle = .15; l = bpy.data.objects.new('s', L); s.collection.objects.link(l); l.rotation_euler = (math.radians(42), 0, A + math.radians(38))
W = bpy.data.worlds.new('w'); W.use_nodes = True; W.node_tree.nodes['Background'].inputs[0].default_value = (.86, .93, 1, 1); W.node_tree.nodes['Background'].inputs[1].default_value = 1.0; s.world = W
s.render.engine = 'CYCLES'; s.cycles.samples = 40; s.cycles.use_denoising = False; s.cycles.transparent_max_bounces = 24; s.cycles.max_bounces = 5; s.render.film_transparent = True; s.render.resolution_x = s.render.resolution_y = px; s.render.resolution_percentage = 100; s.view_settings.view_transform = 'Standard'; s.view_settings.look = 'None'
s.render.image_settings.file_format = 'PNG'; s.render.image_settings.color_mode = 'RGBA'; s.render.filepath = out; s.use_nodes = False; bpy.ops.render.render(write_still=True); print('XONG', out, 'cao', round(h, 1), 'rộng', round(w, 1))
