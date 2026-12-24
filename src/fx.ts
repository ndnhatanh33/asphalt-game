// Hiệu ứng gắn với xe: vệt đèn, vết lốp, vòng sóng xung kích, ánh đèn hắt xuống đường.
import * as T from 'three';
import { OUT } from './light.ts';
import type { Car } from './car.ts';

/** Vệt sáng kéo dài sau đèn hậu. */
export class Trail {
  mesh: T.Mesh; private n = 46; private pos: Float32Array; private al: Float32Array; private pts: { x: number; y: number; z: number; rx: number; rz: number; a: number }[] = []; mat: T.ShaderMaterial;
  constructor(private w: number) {
    this.pos = new Float32Array(this.n * 6); this.al = new Float32Array(this.n * 2); const g = new T.BufferGeometry(), ix: number[] = [];
    g.setAttribute('position', new T.BufferAttribute(this.pos, 3)); g.setAttribute('al', new T.BufferAttribute(this.al, 1)); for (let i = 0; i < this.n - 1; i++) { const a = i * 2; ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } g.setIndex(ix);
    this.mat = new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, uniforms: { c: { value: new T.Color('#ff2010') } }, vertexShader: 'attribute float al;varying float a;void main(){a=al;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'uniform vec3 c;varying float a;void main(){gl_FragColor=vec4(c*a,1.);' + OUT + '}' });
    this.mesh = new T.Mesh(g, this.mat); this.mesh.frustumCulled = false;
  }
  clear() { this.pts.length = 0; }
  push(x: number, y: number, z: number, rx: number, rz: number, a: number) {
    this.pts.unshift({ x, y, z, rx, rz, a }); if (this.pts.length > this.n) this.pts.pop();
    for (let i = 0; i < this.n; i++) { const p = this.pts[Math.min(i, this.pts.length - 1)], w = this.w * (1 - i / this.n * .6), f = i < this.pts.length ? (1 - i / this.n) ** 1.6 * p.a : 0; this.pos.set([p.x - p.rx * w, p.y, p.z - p.rz * w, p.x + p.rx * w, p.y + .04, p.z + p.rz * w], i * 6); this.al[i * 2] = this.al[i * 2 + 1] = f; }
    this.mesh.geometry.attributes.position.needsUpdate = this.mesh.geometry.attributes.al.needsUpdate = true;
  }
}

export class Skids {
  mesh: T.Mesh; private n = 420; private i = 0; private last: (number[] | null)[] = [null, null]; private pos: Float32Array;
  constructor() {
    this.pos = new Float32Array(this.n * 12); const ix: number[] = []; for (let i = 0; i < this.n; i++) { const a = i * 4; ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(this.pos, 3)); g.setIndex(ix); this.mesh = new T.Mesh(g, new T.MeshBasicMaterial({ color: '#08080a', transparent: true, opacity: .5, depthWrite: false, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3 })); this.mesh.frustumCulled = false;
  }
  clear() { this.pos.fill(0); this.last = [null, null]; this.mesh.geometry.attributes.position.needsUpdate = true; }
  add(car: Car, on: boolean, h: number) {
    const fx = Math.sin(h), fz = -Math.cos(h); let ch = false;
    [-1, 1].forEach((sd, k) => {
      if (!on) { this.last[k] = null; return; } const x = car.x - fx * 1.4 - fz * sd * .85, z = car.z - fz * 1.4 + fx * sd * .85, c = [x + -car.p.tz * .15, car.y + .03, z + car.p.tx * .15, x - -car.p.tz * .15, car.y + .03, z - car.p.tx * .15], l = this.last[k];
      if (!l) { this.last[k] = c; return; } if (Math.hypot(c[0] - l[0], c[2] - l[2]) < .9) return; this.pos.set([...l, ...c], (this.i++ % this.n) * 12); this.last[k] = c; ch = true;
    });
    if (ch) this.mesh.geometry.attributes.position.needsUpdate = true;
  }
}

/** Sơn xe: thêm dải sáng chạy dọc thân, như đèn đường lướt qua. */
export function glossy(m: T.MeshPhysicalMaterial) {
  const u = { uS: { value: 0 }, uF: { value: new T.Vector3(0, 0, -1) }, uA: { value: 1 } };
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u);
    s.fragmentShader = 'uniform float uS,uA;uniform vec3 uF;\n' + s.fragmentShader.replace('#include <opaque_fragment>', `{vec3 V=normalize(vViewPosition);vec3 r=inverseTransformDirection(reflect(-V,normalize(normal)),viewMatrix);float up=smoothstep(.04,.35,r.y);
float f=.12+.88*pow(1.-clamp(dot(V,normalize(normal)),0.,1.),3.);float q=(uS+7.*dot(r,uF)/max(r.y,.12))/26.;float side=dot(r,vec3(-uF.z,0.,uF.x))/max(r.y,.12);
float b=pow(.5+.5*cos(q*6.2832),34.)*exp(-side*side*.35);outgoingLight+=f*up*b*uA*vec3(2.6,2.2,1.7);}
#include <opaque_fragment>`);
  };
  return u;
}
