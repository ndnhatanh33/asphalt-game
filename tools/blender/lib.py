import bpy,bmesh,math,numpy as np
from mathutils import Vector
from scipy.interpolate import PchipInterpolator as P
C=bpy.context
def reset(samples=32,eng='CYCLES'):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s=bpy.context.scene;s.render.engine=eng;s.cycles.samples=samples;s.cycles.device='CPU';s.cycles.use_denoising=True;s.render.threads_mode='FIXED';s.render.threads=4
    s.world=bpy.data.worlds.new('w');return s
def srgb(h):
    c=[int(h[i:i+2],16)/255 for i in(1,3,5)];return [x/12.92 if x<=.04045 else((x+.055)/1.055)**2.4 for x in c]+[1]
def mat(name,col,rough=.5,metal=0,emit=None,es=1,coat=0):
    m=bpy.data.materials.new(name);m.use_nodes=True;b=next(n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
    b.inputs['Base Color'].default_value=srgb(col);b.inputs['Roughness'].default_value=rough;b.inputs['Metallic'].default_value=metal
    if emit:b.inputs['Emission Color'].default_value=srgb(emit);b.inputs['Emission Strength'].default_value=es
    if coat:b.inputs['Coat Weight'].default_value=coat;b.inputs['Coat Roughness'].default_value=.03
    return m
def obj(name,V,F,m,smooth=True,parent=None):
    me=bpy.data.meshes.new(name);me.from_pydata([tuple(map(float,v)) for v in V],[],F);me.validate()
    bm=bmesh.new();bm.from_mesh(me);bmesh.ops.recalc_face_normals(bm,faces=bm.faces);bm.to_mesh(me);bm.free()
    for x in(m if isinstance(m,(list,tuple)) else [m]):me.materials.append(x)
    me.polygons.foreach_set('use_smooth',[smooth]*len(me.polygons))
    o=bpy.data.objects.new(name,me);bpy.context.scene.collection.objects.link(o)
    if parent:o.parent=parent
    return o
def mod(o,t,**k):
    m=o.modifiers.new(t,t)
    for a,b in k.items():setattr(m,a,b)
    return m
def bake_mods(o):
    dg=bpy.context.evaluated_depsgraph_get();me=bpy.data.meshes.new_from_object(o.evaluated_get(dg));o.modifiers.clear();o.data=me
def box(name,size,loc,m,bev=.02,rot=(0,0,0),seg=2):
    x,y,z=[s/2 for s in size];V=[(a*x,b*y,c*z) for a in(-1,1) for b in(-1,1) for c in(-1,1)]
    F=[(0,1,3,2),(4,6,7,5),(0,4,5,1),(2,3,7,6),(0,2,6,4),(1,5,7,3)];o=obj(name,V,F,m);o.location=loc;o.rotation_euler=rot
    if bev:mod(o,'BEVEL',width=bev,segments=seg,limit_method='NONE')
    mod(o,'WEIGHTED_NORMAL',keep_sharp=False);return o
def tube(name,pts,r,m,n=12,cap=True,closed=False):
    pts=[Vector(p) for p in pts];V=[];F=[];N=len(pts);up=Vector((0,0,1))
    for i,p in enumerate(pts):
        a=pts[(i-1)%N] if closed or i>0 else pts[i];b=pts[(i+1)%N] if closed or i<N-1 else pts[i]
        t=(b-a).normalized();u=up if abs(t.z)<.95 else Vector((1,0,0));s=t.cross(u).normalized();q=s.cross(t);R=r[i] if hasattr(r,'__len__') else r
        V+=[p+s*(R*math.cos(k*2*math.pi/n))+q*(R*math.sin(k*2*math.pi/n)) for k in range(n)]
    for i in range(N if closed else N-1):
        j=(i+1)%N;F+=[(i*n+k,i*n+(k+1)%n,j*n+(k+1)%n,j*n+k) for k in range(n)]
    if cap and not closed:F+=[tuple(range(n)),tuple((N-1)*n+k for k in range(n))]
    return obj(name,V,F,m)
def lathe(name,prof,m,n=40,axis='x'):
    V=[];F=[];L=len(prof)
    for k in range(n):
        a=k*2*math.pi/n
        for r,h in prof:V.append((h,r*math.cos(a),r*math.sin(a)) if axis=='x' else(r*math.cos(a),r*math.sin(a),h))
    for k in range(n):
        for i in range(L-1):F.append((k*L+i,k*L+i+1,((k+1)%n)*L+i+1,((k+1)%n)*L+i))
    return obj(name,V,F,m)
def world_sky(s,strength=.12,elev=13,az=38):
    nt=s.world.node_tree;s.world.use_nodes=True;nt=s.world.node_tree;nt.nodes.clear();N=nt.nodes.new;L=nt.links.new
    sk=N('ShaderNodeTexSky');print([e.identifier for e in sk.bl_rna.properties['sky_type'].enum_items]);sk.sun_elevation=math.radians(elev);sk.sun_rotation=math.radians(az);sk.sun_disc=False
    for a,v in(('aerosol_density',1.6),('dust_density',1.6),('ozone_density',2.5)):
        if hasattr(sk,a):setattr(sk,a,v)
    bg=N('ShaderNodeBackground');bg.inputs[1].default_value=strength;o=N('ShaderNodeOutputWorld');L(sk.outputs[0],bg.inputs[0]);L(bg.outputs[0],o.inputs[0]);return nt,sk,bg
def sunlamp(e=4,elev=13,az=38,col=(1,.62,.34)):
    l=bpy.data.lights.new('sun','SUN');l.energy=e;l.color=col;l.angle=.02;o=bpy.data.objects.new('sun',l);bpy.context.scene.collection.objects.link(o)
    a,b=math.radians(az),math.radians(elev);d=Vector((math.sin(a)*math.cos(b),math.cos(a)*math.cos(b),math.sin(b)));o.rotation_euler=d.to_track_quat('Z','Y').to_euler();return o
def render(s,path,w,h,fmt='PNG'):
    s.render.resolution_x=w;s.render.resolution_y=h;s.render.resolution_percentage=100;s.render.filepath=path;s.render.image_settings.file_format=fmt
    if fmt=='JPEG':s.render.image_settings.quality=90
    bpy.ops.render.render(write_still=True)
def cam(s,loc,tgt,lens=35):
    c=bpy.data.cameras.new('c');c.lens=lens;c.clip_end=5000;o=bpy.data.objects.new('c',c);s.collection.objects.link(o);o.location=loc;o.rotation_euler=(Vector(tgt)-Vector(loc)).to_track_quat('-Z','Y').to_euler();s.camera=o;return o
