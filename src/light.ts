// Vật liệu nhẹ cho GPU điện thoại: tone map ngay trong shader, đường và nước phản chiếu bằng công thức thay cho PBR.
import * as T from 'three';
import type { Mood } from './mood.ts';

/** ACES kèm chỉnh màu giống hậu kỳ, dùng khi vẽ thẳng ra màn hình. */
T.ShaderChunk.tonemapping_pars_fragment = T.ShaderChunk.tonemapping_pars_fragment.replace('vec3 CustomToneMapping( vec3 color ) { return color; }', `vec3 CustomToneMapping( vec3 color ) {
vec3 c=max(color,vec3(0.))*toneMappingExposure/.6;c=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777)*c;vec3 x=c*(c+.0245786)-.000090537,y=c*(.983729*c+.432951)+.238081;c=clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*(x/y),0.,1.);
c=mix(c,c*c*(3.-2.*c),.18);float l=dot(c,vec3(.2126,.7152,.0722));c=mix(vec3(l),c,1.2);return clamp(c+mix(vec3(-.008,0.,.02),vec3(.018,.006,-.014),l)*smoothstep(0.,.04,l),0.,1.);}`);
export const OUT = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';

const SKY = `uniform vec3 uSun,uH,uZ,uG;vec3 skyCol(vec3 r){float h=sqrt(clamp(r.y,0.,1.));float a=max(dot(normalize(r.xz+1e-4),normalize(uSun.xz)),0.);return mix(uH,uZ,h)+uG*pow(a,10.)*exp(-r.y*3.2);}\n`;
const skyU = (m: Mood) => ({ uSun: { value: m.low }, uH: { value: new T.Vector3(...m.H) }, uZ: { value: new T.Vector3(...m.Z) }, uG: { value: new T.Vector3(...m.G) } });
const vary = (s: any, extra = '', body = '') => { s.vertexShader = 'varying vec3 vWp;' + extra + '\n' + s.vertexShader.replace('#include <fog_vertex>', '#include <fog_vertex>\nvWp=(modelMatrix*vec4(transformed,1.)).xyz;' + body); };

/** Mặt đường ướt nhẹ. occ: 1 ngoài trời, 0 trong hầm. */
export function slick(map: T.Texture, wet: T.Texture, md: Mood) {
  const m = new T.MeshLambertMaterial({ map, color: md.road });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uWet: { value: wet }, uSp: { value: md.spec }, uLamp: { value: md.lamp } }, skyU(md)); vary(s, 'attribute float occ;attribute float lit;attribute vec2 rub;varying float vO;varying vec2 vL;varying vec2 vR;', 'vO=occ;vR=rub;vL=vec2(position.x*0.+lit,uv.y*40.);');
    s.fragmentShader = 'varying vec3 vWp;varying float vO;varying vec2 vL;varying vec2 vR;uniform sampler2D uWet;uniform float uSp,uLamp;' + SKY + s.fragmentShader.replace('#include <opaque_fragment>', `{float rx=abs(vMapUv.x-vR.x);outgoingLight*=1.-vR.y*.4*(exp(-pow((rx-.045)*30.,2.))+.45*exp(-rx*rx*90.));vec3 V=normalize(vWp-cameraPosition);vec4 w=texture2D(uWet,vMapUv);vec3 N=normalize(vec3((w.r-.5)*.05,1.,(w.b-.5)*.05));vec3 R=reflect(V,N);R.y=abs(R.y);float f=pow(1.-clamp(-V.y,0.,1.),4.);float g=1.-w.g;
vec3 c;
#ifdef LITE
c=uH*f*(.12+.4*g);
#else
c=skyCol(R)*f*(.16+.5*g);float a=max(dot(normalize(R.xz),normalize(uSun.xz)),0.);c+=uG*1.4*pow(a,70.)*exp(-abs(R.y-.15)*7.)*(.1+g*.85)*uSp;
#endif
// vũng sáng đèn đường: đèn so le hai bên, mỗi bên cách 84 m
{float q=mod(vL.y,84.);vec2 e=vec2(min(abs(q-20.),84.-abs(q-20.)),vMapUv.x-.16),h=vec2(abs(q-62.),vMapUv.x-.84);e.x=min(e.x,abs(q-104.));float l=exp(-e.x*e.x/210.-e.y*e.y*9.)+exp(-h.x*h.x/210.-h.y*h.y*9.);c+=vec3(1.,.68,.36)*l*uLamp*vL.x*(diffuseColor.rgb*2.6+f*g*1.2+.035);}
float d=smoothstep(.0,.12,fract(vMapUv.y*5.))*(1.-smoothstep(.55,.67,fract(vMapUv.y*5.)));vec3 t=(vec3(1.5,.8,.35)*exp(-pow((vMapUv.x-.27)*9.,2.))+vec3(.35,1.,1.7)*exp(-pow((vMapUv.x-.73)*9.,2.)))*d*(.1+g*.5);
outgoingLight=mix(diffuseColor.rgb*vec3(.55,.6,.72)+t,outgoingLight+c,vO);}
#include <opaque_fragment>`);
  };
  lite.add(m); return m;
}
/** Vật liệu có bản rút gọn cho GPU yếu. */
const lite = new Set<T.Material>();
export function setLite(on: boolean) { for (const m of lite) if (!!m.defines?.LITE !== on) { m.defines = on ? { LITE: 1 } : {}; m.needsUpdate = true; } }
export const dropLite = () => lite.clear();
export function waterMat(rip: T.Texture, md: Mood) {
  const m = new T.MeshBasicMaterial({ color: md.water }), u = { value: 0 };
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uRip: { value: rip }, uSp: { value: md.spec }, uT: u }, skyU(md)); vary(s);
    s.fragmentShader = 'varying vec3 vWp;uniform sampler2D uRip;uniform float uT,uSp;' + SKY + s.fragmentShader.replace('#include <opaque_fragment>', `{vec3 D=vWp-cameraPosition;float L=length(D);vec3 V=D/L;vec2 n=texture2D(uRip,vWp.xz*.034+vec2(uT*.02,uT*.013)).rg+texture2D(uRip,vWp.zx*.011-vec2(uT*.008,uT*.011)).rg-1.;float k=.42/(1.+L*.006);vec3 N=normalize(vec3(n.x*k,1.,n.y*k));vec3 R=reflect(V,N);R.y=abs(R.y);
float f=.04+.96*pow(1.-clamp(-dot(V,N),0.,1.),4.);outgoingLight=mix(outgoingLight*(1.+n.x*.5),skyCol(R)*vec3(.62,.78,.95),f*.72);float a=max(dot(R,normalize(uSun)),0.);outgoingLight+=(uG*2.+uSp*.3)*pow(a,140.)*uSp+uG*.35*pow(a,14.)*.4*uSp;}
#include <opaque_fragment>`);
  };
  return { m, u };
}

/** Đá: phủ ảnh vân đá theo tọa độ thế giới, không cần UV. */
export function rocky(tex: T.Texture, scale: number, o: T.MeshLambertMaterialParameters = {}) {
  const m = new T.MeshLambertMaterial({ vertexColors: true, ...o });
  m.onBeforeCompile = s => { s.uniforms.uRock = { value: tex }; vary(s, 'varying vec3 vWn;', 'vec3 on=objectNormal;\n#ifdef USE_INSTANCING\non=mat3(instanceMatrix)*on;\n#endif\nvWn=normalize(mat3(modelMatrix)*on);'); s.fragmentShader = 'varying vec3 vWp;varying vec3 vWn;uniform sampler2D uRock;\n' + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>\n{vec3 n=abs(vWn);n/=n.x+n.y+n.z;vec3 q=vWp*${scale};float t=texture2D(uRock,q.zy).r*n.x+texture2D(uRock,q.xz).r*n.y+texture2D(uRock,q.xy).r*n.z;diffuseColor.rgb*=t*1.45;}`); };
  return m;
}
/** Xe và đồ vật gộp: fl = 1 là vùng sơn (nhận màu riêng), fl = 2 là đèn tự sáng. */
export function carMat<M extends T.MeshStandardMaterial | T.MeshLambertMaterial>(m: M): M {
  m.vertexColors = true; m.onBeforeCompile = s => {
    s.vertexShader = 'attribute float fl;varying float vF;\n' + s.vertexShader.replace('#include <color_vertex>', 'vColor=color;\n#ifdef USE_INSTANCING_COLOR\nif(fl>.5&&fl<1.5)vColor.rgb*=instanceColor;\n#endif\nvF=fl;');
    s.fragmentShader = 'varying float vF;\n' + s.fragmentShader.replace('#include <opaque_fragment>', 'if(vF>1.5)outgoingLight=vColor.rgb;\n#include <opaque_fragment>');
  }; return m;
}
