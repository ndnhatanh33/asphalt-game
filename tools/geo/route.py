import pyarrow.parquet as pq, shapely, heapq, math, json, numpy as np, sys
from PIL import Image, ImageDraw
W={
'dn':[(108.2225,16.0610),(108.2300,16.0611),(108.2385,16.0625),(108.2462,16.0630),(108.2467,16.0720),(108.2482,16.0860),(108.2550,16.0975),(108.2476,16.1030),(108.2440,16.0930),(108.2310,16.0726),(108.2245,16.0716),(108.2249,16.0670),(108.2240,16.0628)],
'hv':[(108.1370,16.1475),(108.1330,16.1610),(108.1303,16.1700),(108.1310,16.1845),(108.1312,16.1900),'x',(108.1458,16.1725),(108.1370,16.1600),(108.1375,16.1500)],
'hcm':[(106.6985,10.7720),(106.7015,10.7745),(106.7031,10.7768),(106.7055,10.7757),(106.7065,10.7755),(106.7073,10.7800),(106.7100,10.7795),(106.7205,10.7773),(106.7205,10.7730),(106.7129,10.7704),(106.6985,10.7655)],
'ct':[(105.7884,10.0345),(105.7829,10.0425),(105.7799,10.0450),(105.7746,10.0330),(105.7675,10.0240),(105.7555,10.0126),(105.7498,10.0081),(105.7560,9.9990),(105.7650,9.9990),(105.7711,10.0039),(105.7859,10.0137),(105.7930,10.0193),(105.793925,10.019864,2),(105.794679,10.020374,2),(105.795387,10.020992,2),(105.796157,10.021524,2),(105.796864,10.022092,2),(105.797571,10.02266,2),(105.798354,10.023042,2),(105.799083,10.023628,2),(105.799789,10.024198,2),(105.800377,10.024625,2),(105.800716,10.024783,2),(105.800951,10.024926,2),(105.801114,10.025127,2),(105.801131,10.025348,2),(105.801005,10.025572,2),(105.800636,10.026087,2),(105.800245,10.026701,2),(105.7970,10.0275,1),(105.7911,10.0341,1),(105.7902,10.0310,1),(105.7892,10.0269,1),(105.7815,10.0190),(105.7806,10.0261),(105.7825,10.0318),(105.7872,10.0310)],
'dl':[(108.4405,11.9389),(108.4395,11.9400),(108.4404,11.9424),(108.4431,11.9495),(108.4430,11.9544),(108.4490,11.9500),(108.4534,11.9470),(108.4583,11.9403),(108.4500,11.9377),(108.4457,11.9362)],
}
W['ct']=W['ct'][:1]+W['ct'][:0:-1]
LEAD={'ct':[(105.8249,10.0448),(105.8207,10.0414),(105.7930,10.0193)]}   # cầu Cần Thơ: chỉ dựng để ngắm
K={'motorway':.8,'trunk':.8,'primary':.8,'secondary':.85,'tertiary':1,'residential':2.6,'unclassified':2.6,'service':9}
B={'dn':(108.19,16.03,108.27,16.11),'hcm':(106.68,10.755,106.735,10.80),'ct':(105.73,9.99,105.84,10.06),'dl':(108.42,11.90,108.48,11.965),'hv':(108.115,16.135,108.165,16.20)}
T=pq.read_table('segment.pq').to_pylist()
MAINC={'motorway','trunk','primary','secondary','tertiary'}
def load(b):
    G={};info=[]
    for r in T:
        if r['subtype']!='road' or r['class'] not in K: continue
        bb=r['bbox']
        if bb['xmax']<b[0] or bb['xmin']>b[2] or bb['ymax']<b[1] or bb['ymin']>b[3]: continue
        c=[(round(x,7),round(y,7)) for x,y in shapely.from_wkb(r['geometry']).coords]; cl=np.r_[0,np.cumsum([math.hypot(p[0]-q[0],p[1]-q[1]) for p,q in zip(c,c[1:])])]; cl=cl/(cl[-1] or 1)
        for e,(p,q) in enumerate(zip(c,c[1:])):
            u=(cl[e]+cl[e+1])/2; fl={v for g in (r['road_flags'] or []) for v in g['values'] if not g.get('between') or g['between'][0]<=u<=g['between'][1]}; i=len(info); info.append((r['class'],(r['names'] or {}).get('primary'),fl))
            d=math.hypot((p[0]-q[0])*math.cos(math.radians(p[1])),p[1]-q[1])*111320; w=d*K[r['class']]
            G.setdefault(p,[]).append((q,w,i)); G.setdefault(q,[]).append((p,w,i))
    return G,info
def path(G,a,b):
    D={a:0};P={};h=[(0,a)]
    while h:
        d,u=heapq.heappop(h)
        if u==b: break
        if d>D[u]: continue
        for v,w,i in G[u]:
            e=d+w
            if e<D.get(v,1e18): D[v]=e;P[v]=(u,i);heapq.heappush(h,(e,v))
    o=[(b,None)];u=b
    while u!=a: u,i=P[u]; o.append((u,i))
    return o[::-1]
def go(id):
    G,info=load(B[id]); N=np.array([p for p in G if any(info[i][0] in MAINC for _,_,i in G[p])]); k=math.cos(math.radians(B[id][1])); NA=np.array([p for p in G if any(info[i][0]!='service' for _,_,i in G[p])]); L=['x' if xy=='x' else tuple(M[np.argmin(((M[:,0]-x)*k)**2+(M[:,1]-y)**2)]) for xy in W[id] for x,y in [xy[:2] if xy!='x' else (0,0)] for M in [np.array([(x,y)]) if xy[-1]==2 else NA if len(xy)>2 else N]]; LIT={tuple(p[:2]) for p in W[id] if p[-1]==2}   # phần tử thứ ba: được phép bám cả đường nhỏ
    full=[]
    for a,b in zip(L,L[1:]+L[:1]):
        if a=='x': continue
        if b=='x' or a in LIT or b in LIT: full.append((a,None)); continue
        full+=path(G,a,b)[:-1]
    if id in LEAD:   # đường dẫn chạy một lần rồi nhập vào vòng kín
        A=[tuple(N[np.argmin(((N[:,0]-x)*k)**2+(N[:,1]-y)**2)]) for x,y in LEAD[id]]; q=[]
        for a,b in zip(A,A[1:]): q+=path(G,a,b)[1 if q else 0:]
        json.dump({'p':[p for p,_ in q],'i':[None if i is None else [info[i][0],info[i][1],sorted(info[i][2])] for _,i in q]},open(f'lead_{id}.json','w')); print('dẫn',[(info[i][1],p) for p,i in q[1:] if i is not None][::3])
    names=[];ln=0;prev=None
    for (p,i),(q,_) in zip(full,full[1:]+full[:1]):
        d=math.hypot((p[0]-q[0])*k,p[1]-q[1])*111320; ln+=d; n=(info[i][1] if i is not None else None) or '?'; 
        if not names or names[-1][0]!=n: names.append([n,0])
        names[-1][1]+=d
    print(id,round(ln),'m:',' > '.join(f"{n} {d:.0f}" for n,d in names if d>25)); json.dump({'p':[p for p,_ in full],'i':[None if i is None else [info[i][0],info[i][1],sorted(info[i][2])] for _,i in full]},open(f'r_{id}.json','w'))
    b=B[id];s=900/(b[2]-b[0]);im=Image.new('RGB',(900,int((b[3]-b[1])*s/k)),'#fff');d=ImageDraw.Draw(im);X=lambda p:((p[0]-b[0])*s,im.height-(p[1]-b[1])*s/k)
    for w in WATER:
        for g in getattr(w,'geoms',[w]):
            if g.geom_type=='Polygon' and g.intersects(shapely.box(*b)): d.polygon([X(p) for p in g.intersection(shapely.box(*b)).exterior.coords] if g.intersection(shapely.box(*b)).geom_type=='Polygon' else [X(p) for p in g.exterior.coords],fill='#a8d0f0')
    for u in G:
        for v,_,i in G[u]: 
            if u<v: d.line([X(u),X(v)],fill='#bbb' if info[i][0] in('residential','service','unclassified','tertiary') else '#888',width=1 if info[i][0] in('residential','service','unclassified','tertiary') else 2)
    d.line([X(p) for p,_ in full]+[X(full[0][0])],fill='#e00',width=4)
    for j,p in enumerate(W[id]):
      if p!='x': x,y=X(p); d.text((x+4,y),str(j),fill='#00f')
    im.save(f'r_{id}.png')
WATER=[shapely.from_wkb(r['geometry']) for r in pq.read_table('water.pq',columns=['geometry']).to_pylist()]
for i in sys.argv[1:] or W: go(i)
