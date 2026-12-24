import sys;from lib import *
s=reset(16);q=sys.argv[1]=='hi'
nt,sk,bg=world_sky(s,.13,9,38);N=nt.nodes.new;L=nt.links.new
# mây: noise trên mặt phẳng trần mây
tc=N('ShaderNodeTexCoord');sp=N('ShaderNodeSeparateXYZ');L(tc.outputs['Generated'],sp.inputs[0])
def M(op,a,b=None,c=None):
    m=N('ShaderNodeMath');m.operation=op
    for i,v in enumerate((a,b,c)):
        if v is None:continue
        if isinstance(v,(int,float)):m.inputs[i].default_value=v
        else:L(v,m.inputs[i])
    return m.outputs[0]
z=M('ADD',M('MAXIMUM',sp.outputs[2],0.0),.10);cx=N('ShaderNodeCombineXYZ');L(M('DIVIDE',sp.outputs[0],z),cx.inputs[0]);L(M('DIVIDE',sp.outputs[1],z),cx.inputs[1])
def ns(sc,det,ro,dx=0):
    n=N('ShaderNodeTexNoise');n.inputs['Scale'].default_value=sc;n.inputs['Detail'].default_value=det;n.inputs['Roughness'].default_value=ro;n.inputs['Distortion'].default_value=.4
    mp=N('ShaderNodeMapping');mp.inputs['Location'].default_value=(dx+3.1,dx*.6+1.7,0);mp.inputs['Scale'].default_value=(.75,1.25,1);L(cx.outputs[0],mp.inputs[0]);L(mp.outputs[0],n.inputs['Vector']);return n.outputs[0]
d=ns(.55,9,.58);dl=ns(.55,5,.58,.09)
cov=M('MULTIPLY',M('SMOOTH_MIN',M('MAXIMUM',M('MULTIPLY',M('SUBTRACT',d,.49),6.5),0.0),1.0,.2),M('MINIMUM',M('MULTIPLY',M('MAXIMUM',sp.outputs[2],0.0),9.0),1.0))
lit=M('MAXIMUM',M('MINIMUM',M('ADD',M('MULTIPLY',M('SUBTRACT',d,dl),5.0),.5),1.0),0.0)
a,e=math.radians(38),math.radians(9);sd=(math.sin(a)*math.cos(e),math.cos(a)*math.cos(e),math.sin(e))
vd=N('ShaderNodeVectorMath');vd.operation='DOT_PRODUCT';L(tc.outputs['Generated'],vd.inputs[0]);vd.inputs[1].default_value=sd;dot=M('MAXIMUM',vd.outputs['Value'],0.0)
def mixc(f,A,B):
    m=N('ShaderNodeMix');m.data_type='RGBA'
    for i,v in((0,f),(6,A),(7,B)):
        if hasattr(v,'node'):L(v,m.inputs[i])
        else:m.inputs[i].default_value=v
    return m.outputs[2]
ccol=mixc(lit,(3.0,2.0,2.7,1),(10,5.6,3.2,1));ccol=mixc(M('POWER',dot,6.0),ccol,(17,9,4,1))
col=mixc(M('MULTIPLY',cov,.9),sk.outputs[0],ccol)
glow=mixc(M('ADD',M('MULTIPLY',M('POWER',dot,60.0),.35),M('MULTIPLY',M('POWER',dot,2500.0),.65)),col,(75,42,18,1))
L(glow,bg.inputs[0])
HZ=(1.25,.72,.58,1)
def hazy(name,col,rough=.7,dist=2600,bump=0,win=None,metal=0):
    m=mat(name,col,rough,metal);t=m.node_tree;b=next(n for n in t.nodes if n.type=='BSDF_PRINCIPLED');out=next(n for n in t.nodes if n.type=='OUTPUT_MATERIAL');n=t.nodes.new;l=t.links.new
    if win:
        g=n('ShaderNodeNewGeometry');sx=n('ShaderNodeSeparateXYZ');l(g.outputs['Position'],sx.inputs[0]);ad=n('ShaderNodeMath');l(sx.outputs[0],ad.inputs[0]);l(sx.outputs[1],ad.inputs[1]);cb=n('ShaderNodeCombineXYZ');l(ad.outputs[0],cb.inputs[0]);l(sx.outputs[2],cb.inputs[1])
        br=n('ShaderNodeTexBrick');br.offset=0;br.inputs['Scale'].default_value=1;br.inputs['Brick Width'].default_value=4;br.inputs['Row Height'].default_value=3.6;br.inputs['Mortar Size'].default_value=.75;l(cb.outputs[0],br.inputs['Vector']);br.inputs['Color1'].default_value=srgb('#1c2836');br.inputs['Color2'].default_value=srgb('#33485a');br.inputs['Mortar'].default_value=srgb(col);l(br.outputs[0],b.inputs['Base Color']);b.inputs['Roughness'].default_value=.3
        wn=n('ShaderNodeTexWhiteNoise');sn=n('ShaderNodeVectorMath');sn.operation='SNAP';sn.inputs[1].default_value=(4,3.6,1);l(cb.outputs[0],sn.inputs[0]);l(sn.outputs[0],wn.inputs['Vector']);gt=n('ShaderNodeMath');gt.operation='GREATER_THAN';gt.inputs[1].default_value=.8;l(wn.outputs['Value'],gt.inputs[0])
        iv=n('ShaderNodeMath');iv.operation='SUBTRACT';iv.inputs[0].default_value=1;l(br.outputs['Fac'],iv.inputs[1]);mu=n('ShaderNodeMath');mu.operation='MULTIPLY';l(gt.outputs[0],mu.inputs[0]);l(iv.outputs[0],mu.inputs[1]);m2=n('ShaderNodeMath');m2.operation='MULTIPLY';m2.inputs[1].default_value=2.2;l(mu.outputs[0],m2.inputs[0]);l(m2.outputs[0],b.inputs['Emission Strength']);b.inputs['Emission Color'].default_value=(1,.62,.28,1)
    if bump:
        nz=n('ShaderNodeTexNoise');g=n('ShaderNodeNewGeometry');mp=n('ShaderNodeMapping');mp.inputs['Scale'].default_value=(.10,.22,.1);l(g.outputs['Position'],mp.inputs[0]);l(mp.outputs[0],nz.inputs['Vector']);nz.inputs['Detail'].default_value=6;bp=n('ShaderNodeBump');bp.inputs['Strength'].default_value=bump;bp.inputs['Distance'].default_value=1.2;l(nz.outputs[0],bp.inputs['Height']);l(bp.outputs[0],b.inputs['Normal'])
    cd=n('ShaderNodeCameraData');f=n('ShaderNodeMath');f.operation='DIVIDE';f.inputs[1].default_value=-dist;l(cd.outputs['View Distance'],f.inputs[0]);x=n('ShaderNodeMath');x.operation='EXPONENT';l(f.outputs[0],x.inputs[0]);em=n('ShaderNodeEmission');em.inputs[0].default_value=HZ;em.inputs[1].default_value=.75;mx=n('ShaderNodeMixShader');l(x.outputs[0],mx.inputs[0]);l(em.outputs[0],mx.inputs[1]);l(b.outputs[0],mx.inputs[2]);l(mx.outputs[0],out.inputs[0]);return m
sea=hazy('sea','#0b4a5c',.13,5200,.55);obj('sea',[(-9000,-9000,0),(9000,-9000,0),(9000,9000,0),(-9000,9000,0)],[(0,1,2,3)],sea,False)
rng=np.random.default_rng(4)
from mathutils import noise as mn
def ridge(cx,cy,w,dp,h,seed,m):
    n=150;k=60;V=[];ca=math.atan2(cx,cy)
    for j in range(k):
        for i in range(n):
            u=i/(n-1)*2-1;v=j/(k-1)*2-1;f=max(0,1-u*u)**.8*max(0,1-v*v);p=Vector((u*w/420+seed,v*dp/420,seed));q=.72+.42*mn.fractal(p*.8,1.15,2.1,6)
            x,y=u*w,v*dp;V.append((cx+x*math.cos(ca)+y*math.sin(ca),cy-x*math.sin(ca)+y*math.cos(ca),h*f*max(.05,q)-4))
    obj('hill',V,[(j*n+i,j*n+i+1,(j+1)*n+i+1,(j+1)*n+i) for j in range(k-1) for i in range(n-1)],m)
hm=hazy('forest','#2c5a33',.9,6500)
ridge(-1500,2700,1500,600,520,1.3,hm);ridge(500,4300,2300,600,560,7.7,hm);ridge(3300,2600,1500,500,380,4.1,hm);ridge(-3600,700,1500,500,420,2.2,hm);ridge(-2600,-2600,1700,600,480,3.3,hm);ridge(900,-4200,2200,600,420,9.1,hm);ridge(3900,-1300,1400,500,360,5.7,hm)
# thành phố bên phải và phía trước
land=hazy('land','#4a4a40',.9);
def strip(a0,a1,r0,r1):
    A=np.linspace(math.radians(a0),math.radians(a1),40);V=[(r*math.sin(a),r*math.cos(a),1.5) for r in(r0,r1) for a in A];obj('land',V,[(i,i+1,41+i,40+i) for i in range(39)],land,False)
strip(-34,75,900,1900);bm=[hazy('b%d'%i,c,.4,4200,win=1) for i,c in enumerate(['#d8cdbd','#9fb0bd','#e6e0d6','#b89c86','#7f93a3'])]
def bld(x,y,w,d,h,m,rot):box('b',(w,d,h),(x,y,h/2),m,0,rot=(0,0,rot))
for i in range(330):
    a=math.radians(rng.uniform(-33,74));r=rng.uniform(920,1700);c=math.exp(-((math.degrees(a)-20)/17)**2);h=rng.uniform(9,30)+ (rng.random()**3)*165*(.15+c)
    bld(r*math.sin(a),r*math.cos(a),rng.uniform(20,40),rng.uniform(20,40),h,bm[rng.integers(5)],-a+rng.choice([0,.5]))
for a,r,h,w in((12,1000,185,34),(17,1080,150,40),(24,980,165,30),(6,1050,120,42),(30,1100,135,34),(-3,1000,95,40)):
    a=math.radians(a);x,y=r*math.sin(a),r*math.cos(a);m=bm[rng.integers(5)];bld(x,y,w,w,h,m,-a);bld(x,y,w*.7,w*.7,h*1.13,m,-a);box('ant',(1.4,1.4,h*1.32),(x,y,h*.66),m,0)
palmg=hazy('trees','#2f5a2c',.9)
for i in range(420):
    a=math.radians(rng.uniform(-34,75));r=rng.uniform(890,925);R=rng.uniform(5,10)
    bpy_o=lathe('t',[(0,-R),(R*.8,-R*.5),(R,0),(R*.7,R*.6),(0,R*.9)],palmg,7,'z');bpy_o.location=(r*math.sin(a),r*math.cos(a),R*.8)
# vòng quay
a=math.radians(-20);cx_,cy_=930*math.sin(a),930*math.cos(a);wm=hazy('wheel','#f2f2f2',.4,3000);ca,sa=math.cos(a),math.sin(a);H=68
pt=lambda t,r,o=0:(cx_+r*math.cos(t)*ca+o*sa,cy_-r*math.cos(t)*sa+o*ca,H+r*math.sin(t))
for o in(-3,3):
    tube('rim',[pt(t,57,o) for t in np.linspace(0,2*math.pi,72,endpoint=False)],.9,wm,6,closed=True)
    for t in np.linspace(0,2*math.pi,24,endpoint=False):tube('sp',[pt(t,3,o),pt(t,57,o)],.3,wm,5)
    for dx in(-28,28):tube('leg',[pt(0,0,o*1.5),(cx_+dx*ca+o*3*sa,cy_-dx*sa+o*3*ca,0)],2,wm,8)
for i,t in enumerate(np.linspace(0,2*math.pi,32,endpoint=False)):
    b=box('cab',(6,6,6),pt(t,61),[mat('ca','#e23a2e',.4),mat('cb','#ffc21f',.4),mat('cc','#2a7fd0',.4)][i%3],0)
sunlamp(5,9,38);s.view_settings.look='AgX - Medium High Contrast' if q is not None else 'None';s.view_settings.exposure=.25
c=cam(s,(0,0,11),(0,100,11));D=c.data;D.type='PANO';D.panorama_type='EQUIRECTANGULAR'
D.longitude_min=math.radians(-70);D.longitude_max=math.radians(70);D.latitude_min=math.radians(-12);D.latitude_max=math.radians(45)
if 0:pass
D.longitude_min=-math.pi;D.longitude_max=math.pi;D.latitude_min=math.radians(-6);D.latitude_max=math.radians(48);s.cycles.samples=8;render(s,'sky8k.png',8192,1229);sys.exit()
if q:
    D.longitude_min=-math.pi;D.longitude_max=math.pi;D.latitude_min=math.radians(-40);D.latitude_max=math.radians(50);render(s,'b360.png',2048,512)
D.longitude_min=-math.pi;D.longitude_max=math.pi;D.latitude_min=-math.pi/2;D.latitude_max=math.pi/2;s.cycles.samples=32;s.view_settings.look='None';render(s,'env.hdr',512,256,'HDR')
