// Dựng cảnh Đà Nẵng quanh đường đua: địa hình, mặt đường, lan can, cầu Rồng, nhà, cây.
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { main, cut, ramps, rampHeight, bottles, insideOther, smooth, clamp, BRIDGE, type Path } from './track.ts';
import { START } from './car.ts';

export const SUN_AZ = 38 * Math.PI / 180;
export const sunDir = new T.Vector3(Math.sin(SUN_AZ) * .92, .42, -Math.cos(SUN_AZ) * .92).normalize();
let seed = 11; const rnd = (a = 0, b = 1) => { seed = seed * 16807 % 2147483647; return a + (b - a) * seed / 2147483647; };

export interface Assets { car: T.Group; bridge: T.Group; props: T.Group; tex: Record<string, T.Texture> }
export async function load(onStep: (f: number) => void): Promise<Assets> {
  const gl = new GLTFLoader(), tl = new T.TextureLoader(), names = ['skyL.jpg', 'skyR.jpg', 'b360.jpg', 'road.jpg', 'shadow.png', 'fac0.jpg', 'fac1.jpg', 'fac2.jpg', 'tree0.png', 'tree1.png'];
  let done = 0; const total = names.length + 3, w = async <R>(p: Promise<R>) => { const r = await p; onStep(++done / total); return r; }, u = (n: string) => './assets/' + n;
  const [car, bridge, props, ...tx] = await Promise.all([w(gl.loadAsync(u('car.glb'))), w(gl.loadAsync(u('bridge.glb'))), w(gl.loadAsync(u('props.glb'))), ...names.map(n => w(tl.loadAsync(u(n))))]) as [any, any, any, ...T.Texture[]];
  const tex: Record<string, T.Texture> = {}; tx.forEach((t, i) => { t.colorSpace = T.SRGBColorSpace; tex[names[i].split('.')[0]] = t; });
  return { car: car.scene, bridge: bridge.scene, props: props.scene, tex };
}

/* ---------- Địa hình ---------- */
const bump = (x: number, z: number) => Math.sin(x * .021 + 1.3) * Math.cos(z * .017) + .5 * Math.sin(x * .047 + z * .031) + .25 * Math.sin(x * .11 - z * .09);
function natural(x: number, z: number) {
  const inlet = smooth(-262, -236, z) * (1 - smooth(196, 222, z)) * (1 - smooth(285, 325, x));      // sông Hàn
  const land = (1 - inlet) * (1 - smooth(505, 560, x)) * smooth(-420, -370, x) * smooth(-1010, -930, z) * (1 - smooth(740, 790, z));
  const hill = 135 * Math.exp(-(((x - 320) / 330) ** 2 + ((z + 720) / 170) ** 2)) + 50 * Math.exp(-(((x - 330) / 60) ** 2 + ((z + 470) / 45) ** 2));
  return -7 + land * (12.4 + hill * (1 + .16 * bump(x * 2, z * 2)) + (z < -260 ? 2.2 * bump(x, z) : 0));
}
export function nearestRoad(x: number, z: number) {
  const a = main.project(x, z), b = cut.project(x, z), ea = Math.hypot(x - main.x[a.i], z - main.z[a.i]) - main.halfWidth(a.i), eb = Math.hypot(x - cut.x[b.i], z - cut.z[b.i]) - cut.halfWidth(b.i);
  return ea < eb ? { e: ea, y: a.y, i: a.i, main: true } : { e: eb, y: b.y, i: b.i, main: false };
}
const overWater = (x: number, z: number) => Math.abs(x) < 60 && z < 204 && z > -246;
function ground(x: number, z: number) {
  const n = natural(x, z); if (overWater(x, z)) return n;
  const r = nearestRoad(x, z); return r.y - .55 + (n - r.y + .55) * smooth(8, 42, r.e);
}
function terrain(root: T.Group) {
  const X0 = -480, Z0 = -1080, S = 10, CX = 6, CZ = 8, NX = 20, NZ = 24, W = CX * NX, h = new Float32Array((W + 1) * (CZ * NZ + 1));
  for (let j = 0; j <= CZ * NZ; j++) for (let i = 0; i <= W; i++) h[j * (W + 1) + i] = ground(X0 + i * S, Z0 + j * S);
  const H = (i: number, j: number) => h[clamp(j, 0, CZ * NZ) * (W + 1) + clamp(i, 0, W)], sand = new T.Color('#dcc496'), grass = new T.Color('#7a9a48'), wood = new T.Color('#4a7336'), pave = new T.Color('#a29a8d'), c = new T.Color();
  const m = new T.MeshLambertMaterial({ vertexColors: true, map: noiseTex() });
  for (let cz = 0; cz < CZ; cz++) for (let cx = 0; cx < CX; cx++) {
    const p: number[] = [], n: number[] = [], k: number[] = [], uv: number[] = [], ix: number[] = []; let top = -9;
    for (let j = 0; j <= NZ; j++) for (let i = 0; i <= NX; i++) {
      const I = cx * NX + i, J = cz * NZ + j, x = X0 + I * S, z = Z0 + J * S, y = H(I, J), v = new T.Vector3(H(I - 1, J) - H(I + 1, J), 2 * S, H(I, J - 1) - H(I, J + 1)).normalize(); top = Math.max(top, y);
      p.push(x, y, z); n.push(v.x, v.y, v.z); uv.push(x / 14, z / 14);
      const city = smooth(205, 225, z) * (1 - smooth(395, 440, x)), forest = clamp(smooth(12, 30, y) + (z < -300 ? .45 : 0), 0, 1), beach = Math.max(1 - smooth(1.5, 4.2, y), smooth(474, 492, x) * (1 - smooth(9, 14, y)));
      c.copy(grass).lerp(wood, forest).lerp(pave, city).lerp(sand, clamp(beach, 0, 1)); k.push(c.r, c.g, c.b);
      if (i < NX && j < NZ) { const a = j * (NX + 1) + i; ix.push(a, a + NX + 1, a + 1, a + 1, a + NX + 1, a + NX + 2); }
    }
    if (top < -1) continue; const g = new T.BufferGeometry(); set(g, p, n, uv, k); g.setIndex(ix); const q = new T.Mesh(g, m); q.receiveShadow = true; root.add(q);
  }
}
function set(g: T.BufferGeometry, p: number[], n?: number[], uv?: number[], c?: number[]) { g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); if (n) g.setAttribute('normal', new T.Float32BufferAttribute(n, 3)); if (uv) g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); if (c) g.setAttribute('color', new T.Float32BufferAttribute(c, 3)); }
function canvasTex(w: number, h: number, f: (c: CanvasRenderingContext2D) => void, srgb = true) { const e = document.createElement('canvas'); e.width = w; e.height = h; f(e.getContext('2d')!); const t = new T.CanvasTexture(e); if (srgb) t.colorSpace = T.SRGBColorSpace; t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 4; return t; }
const noiseTex = () => canvasTex(256, 256, c => { c.fillStyle = '#e4e4e4'; c.fillRect(0, 0, 256, 256); for (let i = 0; i < 9000; i++) { const v = 150 + Math.random() * 105 | 0; c.fillStyle = `rgba(${v},${v},${v},.5)`; c.fillRect(Math.random() * 256, Math.random() * 256, 1 + Math.random() * 3, 1 + Math.random() * 3); } });
function rippleTex() {   // normal map sóng, lặp được
  const N = 256, W = [[1, 2, .9], [3, -1, .8], [-2, 5, .6], [7, 3, .4], [5, -8, .35], [-11, 6, .25], [13, 9, .2]];
  return canvasTex(N, N, c => { const im = c.createImageData(N, N); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { let a = 0, b = 0; W.forEach(([kx, ky, m], i) => { const q = Math.cos((kx * x + ky * y) / N * Math.PI * 2 + i * 1.7) * m; a += q * Math.sign(kx) * Math.min(1, Math.abs(kx) / 4 + .4); b += q * Math.sign(ky) * Math.min(1, Math.abs(ky) / 4 + .4); }); const i = (y * N + x) * 4; im.data[i] = 128 + a * 36; im.data[i + 1] = 128 + b * 36; im.data[i + 2] = 235; im.data[i + 3] = 255; } c.putImageData(im, 0, 0); }, false);
}

/* ---------- Mặt đường, lan can, dốc ---------- */
const STEP = 50;   // số mẫu mỗi mảnh (100 m)
function road(root: T.Group, path: Path, mat: T.Material, lift: number) {
  const N = path.closed ? path.n : path.n - 1;
  for (let a = 0; a < N; a += STEP) {
    const p: number[] = [], n: number[] = [], uv: number[] = [], ix: number[] = [], m = Math.min(STEP, N - a);
    for (let k = 0; k <= m; k++) {
      const i = path.idx(a + k), hw = path.hw[i] + .1, rx = -path.tz[i], rz = path.tx[i], y = path.y[i] + lift, v = (a + k) * path.ds / 40;
      for (const [d, dy, u] of [[-hw - .6, -3, 0], [-hw, 0, 0], [0, 0, .5], [hw, 0, 1], [hw + .6, -3, 1]]) { p.push(path.x[i] + rx * d, y + dy, path.z[i] + rz * d); n.push(0, 1, 0); uv.push(u, v); }
      if (k < m) for (let q = 0; q < 4; q++) { const o = k * 5 + q; ix.push(o, o + 1, o + 5, o + 1, o + 6, o + 5); }
    }
    const g = new T.BufferGeometry(); set(g, p, n, uv); g.setIndex(ix); const q = new T.Mesh(g, mat); q.receiveShadow = true; root.add(q);
  }
}
function rails(root: T.Group, path: Path, mat: T.Material) {
  // mặt cắt: [ra ngoài, cao, màu]
  const PR: [number, number, string][] = path === main ? [[.05, 0, '#b8b2a8'], [.3, .5, '#c4beb3'], [.35, .82, '#ece8df'], [.6, .82, '#ece8df'], [.72, -1.5, '#8f8a80']] : [[.1, 0, '#6b5134'], [.15, .55, '#8a6a45'], [.4, .55, '#9a7a52'], [.5, -1.5, '#5a4329']];
  const RL: [number, number, string][] = [[.44, 1.12, '#cfd6da'], [.4, 1.2, '#eef3f5'], [.52, 1.2, '#eef3f5'], [.5, 1.1, '#8f979c']], c = new T.Color();
  const N = path.closed ? path.n : path.n - 1;
  for (const sd of [-1, 1]) for (let a = 0; a < N; a += STEP) {
    const p: number[] = [], k: number[] = [], ix: number[] = [], m = Math.min(STEP, N - a);
    const ok = (i: number) => { const e = path.at(i * path.ds, sd * (path.hw[path.idx(i)] + .3)); return !(path === main && e.z < BRIDGE.z0 && e.z > BRIDGE.z1 && Math.abs(e.x) < 12) && !insideOther(path, e.x, e.z, .3); };
    for (let j = 0; j < m; j++) {
      if (!ok(a + j) || !ok(a + j + 1)) continue;
      for (const pr of path === main ? [PR, RL] : [PR]) {
        const o = p.length / 3;
        for (const e of [0, 1]) { const i = path.idx(a + j + e), hw = path.hw[i]; for (const [w, y, col] of pr) { const d = sd * (hw + w); p.push(path.x[i] - path.tz[i] * d, path.y[i] + y, path.z[i] + path.tx[i] * d); c.set(path === main && y === .5 && ((a + j) >> 2) % 2 ? '#c23a2c' : col); k.push(c.r, c.g, c.b); } }
        const L = pr.length; for (let q = 0; q < L - 1; q++) sd > 0 ? ix.push(o + q, o + q + 1, o + L + q, o + q + 1, o + L + q + 1, o + L + q) : ix.push(o + q, o + L + q, o + q + 1, o + q + 1, o + L + q, o + L + q + 1);
      }
    }
    if (!ix.length) continue; const g = new T.BufferGeometry(); set(g, p, undefined, undefined, k); g.setIndex(ix); g.computeVertexNormals(); const q = new T.Mesh(g, mat); q.castShadow = q.receiveShadow = true; root.add(q);
  }
}
function rampMesh(root: T.Group) {
  const tex = canvasTex(256, 256, c => { c.fillStyle = '#1d2733'; c.fillRect(0, 0, 256, 256); c.strokeStyle = '#ffb21a'; c.lineWidth = 30; for (const y of [70, 198]) { c.beginPath(); c.moveTo(40, y + 34); c.lineTo(128, y - 34); c.lineTo(216, y + 34); c.stroke(); } c.fillStyle = '#e9e4d8'; c.fillRect(0, 0, 10, 256); c.fillRect(246, 0, 10, 256); });
  const m = new T.MeshStandardMaterial({ map: tex, roughness: .4, metalness: .2, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: .35 }), sm = new T.MeshStandardMaterial({ color: '#39424c', roughness: .5, metalness: .5, side: T.DoubleSide });
  for (const r of ramps) {
    const NS = 16, ND = 6, p: number[] = [], uv: number[] = [], ix: number[] = [], sp: number[] = [], at = (i: number, j: number) => { const s = r.s0 + r.len * i / NS, d = r.d + r.w * (j / ND - .5), q = r.path.at(s, d); return [q.x, q.y + .04 + rampHeight(r.path, r.s0 + r.len * clamp(i / NS, 1e-4, 1 - 1e-4), r.d + r.w * clamp(j / ND - .5, -.4999, .4999)).h, q.z, q.y] as const; };
    for (let i = 0; i <= NS; i++) for (let j = 0; j <= ND; j++) { const q = at(i, j); p.push(q[0], q[1], q[2]); uv.push(j / ND, i / NS * r.len / 6); if (i < NS && j < ND) { const a = i * (ND + 1) + j; ix.push(a, a + 1, a + ND + 1, a + 1, a + ND + 2, a + ND + 1); } }
    const quad = (a: readonly number[], b: readonly number[]) => sp.push(a[0], a[3], a[2], b[0], b[3], b[2], b[0], b[1], b[2], a[0], a[3], a[2], b[0], b[1], b[2], a[0], a[1], a[2]);
    for (let i = 0; i < NS; i++) for (const j of [0, ND]) quad(at(i, j), at(i + 1, j)); for (let j = 0; j < ND; j++) quad(at(NS, j), at(NS, j + 1));
    const g = new T.BufferGeometry(); set(g, p, undefined, uv); g.setIndex(ix); g.computeVertexNormals(); const a = new T.Mesh(g, m); a.receiveShadow = true; root.add(a);
    const h = new T.BufferGeometry(); set(h, sp); h.computeVertexNormals(); const b = new T.Mesh(h, sm); b.castShadow = true; root.add(b);
  }
}

/* ---------- Gộp vật thể Blender thành 1 mesh màu theo đỉnh ---------- */
function merged(node: T.Object3D): T.BufferGeometry {
  const p: number[] = [], n: number[] = [], k: number[] = []; node.updateWorldMatrix(true, true);
  node.traverse(o => { if (!(o instanceof T.Mesh)) return; const g = o.geometry.clone().applyMatrix4(o.matrixWorld).toNonIndexed(), c = (o.material as T.MeshStandardMaterial).color; p.push(...g.attributes.position.array); n.push(...g.attributes.normal.array); for (let i = 0; i < g.attributes.position.count; i++) k.push(c.r, c.g, c.b); });
  const g = new T.BufferGeometry(); set(g, p, n, undefined, k); return g;
}
/** Vật thể nhỏ chỉ vẽ trong bán kính r. */
const lod: { m: T.Object3D; x: number; z: number; r: number }[] = [];
export const cull = (x: number, z: number) => { for (const l of lod) l.m.visible = (l.x - x) ** 2 + (l.z - z) ** 2 < l.r * l.r; };
/** InstancedMesh chia theo ô 160 m để máy bỏ qua phần khuất tầm nhìn. */
function scatter(root: T.Group, g: T.BufferGeometry, m: T.Material, list: { x: number; y: number; z: number; r: number; s: number; sy?: number }[], cast: boolean, cell = 160, far = 0) {
  const cells = new Map<string, typeof list>(); for (const e of list) { const k = Math.floor(e.x / cell) + ',' + Math.floor(e.z / cell); (cells.get(k) ?? cells.set(k, []).get(k)!).push(e); }
  const M = new T.Matrix4(), Q = new T.Quaternion(), Y = new T.Vector3(0, 1, 0);
  for (const l of cells.values()) { const q = new T.InstancedMesh(g, m, l.length); l.forEach((e, i) => q.setMatrixAt(i, M.compose(new T.Vector3(e.x, e.y, e.z), Q.setFromAxisAngle(Y, e.r), new T.Vector3(e.s, e.sy ?? e.s, e.s)))); q.castShadow = cast; q.computeBoundingSphere(); if (far) lod.push({ m: q, x: q.boundingSphere!.center.x, z: q.boundingSphere!.center.z, r: far + q.boundingSphere!.radius }); root.add(q); }
}

function buildings(root: T.Group, A: Assets) {
  const cells = new Map<string, { p: number[]; n: number[]; uv: number[] }>(), roof: { p: number[]; n: number[]; k: number[] } = { p: [], n: [], k: [] }, col = new T.Color();
  const add = (f: number, x: number, z: number, w: number, d: number, h: number, a: number, y: number) => {
    const key = f + ':' + Math.floor(x / 220) + ',' + Math.floor(z / 220), b = cells.get(key) ?? cells.set(key, { p: [], n: [], uv: [] }).get(key)!, ca = Math.cos(a), sa = Math.sin(a), P = (u: number, v: number, yy: number) => [x + u * ca + v * sa, yy, z - u * sa + v * ca];
    const c = [[-w / 2, d / 2], [w / 2, d / 2], [w / 2, -d / 2], [-w / 2, -d / 2]];
    for (let i = 0; i < 4; i++) {
      const [u0, v0] = c[i], [u1, v1] = c[(i + 1) % 4], L = Math.max(1, Math.round(Math.hypot(u1 - u0, v1 - v0) / (f === 1 ? 2 : 4))) / (f === 1 ? 8 : 4), nx = (v1 - v0), nz = -(u1 - u0), l = Math.hypot(nx, nz), N = [-(nx * ca + nz * sa) / l, 0, -(-nx * sa + nz * ca) / l], q = [P(u0, v0, y), P(u1, v1, y), P(u1, v1, y + h), P(u0, v0, y + h)], T_ = [[0, 0], [L, 0], [L, h / 16], [0, h / 16]];
      for (const k of [0, 1, 2, 0, 2, 3]) { b.p.push(...q[k]); b.n.push(...N); b.uv.push(T_[k][0], T_[k][1]); }
    }
    const top = (ww: number, dd: number, y0: number, hh: number, cc: string) => { col.set(cc); const e = [[-ww, dd], [ww, dd], [ww, -dd], [-ww, -dd]].map(([u, v]) => [u / 2, v / 2]); for (const k of [0, 1, 2, 0, 2, 3]) { roof.p.push(...P(e[k][0], e[k][1], y0 + hh)); roof.n.push(0, 1, 0); roof.k.push(col.r, col.g, col.b); } for (let i = 0; i < 4; i++) { const s = e[i], t = e[(i + 1) % 4], q = [P(s[0], s[1], y0), P(t[0], t[1], y0), P(t[0], t[1], y0 + hh), P(s[0], s[1], y0 + hh)], nn = P(s[0] + t[0], s[1] + t[1], 0), l = Math.hypot(nn[0] - x, nn[2] - z); for (const k of [0, 1, 2, 0, 2, 3]) { roof.p.push(...q[k]); roof.n.push((nn[0] - x) / l, 0, (nn[2] - z) / l); roof.k.push(col.r * .9, col.g * .9, col.b * .9); } } };
    top(w + .5, d + .5, y + h, .7, '#cfc9be'); if (w > 9) top(w * .4, d * .4, y + h + .7, 3, '#a9a59c');
  };
  const free = (x: number, z: number, r: number) => { const q = nearestRoad(x, z); return q.e > r; }, used: [number, number, number][] = [], put = (x: number, z: number, r: number) => { if (used.some(u => (u[0] - x) ** 2 + (u[1] - z) ** 2 < (u[2] + r) ** 2)) return false; used.push([x, z, r]); return true; };
  // nhà phố, khách sạn bám sát đường trong thành phố và dọc biển
  for (let s = 0; s < main.length; s += 6) for (const sd of [-1, 1]) {
    const q = main.at(s), beach = q.x > 395 && q.z > -230 && q.z < 200, city = q.z > 225 || beach; if (!city || (beach && sd < 0)) continue;
    const big = rnd() < (beach ? .75 : .3), w = big ? rnd(18, 26) : 16, d = big ? 18 : 13, off = q.hw + 6 + d / 2, e = main.at(s, sd * off); if (natural(e.x, e.z) < 3 || !free(e.x, e.z, d / 2 + 2.5) || !put(e.x, e.z, w / 2 + .3)) continue;
    add(big ? (rnd() < .3 ? 1 : 0) : 2, e.x, e.z, w, d, big ? 16 * Math.floor(rnd(2, beach ? 6 : 5)) * .8 : 16, Math.atan2(-q.tz, q.tx), 4);
  }
  // các dãy phía sau
  for (let i = 0; i < 900; i++) { const x = rnd(-340, 440), z = i % 5 ? rnd(225, 730) : rnd(-225, 200); if (i % 5 === 0 && (x < 335 || x > 395)) continue; const w = rnd(14, 26), h = rnd() < .2 ? rnd(60, 125) : rnd(14, 42); if (natural(x, z) < 4 || !free(x, z, w * .75 + 14) || !put(x, z, w * .72)) continue; add(h > 58 ? 1 : rnd() < .6 ? 0 : 2, x, z, w, w * rnd(.7, 1), h, rnd() < .5 ? 0 : .35, 3.5); }
  const mats = [0, 1, 2].map(i => { const t = A.tex['fac' + i]; t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 4; return new T.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: '#ffffff', emissiveIntensity: .16, roughness: i === 1 ? .25 : .8, metalness: i === 1 ? .45 : 0 }); });
  for (const [k, b] of cells) { const g = new T.BufferGeometry(); set(g, b.p, b.n, b.uv); const m = new T.Mesh(g, mats[+k[0]]); m.castShadow = m.receiveShadow = true; root.add(m); }
  const g = new T.BufferGeometry(); set(g, roof.p, roof.n, undefined, roof.k); root.add(new T.Mesh(g, new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }))); return used;
}

function plants(root: T.Group, A: Assets, used: [number, number, number][]) {
  const clear = (x: number, z: number, r: number) => !used.some(u => (u[0] - x) ** 2 + (u[1] - z) ** 2 < (u[2] + r) ** 2);
  const palms: any[] = [], t0: any[] = [], t1: any[] = [], posts: any[] = [];
  for (let s = 0; s < main.length; s += 17) for (const sd of [-1, 1]) {
    const q = main.at(s), e = main.at(s, sd * (q.hw + rnd(3, 4.2))); if (overWater(e.x, e.z) || q.z < -270 || insideOther(main, e.x, e.z, 3) || !clear(e.x, e.z, .5)) continue; palms.push({ x: e.x, y: ground(e.x, e.z), z: e.z, r: rnd(0, 6.3), s: rnd(.85, 1.15) });
  }
  for (let i = 0; i < 170; i++) { const x = rnd(478, 520), z = rnd(-330, 330); if (nearestRoad(x, z).e < 4 || ground(x, z) < 1.4) continue; palms.push({ x, y: ground(x, z), z, r: rnd(0, 6.3), s: rnd(.8, 1.25) }); }
  for (let i = 0; i < 5200; i++) {
    const x = rnd(-360, 540), z = i % 6 ? rnd(-900, -262) : rnd(225, 740), y = ground(x, z), near = nearestRoad(x, z).e; if (y < 3.2 || near < 4.5 || !clear(x, z, 3) || (near > 170 && rnd() < .7)) continue; const s = rnd(9, 15) * (z < 0 ? 1.1 : .75); (rnd() < .5 ? t0 : t1).push({ x, y: y - .4, z, r: rnd(0, 3.1), s });
  }
  for (let i = 0, s = 20; s < main.length; s += 42, i++) { const sd = i % 2 ? 1 : -1, q = main.at(s), e = main.at(s, sd * (q.hw + 1.3)); if (e.z < 205 && e.z > -245 && Math.abs(e.x) < 14 || insideOther(main, e.x, e.z, 2)) continue; posts.push({ x: e.x, y: e.y - .3, z: e.z, r: Math.atan2(sd * q.tx, sd * q.tz), s: 1 }); }
  const vc = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }), P = (n: string) => merged(A.props.getObjectByName(n)!);
  scatter(root, P('palm'), vc, palms, true, 110, 330); scatter(root, P('post'), vc, posts, true, 160, 330);
  // cây rừng: 2 tấm ảnh chéo nhau, pháp tuyến hướng lên để sáng đều
  const p: number[] = [], n: number[] = [], uv: number[] = []; for (const a of [0, Math.PI / 2]) { const c = Math.cos(a) / 2, s = Math.sin(a) / 2, v = [[-c, 0, -s, 0, 0], [c, 0, s, 1, 0], [c, 1, s, 1, 1], [-c, 1, -s, 0, 1]]; for (const k of [0, 1, 2, 0, 2, 3, 0, 2, 1, 0, 3, 2]) { p.push(v[k][0], v[k][1], v[k][2]); n.push(0, .9, 0); uv.push(v[k][3], v[k][4]); } }
  const cg = new T.BufferGeometry(); set(cg, p, n, uv);
  [t0, t1].forEach((l, i) => scatter(root, cg, new T.MeshLambertMaterial({ map: A.tex['tree' + i], alphaTest: .45, color: '#ffffff', emissive: '#ffffff', emissiveMap: A.tex['tree' + i], emissiveIntensity: .42 }), l, false, 200));
  const st = new T.Mesh(P('statue'), new T.MeshLambertMaterial({ color: '#f4f0e6', emissive: '#d9c3b0', emissiveIntensity: .45 })); st.position.set(150, ground(150, -620) - 1, -620); st.rotation.y = 0; st.scale.setScalar(1.05); root.add(st);
}

function signs(root: T.Group) {
  const arrow = (right: boolean) => canvasTex(256, 128, c => { c.fillStyle = '#c4231d'; c.fillRect(0, 0, 256, 128); c.strokeStyle = '#fff'; c.lineWidth = 26; for (const x of [50, 128, 206]) { const k = right ? 1 : -1; c.beginPath(); c.moveTo(x - 20 * k, 20); c.lineTo(x + 20 * k, 64); c.lineTo(x - 20 * k, 108); c.stroke(); } });
  const g = new T.PlaneGeometry(3, 1.5); g.translate(0, 1.9, 0);
  for (const right of [true, false]) {
    const l: any[] = []; for (let s = 0; s < main.length; s += 16) { const q = main.at(s); if (Math.abs(q.curv) < .0105 || (q.curv > 0) !== right) continue; const sd = right ? -1 : 1, e = main.at(s, sd * (q.hw + 1.2)); if (insideOther(main, e.x, e.z, 2)) continue; const nx = -q.tx - sd * -q.tz, nz = -q.tz - sd * q.tx; l.push({ x: e.x, y: e.y, z: e.z, r: Math.atan2(nx, nz), s: 1 }); }
    const t = arrow(right); scatter(root, g, new T.MeshLambertMaterial({ map: t, emissive: '#fff', emissiveMap: t, emissiveIntensity: .35, side: T.DoubleSide }), l, false);
  }
  // mắt phản quang dọc mép đường: lướt qua nhanh nên tạo cảm giác tốc độ
  const eyes: any[][] = [[], []]; for (let s = 0; s < main.length; s += 9) for (const sd of [-1, 1]) { const q = main.at(s), e = main.at(s, sd * (q.hw - .22)); if (insideOther(main, e.x, e.z, 0)) continue; eyes[sd < 0 ? 0 : 1].push({ x: e.x, y: e.y + .05, z: e.z, r: Math.atan2(-q.tx, -q.tz), s: 1 }); }
  const eg = new T.BoxGeometry(.1, .05, .16); eyes.forEach((l, i) => scatter(root, eg, new T.MeshBasicMaterial({ color: i ? new T.Color(3, .8, .2) : new T.Color(2.4, 1.9, .9) }), l, false, 160, 260));
  // khung đèn trên dốc nhảy
  for (const rp of ramps) { const q = rp.path.at(rp.s0 + rp.len, rp.d), F = new T.Group(), col = rp.spin ? new T.Color(3.4, .5, 5) : new T.Color(.4, 2.6, 5), gm = new T.MeshBasicMaterial({ color: col }), w = rp.w / 2 + .5, H = 8.5; for (const [bx, by, sx, sy] of [[-w, H / 2, .16, H], [w, H / 2, .16, H], [0, H, w * 2 + .16, .16]]) { const m = new T.Mesh(new T.BoxGeometry(sx, sy, .16), gm); m.position.set(bx, by, 0); F.add(m); } F.position.set(q.x, q.y, q.z); F.rotation.y = Math.atan2(-q.tx, -q.tz); root.add(F); }
  // cổng xuất phát
  const q = main.at(START), G = new T.Group(), red = new T.MeshStandardMaterial({ color: '#c4231d', roughness: .4 });
  for (const x of [-10.6, 10.6]) { const m = new T.Mesh(new T.BoxGeometry(.9, 9, .9), red); m.position.set(x, 4.5, 0); m.castShadow = true; G.add(m); }
  const t = canvasTex(1024, 128, c => { c.fillStyle = '#c4231d'; c.fillRect(0, 0, 1024, 128); c.fillStyle = '#ffd23d'; c.font = 'italic 800 96px Saira,sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('ĐÀ NẴNG', 512, 70); }), b = new T.Mesh(new T.BoxGeometry(22, 2.6, .8), [red, red, red, red, ...[0, 1].map(() => new T.MeshStandardMaterial({ map: t, emissive: '#fff', emissiveMap: t, emissiveIntensity: .4 }))]); b.position.y = 8.6; b.castShadow = true; G.add(b);
  const line = new T.Mesh(new T.PlaneGeometry(2 * q.hw, 2.4), new T.MeshStandardMaterial({ map: canvasTex(256, 32, c => { for (let i = 0; i < 16; i++) for (let j = 0; j < 2; j++) { c.fillStyle = (i + j) % 2 ? '#f2f2f2' : '#16181b'; c.fillRect(i * 16, j * 16, 16, 16); } }), roughness: .7 })); line.rotation.x = -Math.PI / 2; line.position.y = .06; line.receiveShadow = true; G.add(line);
  G.position.set(q.x, q.y, q.z); G.rotation.y = Math.atan2(-q.tx, -q.tz); root.add(G);
}

/** Ảnh trời đã tone map sẵn trong Blender; mở lại thành HDR để hậu kỳ xử lý chung và nắng tỏa sáng thật. */
const hdr = (m: T.MeshBasicMaterial) => { m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', 'outgoingLight=outgoingLight*.5/(1.1-outgoingLight);outgoingLight*=mix(vec3(1.),vec3(1.12,.98,.9),smoothstep(.3,1.5,outgoingLight.r));\n#include <opaque_fragment>'); }; return m; };
function sky(A: Assets) {
  const G = new T.Group(), D = Math.PI / 180;
  const part = (map: T.Texture, l0: number, l1: number, a0: number, a1: number, rad: number, ord: number) => {
    const p: number[] = [], uv: number[] = [], ix: number[] = [], nx = 40, ny = 16; for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const lo = (l0 + (l1 - l0) * i / nx) * D, la = (a0 + (a1 - a0) * j / ny) * D; p.push(rad * Math.sin(lo) * Math.cos(la), rad * Math.sin(la), -rad * Math.cos(lo) * Math.cos(la)); uv.push(i / nx, j / ny); if (i < nx && j < ny) { const a = j * (nx + 1) + i; ix.push(a, a + 1, a + nx + 2, a, a + nx + 2, a + nx + 1); } }
    const g = new T.BufferGeometry(); set(g, p, undefined, uv); g.setIndex(ix); const m = new T.Mesh(g, hdr(new T.MeshBasicMaterial({ map, side: T.DoubleSide, fog: false, toneMapped: false, depthWrite: false, depthTest: false }))); m.renderOrder = ord; m.frustumCulled = false; map.anisotropy = 2; return m;
  };
  G.add(part(A.tex.b360, -180, 180, -40, 50, 1900, -12), part(A.tex.skyL, -180, 0, -6, 48, 1800, -11), part(A.tex.skyR, 0, 180, -6, 48, 1800, -11)); return G;
}

/** Môi trường phản chiếu dựng từ chính bầu trời của game nên bóng trên xe sắc nét và khớp cảnh. */
export function makeEnv(R: T.WebGLRenderer, A: Assets) {
  const S = new T.Scene(), g = new T.Mesh(new T.SphereGeometry(900, 32, 12, 0, Math.PI * 2, Math.PI * .503, Math.PI * .5), new T.MeshBasicMaterial({ color: '#2a2a30', side: T.BackSide, depthTest: false })); g.renderOrder = 1; S.add(sky(A), g);
  const d = new T.Mesh(new T.CircleGeometry(38, 24), new T.MeshBasicMaterial({ color: new T.Color(70, 46, 26), depthTest: false, side: T.DoubleSide })); d.position.set(Math.sin(SUN_AZ), .19, -Math.cos(SUN_AZ)).multiplyScalar(800); d.lookAt(0, 0, 0); d.renderOrder = 2; S.add(d);
  const P = new T.PMREMGenerator(R), t = P.fromScene(S, 0, 1, 3000).texture; return t;
}
export function buildWorld(S: T.Scene, A: Assets) {
  const root = new T.Group(); S.add(root); const dome = sky(A); S.add(dome); S.background = new T.Color('#6f86b0');
  terrain(root);
  const rip = rippleTex(); rip.repeat.set(170, 170); const water = new T.Mesh(new T.PlaneGeometry(5000, 5000), new T.MeshStandardMaterial({ color: '#0f4a58', roughness: .2, metalness: .1, normalMap: rip, normalScale: new T.Vector2(.55, .55), envMapIntensity: 1.5 })); water.rotation.x = -Math.PI / 2; root.add(water);
  const rt = A.tex.road; rt.wrapT = T.RepeatWrapping; rt.anisotropy = 8; const grit = canvasTex(128, 128, c => { const im = c.createImageData(128, 128); for (let i = 0; i < im.data.length; i += 4) { im.data[i] = 128 + (Math.random() - .5) * 110; im.data[i + 1] = 128 + (Math.random() - .5) * 110; im.data[i + 2] = 235; im.data[i + 3] = 255; } c.putImageData(im, 0, 0); }, false); grit.repeat.set(9, 24);
  // độ ướt: vệt bánh xe và vũng loang bóng hơn phần còn lại
  const wet = canvasTex(256, 512, c => { c.fillStyle = 'rgb(0,118,0)'; c.fillRect(0, 0, 256, 512); c.filter = 'blur(9px)'; for (let i = 0; i < 46; i++) { const x = Math.random() * 256, y = Math.random() * 512, v = 26 + Math.random() * 60 | 0; c.fillStyle = `rgba(0,${v},0,.8)`; for (const o of [-512, 0, 512]) { c.beginPath(); c.ellipse(x, y + o, 8 + Math.random() * 22, 26 + Math.random() * 60, 0, 0, 7); c.fill(); } } for (const x of [36, 74, 112, 146, 184, 222]) { c.fillStyle = 'rgba(0,52,0,.45)'; c.fillRect(x - 7, -20, 14, 560); } c.filter = 'none'; }, false); wet.anisotropy = 8;
  road(root, main, new T.MeshStandardMaterial({ map: rt, color: '#c4c2c8', roughness: 1, roughnessMap: wet, normalMap: grit, normalScale: new T.Vector2(.22, .22), envMapIntensity: 1.25 }), 0);
  const dirt = canvasTex(256, 1024, c => { c.fillStyle = '#8d6b45'; c.fillRect(0, 0, 256, 1024); for (let i = 0; i < 16000; i++) { const v = Math.random(); c.fillStyle = v < .5 ? 'rgba(90,62,36,.35)' : 'rgba(190,155,110,.3)'; c.fillRect(Math.random() * 256, Math.random() * 1024, 1 + Math.random() * 4, 2 + Math.random() * 14); } c.fillStyle = 'rgba(60,40,22,.35)'; for (const x of [66, 158]) c.fillRect(x, 0, 32, 1024); });
  road(root, cut, new T.MeshLambertMaterial({ map: dirt }), -.05);
  const rm = new T.MeshStandardMaterial({ vertexColors: true, roughness: .7, side: T.DoubleSide }); rails(root, main, rm); rails(root, cut, rm); rampMesh(root);
  // cầu Rồng
  A.bridge.traverse(o => { if (o instanceof T.Mesh) { const m = o.material as T.MeshStandardMaterial; m.side = T.DoubleSide; o.castShadow = o.receiveShadow = true; if (m.name.startsWith('gold')) m.envMapIntensity = 1.6; if (m.name === 'lamp') m.emissiveIntensity = 5; } });
  for (let i = 0; i < 11; i++) { const g = new T.Group(); for (const n of ['bridge', i === 1 ? 'dhead' : i > 1 && i < 9 ? 'dfull' : i === 9 ? 'dtail' : '']) if (n) g.add(A.bridge.getObjectByName(n)!.clone()); g.position.set(0, BRIDGE.y, BRIDGE.z0 - i * 40); root.add(g); }
  const pier = new T.MeshLambertMaterial({ color: '#a8a39a' }); for (let z = 170; z > -230; z -= 80) { const m = new T.Mesh(new T.BoxGeometry(34, 9, 4), pier); m.position.set(-9, 2, z); root.add(m); }
  plants(root, A, buildings(root, A)); signs(root);
  // bình nitro
  const can = new T.Group(), body = new T.Mesh(new T.CapsuleGeometry(.34, .8, 4, 12), new T.MeshStandardMaterial({ color: '#1aa7ff', emissive: '#0a6cff', emissiveIntensity: 1.2, roughness: .25, metalness: .4 })), ring = new T.Mesh(new T.TorusGeometry(.85, .06, 6, 28), new T.MeshBasicMaterial({ color: new T.Color(.6, 2.6, 4.5) })); body.rotation.z = .4; can.add(body, ring);
  const cans = bottles.map(b => { const c = can.clone(); c.position.set(b.x, b.y, b.z); root.add(c); return c; });
  root.traverse(o => { o.matrixAutoUpdate = false; o.updateMatrix(); }); cans.forEach(c => c.matrixAutoUpdate = true);
  return { dome, water, rip, cans };
}
