from PIL import Image,ImageFilter,ImageDraw
import numpy as np,os
a=np.asarray(Image.open('road_raw.png').convert('RGB')).astype(float);h=a.shape[0];p=h/44;k=int(4*p);m=int(40*p)
o=a[h-m:].copy()          # y 0..40 (đáy ảnh = y0)
f=np.linspace(0,1,k)[:,None,None];ex=a[h-m-k:h-m]   # y 40..44
o[-k:]=o[-k:]*(1-f)+ex*f
Image.fromarray(o.clip(0,255).astype('uint8')).resize((1024,2048),3).save('../site2/road.jpg',quality=86)
s=Image.new('L',(192,256),0);d=ImageDraw.Draw(s);d.rounded_rectangle((192*.5-32,128-73,192*.5+32,128+73),14,fill=255);s=s.filter(ImageFilter.GaussianBlur(7)).point(lambda v:int(v*.9))
i=Image.new('RGBA',s.size,(0,0,0,0));i.putalpha(s);i.save('../site2/shadow.png')
if os.path.exists('back.png'):Image.open('back.png').convert('RGB').save('../site2/back.jpg',quality=88)
else:Image.open('back_lo.png').convert('RGB').save('../site2/back.jpg')
if os.path.exists('b360.png'):Image.open('b360.png').convert('RGB').save('../site2/b360.jpg',quality=86)
import bpy
im=bpy.data.images.load(os.path.abspath('env.hdr'));w,h=im.size;x=np.array(im.pixels[:]).reshape(h,w,4);x=np.roll(x,-w//4,1);x[...,:3]=np.minimum(x[...,:3],40)
n=bpy.data.images.new('e',w,h,float_buffer=True);n.pixels=x.ravel().tolist();n.file_format='HDR';n.filepath_raw=os.path.abspath('../site2/env.hdr');n.save()
