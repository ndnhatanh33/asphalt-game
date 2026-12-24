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
bark=mat('bark','#7d6750',.9)
# ---- ảnh cây rừng (billboard) ----
def ortho(w,h,z0,name,px,py,alpha=False):
    c=cam(s,(0,-60,z0+h/2),(0,0,z0+h/2));c.data.type='ORTHO';c.data.ortho_scale=max(w,h);s.cycles.samples=12;s.render.film_transparent=alpha;s.render.image_settings.color_mode='RGBA' if alpha else 'RGB';s.view_settings.view_transform='Standard';render(s,name,px,py)
s.world.use_nodes=True;bgn=next(n for n in s.world.node_tree.nodes if n.type=='BACKGROUND');bgn.inputs[0].default_value=(1,.95,.92,1);bgn.inputs[1].default_value=.75
sunlamp(2.6,50,150,(1,.93,.82))
for ti,(cols,shape) in enumerate(((('#2f6b2a','#4b8a34','#6ea344'),1.0),(('#2a5c33','#3d7a3c','#5b8f3f'),1.35))):
    a=set(s.objects);lm=[mat('l%d%d'%(ti,i),c,.7) for i,c in enumerate(cols)]
    tube('tr',[(0,0,0),(.15,0,2),(0,.1,4.6*shape)],[.32,.24,.1],bark,8)
    blobs=[(*(rng.normal(0,1.5,2).clip(-2.6,2.6)),(4.6+rng.uniform(-1.2,2.0))*shape,rng.uniform(1.1,1.9)) for _ in range(22)]
    for mi in range(3):
        V=[];F=[]
        for bx,by,bz,br in blobs:
            for _ in range(420):
                d=rng.normal(size=3);d/=np.linalg.norm(d)
                if (d[2]+.4*rng.random()>.35)!=(mi==2) and mi==2:continue
                q=np.array([bx,by,bz])+d*br*rng.uniform(.75,1.05)*[1,1,.8];u=rng.normal(size=3);u=np.cross(d,u);u/=np.linalg.norm(u);w=np.cross(d,u)+d*rng.uniform(-.7,.7);L_=.135;i=len(V);V+=[q-u*L_,q-w*L_*.5,q+u*L_,q+w*L_*.5];F.append((i,i+1,i+2,i+3))
        obj('lv',V,F,lm[mi],False)
    ortho(11,11,-.1,'tree%d.png'%ti,512,512,True)
    for o in [o for o in s.objects if o not in a]:bpy.data.objects.remove(o)
