src=open('bridge.py').read();exec(src[:src.index('for i,(a,b) in enumerate(off):')])
b0=src.index('def flat(');exec(src[b0:src.index('def prism(')]);a=src.index('asp=bpy.data');exec(src[a:src.index("for o in s.objects:\n    if o.type=='MESH' and(")].replace('(.105,.103,.108)','(.17,.168,.172)'))
wn=s.world;wn.use_nodes=True;g_=next(n for n in wn.node_tree.nodes if n.type=='BACKGROUND');g_.inputs[0].default_value=(1,1,1,1);g_.inputs[1].default_value=1
c=cam(s,(0,22,60),(0,22,0));c.rotation_euler=(0,0,0);c.data.type='ORTHO';c.data.ortho_scale=44;s.view_settings.view_transform='Standard';s.cycles.samples=6;render(s,'road_alb.png',990,2904)
