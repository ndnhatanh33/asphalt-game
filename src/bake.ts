// Gộp cảnh tĩnh: hàng trăm mảnh nhỏ nhiều vật liệu -> vài chục khối dùng chung MỘT vật liệu.
// Trên điện thoại, chi phí mỗi lệnh vẽ lớn hơn nhiều so với số tam giác, nên đây là chỗ quyết định FPS.
import * as T from 'three';
import { picture } from './tex.ts';

export interface Lod { m: T.Object3D; x: number; z: number; r: number }
const S = 768, GAIN = 8, EM = 40;

/** Mỗi mặt phẳng 4 cạnh được viết thành 6 đỉnh; gộp các đỉnh trùng gần nhau để GPU khỏi tính lặp. */
export function quads(g: T.BufferGeometry) {
  const A = Object.entries(g.attributes) as [string, T.BufferAttribute][], n = g.attributes.position.count, to = new Uint32Array(n), keep: number[] = [];
  for (let i = 0; i < n; i++) { let hit = -1; for (let k = keep.length - 1; k >= 0 && k > keep.length - 7 && hit < 0; k--) { const j = keep[k]; if (A.every(([, a]) => { for (let e = 0; e < a.itemSize; e++) if (Math.abs(a.array[i * a.itemSize + e] - a.array[j * a.itemSize + e]) > 1e-4) return false; return true; })) hit = k; } if (hit < 0) { hit = keep.length; keep.push(i); } to[i] = hit; }
  if (keep.length > n * .97) return; const ix = g.index ? Array.from(g.index.array, i => to[i]) : Array.from(to);
  for (const [k, a] of A) { const v = new Float32Array(keep.length * a.itemSize); keep.forEach((j, i) => { for (let e = 0; e < a.itemSize; e++) v[i * a.itemSize + e] = a.array[j * a.itemSize + e]; }); g.setAttribute(k, new T.BufferAttribute(v, a.itemSize)); } g.setIndex(ix);
}

/** aux = [lớp ảnh, lớp ảnh phát sáng, độ sáng x40, mức tự sáng 0..255]; màu lưu 16 bit, nhân 8. */
function shared(arr: { value: T.DataArrayTexture | null }, win: boolean, alpha: boolean) {
  const m = new T.MeshLambertMaterial({ vertexColors: true, side: alpha ? T.FrontSide : T.DoubleSide, alphaTest: alpha ? .42 : 0 }); if (win) m.defines = { WIN: 1 };
  m.onBeforeCompile = s => {
    s.uniforms.uArr = arr; s.vertexShader = 'attribute vec2 tuv;attribute vec4 aux;varying vec2 vU;varying vec4 vA;\n' + s.vertexShader.replace('#include <color_vertex>', `vColor=color*${GAIN}.;vU=tuv;vA=vec4(aux.xy,aux.z/${EM}.,aux.w/255.);`);
    s.fragmentShader = 'precision highp sampler2DArray;uniform sampler2DArray uArr;varying vec2 vU;varying vec4 vA;\n' + s.fragmentShader.replace('#include <map_fragment>', `vec4 tA=texture(uArr,vec3(vU,vA.x));diffuseColor${alpha ? '' : '.rgb'}*=tA${alpha ? '' : '.rgb'};`).replace('#include <opaque_fragment>', `vec3 tE=tA.rgb;
#ifdef WIN
if(vA.y!=vA.x)tE=textureGrad(uArr,vec3(vU,vA.y),dFdx(vU),dFdy(vU)).rgb;
#endif
outgoingLight=mix(outgoingLight,diffuseColor.rgb,vA.w)+tE*vA.z;
#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'bake' + win + alpha; return m;
}
const flip = (t: T.Texture | null) => { const c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d', { willReadFrequently: true })!; if (t) { if (t.flipY) { x.translate(0, S); x.scale(1, -1); } x.drawImage(picture(t), 0, 0, S, S); } else { x.fillStyle = '#fff'; x.fillRect(0, 0, S, S); } return x.getImageData(0, 0, S, S).data; };

interface Out { p: number[]; n: number[]; u: number[]; c: number[]; a: number[]; ix: number[]; far: number; cast: boolean }
const plain = T.Material.prototype.onBeforeCompile;
/** Vật thể có gộp được không. Giữ riêng: trong suốt, shader riêng, vàng phản chiếu. */
const can = (o: T.Object3D): o is T.Mesh<T.BufferGeometry, T.MeshLambertMaterial> => {
  if (!(o instanceof T.Mesh) || Array.isArray(o.material) || o.userData.keep) return false; const m = o.material as T.MeshStandardMaterial;
  if (m.transparent || m.onBeforeCompile !== plain || m.name.startsWith('gold') || !/Lambert|Basic|Standard/.test(m.type) || m.normalMap || m.fog === false) return false;
  const g = o.geometry as T.BufferGeometry; if (g.boundingSphere?.radius === Infinity) return false; g.computeBoundingSphere(); return g.boundingSphere!.radius < 700;
};
export function bake(root: T.Object3D, lod: Lod[], made: T.Texture[], cast: boolean) {
  root.updateMatrixWorld(true); const list: T.Mesh<T.BufferGeometry, T.MeshLambertMaterial>[] = []; root.traverse(o => { if (can(o)) list.push(o); });
  const layers: (T.Texture | null)[] = [null], layer = (t: T.Texture | null | undefined) => { if (!t) return 0; let i = layers.indexOf(t); if (i < 0) i = layers.push(t) - 1; return i; };
  const cells = new Map<string, Out>(), done = new Set<T.BufferGeometry>(), range = new Map(lod.map(l => [l.m, l.r - ((l.m as T.InstancedMesh).boundingSphere?.radius ?? 0)])), M = new T.Matrix4(), N = new T.Matrix3(), v = new T.Vector3(), C = new T.Color(), I = new T.Color(); let win = false;
  for (const o of list) {
    const g = o.geometry, m = o.material as any, inst = o instanceof T.InstancedMesh ? o : null; if (!done.has(g)) { done.add(g); if (!g.index) quads(g); }
    const basic = m.type === 'MeshBasicMaterial', tree = m.alphaTest > 0, La = layer(m.map), Le = m.emissiveMap ? layer(m.emissiveMap) : La, em: T.Color | undefined = m.emissive, ei = basic || !em ? 0 : m.emissiveIntensity * Math.max(em.r, em.g, em.b), glow = !basic && !m.emissiveMap && ei > 0; if (Le !== La) win = true;
    const far = range.get(o) ?? 1150, near = far < 700, P = g.attributes.position, G = g.attributes.normal, U = g.attributes.uv, K = m.vertexColors ? g.attributes.color : null, size = tree ? 260 : near ? 170 : 280;
    for (let q = 0; q < (inst?.count ?? 1); q++) {
      if (inst) { inst.getMatrixAt(q, M); M.premultiply(o.matrixWorld); if (inst.instanceColor) inst.getColorAt(q, I); else I.setRGB(1, 1, 1); } else { M.copy(o.matrixWorld); I.setRGB(1, 1, 1); }
      N.getNormalMatrix(M); v.copy(g.boundingSphere!.center).applyMatrix4(M); const key = [tree ? 'T' : near ? 'n' : far < 1000 ? 'm' : 'f', Math.floor(v.x / size), Math.floor(v.z / size)].join(), b = cells.get(key) ?? cells.set(key, { p: [], n: [], u: [], c: [], a: [], ix: [], far: 0, cast: false }).get(key)!, base = b.p.length / 3; b.far = Math.max(b.far, far); b.cast ||= o.castShadow;
      for (let i = 0; i < P.count; i++) {
        v.fromBufferAttribute(P, i).applyMatrix4(M); b.p.push(v.x, v.y, v.z); if (G) { v.fromBufferAttribute(G, i).applyMatrix3(N); const l = v.length() || 1, w = tree ? .9 : 1; b.n.push(v.x / l * w, v.y / l * w, v.z / l * w); } else b.n.push(0, 1, 0);
        if (U) b.u.push(U.getX(i), U.getY(i)); else b.u.push(0, 0); C.copy(m.color).multiply(I); if (K) { C.r *= K.getX(i); C.g *= K.getY(i); C.b *= K.getZ(i); } let lum = basic ? 1 : 0;
        if (glow) { if (ei > 1) { C.copy(em!).multiplyScalar(m.emissiveIntensity); lum = 1; } else lum = ei * .7; } b.c.push(C.r, C.g, C.b); b.a.push(La, Le, m.emissiveMap ? Math.min(255, ei * EM) : 0, lum * 255);
      }
      if (g.index) for (let i = 0; i < g.index.count; i++) b.ix.push(base + g.index.getX(i)); else for (let i = 0; i < P.count; i++) b.ix.push(base + i);
    }
    o.removeFromParent();
  }
  { const gone = new Set<T.Object3D>(list); for (let i = lod.length; i--;) if (gone.has(lod[i].m)) lod.splice(i, 1); for (const g of done) g.dispose(); list.length = 0; done.clear(); range.clear(); }   // hàm nạp lại ảnh giữ cả khung này trong bộ nhớ nên phải tự dọn
  const pack = () => { const data = new Uint8Array(S * S * 4 * layers.length); layers.forEach((t, i) => data.set(flip(t), i * S * S * 4)); return data; }, tex = new T.DataArrayTexture(pack(), S, S, layers.length); tex.userData.refill = () => { if (!tex.image.data) (tex.image as any).data = pack(); tex.needsUpdate = true; };   // nạp lại sau khi mất card đồ họa
  tex.colorSpace = T.SRGBColorSpace; tex.wrapS = tex.wrapT = T.RepeatWrapping; tex.minFilter = T.LinearMipmapLinearFilter; tex.magFilter = T.LinearFilter; tex.generateMipmaps = true; tex.anisotropy = 4; tex.needsUpdate = true; tex.onUpdate = () => { (tex.image as any).data = null; }; made.push(tex);
  const arr = { value: tex }, solid = shared(arr, win, false), leaf = shared(arr, false, true), i8 = (a: number[]) => { const r = new Int8Array(a.length / 3 * 4); for (let i = 0, j = 0; i < a.length; i += 3, j += 4) for (let e = 0; e < 3; e++) r[j + e] = Math.round(a[i + e] * 127); return r; }, u16 = (a: number[]) => { const r = new Uint16Array(a.length / 3 * 4); for (let i = 0, j = 0; i < a.length; i += 3, j += 4) for (let e = 0; e < 3; e++) r[j + e] = Math.min(65535, a[i + e] / GAIN * 65535); for (let j = 3; j < r.length; j += 4) r[j] = 65535 / GAIN; return r; };
  for (const [k, b] of cells) {
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(b.p, 3)); g.setAttribute('normal', new T.BufferAttribute(i8(b.n), 4, true)); g.setAttribute('tuv', new T.Float32BufferAttribute(b.u, 2)); g.setAttribute('color', new T.BufferAttribute(u16(b.c), 4, true)); g.setAttribute('aux', new T.BufferAttribute(new Uint8Array(b.a), 4)); g.setIndex(b.ix); g.computeBoundingSphere();
    cells.delete(k); const q = new T.Mesh(g, k[0] === 'T' ? leaf : solid), s = g.boundingSphere!; q.castShadow = b.cast && cast && k[0] !== 'T'; q.receiveShadow = k[0] !== 'T'; root.add(q); lod.push({ m: q, x: s.center.x, z: s.center.z, r: b.far + s.radius });
  }
}
