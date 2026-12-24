src=open('bridge.py').read();a=src.index('for i,(a,b) in enumerate(off):');b=src.index('def flat(');c=src.index("geo=[o for o in s.objects")
exec(src[:a])
eye=mat('eye','#fff2c0',.3,emit='#ff6a1a',es=5);tooth=mat('tooth','#f6f0df',.4);red2=mat('mouth','#8e1712',.5)
def join(os,name):
    for o in os:
        if o.modifiers:bake_mods(o)
    bpy.ops.object.select_all(action='DESELECT')
    for o in os:o.select_set(True)
    bpy.context.view_layer.objects.active=os[0]
    if len(os)>1:bpy.ops.object.join()
    o=bpy.context.object;bpy.ops.object.transform_apply(location=True,rotation=True,scale=True);o.name=name;return o
def dragon(name,t0,t1,tail=False,head=False):
    old=set(s.objects);n=int(80*(t1-t0));T_=[t0+(t1-t0)*k/n for k in range(n+1)]
    tp=lambda t:max(.06,min(1,(t1-t)/.55)) if tail else 1
    for i,(a,b) in enumerate(off):
        pts=[];r=[]
        for t in T_:
            p,nn=frame(t);q=tp(t);pts.append(p+Vector((a*q,0,0))+nn*b*q);r.append((.66 if i==0 else .44)*q)
        tube('rib',pts,r,gold,12,True)
    for k in range(20):
        t=(k+.5)/20
        if t<t0 or t>t1:continue
        p,nn=frame(t);q=tp(t);tt=Vector((0,nn.z,-nn.y));tube('dia',[p+Vector((a*1.2*q,0,0))+nn*(b*1.2*q) for a,b in(off[1],off[2],off[4],off[3])],.17*q,goldd,8,closed=True)
        h=1.35*q;c_=p+nn*.8*q;V=[c_+tt*.85*q,c_-tt*.6*q,c_-tt*.2*q+nn*h*.55,c_-tt*1.15*q+nn*h];w=Vector((.12*q,0,0))
        obj('fin',[v+w for v in V]+[v-w for v in V],[(0,1,3,2),(4,6,7,5),(0,2,6,4),(2,3,7,6),(3,1,5,7),(1,0,4,5)],goldd,False)
        z=p.z-.8
        if z>1.4:tube('hang',[(p.x,p.y,.0),(p.x,p.y,z)],.06,steel,6,False)
    if head:
        p,_=frame(t0);O=p+Vector((0,.6,.1));W=lambda x,f,z:O+Vector((x,-f,z))
        def shell(sec,m,n=24):
            V=[];F=[];S_=np.linspace(sec[0][0],sec[-1][0],22);cv=[P([q[0] for q in sec],[q[i] for q in sec]) for i in(1,2,3)]
            for f in S_:
                w,t,bb=[float(c(f)) for c in cv]
                for k in range(n):
                    A=2*math.pi*k/n;ca,sa=math.cos(A),math.sin(A);V.append(W(w*math.copysign(abs(ca)**.75,ca),f,(t+bb)/2+(t-bb)/2*math.copysign(abs(sa)**.8,sa)))
            for i in range(21):F+=[(i*n+k,i*n+(k+1)%n,(i+1)*n+(k+1)%n,(i+1)*n+k) for k in range(n)]
            F+=[tuple(range(n)),tuple(21*n+k for k in range(n))];return obj('sh',V,F,m)
        shell([(-.6,1.25,1.1,-1.1),(.6,1.65,1.55,-.9),(1.7,1.75,1.75,-.35),(2.8,1.35,1.25,-.05),(3.8,1.05,.85,.05),(4.8,1.15,1.05,.1),(5.5,.75,.75,.25)],gold)
        shell([(.2,1.2,-.5,-1.5),(1.5,1.25,-1.0,-1.75),(3.0,.95,-1.45,-2.0),(4.3,.8,-1.7,-2.15),(4.8,.4,-1.75,-2.0)],goldd)
        shell([(.8,1.0,-.2,-1.1),(2.5,.8,-.2,-1.5),(3.4,.4,-1.0,-1.5)],red2)
        for sx in(-1,1):
            tube('horn',[W(sx*(.8+.25*u),1.2-u*1.1,1.5+u*1.15-.13*u*u) for u in np.linspace(0,3.2,14)],np.linspace(.36,.05,14),goldd,10)
            tube('horn2',[W(sx*(1.3+.45*u),1.0-u*.9,.9+.45*u) for u in np.linspace(0,2,9)],np.linspace(.26,.04,9),goldd,8)
            tube('brow',[W(sx*(.5+.32*u),3.1-u*.9,1.35+.42*u) for u in np.linspace(0,1.8,9)],np.linspace(.16,.3,9),goldd,10)
            o=lathe('eye',[(0,-.4),(.28,-.28),(.4,0),(.28,.28),(0,.4)],eye,14);o.location=W(sx*1.18,2.35,1.05)
            o=lathe('nos',[(0,-.3),(.24,-.2),(.32,0),(.24,.2),(0,.3)],goldd,12);o.location=W(sx*.5,5.1,.95)
            tube('whis',[W(sx*(.9+.75*u),4.9-.5*u+.25*u*u,.4-.35*u+.32*u*u) for u in np.linspace(0,3,16)],np.linspace(.13,.03,16),gold,8)
            for u in range(5):
                for z,d,L_ in((.05,-1,.55),(-1.5-.07*u,1,.42)):
                    f=2.5+u*.55 if d<0 else 2.2+u*.5;x=(1.22-.05*u) if d<0 else(1.0-.07*u);o=lathe('t',[(.13,0),(0,d*L_)],tooth,8,'z');o.location=W(sx*x*.88,f,z)
            for u in range(6):   # bờm
                a=.5+u*.42;tube('mane',[W(sx*math.cos(a-.6)*(1.35+q*.75),.1-q*1.1,1.3*math.sin(a-.6)+q*.5) for q in np.linspace(0,2,7)],np.linspace(.3,.03,7),gold if u%2 else goldd,8)
    return join([o for o in s.objects if o not in old],name)
exec(src[b:c])
N0=[o for o in s.objects if o.type=='MESH'];D=[join(N0,'bridge'),dragon('dfull',0,1),dragon('dhead',.25,1,head=True),dragon('dtail',0,.8,tail=True)]
D[0].select_set(True)
world_sky(s,.1);s.cycles.samples=12;s.render.bake.target='VERTEX_COLORS'
for i,o in enumerate(D):
    print(o.name,sum(len(p.vertices)-2 for p in o.data.polygons));a=o.data.color_attributes.new('ao','BYTE_COLOR','CORNER');o.data.color_attributes.active_color=a
    for q in D:q.hide_render=q is not o and q is not D[0]
    bpy.ops.object.select_all(action='DESELECT');o.select_set(True);bpy.context.view_layer.objects.active=o;bpy.ops.object.bake(type='AO')
for q in D:q.hide_render=False;q.select_set(True)
bpy.ops.export_scene.gltf(filepath='bridge.glb',export_format='GLB',use_selection=True,export_vertex_color='ACTIVE',export_texcoords=False)
