// Vật liệu nhẹ cho GPU điện thoại: tone map ngay trong shader, đường và nước phản chiếu bằng công thức thay cho PBR.
import * as T from 'three';

/** ACES kèm chỉnh màu giống hậu kỳ, dùng khi vẽ thẳng ra màn hình. */
T.ShaderChunk.tonemapping_pars_fragment = T.ShaderChunk.tonemapping_pars_fragment.replace('vec3 CustomToneMapping( vec3 color ) { return color; }', `vec3 CustomToneMapping( vec3 color ) {
vec3 c=max(color,vec3(0.))*toneMappingExposure/.6;c=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777)*c;vec3 x=c*(c+.0245786)-.000090537,y=c*(.983729*c+.432951)+.238081;c=clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*(x/y),0.,1.);
c=mix(c,c*c*(3.-2.*c),.18);float l=dot(c,vec3(.2126,.7152,.0722));c=mix(vec3(l),c,1.2);return clamp(c+mix(vec3(-.008,0.,.02),vec3(.018,.006,-.014),l)*smoothstep(0.,.04,l),0.,1.);}`);
export const OUT = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';

const SKY = `uniform vec3 uSun;vec3 skyCol(vec3 r){float h=sqrt(clamp(r.y,0.,1.));float a=max(dot(normalize(r.xz+1e-4),normalize(uSun.xz)),0.);vec3 c=mix(vec3(.95,.62,.5),vec3(.16,.27,.55),h);return c+vec3(2.6,1.35,.6)*pow(a,10.)*exp(-r.y*3.2);}\n`;
const vary = (s: any, extra = '', body = '') => { s.vertexShader = 'varying vec3 vWp;' + extra + '\n' + s.vertexShader.replace('#include <fog_vertex>', '#include <fog_vertex>\nvWp=(modelMatrix*vec4(transformed,1.)).xyz;' + body); };

/** Mặt đường ướt nhẹ. occ: 1 ngoài trời, 0 trong hầm. */
export function slick(map: T.Texture, wet: T.Texture, sun: T.Vector3) {
  const m = new T.MeshLambertMaterial({ map, color: '#c4c2c8' });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uWet: { value: wet }, uSun: { value: sun } }); vary(s, 'attribute float occ;varying float vO;', 'vO=occ;');
    s.fragmentShader = 'varying vec3 vWp;varying float vO;uniform sampler2D uWet;' + SKY + s.fragmentShader.replace('#include <opaque_fragment>', `{vec3 V=normalize(vWp-cameraPosition);vec4 w=texture2D(uWet,vMapUv);vec3 N=normalize(vec3((w.r-.5)*.05,1.,(w.b-.5)*.05));vec3 R=reflect(V,N);R.y=abs(R.y);float f=pow(1.-clamp(-V.y,0.,1.),4.);float g=1.-w.g;
vec3 c=skyCol(R)*f*(.16+.5*g);float a=max(dot(normalize(R.xz),normalize(uSun.xz)),0.);c+=vec3(3.4,1.9,.9)*pow(a,70.)*exp(-abs(R.y-.15)*7.)*(.1+g*.85);
float d=smoothstep(.0,.12,fract(vMapUv.y*5.))*(1.-smoothstep(.55,.67,fract(vMapUv.y*5.)));vec3 t=(vec3(1.5,.8,.35)*exp(-pow((vMapUv.x-.27)*9.,2.))+vec3(.35,1.,1.7)*exp(-pow((vMapUv.x-.73)*9.,2.)))*d*(.1+g*.5);
outgoingLight=mix(diffuseColor.rgb*vec3(.55,.6,.72)+t,outgoingLight+c,vO);}
#include <opaque_fragment>`);
  };
  return m;
}
export function waterMat(rip: T.Texture, sun: T.Vector3) {
  const m = new T.MeshBasicMaterial({ color: '#0d4552' }), u = { value: 0 };
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uRip: { value: rip }, uSun: { value: sun }, uT: u }); vary(s);
    s.fragmentShader = 'varying vec3 vWp;uniform sampler2D uRip;uniform float uT;' + SKY + s.fragmentShader.replace('#include <opaque_fragment>', `{vec3 D=vWp-cameraPosition;float L=length(D);vec3 V=D/L;vec2 n=texture2D(uRip,vWp.xz*.034+vec2(uT*.02,uT*.013)).rg+texture2D(uRip,vWp.zx*.011-vec2(uT*.008,uT*.011)).rg-1.;float k=.42/(1.+L*.006);vec3 N=normalize(vec3(n.x*k,1.,n.y*k));vec3 R=reflect(V,N);R.y=abs(R.y);
float f=.04+.96*pow(1.-clamp(-dot(V,N),0.,1.),4.);outgoingLight=mix(outgoingLight*(1.+n.x*.5),skyCol(R)*vec3(.62,.78,.95),f*.72);float a=max(dot(R,normalize(uSun)),0.);outgoingLight+=vec3(5.,2.8,1.3)*pow(a,140.)+vec3(.9,.45,.2)*pow(a,14.)*.4;}
#include <opaque_fragment>`);
  };
  return { m, u };
}
