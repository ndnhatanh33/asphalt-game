from lib import *
s=reset(48)
gold=mat('gold','#f0a21c',.32,.75);goldd=mat('gold2','#c9700f',.4,.6);steel=mat('steel','#dfe4e8',.35,.6);conc=mat('conc','#a8a39a',.8);white=mat('white','#e9e9e4',.5);lampm=mat('lamp','#fff1d0',.4,emit='#ffd9a0',es=6);dark=mat('dark','#2a2c30',.6);redm=mat('red','#c81e1e',.5)
L=40;K=80
def Z(t):return 6.4+4.9*math.sin(t*2*math.pi)
off=[(0,.1),(.95,.55),(-.95,.55),(.62,-.75),(-.62,-.75)]
def frame(t):
    y=t*L;d=4.9*2*math.pi/L*math.cos(t*2*math.pi);n=Vector((0,-d,1)).normalized();return Vector((-12.8,y,Z(t))),n
for i,(a,b) in enumerate(off):
    pts=[]
    for k in range(K+1):
        p,n=frame(k/K);pts.append(p+Vector((a,0,0))+n*b)
    tube('rib',pts,.42 if i==0 else .3,gold,12,False)
for k in range(0,20):      # vành ngang và vảy lưng
    p,n=frame((k+.5)/20);t=Vector((0,n.z,-n.y))
    ring=[p+Vector((a*1.12,0,0))+n*(b*1.12) for a,b in(off[1],off[2],off[4],off[3])];tube('dia',ring,.13,goldd,8,closed=True)
    V=[];h=1.25
    q=p+n*.72
    V=[q+t*.75,q-t*.55,q-t*.95+n*h];w=Vector((.09,0,0));obj('fin',[v+w for v in V]+[v-w for v in V],[(0,1,2),(5,4,3),(0,3,4,1),(1,4,5,2),(2,5,3,0)],goldd,False)
    z=p.z-.8
    if z>1.4:tube('hang',[(p.x,p.y,.2),(p.x,p.y,z)],.045,steel,6,False)
def flat(n,x0,x1,z,m,y0=0,y1=L):return obj(n,[(x0,y0,z),(x1,y0,z),(x1,y1,z),(x0,y1,z)],[(0,1,2,3)],m,False)
def prism(n,prof,m):   # thanh chạy dọc cầu
    V=[(x,y,z) for y in(0,L) for x,z in prof];q=len(prof);return obj(n,V,[(i,(i+1)%q,q+(i+1)%q,q+i) for i in range(q)],m,False)
for sx in(-1,1):
    prism('barrier',[(sx*7.55,0),(sx*7.62,.16),(sx*7.85,.5),(sx*7.9,.82),(sx*8.12,.82),(sx*8.25,0)],conc)
    prism('stripe',[(sx*7.835,.52),(sx*7.875,.76),(sx*7.88,.76),(sx*7.84,.52)],white)
    for z in(1.08,1.34):tube('r',[(sx*8.02,y,z) for y in(0,L)],.05,steel,8,False)
    for y in range(2,40,4):box('p',(.09,.13,.62),(sx*8.02,y,1.1),steel,0)
flat('walk',8.25,10.6,.12,conc);prism('edge',[(10.6,.12),(10.6,-1.4),(10.2,-1.4)],conc)
for z in(.5,.85,1.2):tube('r2',[(10.5,y,z) for y in(0,L)],.035,steel,6,False)
for y in range(1,40,2):box('p2',(.05,.05,1.1),(10.5,y,.65),steel,0)
flat('med',-17,-8.25,.05,conc);flat('road2',-27,-17,.0,dark);prism('b2',[(-27,0),(-27,.9),(-27.4,.9),(-27.4,-1.4)],conc)
for y in(10,30):
    p=[(8.95,y,0),(8.95,y,5),(8.85,y,7.2),(8.3,y,8.5),(7.2,y,9.1),(5.6,y,9.25)];from scipy.interpolate import make_interp_spline
    q=make_interp_spline(range(6),np.array(p),k=2)(np.linspace(0,5,18));tube('post',q,np.linspace(.13,.055,18),steel,10);box('lh',(1.3,.3,.09),(5.3,y,9.23),steel,.03);box('ll',(1.0,.2,.03),(5.3,y,9.17),lampm,0)
    # cờ phướn dọc lề
    o=obj('flag',[(8.95+.1,y,3.1),(8.95+.95,y+.06,3.25),(8.95+.95,y+.06,5.9),(8.95+.1,y,6.0)],[(0,1,2,3)],redm)
geo=[o for o in s.objects if o.type=='MESH']
for o in geo:
    if o.modifiers:bake_mods(o)
bpy.ops.object.select_all(action='DESELECT')
for o in geo:o.select_set(True)
bpy.context.view_layer.objects.active=geo[0];bpy.ops.object.join();B=bpy.context.object;bpy.ops.object.transform_apply(location=True,rotation=True,scale=True);B.name='bridge';B.data.uv_layers and None
print('tris',sum(len(p.vertices)-2 for p in B.data.polygons))
# AO theo đỉnh
world_sky(s,.1)
a=B.data.color_attributes.new('ao','BYTE_COLOR','CORNER');B.data.color_attributes.active_color=a;s.cycles.samples=24
s.render.bake.target='VERTEX_COLORS'
for d in(-L,L):
    q=bpy.data.objects.new('n',B.data.copy());q.location.y=d;s.collection.objects.link(q)
gr=flat('gr',-8,8.3,-.01,conc,-L,2*L);bpy.ops.object.select_all(action='DESELECT');B.select_set(True);bpy.context.view_layer.objects.active=B
bpy.ops.object.bake(type='AO');bpy.data.objects.remove(gr)
bpy.ops.object.select_all(action='DESELECT');B.select_set(True)
bpy.ops.export_scene.gltf(filepath='bridge.glb',export_format='GLB',use_selection=True,export_vertex_color='ACTIVE',export_texcoords=False)
bpy.ops.wm.save_as_mainfile(filepath='bridge.blend')
# ----- texture mặt đường: chụp thẳng từ trên xuống, có bóng nắng thật -----
asp=bpy.data.materials.new('asp');asp.use_nodes=True;nt=asp.node_tree;N=nt.nodes.new;K_=nt.links.new;b=next(n for n in nt.nodes if n.type=='BSDF_PRINCIPLED');b.inputs['Roughness'].default_value=.9
g=N('ShaderNodeNewGeometry');sep=N('ShaderNodeSeparateXYZ');K_(g.outputs['Position'],sep.inputs[0])
def noise(sc,det,lo,hi,a,c,stretch=None):
    n=N('ShaderNodeTexNoise');n.inputs['Scale'].default_value=sc;n.inputs['Detail'].default_value=det
    if stretch:
        m=N('ShaderNodeMapping');m.inputs['Scale'].default_value=stretch;K_(g.outputs['Position'],m.inputs[0]);K_(m.outputs[0],n.inputs['Vector'])
    else:K_(g.outputs['Position'],n.inputs['Vector'])
    r=N('ShaderNodeMapRange');r.inputs[1].default_value=lo;r.inputs[2].default_value=hi;r.inputs[3].default_value=a;r.inputs[4].default_value=c;K_(n.outputs[0],r.inputs[0]);return r.outputs[0]
def mul(a,c):
    m=N('ShaderNodeMath');m.operation='MULTIPLY';K_(a,m.inputs[0]);K_(c,m.inputs[1]);return m.outputs[0]
v=mul(noise(45,3,.3,.7,.7,1.3),noise(.5,4,.3,.7,.78,1.2));v=mul(v,noise(1,5,.45,.7,1.05,.62,(2.2,.05,1)))
cc=N('ShaderNodeCombineColor');
for i,k in enumerate((.105,.103,.108)):
    m=N('ShaderNodeMath');m.operation='MULTIPLY';m.inputs[1].default_value=k;K_(v,m.inputs[0]);K_(m.outputs[0],cc.inputs[i])
K_(cc.outputs[0],b.inputs['Base Color'])
flat('road',-8,8.3,0,asp,-L,2*L);yel=mat('yel','#e8a512',.6);wl=mat('wl','#e4e4de',.6)
for x in(-6.95,6.95):flat('l',x-.09,x+.09,.003,yel if x<0 else wl,-L,2*L)
for x in(-2.35,2.35):
    for y in range(-40,80,8):flat('d',x-.08,x+.08,.003,wl,y+1,y+4.6)
for o in s.objects:
    if o.type=='MESH' and(o.name.startswith('n') or o is B):o.visible_camera=False
sunlamp(5.5,16,38);bpy.data.objects.remove(next(o for o in s.objects if o.type=='CAMERA')) if s.camera else None
c=cam(s,(0,22,60),(0,22,0));c.rotation_euler=(0,0,0);c.data.type='ORTHO';c.data.ortho_scale=44;s.view_settings.view_transform='Standard';s.view_settings.exposure=.4
s.cycles.samples=20;render(s,'road_raw.png',990,2904*1);
