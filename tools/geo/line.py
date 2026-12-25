"""Lộ trình thật -> tim đường mét, làm mượt cua, độ cao."""
import json, math, numpy as np, os, subprocess, sys
from PIL import Image, ImageDraw
from scipy.ndimage import gaussian_filter1d as gf
R=6371008.8; ID=['dn','hv','hcm','ct','dl']
def proj(id):
    r=json.load(open(f'r_{id}.json'))['p']; la0=sum(p[1] for p in r)/len(r); lo0=sum(p[0] for p in r)/len(r)
    if id=='dn':   # Cầu Rồng nằm dọc trục -z, x = 0
        A,B_=(108.22455,16.06107),(108.22990,16.06115)
        k=math.cos(math.radians(la0)); f=lambda p:np.array([(p[0]-A[0])*k,(p[1]-A[1])])*math.pi/180*R
        b=f(B_); u=b/np.hypot(*b); L=np.hypot(*b); m=b/2; w=np.array([u[1],-u[0]])
        return lambda p:(float((f(p)-m)@w),float(-20-(f(p)-m)@u))
    k=math.cos(math.radians(la0)); return lambda p:((p[0]-lo0)*k*math.pi/180*R,-(p[1]-la0)*math.pi/180*R)
def dem(z,x,y,C={}):
    if (z,x,y) not in C:
        f=f'dem_{z}_{x}_{y}.png'
        if not os.path.exists(f): subprocess.run(['curl','-sf','-m','30','-o',f,f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'],check=True)
        a=np.asarray(Image.open(f).convert('RGB')).astype(float); C[(z,x,y)]=a[:,:,0]*256+a[:,:,1]+a[:,:,2]/256-32768
    return C[(z,x,y)]
def alt(lo,la,z=13):
    n=2**z*256; X=(lo+180)/360*n-.5; Y=(1-math.asinh(math.tan(math.radians(la)))/math.pi)/2*n-.5; x0,y0=math.floor(X),math.floor(Y); g=lambda i,j:dem(z,i//256,j//256)[j%256,i%256]; fx,fy=X-x0,Y-y0
    return (g(x0,y0)*(1-fx)+g(x0+1,y0)*fx)*(1-fy)+(g(x0,y0+1)*(1-fx)+g(x0+1,y0+1)*fx)*fy
LINK=[(108.1331,16.1912),(108.1360,16.1908),(108.1385,16.1890),(108.1384,16.1868),(108.1408,16.1855),(108.1432,16.1868),(108.1452,16.1850),(108.1440,16.1825),(108.1412,16.1812),(108.1405,16.1790),(108.1430,16.1778),(108.1456,16.1783),(108.1472,16.1760),(108.1466,16.1738)]
def resample(P,step):
    P=np.vstack([P,P[:1]]); s=np.r_[0,np.cumsum(np.hypot(*np.diff(P,axis=0).T))]; n=int(round(s[-1]/step)); t=np.arange(n)*s[-1]/n; return np.c_[np.interp(t,s,P[:,0]),np.interp(t,s,P[:,1])]
def curv(P):
    a=np.roll(P,2,0);b=np.roll(P,-2,0); d1=P-a;d2=b-P; h=np.arctan2(d2[:,1],d2[:,0])-np.arctan2(d1[:,1],d1[:,0]); return np.arctan2(np.sin(h),np.cos(h))/(np.hypot(*(b-a).T)/2)
def line(id):
    q=json.load(open(f'r_{id}.json')); f=proj(id); pts=[tuple(p) for p in q['p']]; inf=q['i']
    if id=='hv':
        i=next(i for i in range(len(pts)-1) if math.hypot(pts[i][0]-pts[i+1][0],pts[i][1]-pts[i+1][1])>.012); pts[i+1:i+1]=LINK; inf[i+1:i+1]=[None]*len(LINK)
    P=np.array([f(p) for p in pts]); 
    # bỏ gai: điểm quay đầu tại chỗ
    ch=True
    while ch:
        ch=False
        for i in range(len(P)):
            a,b,c=P[i-1],P[i],P[(i+1)%len(P)]; u,v=b-a,c-b; lu,lv=np.hypot(*u),np.hypot(*v)
            if lu<.5 or (lv>0 and (u@v)/(lu*lv+1e-9)<-.93): P=np.delete(P,i,0); ch=True; break
    Q=resample(P,4); sg={'hv':4,'dl':4}.get(id,5)
    Q=np.c_[gf(Q[:,0],sg,mode='wrap'),gf(Q[:,1],sg,mode='wrap')]; lim=1/ (17 if id=='hv' else 24)
    for it in range(400):   # chỉ làm mượt thêm ở chỗ gắt quá
        Q=resample(Q,4); k=np.abs(curv(Q)); w=np.clip((k-lim)/lim*3,0,1); 
        if w.max()==0: break
        w=gf(np.maximum.reduce([np.roll(w,j) for j in range(-6,7)]),2,mode='wrap')[:,None]; Q=Q*(1-w)+w*np.c_[gf(Q[:,0],3,mode='wrap'),gf(Q[:,1],3,mode='wrap')]
    Q=resample(Q,4); return f,pts,inf,Q
if __name__=='__main__':
    ims=[]
    for id in ID:
        f,pts,inf,Q=line(id); n=len(Q); k=np.abs(curv(Q)); bad=[]
        for i in range(0,n,3):
            d=np.hypot(*(Q-Q[i]).T); g=np.abs((np.arange(n)-i+n/2)%n-n/2)*4; m=(g>110)&(d<30)
            if m.any(): bad.append((i*4,int(d[m].min()),[int(v) for v in Q[i]]))
        print(id,n*4,'m, R nhỏ nhất',round(1/k.max(),1),'cua gắt R<60:',int(((k>1/60)&(np.roll(k,1)<=1/60)).sum()),'khung',Q.min(0).round(),Q.max(0).round()); print('  sát nhau:',len(bad),bad[::max(1,len(bad)//8)])
        im=Image.new('RGB',(700,700),'#fff');d=ImageDraw.Draw(im);c=(Q.min(0)+Q.max(0))/2;s=660/max(np.ptp(Q,axis=0)); d.line([tuple((p-c)*s+350) for p in np.vstack([Q,Q[:1]])],fill='#c00',width=3); 
        for i in range(0,n,250): d.text(tuple((Q[i]-c)*s+352),str(i*4),fill='#00f')
        ims.append(im)
    m=Image.new('RGB',(2100,1400)); [m.paste(x,(i%3*700,i//3*700)) for i,x in enumerate(ims)]; m.save('line.png')
