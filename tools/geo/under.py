# Tính đường chui gầm cầu Cần Thơ rồi ghi vào W['ct'] của route.py. Dùng: python under.py <lệch m> <route.py ...>
import json,numpy as np,math,sys
A=np.array(json.load(open('lead_ct.json'))['p']); k=math.cos(math.radians(10.03)); m=111320.; SH=float(sys.argv[1])
P=np.c_[A[:,0]*k*m,A[:,1]*m]; o=P[0].copy(); P=P-o; keep=[0]
for i in range(1,len(P)):
    if np.hypot(*(P[i]-P[keep[-1]]))>1: keep.append(i)
P=P[keep]; s=np.r_[0,np.cumsum(np.hypot(*np.diff(P,axis=0).T))]
def at(t,d):
    t+=SH; f=lambda t:np.array([np.interp(t,s,P[:,0]),np.interp(t,s,P[:,1])]); a=f(t); u=f(t+15)-f(t-15); u/=np.hypot(*u); q=a+np.array([-u[1],u[0]])*d+o; return (float(round(q[0]/k/m,6)),float(round(q[1]/m,6)))
L=[at(2735,-150),at(2745,-70),at(2750,0),at(2755,28),at(2772,46),at(2800,52),at(2830,48),at(2870,38)]+[at(t,34) for t in range(2950,3451,100)]+[at(3560,24),at(3660,8),at(3760,0)]
print(L[0],L[2],L[-1])
import re
for fn in sys.argv[2:]:
    t=open(fn).read(); lit=[x for x in re.finditer(r"\(105\.\d+,10\.\d+,2\)",t)]; a,b=lit[0].start(),lit[-1].end(); t=t[:a]+",".join(f"({x},{y},2)" for x,y in L[::-1])+t[b:]; open(fn,'w').write(t)
