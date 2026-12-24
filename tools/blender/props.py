from lib import *
import sys
s=reset(24);rng=np.random.default_rng(7)
def join(os,name):
    for o in os:
        if o.modifiers:bake_mods(o)
    bpy.ops.object.select_all(action='DESELECT')
    for o in os:o.select_set(True)
    bpy.context.view_layer.objects.active=os[0]
    if len(os)>1:bpy.ops.object.join()
    o=bpy.context.object;bpy.ops.object.transform_apply(location=True,rotation=True,scale=True);o.name=name;return o
out=[]
# ---- cây dừa ----
bark=mat('bark','#7d6750',.9);fr=mat('frond','#3f7d2c',.6);fr2=mat('frond2','#5c9436',.6);nut=mat('nut','#6b5a24',.7)
a=set(s.objects);tr=[(0.9*(u**1.8),0,8.4*u) for u in np.linspace(0,1,9)];tube('t',tr,np.linspace(.24,.13,9),bark,7);top=Vector(tr[-1])
for i in range(15):
    A=i*2.399;up=.75-.09*i;V=[];F=[];n=7
    for k in range(n+1):
        u=k/n;r=3.9*u;z=up*r*.9-.27*r*r*(.75+.03*i);w=.62*math.sin(math.pi*min(1,u*.86+.14))**.7;ca,sa=math.cos(A),math.sin(A);c=top+Vector((ca*r,sa*r,z));sd=Vector((-sa,ca,0))
        V+=[c+sd*w+Vector((0,0,-w*.55)),c,c-sd*w+Vector((0,0,-w*.55))]
    for k in range(n):F+=[(k*3,k*3+1,k*3+4,k*3+3),(k*3+1,k*3+2,k*3+5,k*3+4)]
    obj('f',V,F,fr if i%2 else fr2)
for i in range(4):
    o=lathe('n',[(0,-.17),(.14,-.05),(.14,.07),(0,.17)],nut,6,'z');o.location=top+Vector((.22*math.cos(i*1.6),.22*math.sin(i*1.6),-.18))
out.append(join([o for o in s.objects if o not in a],'palm'))
# ---- tượng Phật Bà trên Sơn Trà (nhìn từ xa) ----
wht=mat('statue','#f2efe8',.6);a=set(s.objects)
def rob(prof,n=36,f=.05):
    V=[];F=[];L_=len(prof)
    for k in range(n):
        A=k*2*math.pi/n
        for r,z in prof:R=r*(1+f*math.sin(A*9)*(1 if z<34 else .3));V.append((R*math.cos(A),R*.72*math.sin(A),z))
    for k in range(n):
        for i in range(L_-1):F.append((k*L_+i,k*L_+i+1,((k+1)%n)*L_+i+1,((k+1)%n)*L_+i))
    return obj('r',V,F,wht)
rob([(9,0),(9,3),(7.5,4),(8.6,6),(6.4,7)],f=.08);rob([(5.6,6),(5,14),(4.6,24),(5.0,33),(5.3,40),(4.2,44.5),(1.7,46.5),(0,47)]);rob([(0,45.5),(1.9,46.2),(2.35,48.5),(2.1,51),(1.5,53),(.9,55.5),(0,56.5)],f=.01)
for x in(-1,1):tube('arm',[(x*4.6,0,41),(x*5.6,-1.6,34),(x*2.6,-4.3,33+x*2)],[1.5,1.4,.7],wht,10)
out.append(join([o for o in s.objects if o not in a],'statue'))
# ---- cột đèn, cổng ----
steel=mat('steel','#dfe4e8',.35,.6);lampm=mat('lamp','#fff1d0',.4,emit='#ffd9a0',es=6);a=set(s.objects)
p=[(0,0,0),(0,0,5),(.1,0,7.2),(.7,0,8.5),(1.8,0,9.1),(3.4,0,9.25)];from scipy.interpolate import make_interp_spline
tube('post',make_interp_spline(range(6),np.array(p),k=2)(np.linspace(0,5,14)),np.linspace(.14,.06,14),steel,7);box('lh',(1.3,.3,.09),(3.7,0,9.23),steel,0);box('ll',(1.,.2,.03),(3.7,0,9.17),lampm,0)
out.append(join([o for o in s.objects if o not in a],'post'))
bpy.ops.object.select_all(action='DESELECT')
for o in out:print(o.name,sum(len(p.vertices)-2 for p in o.data.polygons));o.select_set(True)
bpy.ops.export_scene.gltf(filepath='props.glb',export_format='GLB',use_selection=True,export_texcoords=False)
for o in out:bpy.data.objects.remove(o)
# ---- ảnh cây rừng (billboard) ----
def ortho(w,h,z0,name,px,py,alpha=False):
    c=cam(s,(0,-60,z0+h/2),(0,0,z0+h/2));c.data.type='ORTHO';c.data.ortho_scale=max(w,h);s.render.film_transparent=alpha;s.render.image_settings.color_mode='RGBA' if alpha else 'RGB';s.view_settings.view_transform='Standard';render(s,name,px,py)
s.world.use_nodes=True;bgn=next(n for n in s.world.node_tree.nodes if n.type=='BACKGROUND');bgn.inputs[0].default_value=(1,.95,.92,1);bgn.inputs[1].default_value=.75
sunlamp(2.6,50,150,(1,.93,.82))
for ti,(cols,shape) in enumerate(((('#2f6b2a','#4b8a34','#6ea344'),1.0),(('#2a5c33','#3d7a3c','#5b8f3f'),1.35))):
    a=set(s.objects);lm=[mat('l%d%d'%(ti,i),c,.7) for i,c in enumerate(cols)]
    tube('tr',[(0,0,0),(.15,0,2),(0,.1,4.6*shape)],[.32,.24,.1],bark,8)
    blobs=[(rng.normal(0,1.5),rng.normal(0,1.5),(4.6+rng.uniform(-1.2,2.0))*shape,rng.uniform(1.1,1.9)) for _ in range(17)]
    for mi in range(3):
        V=[];F=[]
        for bx,by,bz,br in blobs:
            for _ in range(170):
                d=rng.normal(size=3);d/=np.linalg.norm(d)
                if (d[2]+.4*rng.random()>.35)!=(mi==2) and mi==2:continue
                q=np.array([bx,by,bz])+d*br*rng.uniform(.75,1.05)*[1,1,.8];u=rng.normal(size=3);u=np.cross(d,u);u/=np.linalg.norm(u);w=np.cross(d,u)+d*rng.uniform(-.7,.7);L_=.2;i=len(V);V+=[q-u*L_,q-w*L_*.5,q+u*L_,q+w*L_*.5];F.append((i,i+1,i+2,i+3))
        obj('lv',V,F,lm[mi],False)
    ortho(9,9,-.15 if ti==0 else -.15,'tree%d.png'%ti,512,512,True)
    for o in [o for o in s.objects if o not in a]:bpy.data.objects.remove(o)
# ---- mặt tiền nhà: 4 kiểu, ô lặp ----
gl_=mat('gl','#23384a',.08);gl2=mat('gl2','#35566c',.08);warm=mat('warm','#ffd28a',.4,emit='#ffb65a',es=1.3)
def win(x,z,w,h,m,fc,dep=.25):box('w',(w,.06,h),(x,dep,z),m,0);[box('fr',(w+.12,.1,.08),(x,-.02,z+q*(h/2+.03)),fc,0) for q in(-1,1)];box('fr',(.07,.1,h),(x,.12,z),fc,0)
def wall(cells,W,H,m):   # tường có lỗ cửa: ghép từ các dải
    xs=sorted({-W/2,W/2,*[c[0]-c[2]/2 for c in cells],*[c[0]+c[2]/2 for c in cells]});zs=sorted({0,H,*[c[1]-c[3]/2 for c in cells],*[c[1]+c[3]/2 for c in cells]})
    for x0,x1 in zip(xs,xs[1:]):
        for z0,z1 in zip(zs,zs[1:]):
            cx,cz=(x0+x1)/2,(z0+z1)/2
            if any(abs(cx-c[0])<c[2]/2 and abs(cz-c[1])<c[3]/2 for c in cells):continue
            box('wa',(x1-x0,.4,z1-z0),(cx,.2,cz),m,0)
def shot(name,W,H):
    sz=1024;s.render.film_transparent=False;c=cam(s,(0,-60,H/2),(0,0,H/2));c.data.type='ORTHO';c.data.ortho_scale=W;s.view_settings.view_transform='Standard';s.render.image_settings.color_mode='RGB';s.cycles.samples=16
    render(s,name,768,768)
    for o in [o for o in s.objects if o.type in('MESH','CAMERA')]:bpy.data.objects.remove(o)
fw=mat('fw','#e9e9e6',.5);ac=mat('ac','#d9dcdc',.5);rl=mat('rail','#44484c',.4,.5)
# 1 khách sạn ban công 16x16
W=H=16;m1=mat('h1','#eee6d8',.8);m2=mat('h2','#c98f62',.7);C_=[(x,z,2.9,2.4) for x in(-6,-2,2,6) for z in(1.7,4.9,8.1,11.3,14.5)];wall(C_,W,H,m1)
for x,z,w,h in C_:
    win(x,z,w,h,warm if rng.random()<.16 else [gl_,gl2][rng.integers(2)],fw,.35);box('bl',(3.5,1.0,.16),(x,-.5,z-1.42),m1,0);box('rg',(3.5,.05,.85),(x,-.98,z-.95),gl2,0);box('rr',(3.5,.08,.06),(x,-.98,z-.5),rl,0)
for x in(-8,-4,0,4,8):box('pi',(.35,.7,16),(x,-.2,8),m2,0)
shot('fac0.png',16,16)
# 2 tháp kính 16x16
m3=mat('mull','#c4ced6',.3,.7);
for i in range(8):
    for j in range(8):box('g',(1.9,.1,1.9),(-7+2*i,.1,1+2*j),warm if rng.random()<.07 else [gl_,gl2,mat('g3','#48708a',.08)][rng.integers(3)],0)
for i in range(9):box('v',(.12,.35,16),(-8+2*i,-.05,8),m3,0)
for j in range(9):box('h',(16,.3,.32 if j%2 else .1),(0,-.02,2*j),m3 if j%2 else rl,0)
shot('fac1.png',16,16)
# 3 dãy nhà phố 16x16 (4 căn, có cửa hàng)
x=-8
for i,(w,c) in enumerate(((4,'#f0c65a'),(4,'#8fc3bd'),(4,'#f3ece0'),(4,'#e29b80'))):
    cx=x+w/2;m=mat('n%d'%i,c,.8);nf=[4,3,4,3][i];H=16;hts=np.linspace(6.0,14.6,nf)
    cl=[(cx,1.75,3.3,2.9)]+[(cx+q,z,1.15,1.9) for z in hts for q in(-.85,.85)]
    for xx in(0,):
        xs=[(a_-cx,b_,c_,d_) for a_,b_,c_,d_ in cl]
    n0=set(s.objects);wall([(a_,b_,c_,d_) for a_,b_,c_,d_ in xs],w,H,m)
    for o in set(s.objects)-n0:o.location.x+=cx
    box('shop',(3.3,.06,2.9),(cx,.38,1.75),warm if i%2==0 else gl_,0)
    sg=mat('s%d'%i,['#c4231d','#1e5fb0','#0d7a4c','#e08a00'][i],.5,emit=['#c4231d','#1e5fb0','#0d7a4c','#e08a00'][i],es=.5);box('sign',(3.7,.35,.95),(cx,-.18,3.95),sg,0);box('aw',(3.7,1.2,.06),(cx,-.6,3.35),sg,0,rot=(.3,0,0))
    for q in range(5):box('txt',(.42,.05,.42),(cx-1.1+q*.55,-.38,3.95),fw,0)
    for z in hts:
        for q in(-.85,.85):win(cx+q,z,1.15,1.9,warm if rng.random()<.2 else gl_,fw,.3)
        box('bal',(3.5,.75,.14),(cx,-.38,z-1.15),fw,0)
        for q in np.linspace(-1.7,1.7,12):box('br',(.04,.04,.75),(cx+q,-.72,z-.75),rl,0)
        box('br',(3.45,.06,.06),(cx,-.72,z-.38),rl,0)
        if rng.random()<.6:box('ac',(.8,.35,.55),(cx+1.2*(1 if i%2 else -1),-.2,z+1.25),ac,.03)
    box('sep',(.12,.5,16),(x,-.05,8),mat('sep','#8a8378',.9),0);x+=w
shot('fac2.png',16,16)
