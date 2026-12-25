"""Gói dữ liệu thật thành src/geo.ts"""
import numpy as np, math, json, base64, sys, pyarrow.parquet as pq, shapely, pickle, os
from shapely.strtree import STRtree
from PIL import Image, ImageDraw
from scipy.ndimage import gaussian_filter1d as gf, distance_transform_edt as edt, gaussian_filter
from line import *
MODE=sys.argv[1:] or ID; HW={'dn':9.8,'hv':8.6,'hcm':9.6,'ct':9.2,'dl':8.8}; BASE={'dn':5,'hcm':5,'ct':4.6}
WAT=[(shapely.from_wkb(r['geometry']),r['subtype']) for r in pq.read_table('water.pq',columns=['geometry','subtype']).to_pylist()]
LU=[(shapely.from_wkb(r['geometry']),r['subtype'],r['class'],(r['names'] or {}).get('primary')) for r in pq.read_table('land_use.pq',columns=['geometry','subtype','class','names']).to_pylist()]
BT=pq.read_table('building.pq',columns=['bbox','height','num_floors','names','geometry']); BX={k:np.array([b[k] for b in BT['bbox'].to_pylist()]) for k in('xmin','ymin')} if not os.path.exists('bx.npz') else dict(np.load('bx.npz'))
if not os.path.exists('bx.npz'): np.savez('bx.npz',**BX)
def b64(a): return base64.b64encode(np.asarray(a).tobytes()).decode()
def rle(a):
    a=np.asarray(a,np.uint8).ravel(); o=[]; i=0; n=len(a); ch=np.r_[np.flatnonzero(np.diff(a))+1,n]; s=0
    for e in ch:
        v=int(a[s]); l=e-s; s=e
        while l>0: k=min(l,255); o+= [k,v]; l-=k
    return b64(np.array(o,np.uint8))
def runs(mask):
    n=len(mask); 
    if mask.all() or not mask.any(): return []
    st=int(np.flatnonzero(~mask)[0]); r=[];i=0
    while i<n:
        if mask[(st+i)%n]:
            j=i
            while mask[(st+j)%n]: j+=1
            r.append(((st+i)%n,j-i)); i=j
        else: i+=1
    return r
out={}
for id in MODE:
    f,pts,inf,Q=line(id); n=len(Q); D=4
    if id=='dn':
        m=(np.abs(Q[:,0])<45)&(Q[:,1]<270)&(Q[:,1]>-320); w=np.clip(np.minimum(270-Q[:,1],Q[:,1]+320)/60,0,1)*m; Q[:,0]*=1-w*w*(3-2*w)
    inv=None; la0=sum(p[1] for p in pts)/len(pts)
    # thông tin cầu, hầm theo đường gốc
    P=np.array([f(p) for p in pts]); br=np.zeros(n,bool); tu=np.zeros(n,bool)
    for i,q in enumerate(inf):
        if not q or i+1>=len(P): continue
        for fl,A in (('is_bridge',br),('is_tunnel',tu)):
            if fl in q[2]:
                a,b=P[i-1],P[i]
                for t in np.linspace(0,1,max(2,int(np.hypot(*(b-a))/4)+1)): 
                    d=np.hypot(*(Q-(a+(b-a)*t)).T); j=int(d.argmin()); 
                    if d[j]<30: A[j]=True
    fill=lambda A:np.array([A[(np.arange(-5,6)+i)%n].sum()>0 for i in range(n)]); br=fill(br);tu=fill(tu)
    if tu.any(): br&=~tu
    B=[(a,l) for a,l in runs(br) if l*D>90]; TU=[(a,l) for a,l in runs(tu) if l*D>200]
    LD=None
    if os.path.exists(f'lead_{id}.json'):
        q=json.load(open(f'lead_{id}.json')); A=np.array([f(p) for p in q['p']]); keep_=[0]
        for i in range(1,len(A)):
            if np.hypot(*(A[i]-A[keep_[-1]]))>1: keep_.append(i)
        A=A[keep_]; A=A[np.r_[0,np.cumsum(np.hypot(*np.diff(A,axis=0).T))]>250]; s_=np.r_[0,np.cumsum(np.hypot(*np.diff(A,axis=0).T))]; m_=int(s_[-1]/D); t_=np.arange(m_+1)*s_[-1]/m_; LD=np.c_[np.interp(t_,s_,A[:,0]),np.interp(t_,s_,A[:,1])]
        # dừng ở chỗ mặt cầu bắt đầu tách khỏi quốc lộ mà vòng đua đang chạy
        dl_=np.array([np.hypot(*(Q-p).T).min() for p in LD]); cr_=int(np.argmax(dl_<9)); e=next(i for i in range(cr_+30,len(LD)) if dl_[i:].max()<27)
        LD=LD[:e+1]
        E_=LD[-14:].copy(); LD=np.c_[gf(LD[:,0],7,mode='nearest'),gf(LD[:,1],7,mode='nearest')]; 
        for _ in range(300):
            d1=LD[2:-2]-LD[:-4]; d2=LD[4:]-LD[2:-2]; h_=np.arctan2(d2[:,1],d2[:,0])-np.arctan2(d1[:,1],d1[:,0]); kk=np.r_[0,0,np.abs(np.arctan2(np.sin(h_),np.cos(h_)))/(2*D),0,0]; kk[-16:]=0; w=np.clip((kk-1/28)*90,0,1)
            if w.max()==0: break
            w=gf(np.maximum.reduce([np.roll(w,j_) for j_ in range(-6,7)]),2)[:,None]; LD=LD*(1-w)+w*np.c_[gf(LD[:,0],3,mode='nearest'),gf(LD[:,1],3,mode='nearest')]
        LD[-14:]=E_; print('dẫn dài',len(LD)*D,'nhập tại s',j*D,'R',1/kk.max() if kk.max()>0 else 0)
    QQ=Q if LD is None else np.vstack([Q,LD])
    # khung
    M={'hv':900,'dn':800}.get(id,520); x0,z0=np.floor(QQ.min(0)-M); x1,z1=np.ceil(QQ.max(0)+M); G=20; nx,nz=int((x1-x0)/G)+1,int((z1-z0)/G)+1
    k=4; im=Image.new('L',(nx*k,nz*k),0); d=ImageDraw.Draw(im); px=lambda c:[((x-x0)/G*k+k/2,(z-z0)/G*k+k/2) for x,z in (f(p) for p in c)]
    lim=(108.0,15.97,108.35,16.26) if id in('dn','hv') else (106.6,10.7,106.8,10.85) if id=='hcm' else (105.68,9.95,105.95,10.14) if id=='ct' else (108.38,11.87,108.52,12.0); BXG=shapely.box(*lim)
    for g,st in WAT:
        if not g.intersects(BXG) or id=='hv' and st!='ocean': continue
        g=g.intersection(BXG)
        for q in getattr(g,'geoms',[g]):
            if q.geom_type=='Polygon': 
                d.polygon(px(q.exterior.coords),fill=255)
                for h in q.interiors: d.polygon(px(h.coords),fill=0)
            elif q.geom_type=='LineString' and st in('river','canal') and id!='dl': d.line(px(q.coords),fill=255,width=3)
    W=np.asarray(im)>0; sd=(edt(W)-edt(~W))*G/k; sd=sd[k//2::k,k//2::k][:nz,:nx]; WB=np.clip(np.round(128+sd*1.5),0,255).astype(np.uint8)
    inv=lambda x,z:((x/(math.cos(math.radians(la0))*math.pi/180*R)+LO,la0-z/(math.pi/180*R))); LO=sum(p[0] for p in json.load(open(f'r_{id}.json'))['p'])/len(json.load(open(f'r_{id}.json'))['p']); LA=sum(p[1] for p in json.load(open(f'r_{id}.json'))['p'])/len(json.load(open(f'r_{id}.json'))['p']); la0=LA
    H=None
    if id=='dn':   # chỉ lấy núi Sơn Trà, phố giữ phẳng
        S2=40; hx,hz=(nx+1)//2+1,(nz+1)//2+1; E=np.array([[alt(*inv(x0+i*S2,z0+j*S2)) for i in range(hx)] for j in range(hz)]); E=gaussian_filter(E,1.2); dr=np.array([[np.hypot(*(Q[::5]-[x0+i*S2,z0+j*S2]).T).min() for i in range(hx)] for j in range(hz)]); HG=5+np.clip(E-22,0,None)*np.clip((dr-70)/120,0,1); hmax=float(HG.max()); print('dn núi',hmax); H=[hx,hz,hmax/255,rle(np.round(HG/hmax*255))]
    if id in('hv','dl'):
        S2=40; hx,hz=(nx+1)//2+1,(nz+1)//2+1; E=np.array([[alt(*inv(x0+i*S2,z0+j*S2)) for i in range(hx)] for j in range(hz)]); 
        lake=np.median([alt(*inv(*f((108.4460,11.9430))))]) if id=='dl' else 0; T=(lambda e:np.maximum(4,5+.42*e)) if id=='hv' else (lambda e:np.maximum(2.2,3+(e-lake)))
        E=gaussian_filter(E,.7); HG=T(E); hmax=float(HG.max()); H=[hx,hz,hmax/255,rle(np.round(HG/hmax*255))]
        y=np.array([float(T(alt(*inv(*q)))) for q in Q]); y=gf(y,16 if id=='hv' else 14,mode='wrap')
        for _ in range(12000):   # giới hạn độ dốc
            g=np.diff(np.r_[y,y[0]])/D; e=np.clip(np.abs(g)-(.105 if id=='hv' else .1),0,None)*np.sign(g)*D
            if np.abs(e).max()<.002: break
            y+= .45*e; y=y-np.roll(.45*e,1)
        y=gf(y,3,mode='wrap'); y=np.maximum(y,3.4); print(id,'cao đường',y.min().round(),y.max().round(),'dốc nhất',np.abs(np.diff(y)/D).max().round(3),'lệch đất',np.abs(y-np.array([float(T(alt(*inv(*q)))) for q in Q])).max().round(1))
    else: y=np.full(n,float(BASE[id]))
    BR=[]
    for a,l in B:
        L=l*D
        if id=='dn' and abs(Q[(a+l//2)%n][0])<20: continue
        top=min(15,3+L*.02)if id!='dl' else 0; top=top if id!='hv' else 0; e=int(min(100,L*.35)/D); r=np.arange(-e,l+e+1); y[(a+r)%n]+=top*(.5-.5*np.cos(2*np.pi*np.clip((r+e)/(l+2*e),0,1)))**.7; BR.append([[*Q[a].round(1)],[*Q[(a+l)%n].round(1)],L])
    TN=[]
    for a,l in TU: e=52; r=np.arange(-e,l+e+1); u=np.clip(np.minimum(r+e,l+e-r)/(e*1.12),0,1); y[(a+r)%n]-=17.5*u*u*(3-2*u); TN.append([[*Q[(a+4)%n].round(1)],[*Q[(a+l-4)%n].round(1)],l*D])
    if id=='dn':
        i0=int(np.hypot(Q[:,0],Q[:,1]-200).argmin()); i1=int(np.hypot(Q[:,0],Q[:,1]+240).argmin()); r=np.arange(-35,(i1-i0)%n+36); y[(i0+r)%n]=5+3*np.clip(np.minimum(r+35,(i1-i0)%n+35-r)/28,0,1)
    y=gf(y,2.5,mode='wrap')
    # nhà
    la=[p for p in pts]; xs=[p[0] for p in pts]; ys=[p[1] for p in pts]; pad=.006; idx=np.flatnonzero((BX['xmin']>min(xs)-pad)&(BX['xmin']<max(xs)+pad)&(BX['ymin']>min(ys)-pad)&(BX['ymin']<max(ys)+pad)); sub=BT.take(idx); 
    cen=np.array([f((BX['xmin'][i],BX['ymin'][i])) for i in idx]) if len(idx) else np.zeros((0,2)); from scipy.spatial import cKDTree; tr=cKDTree(QQ); dist,ni=tr.query(cen); ge=sub['geometry']; he=sub['height'].to_pylist(); fl=sub['num_floors'].to_pylist(); nm=sub['names'].to_pylist(); rs=np.random.RandomState(5); lst=[]; urb=np.zeros((nz,nx)); 
    import collections; CN=collections.Counter()
    for j in range(len(idx)):
        CN['tất cả']+=dist[j]<135
        ix,iz=int((cen[j][0]-x0)/G),int((cen[j][1]-z0)/G)
        if 0<=ix<nx and 0<=iz<nz: urb[iz,ix]+=1
        h=he[j] or (fl[j]*3.4 if fl[j] else None)
        if dist[j]>(900 if h and h>60 else 330 if h and h>28 else 135): continue
        g=shapely.from_wkb(ge[j].as_py()); g=shapely.Polygon([f(c) for c in max(getattr(g,'geoms',[g]),key=lambda q:q.area).exterior.coords]); A=g.area
        if A<28 or dist[j]>70 and A<130 and not h: continue
        c=np.array(g.minimum_rotated_rectangle.exterior.coords)[:4]; e0,e1=c[1]-c[0],c[2]-c[1]; w,dd=np.hypot(*e0),np.hypot(*e1); 
        if w<1 or dd<1: continue
        m=c.mean(0); ang=math.atan2(-e0[1],e0[0]); s=math.sqrt(A/(w*dd)); w*=s;dd*=s; w=min(w,120);dd=min(dd,120)
        dq,i=tr.query(m); nrm=(m-QQ[i]); nd=np.hypot(*nrm); nrm=nrm/(nd+1e-6); ca,sa=math.cos(ang),math.sin(ang); ext=abs(nrm@np.array([ca,-sa]))*w/2+abs(nrm@np.array([sa,ca]))*dd/2; need=HW[id]+4.2+ext-nd
        CN['xa']+=need>14
        if need>14: continue
        if need>0: m=m+nrm*need; 
        dd2,i2=tr.query(m)
        CN['đè']+=dd2<HW[id]+3+min(w,dd)/2
        if dd2<HW[id]+3+min(w,dd)/2: continue
        near=nd-ext<45
        if not h:
            r=rs.rand(); h=3.4*(2+int(r*r*(4.2 if A<140 else 5))) if id not in('dl','hv') else 3.4*(1+int(r*2.6)); 
            if id=='hcm' and A>260 and r>.45: h=3.4*(5+int(rs.rand()**2*14))
            if id=='dn' and A>300 and r>.6: h=3.4*(5+int(rs.rand()**2*16))
            if A>1500: h=min(h,14)
        lst.append((nd-ext-min(h,120)*1.2,m[0],m[1],w,dd,ang,h,(nm[j] or {}).get('primary')))
    lst.sort(key=lambda t:t[0]); keep=lst[:4200]
    # khử chồng lấn
    names=[(q[7],round(q[1]),round(q[2]),round(q[6])) for q in keep if q[7] and q[6]>45]
    a=np.array([[q[1],q[2],q[3]*4,q[4]*4,(q[5]%math.pi)/math.pi*255,q[6]] for q in keep]); rec=np.zeros(len(a),dtype=[('x','<i2'),('z','<i2'),('w','u1'),('d','u1'),('a','u1'),('h','u1')])
    rec['x']=np.round(a[:,0]*4-(x0+x1)*2) if (x1-x0)*2<32000 else 0; rec['z']=np.round(a[:,1]*4-(z0+z1)*2); rec['w']=np.clip(a[:,2]/2,2,255); rec['d']=np.clip(a[:,3]/2,2,255); rec['a']=np.round(a[:,4]); rec['h']=np.clip(a[:,5]/2,1,255)
    ur=gaussian_filter(urb,2); UB=np.clip(ur/np.percentile(ur[ur>.05],85)*200,0,255) if ur.max()>0 else ur; UB=(UB[::2,::2]//16*16).astype(np.uint8)
    # vùng cảnh
    sdq=lambda p:sd[min(nz-1,max(0,int((p[1]-z0)/G))),min(nx-1,max(0,int((p[0]-x0)/G)))]; ubq=lambda p:UB[min(UB.shape[0]-1,max(0,int((p[1]-z0)/40))),min(UB.shape[1]-1,max(0,int((p[0]-x0)/40)))]
    c=np.c_[Q,y].round(1); cp=np.zeros((n//4+1,3)); 
    sel=np.arange(0,n,3); sel=sel[sel<n-2]; ctrl=np.c_[Q[sel,0]-(x0+x1)/2,y[sel],Q[sel,1]-(z0+z1)/2]; ci=np.round(ctrl*6).astype(np.int32); assert abs(ci).max()<32767
    sdr=[int(np.clip(max(sdq(q) for q in Q[[max(0,i-3),i,min(n-1,i+3)]]),-127,127)) for i in range(0,n,10)]; ubr=[int(ubq(Q[i])) for i in range(0,n,10)]
    out[id]={'mid':[float((x0+x1)/2),float((z0+z1)/2)],'c':b64(np.round(ctrl*6).astype('<i2')),'box':[float(x0),float(z0),nx,nz],'w':rle(WB),'u':rle(UB),'uw':UB.shape[1],'h':H,'b':b64(rec),'br':BR,'tn':TN}
    # tên đường thật dọc lộ trình và vùng cảnh
    st=[]; last=None; IDX=[int(np.hypot(*(Q-p).T).argmin()) for p in P]
    for i,q in enumerate(inf):
        nmr=(q[1] if q else None)
        if nmr and nmr!=last and (not st or (IDX[i-1]-st[-1][0])%n*D>90): st.append([IDX[i-1],nmr]); last=nmr
    ln=[((st[(i+1)%len(st)][0]-a)%n)*D for i,(a,_) in enumerate(st)]; st=[[a*D,b.replace('Đường dẫn Vinhomes Làng Vân','Đường ven biển Làng Vân').replace('Đường ','').replace('Tháng','tháng')] for (a,b),l in zip(st,ln) if l>=120]; st.sort(); st=[q for i,q in enumerate(st) if i==0 or q[1]!=st[i-1][1]]
    if id=='ct': st+= [[3800,'ven sông Cần Thơ'],[5200,'ven sông Hậu'],[6470,'dưới cầu Cần Thơ']]; st.sort()   # đường không tên trên bản đồ, chỉ ghi vị trí
    if id=='hv':   # ghi rõ đoạn không có thật
        a_,b_=[int(np.hypot(*(Q-np.array(f(l))).T).argmin())*D for l in (LINK[0],LINK[-1])]; st.append([a_,'Đoạn nối tự dựng']); st.append([b_,'ven biển Làng Vân']); st=[q for q in st if not(q[1]=='ven biển Làng Vân' and q[0]!=b_)]; st.sort(); print('nối',a_,b_)
    zz=[]; inr=lambda i,a,l:((i-a)%n)<=l
    for i in range(0,n,10):
        w=sdq(Q[i]); u=ubq(Q[i]); wn=max(sdq(Q[(i+k)%n]) for k in(-6,0,6)); t='phố'
        if any(inr(i,a,l) for a,l in TU): t='hầm'
        elif any(inr(i,a,l) for a,l in B): t='chợ nổi' if id=='ct' and -1700<Q[i][0]<-1500 or id=='ct' and Q[i][0]<-2000 else 'cầu Rồng' if id=='dn' and abs(Q[i][0])<20 else 'cầu'
        elif id=='dn': t='biển' if wn>-160 and Q[i][1]<-1500 else 'ven sông' if wn>-45 else 'phố'
        elif id=='hv': t='ven biển' if wn>-110 else 'đèo'
        elif id=='hcm': t='ven sông' if wn>-60 else 'phố' if u>32 else 'ven sông'
        elif id=='ct': t='ven sông' if wn>-45 and u>50 else 'phố' if u>70 else 'vườn dừa'
        elif id=='dl': t='hồ' if wn>-95 else 'biệt thự' if u>45 else 'thông'
        zz.append(t)
    for _ in range(3): zz=[zz[i] if zz[i]==zz[i-1] or zz[i]==zz[(i+1)%len(zz)] or zz[i] in('cầu','hầm','cầu Rồng','chợ nổi') else zz[i-1] for i in range(len(zz))]
    out[id]['z']=[[i*10*D,t] for i,t in enumerate(zz) if i==0 or t!=zz[i-1]]; out[id]['s']=st
    PL={'dn':{'choHan':(108.2243,16.0682),'conGa':(108.2232,16.0667),'cauVong':(108.2270,16.0395)},'hcm':{'benThanh':(106.6980,10.7725),'nhaHat':(106.7032,10.7767),'bitexco':(106.7044,10.7717),'uyBan':(106.7008,10.7765),'lm81':(106.7219,10.7950),'nhaRong':(106.7068,10.7682)},'ct':{'nhaLong':(105.7889,10.0338),'choNoi':(105.7472,10.0056),'cauDiBo':(105.7906,10.0367),'cauCT':(105.8086,10.0316)},'dl':{'lamVien':(108.4445,11.9387),'ga':(108.4546,11.9416),'conGa':(108.4377,11.9365),'cho':(108.4369,11.9426),'thuyTa':(108.4420,11.9397)},'hv':{'quan':(108.1307,16.1878)}}[id]
    out[id]['p']={k:[round(v,1) for v in f(q)] for k,q in PL.items()}; print(out[id]['z'],out[id]['s'],{k:(v,round(float(tr.query(v)[0]))) for k,v in out[id]['p'].items()})
    # đường ngang, đường nhánh thật quanh lộ trình
    RD=[]; wd={'motorway':9,'trunk':9,'primary':8,'secondary':7,'tertiary':6,'residential':3.6,'unclassified':3.6,'living_street':3}
    if id!='hv':
        SG=pq.read_table('segment.pq',columns=['geometry','class','road_flags','subtype','bbox']).to_pylist(); la1,la2,lb1,lb2=min(xs)-.002,max(xs)+.002,min(ys)-.002,max(ys)+.002
        for r in SG:
            if r['subtype']!='road' or r['class'] not in wd: continue
            b=r['bbox']
            if b['xmax']<la1 or b['xmin']>la2 or b['ymax']<lb1 or b['ymin']>lb2 or any('is_bridge' in q['values'] or 'is_tunnel' in q['values'] for q in (r['road_flags'] or [])): continue
            g=shapely.LineString([f(c) for c in shapely.from_wkb(r['geometry']).coords]).simplify(1.2); L=g.length
            if L<12: continue
            m=max(1,int(L/9)); pp=np.array([g.interpolate(L*t/m).coords[0] for t in range(m+1)]); dd,_=tr.query(pp); run=[]
            def flush():
                if len(run)>1:
                    q=np.array(shapely.LineString(run).simplify(.8).coords); RD.append((int(wd[r['class']]*2),q))
            for p,dq in zip(pp,dd):
                if HW[id]-3<dq<130: run.append(p)
                else: flush(); run=[]
            flush()
    ra=[]; cx,cz=(x0+x1)/2,(z0+z1)/2
    for w_,q in RD: ra+=[w_,len(q)]+[int(v) for p in q for v in (round((p[0]-cx)*4),round((p[1]-cz)*4))]
    out[id]['r']=b64(np.array(ra,'<i2')); print('đường nhánh',len(RD),len(ra)*2)
    if LD is not None:
        wl=np.array([sdq(p) for p in LD]); wr=runs(wl>0); print('nước dưới đường dẫn',[(a*D,l*D) for a,l in wr]); a,l=max(wr,key=lambda t:t[1]); mid=a+l/2; i_=np.arange(len(LD))
        mid=cr_-720/D; E=len(LD)*D; X=i_*D-mid*D   # nhịp chính ngoài đời ở tận nhánh sông bên kia cồn Ấu; kéo về gần bờ Cần Thơ 550 m để từ đường đua nhìn rõ
        yl=BASE[id]+36*np.where(X>0,np.clip((E-mid*D-X)/(E-mid*D-290),0,1),np.clip((1900+X)/1100,0,1)); yl=gf(yl,20,mode='nearest')
        # hai đầu cầu
        up=np.flatnonzero(yl>BASE[id]+2.2); LC=np.c_[LD[:,0]-(x0+x1)/2,yl,LD[:,1]-(z0+z1)/2][np.r_[np.arange(0,len(LD)-2,3),len(LD)-1]]; out[id]['l']=b64(np.round(LC*6).astype('<i2')); out[id]['lb']=[int(up[0]*D),int(up[-1]*D),int(mid*D)]; print('cầu',out[id]['lb'],'cao',yl.max(),'dốc',np.abs(np.diff(yl)/D).max())
    json.dump({'near':ubr,'water':sdr},open(f'z_{id}.json','w'))
    print(id,dict(CN),'nhà',len(lst),'giữ',len(keep),'cầu',[(b[2],b[0]) for b in BR],'hầm',TN,'kb',{k:len(json.dumps(v))//1024 for k,v in out[id].items()},'cao tầng',names[:12],flush=True)
    vis=np.stack([np.where(WB>128,120,230),np.where(WB>128,180,235-np.kron(UB,np.ones((2,2)))[:nz,:nx]*.3),np.where(WB>128,240,220)],2).astype(np.uint8); im=Image.fromarray(vis); d=ImageDraw.Draw(im)
    for q in keep: d.point(((q[1]-x0)/G,(q[2]-z0)/G),fill='#000')
    d.line([((q[0]-x0)/G,(q[1]-z0)/G) for q in np.vstack([Q,Q[:1]])],fill='#f00'); LD is not None and d.line([((q[0]-x0)/G,(q[1]-z0)/G) for q in LD],fill='#f0f'); im.resize((im.width*3,im.height*3),0).save(f'v_{id}.png')
    pickle.dump(out[id],open(f'o_{id}.pkl','wb'))
