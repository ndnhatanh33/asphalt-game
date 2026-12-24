from PIL import Image;import numpy as np,os
O='/home/user/asphalt-game/public/assets/'
a=np.asarray(Image.open('road_alb.png').convert('RGB')).astype(float);h=a.shape[0];p=h/44;k=int(4*p);m=int(40*p);o=a[h-m:].copy();f=np.linspace(0,1,k)[::-1][:,None,None]
o[:k]=o[:k]*(1-f)+a[h-m-k+k:h-m+k]*f if False else o[:k]
# nối mép: 4 m đầu trên (y 36..40) trộn dần sang phần ngay dưới y=0 của lần lặp sau là y 40..44 -> đáy ảnh (y 0..4)
o[-k:]=o[-k:]*np.linspace(1,0,k)[:,None,None]+a[h-m-k:h-m]*np.linspace(0,1,k)[:,None,None]
Image.fromarray(o.clip(0,255).astype('uint8')).resize((1024,2048),3).save(O+'road.jpg',quality=85)
s=Image.open('sky8k.png' if os.path.exists('sky8k.png') else 'b360.png').convert('RGB')
if not os.path.exists('sky8k.png'):s=s.resize((8192,2048)).crop((0,int(2048*(2/90)),8192,int(2048*(56/90))))
w,h=s.size;s.crop((0,0,w//2,h)).save(O+'skyL.jpg',quality=86);s.crop((w//2,0,w,h)).save(O+'skyR.jpg',quality=86);print(w,h)
