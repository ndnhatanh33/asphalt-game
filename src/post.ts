// Hậu kỳ: HDR, bloom, tia nắng, nhòe tốc độ, chỉnh màu, làm nét. Viết gọn để chạy được trên GPU điện thoại.
import * as T from 'three';

const VS = 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}';
const pass = (fs: string, u: Record<string, T.IUniform>, add = false) => new T.ShaderMaterial({ vertexShader: VS, fragmentShader: fs, uniforms: u, depthTest: false, depthWrite: false, toneMapped: false, blending: add ? T.AdditiveBlending : T.NoBlending, transparent: add });

export class Post {
  readonly u = {
    a: { value: null as T.Texture | null }, b: { value: null as T.Texture | null }, px: { value: new T.Vector2() }, bloom: { value: .5 }, blur: { value: 0 }, ca: { value: 0 }, sun: { value: new T.Vector3() },
    flash: { value: new T.Color(0, 0, 0) }, time: { value: 0 }, exposure: { value: .98 }, sharp: { value: .4 }, wob: { value: 0 },
  };
  private scene!: T.WebGLRenderTarget; private mips: T.WebGLRenderTarget[] = []; private q: T.Mesh; private cam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1); private s = new T.Scene();
  private bright = pass('varying vec2 v;uniform sampler2D a;uniform vec2 px;void main(){vec3 c=vec3(0.);for(int i=0;i<4;i++){vec2 o=vec2(i<2?-1.:1.,(i==0||i==2)?-1.:1.);c+=min(texture2D(a,v+o*px).rgb,vec3(5.));}c*=.25;float l=max(c.r,max(c.g,c.b));gl_FragColor=vec4(c*smoothstep(1.1,3.,l),1.);}', { a: { value: null }, px: { value: new T.Vector2() } });
  private down = pass('varying vec2 v;uniform sampler2D a;uniform vec2 px;void main(){vec3 c=texture2D(a,v).rgb*.4;for(int i=0;i<4;i++){vec2 o=vec2(i<2?-1.:1.,(i==0||i==2)?-1.:1.);c+=texture2D(a,v+o*px*1.2).rgb*.15;}gl_FragColor=vec4(c,1.);}', { a: { value: null }, px: { value: new T.Vector2() } });
  private up = pass('varying vec2 v;uniform sampler2D a;uniform vec2 px;void main(){vec3 c=vec3(0.);for(int i=0;i<4;i++){vec2 o=vec2(i<2?-1.:1.,(i==0||i==2)?-1.:1.);c+=texture2D(a,v+o*px).rgb*.25;}gl_FragColor=vec4(c,1.);}', { a: { value: null }, px: { value: new T.Vector2() } }, true);
  private final: T.ShaderMaterial; private bloomOn = true;

  constructor(private R: T.WebGLRenderer) {
    this.final = pass(`varying vec2 v;uniform sampler2D a,b;uniform vec2 px;uniform float bloom,blur,ca,time,exposure,sharp,wob;uniform vec3 sun,flash;
float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
vec3 aces(vec3 c){c*=exposure/.6;c=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777)*c;vec3 x=c*(c+.0245786)-.000090537,y=c*(.983729*c+.432951)+.238081;return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*(x/y),0.,1.);}
void main(){vec2 c0=vec2(.5,.46),d=v-c0;float r=length(d);vec2 w=v;
if(wob>0.){float k=abs(r-(1.-wob)*.9);w+=normalize(d)*.02*wob*smoothstep(.12,0.,k);}
vec3 c;float m=blur*smoothstep(.16,.75,r);
if(blur>.004){vec3 s=vec3(0.);float j=h(v*913.+time);for(int i=0;i<8;i++){float t=(float(i)+j)/8.;s+=min(texture2D(a,w-d*m*t).rgb,vec3(8.));}c=s/8.;vec3 n=texture2D(a,w).rgb;c=mix(n,c,smoothstep(.12,.3,r));}
else{c=texture2D(a,w).rgb;vec3 n=(min(texture2D(a,w+vec2(px.x,0.)).rgb,vec3(4.))+min(texture2D(a,w-vec2(px.x,0.)).rgb,vec3(4.))+min(texture2D(a,w+vec2(0.,px.y)).rgb,vec3(4.))+min(texture2D(a,w-vec2(0.,px.y)).rgb,vec3(4.)))*.25;vec3 e=min(c,vec3(4.));c=max(c+clamp((e-n)*sharp*1.6,-.12,.12),vec3(0.));}
if(ca>.001){c.r=mix(c.r,texture2D(a,w-d*ca*r).r,.85);c.b=mix(c.b,texture2D(a,w+d*ca*r).b,.85);}
if(bloom>0.){c+=texture2D(b,w).rgb*bloom;if(sun.z>.01){vec2 st=(sun.xy-v)/10.;vec3 g=vec3(0.);vec2 p=v+st*h(v*517.);float k=1.;for(int i=0;i<9;i++){g+=texture2D(b,p).rgb*k;p+=st;k*=.88;}c+=g*sun.z*.0045*vec3(1.,.8,.55);}}
c+=flash*(.3+r);c=aces(c);
c=mix(c,c*c*(3.-2.*c),.18);float l=dot(c,vec3(.2126,.7152,.0722));c=mix(vec3(l),c,1.2);c+=mix(vec3(-.008,.0,.02),vec3(.018,.006,-.014),l);
c*=1.-.34*smoothstep(.35,.95,r);c=clamp(c,0.,1.);c=mix(c*12.92,1.055*pow(c,vec3(1./2.4))-.055,step(.0031308,c));gl_FragColor=vec4(c+(h(v+time)-.5)/255.,1.);}`, this.u);
    this.q = new T.Mesh(new T.PlaneGeometry(2, 2), this.final); this.q.frustumCulled = false; this.s.add(this.q);
  }
  drop() { this.scene?.dispose(); this.mips.forEach(m => m.dispose()); }
  get target() { return this.scene; }
  resize(w: number, h: number, samples: number, bloom: boolean) {
    this.scene?.dispose(); this.mips.forEach(m => m.dispose()); this.bloomOn = bloom; w = Math.max(2, w | 0); h = Math.max(2, h | 0);
    this.scene = new T.WebGLRenderTarget(w, h, { type: T.HalfFloatType, samples });
    this.mips = [4, 8, 16, 32, 64].map(k => new T.WebGLRenderTarget(Math.max(1, w / k | 0), Math.max(1, h / k | 0), { type: T.HalfFloatType, depthBuffer: false }));
    this.u.px.value.set(1 / w, 1 / h); this.u.bloom.value = bloom ? .11 : 0;
  }
  private blit(m: T.ShaderMaterial, src: T.WebGLRenderTarget | null, to: T.WebGLRenderTarget | null) { if (src) { m.uniforms.a.value = src.texture; m.uniforms.px.value.set(1 / src.width, 1 / src.height); } this.q.material = m; this.R.setRenderTarget(to); this.R.render(this.s, this.cam); }
  render(S: T.Scene, cam: T.Camera) {
    const R = this.R; R.setRenderTarget(this.scene); R.render(S, cam);
    const info = { calls: R.info.render.calls, triangles: R.info.render.triangles }, ac = R.autoClear;
    if (this.bloomOn) {
      this.blit(this.bright, this.scene, this.mips[0]); for (let i = 1; i < 5; i++) this.blit(this.down, this.mips[i - 1], this.mips[i]);
      R.autoClear = false; for (let i = 4; i > 0; i--) this.blit(this.up, this.mips[i], this.mips[i - 1]); R.autoClear = ac;
    }
    this.u.a.value = this.scene.texture; this.u.b.value = this.mips[0].texture; this.q.material = this.final; R.setRenderTarget(null); R.render(this.s, this.cam); return info;
  }
}
