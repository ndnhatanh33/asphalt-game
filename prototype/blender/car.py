import sys;from lib import *
s=reset(24)
paint=mat('paint','#c20d12',.28,.35,coat=1);glass=mat('glass','#07090c',.04,.0);blk=mat('black','#0b0b0d',.45);carb=mat('carbon','#15161a',.3,.4)
tire=mat('tire','#101012',.85);rim=mat('rim','#30333a',.25,1);red=mat('tail','#ff1810',.3,emit='#ff1408',es=6);lamp=mat('head','#ffffff',.2,emit='#eaf4ff',es=5);chrome=mat('chrome','#b9bec6',.15,1);cal=mat('caliper','#ffb400',.4);well=mat('well','#030304',.95)
ip=lambda pts:P(*zip(*pts))
YR,YF=-2.28,2.3
w=ip([(-2.28,.90),(-1.9,.965),(-1.38,1.0),(-.7,.955),(0,.93),(.7,.945),(1.38,.985),(1.85,.93),(2.15,.78),(2.3,.52)])
sh=ip([(-2.28,.80),(-1.9,.90),(-1.38,.93),(-.7,.84),(0,.77),(.7,.79),(1.38,.865),(1.85,.73),(2.15,.56),(2.3,.44)])
ce=ip([(-2.28,.86),(-1.9,.90),(-1.38,.90),(-.7,.86),(0,.82),(.7,.79),(1.38,.69),(1.85,.57),(2.15,.47),(2.3,.41)])
bo=ip([(-2.28,.42),(-1.9,.22),(-1.4,.15),(0,.13),(1.5,.14),(2.0,.17),(2.3,.24)])
def cr(ctrl,n,d=None):
    from scipy.interpolate import splprep,splev
    c=np.array(ctrl).T
    if d is None:d=np.r_[0,np.cumsum(np.hypot(*np.diff(c)))];d/=d[-1]
    return np.c_[P(d,c[0])(np.linspace(0,1,n)),P(d,c[1])(np.linspace(0,1,n))]
def ring(y,n=26):
    W,S,H,B=w(y),sh(y),ce(y),bo(y);tuck=.045*np.exp(-(y/.95)**2)
    c=[(0,B),(W*.8,B),(W*.955,B+.05),(W*.985-tuck,B+(S-B)*.35),(W*1.0-tuck*.3,B+(S-B)*.68),(W*.975,S-.05),(W*.86,S),(W*.66,S*.45+H*.55-.012),(W*.35,H-.004),(0,H)]
    return cr(c,n)
def loft(name,ys,rf,m,n=26):
    V=[];F=[]
    for y in ys:
        r=rf(y);full=np.r_[r,(r*[-1,1])[-2:0:-1]];V+=[(x,y,z) for x,z in full]
    k=2*n-2;L=len(ys)
    for i in range(L-1):F+=[(i*k+j,i*k+(j+1)%k,(i+1)*k+(j+1)%k,(i+1)*k+j) for j in range(k)]
    F+=[tuple(range(k)),tuple((L-1)*k+j for j in range(k))]
    return obj(name,V,F,m)
body=loft('body',np.linspace(YR,YF,74),ring,[paint,well,carb])
cut=[]
def boolcut(o,c):
    c.data.materials.clear();c.data.materials.append(well);mod(o,'BOOLEAN',object=c,operation='DIFFERENCE',solver='EXACT',material_mode='TRANSFER');cut.append(c)
WH=[(1.38,.355),(-1.38,.375)]
for y,r in WH:
    for sx in(-1,1):
        c=lathe('cut',[(0,-.25),(r+.045,-.25),(r+.045,.35),(0,.35)] if sx>0 else [(0,-.35),(r+.045,-.35),(r+.045,.25),(0,.25)],well,48);c.location=(sx*.95,y,r);boolcut(body,c)
# hốc gió hông, cản sau, hốc đầu xe
for sx in(-1,1):
    c=box('cut',(.3,.62,.2),(sx*1.02,-.62,.55),well,0,rot=(.22,0,0));bake_mods(c);boolcut(body,c)
    c=box('cut',(.42,.5,.13),(sx*.52,2.25,.3),well,0,rot=(0,0,-sx*.32));bake_mods(c);boolcut(body,c)
c=box('cut',(1.74,.16,.17),(0,-2.28,.70),well,0);bake_mods(c);boolcut(body,c)
c=box('cut',(1.5,.3,.2),(0,-2.28,.5),well,0);bake_mods(c);boolcut(body,c)
bpy.context.view_layer.update();bake_mods(body)
for c in cut:bpy.data.objects.remove(c)
mod(body,'WEIGHTED_NORMAL',keep_sharp=True)
for p in body.data.polygons:p.use_smooth=True
body.data.set_sharp_from_angle(angle=math.radians(38))
# cabin
ro=ip([(-1.95,.885),(-1.5,1.0),(-1.0,1.115),(-.5,1.19),(0,1.205),(.35,1.15),(.8,.95),(1.18,.735)])
wb=ip([(-1.95,.46),(-1.5,.60),(-1.0,.72),(-.4,.775),(.2,.775),(.7,.72),(1.18,.56)])
wt=ip([(-1.95,.34),(-1.5,.42),(-1.0,.50),(-.4,.545),(.2,.54),(.7,.52),(1.18,.46)])
def cring(y,n=22):
    H,a,b=ro(y),wb(y),wt(y);z0=min(ce(y),sh(y))-.06;h=H-z0
    return cr([(0,z0),(a*.98,z0),(a,z0+h*.08),(a*.93+b*.07,z0+h*.4),(b*1.05,z0+h*.84),(b*.88,z0+h*.965),(b*.5,H-.004),(0,H)],n,np.array([0,.08,.16,.36,.60,.70,.85,1]))
cab=loft('cabin',np.linspace(-1.95,1.18,64),cring,[glass,paint,blk],22)
ys=np.linspace(-1.95,1.18,64)
for p in cab.data.polygons:
    if p.index>=63*42:p.material_index=1;continue
    i,j=divmod(p.index,42);j=min(j,41-j);y=ys[i]
    # j: 0 = đáy, 20 = đỉnh nóc
    p.material_index=1 if (j>=13 and -1.02<y<.36) or (12<=j<=13) or (j<12 and -1.12<y<-.9) or (j<12 and y<-1.62) or y<-1.75 else 0
mod(cab,'SUBSURF',levels=1,render_levels=1);bake_mods(cab)
# gân nắp máy sau
for i in range(5):box('slat',(.62-.03*i,.07,.018),(0,-1.08-i*.14,ro(-1.08-i*.14)+.012),blk,.006,rot=(.32,0,0))
# chi tiết sau
box('tail',(1.66,.05,.035),(0,-2.262,.725),red,.012)
for sx in(-1,1):
    box('tail2',(.30,.05,.035),(sx*.70,-2.245,.66),red,.012);box('mir',(.2,.13,.1),(sx*1.0,.52,.93),paint,.035);box('mirarm',(.2,.05,.03),(sx*.86,.55,.86),blk,.01)
    box('head',(.40,.07,.035),(sx*.66,2.03,.545),lamp,.012,rot=(.55,0,-sx*.55));box('head2',(.05,.05,.13),(sx*.86,1.95,.5),lamp,.012,rot=(.3,0,-sx*.6))
    box('skirt',(.10,1.9,.07),(sx*.955,0,.135),carb,.02)
    tube('exh',[(sx*.2,-2.05,.52),(sx*.2,-2.34,.52)],.085,chrome,20,False);tube('exhi',[(sx*.2,-2.05,.52),(sx*.2,-2.31,.52)],.068,well,16)
    # cánh gió
    box('wingarm',(.028,.16,.24),(sx*.48,-1.98,.99),carb,.01,rot=(-.35,0,0));box('wingend',(.022,.32,.11),(sx*.86,-2.10,1.11),carb,.012)
V=[];F=[];n=18
prof=[(.17*math.cos(a),.022*math.sin(a)+.012*math.cos(a)**2) for a in np.linspace(0,2*math.pi,n,endpoint=False)]
for x in np.linspace(-.855,.855,15):V+=[(x,-2.10+u*.85,1.11+v+.03*(1-(x/.86)**2)+(-u*.22)) for u,v in prof]
for i in range(14):F+=[(i*n+j,i*n+(j+1)%n,(i+1)*n+(j+1)%n,(i+1)*n+j) for j in range(n)]
obj('wing',V,F,paint)
box('diff',(1.42,.5,.04),(0,-1.98,.27),carb,.015,rot=(-.35,0,0))
for x in(-.6,-.36,-.12,.12,.36,.6):box('fin',(.02,.4,.13),(x,-1.99,.23),carb,.006,rot=(-.3,0,0))
box('split',(1.3,.34,.025),(0,2.02,.17),carb,.012);box('plate',(.36,.02,.10),(0,-2.215,.60),mat('plate','#e8e8e2',.5),.008)
# viền vòm bánh
for y,r in WH:
    for sx in(-1,1):
        pts=[(sx*(w(y+(r+.05)*math.cos(a))-.012),y+(r+.062)*math.cos(a),r+(r+.062)*math.sin(a)) for a in np.linspace(-.25,math.pi+.25,30)];tube('arch',pts,.02,paint,8)
static=[o for o in bpy.context.scene.objects]
def join(os,name):
    for o in os:
        if o.modifiers:bake_mods(o)
    bpy.ops.object.select_all(action='DESELECT')
    for o in os:o.select_set(True)
    bpy.context.view_layer.objects.active=os[0];bpy.ops.object.join();o=bpy.context.object;bpy.ops.object.transform_apply(location=True,rotation=True,scale=True);o.name=name;return o
B=join(static,'body')
def wheel(name,r,W):
    a=set(bpy.context.scene.objects)
    lathe('t',[(r*.70,-W/2),(r*.90,-W/2-.008),(r*.975,-W/2+.025),(r,-W/2+.06),(r,W/2-.06),(r*.975,W/2-.025),(r*.90,W/2+.008),(r*.70,W/2)],tire,44)
    lathe('r',[(r*.62,-W/2+.05),(r*.72,-W/2+.0),(r*.75,-W/2-.006),(r*.70,-W/2+.03),(r*.66,0),(r*.70,W/2-.03),(r*.75,W/2+.006),(r*.72,W/2),(r*.62,W/2-.05)],rim,44)
    lathe('d',[(0,-.02),(r*.56,-.02),(r*.56,.02),(0,.02)],chrome,32)
    for sx in(-1,1):
        lathe('h',[(0,sx*(W/2-.015)),(r*.13,sx*(W/2-.02)),(r*.17,sx*(W/2-.06))],rim,20)
        for k in range(5):
            for e in(-.13,.13):
                A=k*2*math.pi/5;p=[(sx*(W/2-.045),r*.12*math.cos(A+e*2),r*.12*math.sin(A+e*2)),(sx*(W/2-.03),r*.42*math.cos(A+e),r*.42*math.sin(A+e)),(sx*(W/2-.012),r*.71*math.cos(A+e*1.5),r*.71*math.sin(A+e*1.5))];tube('s',p,[.026,.021,.024],rim,8)
    return join([o for o in bpy.context.scene.objects if o not in a],name)
ws=[]
for nm,(y,r),W in(('wheelF',WH[0],.25),('wheelR',WH[1],.31)):
    o=wheel(nm,r,W)
    for i,sx in enumerate((-1,1)):
        q=o if i==0 else bpy.data.objects.new(nm+'2',o.data)
        if i:s.collection.objects.link(q)
        q.location=(sx*.85,y,r);ws.append(q)
print('tris',sum(len(p.vertices)-2 for o in s.objects if o.type=='MESH' for p in o.data.polygons))
bpy.ops.export_scene.gltf(filepath='car.glb',export_format='GLB',export_apply=True)
bpy.ops.wm.save_as_mainfile(filepath='car.blend')
# ảnh kiểm tra
world_sky(s,.10);sunlamp(3.5,18,-150,(1,.8,.6));g=obj('g',[(-40,-40,0),(40,-40,0),(40,40,0),(-40,40,0)],[(0,1,2,3)],mat('g','#3a3b40',.35),False)
cam(s,(3.2,-5.6,1.7),(0,-.2,.55),45);render(s,'c1.png',760,430);cam(s,(-3.4,5.4,1.3),(0,.2,.5),45);render(s,'c2.png',760,430)
