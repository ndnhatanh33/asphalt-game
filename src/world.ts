// Dựng cảnh Đà Nẵng quanh đường đua: địa hình, mặt đường, lan can, cầu Rồng, nhà, cây.
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { main, cuts, paths, ramps, rampHeight, bottles, insideOther, smooth, clamp, BRIDGE, overBridge, zoneAt, zone, tunnels, inTunnel, golden, type Path } from './track.ts';
import { START } from './car.ts';
import { dim, type Street, type Kind, type VKind } from './street.ts';
import { slick, waterMat } from './light.ts';

export const SUN_AZ = 38 * Math.PI / 180;
export const sunDir = new T.Vector3(Math.sin(SUN_AZ) * .92, .42, -Math.cos(SUN_AZ) * .92).normalize();
let seed = 11; const rnd = (a = 0, b = 1) => { seed = seed * 16807 % 2147483647; return a + (b - a) * seed / 2147483647; };

export interface Assets { car: T.Group; bridge: T.Group; props: T.Group; street: T.Group; tex: Record<string, T.Texture> }
export async function load(onStep: (f: number) => void): Promise<Assets> {
  const gl = new GLTFLoader(), tl = new T.TextureLoader(), names = ['skyL.jpg', 'skyR.jpg', 'b360.jpg', 'road.jpg', 'shadow.png', 'fac0.jpg', 'fac1.jpg', 'fac2.jpg', 'tree0.png', 'tree1.png'];
  let done = 0; const total = names.length + 4, w = async <R>(p: Promise<R>) => { const r = await p; onStep(++done / total); return r; }, u = (n: string) => './assets/' + n;
  const [car, bridge, props, street, ...tx] = await Promise.all([w(gl.loadAsync(u('car.glb'))), w(gl.loadAsync(u('bridge.glb'))), w(gl.loadAsync(u('props.glb'))), w(gl.loadAsync(u('street.glb'))), ...names.map(n => w(tl.loadAsync(u(n))))]) as [any, any, any, any, ...T.Texture[]];
  const tex: Record<string, T.Texture> = {}; tx.forEach((t, i) => { t.colorSpace = T.SRGBColorSpace; tex[names[i].split('.')[0]] = t; });
  return { car: car.scene, bridge: bridge.scene, props: props.scene, street: street.scene, tex };
}

/* ---------- Địa hình ---------- */
const bump = (x: number, z: number) => Math.sin(x * .021 + 1.3) * Math.cos(z * .017) + .5 * Math.sin(x * .047 + z * .031) + .25 * Math.sin(x * .11 - z * .09);
function natural(x: number, z: number) {
  const inlet = smooth(-262, -236, z) * (1 - smooth(196, 222, z)) * (1 - smooth(285, 325, x));      // sông Hàn
  const e0 = 432 + 113 * smooth(-548, -480, z), land = (1 - inlet) * (1 - smooth(e0, e0 + 48, x)) * smooth(-420, -370, x) * smooth(-1010, -930, z) * (1 - smooth(740, 790, z));
  const hill = 135 * Math.exp(-(((x - 320) / 330) ** 2 + ((z + 720) / 170) ** 2)) + 50 * Math.exp(-(((x - 330) / 60) ** 2 + ((z + 470) / 45) ** 2));
  return -7 + land * (12.4 + hill * (1 + .16 * bump(x * 2, z * 2)) + (z < -260 ? 2.2 * bump(x, z) : 0));
}
const CELL = 24, REACH = 3, grid = new Map<number, [Path, number][]>(), key = (x: number, z: number) => Math.floor(x / CELL) * 1000 + Math.floor(z / CELL);
for (const p of paths) for (let i = 0; i < p.n; i += 2) { const k = key(p.x[i], p.z[i]); (grid.get(k) ?? grid.set(k, []).get(k)!).push([p, i]); }
/** Đường gần nhất trong khoảng 70 m. */
export function nearestRoad(x: number, z: number) {
  const best: { e: number; y: number; i: number; main: boolean; s: number; p: Path } = { e: 200, y: 0, i: -1, main: true, s: 0, p: main };
  for (let a = -REACH; a <= REACH; a++) for (let b = -REACH; b <= REACH; b++) for (const [p, i] of grid.get(key(x + a * CELL, z + b * CELL)) ?? []) { const e = Math.hypot(x - p.x[i], z - p.z[i]) - p.hw[i]; if (e < best.e) { best.e = e; best.y = p.y[i]; best.i = i; best.main = p === main; best.p = p; best.s = i * p.ds; } }
  return best;
}
const overWater = (x: number, z: number) => Math.abs(x) < 60 && z < 204 && z > -246;
const hollow = tunnels[0];
function ground(x: number, z: number) {
  const n = natural(x, z); if (overWater(x, z)) return n;
  const r = nearestRoad(x, z); if (r.main && r.s > golden[0] + 24 && r.s < golden[1] - 20) return n; if (r.main && r.s > hollow.a + 4 && r.s < hollow.b - 4) return Math.max(n, r.y + 14 - Math.max(0, r.e - 10) * .4);
  return r.y - .55 + (n - r.y + .55) * smooth(8, 42, r.e);
}
/** Ô địa hình cắt ngang miệng hầm thì bỏ. */
const atMouth = (x: number, z: number) => { const r = nearestRoad(x, z); return r.main && r.e < 9 && [hollow.a, hollow.b].some(s => Math.abs(r.s - s) < 19); };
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
      const city = smooth(205, 225, z) * (1 - smooth(320, 360, x)), forest = clamp(smooth(12, 30, y) + (z < -300 ? .45 : 0) + smooth(290, 330, z) * smooth(330, 370, x) * .8, 0, 1), beach = Math.max(1 - smooth(1.5, 4.2, y), smooth(498, 512, x) * (1 - smooth(9, 14, y)) * +(z < 300));
      c.copy(grass).lerp(wood, forest).lerp(pave, city).lerp(sand, clamp(beach, 0, 1)); k.push(c.r, c.g, c.b);
      if (i < NX && j < NZ && !atMouth(x + S / 2, z + S / 2)) { const a = j * (NX + 1) + i; ix.push(a, a + NX + 1, a + 1, a + 1, a + NX + 1, a + NX + 2); }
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
const STEP = 90;   // số mẫu mỗi mảnh (180 m)
function road(root: T.Group, path: Path, mat: T.Material, lift: number) {
  const N = path.closed ? path.n : path.n - 1;
  for (let a = 0; a < N; a += STEP) {
    const p: number[] = [], n: number[] = [], uv: number[] = [], oc: number[] = [], ix: number[] = [], m = Math.min(STEP, N - a);
    for (let k = 0; k <= m; k++) {
      const i = path.idx(a + k), hw = path.hw[i] + .1, rx = -path.tz[i], rz = path.tx[i], y = path.y[i] + lift, v = (a + k) * path.ds / 40;
      for (const [d, dy, u] of [[-hw - .6, -3, 0], [-hw, 0, 0], [0, 0, .5], [hw, 0, 1], [hw + .6, -3, 1]]) { p.push(path.x[i] + rx * d, y + dy, path.z[i] + rz * d); n.push(0, 1, 0); uv.push(u, v); oc.push(path === main ? 1 - dim((a + k) * path.ds) : 1); }
      if (k < m) for (let q = 0; q < 4; q++) { const o = k * 5 + q; ix.push(o, o + 1, o + 5, o + 1, o + 6, o + 5); }
    }
    const g = new T.BufferGeometry(); set(g, p, n, uv); g.setAttribute('occ', new T.Float32BufferAttribute(oc, 1)); g.setIndex(ix); const q = new T.Mesh(g, mat); q.receiveShadow = true; root.add(q);
  }
}
function rails(root: T.Group, path: Path, mat: T.Material) {
  // mặt cắt: [ra ngoài, cao, màu]
  const PR: [number, number, string][] = path === main ? [[.05, 0, '#b8b2a8'], [.3, .5, '#c4beb3'], [.35, .82, '#ece8df'], [.6, .82, '#ece8df'], [.72, -1.5, '#8f8a80']] : [[.1, 0, '#6b5134'], [.15, .55, '#8a6a45'], [.4, .55, '#9a7a52'], [.5, -1.5, '#5a4329']];
  const GO: [number, number, string][] = [[.05, 0, '#c98a1e'], [.25, .35, '#f0b429'], [.3, .9, '#ffcf4a'], [.55, .95, '#ffdf7a'], [.75, .3, '#d89a22'], [.8, -3.4, '#b57c1a']], GR: [number, number, string][] = [[.3, 1.25, '#e0a020'], [.34, 1.38, '#ffe08a'], [.5, 1.38, '#ffd25a'], [.52, 1.22, '#b98216']];
  const RL: [number, number, string][] = [[.44, 1.12, '#cfd6da'], [.4, 1.2, '#eef3f5'], [.52, 1.2, '#eef3f5'], [.5, 1.1, '#8f979c']], c = new T.Color();
  const N = path.closed ? path.n : path.n - 1;
  for (const sd of [-1, 1]) for (let a = 0; a < N; a += STEP) {
    const p: number[] = [], k: number[] = [], ix: number[] = [], m = Math.min(STEP, N - a);
    const ok = (i: number) => { const e = path.at(i * path.ds, sd * (path.hw[path.idx(i)] + .3)); return !(path === main && overBridge(e.x, e.z)) && !insideOther(path, e.x, e.z, .3); };
    for (let j = 0; j < m; j++) {
      if (!ok(a + j) || !ok(a + j + 1)) continue;
      const gs = path === main && (a + j) * path.ds > golden[0] && (a + j) * path.ds < golden[1]; for (const pr of gs ? [GO, GR] : path === main ? [PR, RL] : [PR]) {
        const o = p.length / 3;
        for (const e of [0, 1]) { const i = path.idx(a + j + e), hw = path.hw[i]; for (const [w, y, col] of pr) { const d = sd * (hw + w); p.push(path.x[i] - path.tz[i] * d, path.y[i] + y, path.z[i] + path.tx[i] * d); c.set(path === main && !gs && y === .5 && ((a + j) >> 2) % 2 ? '#c23a2c' : col); k.push(c.r, c.g, c.b); } }
        const L = pr.length; for (let q = 0; q < L - 1; q++) sd > 0 ? ix.push(o + q, o + q + 1, o + L + q, o + q + 1, o + L + q + 1, o + L + q) : ix.push(o + q, o + L + q, o + q + 1, o + q + 1, o + L + q, o + L + q + 1);
      }
    }
    if (!ix.length) continue; const g = new T.BufferGeometry(); set(g, p, undefined, undefined, k); g.setIndex(ix); g.computeVertexNormals(); const q = new T.Mesh(g, mat); q.castShadow = q.receiveShadow = true; root.add(q);
  }
}
function rampMesh(root: T.Group) {
  const tex = canvasTex(256, 256, c => { c.fillStyle = '#1d2733'; c.fillRect(0, 0, 256, 256); c.strokeStyle = '#ffb21a'; c.lineWidth = 30; for (const y of [70, 198]) { c.beginPath(); c.moveTo(40, y + 34); c.lineTo(128, y - 34); c.lineTo(216, y + 34); c.stroke(); } c.fillStyle = '#e9e4d8'; c.fillRect(0, 0, 10, 256); c.fillRect(246, 0, 10, 256); });
  const m = new T.MeshLambertMaterial({ map: tex, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: .35 }), sm = new T.MeshLambertMaterial({ color: '#39424c', side: T.DoubleSide });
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
  node.traverse(o => { if (!(o instanceof T.Mesh)) return; const g = real(o.geometry).applyMatrix4(o.matrixWorld).toNonIndexed(), mt = o.material as T.MeshStandardMaterial, c = mt.color.clone().multiplyScalar(mt.name.startsWith('em') ? 2.6 : 1), P = g.attributes.position, N = g.attributes.normal; for (let i = 0; i < P.count; i++) { p.push(P.getX(i), P.getY(i), P.getZ(i)); n.push(N.getX(i), N.getY(i), N.getZ(i)); } for (let i = 0; i < g.attributes.position.count; i++) k.push(c.r, c.g, c.b); });
  const g = new T.BufferGeometry(); set(g, p, n, undefined, k); return g;
}
/** Vật thể nhỏ chỉ vẽ trong bán kính r. */
const lod: { m: T.Object3D; x: number; z: number; r: number }[] = [];
export const cull = (x: number, z: number) => { for (const l of lod) l.m.visible = (l.x - x) ** 2 + (l.z - z) ** 2 < l.r * l.r; };
/** InstancedMesh chia theo ô 160 m để máy bỏ qua phần khuất tầm nhìn. */
function scatter(root: T.Group, g: T.BufferGeometry, m: T.Material, list: { x: number; y: number; z: number; r: number; s: number; sy?: number; c?: T.Color }[], cast: boolean, cell = 160, far = 0) {
  const cells = new Map<string, typeof list>(); for (const e of list) { const k = Math.floor(e.x / cell) + ',' + Math.floor(e.z / cell); (cells.get(k) ?? cells.set(k, []).get(k)!).push(e); }
  const M = new T.Matrix4(), Q = new T.Quaternion(), Y = new T.Vector3(0, 1, 0);
  for (const l of cells.values()) { const q = new T.InstancedMesh(g, m, l.length); l.forEach((e, i) => q.setMatrixAt(i, M.compose(new T.Vector3(e.x, e.y, e.z), Q.setFromAxisAngle(Y, e.r), new T.Vector3(e.s, e.sy ?? e.s, e.s)))); if (l[0].c) l.forEach((e, i) => q.setColorAt(i, e.c!)); q.castShadow = cast; q.computeBoundingSphere(); if (far) lod.push({ m: q, x: q.boundingSphere!.center.x, z: q.boundingSphere!.center.z, r: far + q.boundingSphere!.radius }); root.add(q); }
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
    const q = main.at(s), zn = zoneAt(s), beach = zn === 'biển', city = zn === 'phố' || zn === 'đèn lồng' || beach; if (!city || (beach && sd < 0)) continue;
    const big = zn !== 'đèn lồng' && rnd() < (beach ? .75 : .3), w = big ? rnd(18, 26) : 16, d = big ? 18 : 13, off = q.hw + 6 + d / 2, e = main.at(s, sd * off); if (natural(e.x, e.z) < 3 || !free(e.x, e.z, d / 2 + 2.5) || !put(e.x, e.z, w / 2 + .3)) continue;
    add(big ? (rnd() < .3 ? 1 : 0) : 2, e.x, e.z, w, d, big ? 16 * Math.floor(rnd(2, beach ? 6 : 5)) * .8 : 16, Math.atan2(-q.tz, q.tx), 4);
  }
  // các dãy phía sau
  for (let i = 0; i < 900; i++) { const x = rnd(-340, 440), z = i % 5 ? rnd(225, 730) : rnd(-225, 200); if (i % 5 === 0 ? x < 330 || x > 400 : x > 330) continue; const w = rnd(14, 26), h = rnd() < .2 ? rnd(60, 125) : rnd(14, 42); if (natural(x, z) < 4 || !free(x, z, w * .75 + 14) || !put(x, z, w * .72)) continue; add(h > 58 ? 1 : rnd() < .6 ? 0 : 2, x, z, w, w * rnd(.7, 1), h, rnd() < .5 ? 0 : .35, 3.5); }
  const mats = [0, 1, 2].map(i => { const t = A.tex['fac' + i]; t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 4; return i === 1 ? new T.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: '#ffffff', emissiveIntensity: .16, roughness: .25, metalness: .45 }) : new T.MeshLambertMaterial({ map: t, emissiveMap: t, emissive: '#ffffff', emissiveIntensity: .16 }); });
  for (const [k, b] of cells) { const g = new T.BufferGeometry(); set(g, b.p, b.n, b.uv); const m = new T.Mesh(g, mats[+k[0]]); m.castShadow = m.receiveShadow = true; root.add(m); }
  const g = new T.BufferGeometry(); set(g, roof.p, roof.n, undefined, roof.k); root.add(new T.Mesh(g, new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }))); return used;
}

function plants(root: T.Group, A: Assets, used: [number, number, number][]) {
  const clear = (x: number, z: number, r: number) => !used.some(u => (u[0] - x) ** 2 + (u[1] - z) ** 2 < (u[2] + r) ** 2);
  const palms: any[] = [], t0: any[] = [], t1: any[] = [], posts: any[] = [];
  for (let s = 0; s < main.length; s += 17) for (const sd of [-1, 1]) {
    const q = main.at(s), e = main.at(s, sd * (q.hw + rnd(3, 4.2))); const zn = zoneAt(s); if (overWater(e.x, e.z) || !['phố', 'biển', 'đèn lồng'].includes(zn) || inTunnel(s) || insideOther(main, e.x, e.z, 3) || !clear(e.x, e.z, .5)) continue; palms.push({ x: e.x, y: ground(e.x, e.z), z: e.z, r: rnd(0, 6.3), s: rnd(.85, 1.15) });
  }
  for (let i = 0; i < 170; i++) { const x = rnd(470, 552), z = rnd(-300, 300); if (nearestRoad(x, z).e < 3.4 || ground(x, z) < 1.4) continue; palms.push({ x, y: ground(x, z), z, r: rnd(0, 6.3), s: rnd(.8, 1.25) }); }
  for (let i = 0; i < 5200; i++) {
    const x = rnd(-360, 540), z = i % 5 ? rnd(-900, -262) : rnd(225, 740), y = ground(x, z), near = nearestRoad(x, z).e; if (y < 3.2 || near < 4.5 || !clear(x, z, 3) || (near > 170 && rnd() < .7)) continue; const s = rnd(9, 15) * (z < 0 ? 1.1 : .75); (rnd() < .5 ? t0 : t1).push({ x, y: y - .4, z, r: rnd(0, 3.1), s });
  }
  for (let i = 0, s = 20; s < main.length; s += 42, i++) { const sd = i % 2 ? 1 : -1, q = main.at(s), e = main.at(s, sd * (q.hw + 1.3)); if (overBridge(e.x, e.z) || inTunnel(s) || s > golden[0] && s < golden[1] || insideOther(main, e.x, e.z, 2)) continue; posts.push({ x: e.x, y: e.y - .3, z: e.z, r: Math.atan2(sd * q.tx, sd * q.tz), s: 1 }); }
  const vc = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }), P = (n: string) => merged(A.props.getObjectByName(n)!);
  scatter(root, P('palm'), vc, palms, true, 110, 330); scatter(root, P('post'), vc, posts, true, 160, 330);
  // cây rừng: 2 tấm ảnh chéo nhau, pháp tuyến hướng lên để sáng đều
  const p: number[] = [], n: number[] = [], uv: number[] = []; for (const a of [0, Math.PI / 2]) { const c = Math.cos(a) / 2, s = Math.sin(a) / 2, v = [[-c, 0, -s, 0, 0], [c, 0, s, 1, 0], [c, 1, s, 1, 1], [-c, 1, -s, 0, 1]]; for (const k of [0, 1, 2, 0, 2, 3, 0, 2, 1, 0, 3, 2]) { p.push(v[k][0], v[k][1], v[k][2]); n.push(0, .9, 0); uv.push(v[k][3], v[k][4]); } }
  const cg = new T.BufferGeometry(); set(cg, p, n, uv);
  [t0, t1].forEach((l, i) => scatter(root, cg, new T.MeshLambertMaterial({ map: A.tex['tree' + i], alphaTest: .45, color: '#ffffff', emissive: '#ffffff', emissiveMap: A.tex['tree' + i], emissiveIntensity: .42 }), l, false, 200, 560));
  const st = new T.Mesh(P('statue'), new T.MeshLambertMaterial({ color: '#f4f0e6', emissive: '#d9c3b0', emissiveIntensity: .45 })); st.position.set(150, ground(150, -620) - 1, -620); st.rotation.y = 0; st.scale.setScalar(1.05); root.add(st);
}

/** Lượng tử hóa làm applyMatrix4 mất độ chính xác nên chuyển về số thực trước. */
const real = (g: T.BufferGeometry) => { const o = new T.BufferGeometry(); for (const k of ['position', 'normal']) { const a = g.getAttribute(k), v: number[] = []; for (let i = 0; i < a.count; i++) v.push(a.getX(i), a.getY(i), a.getZ(i)); o.setAttribute(k, new T.Float32BufferAttribute(v, 3)); } if (g.index) o.setIndex(g.index); return o; };

/* ---------- Hầm, hang đá ---------- */
function tunnelMesh(root: T.Group, t: typeof tunnels[0]) {
  const wall = t.rock ? 11.4 : 10.7, prof: [number, number][] = [[-wall, -.6], [-wall, 1.1], [-wall, 2.6], [-wall, 4.6]]; for (let i = 1; i < 10; i++) { const a = Math.PI * (1 - i / 10); prof.push([Math.cos(a) * wall, 4.6 + Math.sin(a) * (t.rock ? 6.4 : 4.4)]); } prof.push([wall, 4.6], [wall, 2.6], [wall, 1.1], [wall, -.6]);
  const p: number[] = [], k: number[] = [], ix: number[] = [], c = new T.Color(), L = prof.length, s0 = t.a - 14, n = Math.ceil((t.b - t.a + 28) / 2);
  for (let i = 0; i <= n; i++) { const s = s0 + i * 2, q = main.at(s), dash = Math.floor(s / 4) % 2 === 0; prof.forEach(([d, y], j) => {
    let D = d, Y = y; if (t.rock && y > 1) { const m = 1 + .09 * Math.sin(s * .37 + j * 1.9) + .07 * Math.sin(s * .83 - j * 2.7); D *= m; Y *= m; }
    p.push(q.x - q.tz * D, q.y + Y, q.z + q.tx * D); const a = t.rock ? .5 + .5 * Math.sin(s * .42 + (d > 0 ? 3 : 0)) : dash ? 1 : .55;
    if (t.rock) c.setRGB(.24, .13, .07).multiplyScalar(.5 + 1.3 * a * Math.exp(-Math.abs(y - 4) / 3)); else if (j === 1 || j === L - 2) c.set('#e8641c').multiplyScalar(.8 * a); else if (j === 2 || j === L - 3) c.setRGB(.5, .52, .56).multiplyScalar(.8 * a); else c.setRGB(.13, .15, .2).multiplyScalar((y > 7.5 ? 1.7 : 1) * a); k.push(c.r, c.g, c.b); }); if (i < n) for (let j = 0; j < L - 1; j++) { const o = i * L + j; ix.push(o, o + 1, o + L, o + 1, o + L + 1, o + L); } }
  const g = new T.BufferGeometry(); set(g, p, undefined, undefined, k); g.setIndex(ix); root.add(new T.Mesh(g, new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide })));
  // dải đèn trần: cam bên trái, xanh bên phải
  for (const sd of [-1, 1]) { const lp: number[] = [], li: number[] = []; for (let s = t.a - 8; s < t.b + 8; s += t.rock ? 11 : 8) { const o = lp.length / 3; for (const e of [0, 1]) { const q = main.at(s + e * (t.rock ? .7 : 4.6)); for (const [d, y] of t.rock ? [[10.2, 3.4], [10.2, 4.3]] : [[7.6, 7.5], [6.7, 8]]) lp.push(q.x - q.tz * d * sd, q.y + y, q.z + q.tx * d * sd); } li.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); } const h = new T.BufferGeometry(); set(h, lp); h.setIndex(li); root.add(new T.Mesh(h, new T.MeshBasicMaterial({ color: t.rock ? new T.Color(5, 2.2, .6) : sd < 0 ? new T.Color(5, 2.5, 1) : new T.Color(1, 3, 5.4), side: T.DoubleSide }))); }
  const brick = canvasTex(256, 256, c => { c.fillStyle = '#d9d0c2'; c.fillRect(0, 0, 256, 256); for (let y = 0; y < 8; y++) for (let x = 0; x < 5; x++) { const v = 185 + Math.random() * 45 | 0; c.fillStyle = `rgb(${v},${v - 8},${v - 22})`; c.fillRect(x * 64 - (y % 2) * 32 + 2, y * 32 + 2, 60, 28); } }); brick.repeat.set(.12, .12);
  // miệng hầm
  for (const e of [0, 1]) {
    const q = main.at(e ? t.b + 13.5 : t.a - 13.5), S = new T.Shape(), R = t.rock ? 25 : 34; if (t.rock) for (let i = 0; i <= 18; i++) { const a = Math.PI * i / 18, m = R * (.93 + .07 * Math.sin(i * 1.3)); S[i ? 'lineTo' : 'moveTo'](Math.cos(a) * m, Math.sin(a) * m * .9 - 2); } else { S.moveTo(-R, -8); S.lineTo(R, -8); S.lineTo(R, 13); S.lineTo(14, 17); S.lineTo(-14, 17); S.lineTo(-R, 13); }
    const H = new T.Path(); prof.forEach(([d, y], i) => H[i ? 'lineTo' : 'moveTo'](d * .985, Math.max(-1.9, y * .985))); S.holes.push(H); const sg = new T.ExtrudeGeometry(S, { depth: t.rock ? 6 : 2, bevelEnabled: false }), m = new T.Mesh(sg, new T.MeshLambertMaterial({ map: t.rock ? null : brick, color: t.rock ? '#8d8574' : '#e6dccb', emissive: t.rock ? '#2a241c' : '#4a4038', side: T.DoubleSide, flatShading: t.rock })); m.position.set(q.x, q.y, q.z); m.rotation.y = Math.atan2(-q.tx, -q.tz) + (e ? Math.PI : 0); m.castShadow = true; root.add(m);
    if (!t.rock) { const f = canvasTex(1024, 128, x => { x.fillStyle = '#1a2230'; x.fillRect(0, 0, 1024, 128); x.fillStyle = '#ffd98a'; x.font = 'italic 800 84px Saira,sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('HẦM HẢI VÂN', 512, 70); }), b = new T.Mesh(new T.PlaneGeometry(20, 2.5), new T.MeshBasicMaterial({ map: f })); b.position.set(0, 11.9, 2.12); b.position.applyAxisAngle(new T.Vector3(0, 1, 0), m.rotation.y).add(m.position); b.rotation.y = m.rotation.y; root.add(b); }
  }
}

/* ---------- Danh thắng: Cầu Vàng, Ngũ Hành Sơn, phố đèn lồng, biển ---------- */
function sights(root: T.Group, A: Assets, used: [number, number, number][]) {
  const X = A.street, G = (n: string) => merged(X.getObjectByName(n)!), vc = new T.MeshLambertMaterial({ vertexColors: true }); tunnels.forEach(t => tunnelMesh(root, t));
  // đôi bàn tay đá: ngón tay hướng vào cầu
  const hg = G('hand'), Lg = golden[1] - golden[0]; ([[.2, 1], [.34, -1], [.5, 1], [.66, -1]] as const).forEach(([f, sd]) => { const s = golden[0] + Lg * f, q = main.at(s, sd * (main.at(s).hw + 4.6)), h = new T.Mesh(hg, vc); h.scale.setScalar(1.55); h.position.set(q.x, q.y + 5.4, q.z); h.rotation.y = Math.atan2(q.tx * sd, q.tz * sd); h.castShadow = true; root.add(h); });
  const pm = new T.MeshLambertMaterial({ color: '#9a917f' }); for (let s = golden[0] + 40; s < golden[1] - 20; s += 34) { const q = main.at(s), m = new T.Mesh(new T.CylinderGeometry(1.5, 2.4, q.y + 8, 8), pm); m.position.set(q.x, (q.y - 3.4 - 8) / 2 - .6, q.z); root.add(m); }
  // núi đá vôi
  const rock = (sd: number) => { const ig = new T.IcosahedronGeometry(1, 5); ig.deleteAttribute('uv'); ig.deleteAttribute('normal'); const g = mergeVertices(ig, 1e-4), P = g.attributes.position, k: number[] = [], v = new T.Vector3(); for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i); const a = Math.atan2(v.z, v.x), w = 1 + .16 * Math.sin(a * 5 + sd) + .1 * Math.sin(a * 11 - sd * 2 + v.y * 3) + .13 * Math.sin(v.y * 7 + a * 2 + sd * 3), t = Math.sign(v.y) * Math.pow(Math.abs(v.y), .72); P.setXYZ(i, v.x * w * (1 - .25 * Math.max(0, v.y)), t, v.z * w * (1 - .25 * Math.max(0, v.y))); } g.computeVertexNormals(); const N = g.attributes.normal, c = new T.Color(), gr = new T.Color('#5c8a3a'), st = new T.Color('#b0a796'), dk = new T.Color('#857c6e'); for (let i = 0; i < P.count; i++) { const n = Math.sin(P.getX(i) * 9 + P.getY(i) * 13 + sd) * Math.sin(P.getZ(i) * 11) * .25; c.copy(st).lerp(dk, .5 + n * 2).lerp(gr, smooth(.25, .5, N.getY(i) + n)); k.push(c.r, c.g, c.b); } g.setAttribute('color', new T.Float32BufferAttribute(k, 3)); return g; };
  const L: any[][] = [[], [], []]; let m = 0; for (let i = 0; i < 900 && m < 26; i++) { const x = rnd(330, 560), z = rnd(270, 700), R = rnd(12, 30) * (i < 500 ? 1 : .6), nr = nearestRoad(x, z); if (nr.e < R * 1.12 + 3 || used.some(u => Math.hypot(u[0] - x, u[1] - z) < (u[2] + R) * .85)) continue; used.push([x, z, R]); L[m++ % 3].push({ x, y: ground(x, z) - 6, z, r: rnd(0, 6), s: R, sy: R * rnd(1.7, 2.9) }); }
  L.forEach((l, i) => scatter(root, rock(i * 2.1 + 1), vc, l, false, 200, 900));
  const cv = tunnels[1], lumps: any[] = []; for (let s = cv.a - 6; s < cv.b + 8; s += 13) for (const sd of [-1, 1]) { const e = main.at(s, sd * 24); lumps.push({ x: e.x, y: e.y - 5, z: e.z, r: s, s: 11, sy: 26 + (s * 7 % 9) }); } scatter(root, rock(5), vc, lumps, false, 200, 900); for (let s = cv.a; s < cv.b; s += 14) { const e = main.at(s), q = new T.Mesh(rock(s), vc); q.position.set(e.x, e.y + 25, e.z); q.scale.set(19, 13, 19); root.add(q); }
  for (const s0 of [zone('núi đá')[0] + 70, zone('núi đá')[1] - 150]) for (let s = s0; s < s0 + 90; s += 5) { const q = main.at(s, -(17 + 5)); if (nearestRoad(q.x, q.z).e < 7 || used.some(u => Math.hypot(u[0] - q.x, u[1] - q.z) < u[2] * .95 + 5)) continue; const o = new T.Mesh(G('pagoda'), vc); o.position.set(q.x, ground(q.x, q.z) - .5, q.z); o.scale.setScalar(1.3); o.castShadow = true; root.add(o); used.push([q.x, q.z, 6]); break; }
  // tàu cá
  const boats: any[] = []; for (let i = 0; i < 22; i++) { const river = i > 13, x = river ? rnd(35, 250) * (i % 2 ? 1 : -1) : rnd(615, 860), z = river ? rnd(-190, 160) : rnd(-420, 320); if (natural(x, z) > -5) continue; boats.push({ x, y: .15, z, r: rnd(0, 6), s: river ? 1 : 1.5 }); } scatter(root, G('boat'), vc, boats, false, 300);
  // dây đèn lồng ngang phố
  const [a, b] = zone('đèn lồng'), lan: any[] = [], wire: number[] = [], C = ['#ff3a22', '#ffb020', '#ff6a2a', '#e8407a', '#30b8d8', '#ffd23d'].map(c => new T.Color(c).multiplyScalar(1.9)); let row = 0;
  for (let s = a + 6; s < b; s += 12, row++) { const W = main.at(s).hw + 3, N = 9; let P: T.Vector3 | null = null; for (let i = 0; i <= N; i++) { const u = i / N * 2 - 1, e = main.at(s + (row % 2 ? u : -u) * 5, u * W), y = e.y + 7.2 + 2.6 * u * u, Q = new T.Vector3(e.x, y, e.z); if (P) wire.push(P.x, P.y, P.z, Q.x, Q.y, Q.z); P = Q; if (i && i < N) lan.push({ x: Q.x, y: Q.y - .75, z: Q.z, r: 0, s: 1.25, c: C[(i * 5 + row * 7) % 6] }); } }
  scatter(root, G('lantern'), new T.MeshBasicMaterial({ vertexColors: true }), lan, false, 120, 420); const wg = new T.BufferGeometry(); set(wg, wire); root.add(new T.LineSegments(wg, new T.LineBasicMaterial({ color: '#2a1c18' })));
}

/** Xe cộ và đồ vật húc được: mỗi loại một InstancedMesh, chỉ vẽ thứ ở gần. */
export function streetView(S: T.Scene, A: Assets, st: Street) {
  const M = new T.Matrix4(), Q = new T.Quaternion(), R = new T.Quaternion(), P = new T.Vector3(), U = new T.Vector3(1, 1, 1), Y = new T.Vector3(0, 1, 0), X = new T.Vector3(), col = ['#f4f4f2', '#c22a22', '#2f6fc0', '#e0b020', '#3a4048', '#3d8f6a'].map(c => new T.Color(c));
  const mk = (n: string, k: number, mat: T.Material) => { const m = new T.InstancedMesh(merged(A.street.getObjectByName(n)!), mat, k); m.frustumCulled = false; m.count = 0; S.add(m); return m; };
  const lam = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }), car = new T.MeshStandardMaterial({ vertexColors: true, roughness: .32, metalness: .15, envMapIntensity: 1.1 }), KS: Kind[] = ['cone', 'barrel', 'crate', 'barrier', 'umb', 'stall', 'moto'], VS: VKind[] = ['sedan', 'van', 'bus'];
  const tm = Object.fromEntries(KS.map(k => [k, mk(k, 60, lam)])), vm = Object.fromEntries(VS.map(k => [k, mk(k, 12, car)])); for (const k of VS) for (let i = 0; i < 12; i++) vm[k].setColorAt(i, col[0]);
  const vb = new T.InstancedMesh(new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ map: A.tex.shadow, transparent: true, depthWrite: false, color: 0, polygonOffset: true, polygonOffsetFactor: -4 }), 40); vb.frustumCulled = false; S.add(vb);
  return (x: number, z: number, fx: number, fz: number) => {
    const n: Record<string, number> = {}; let nb = 0; for (const k of [...KS, ...VS]) n[k] = 0;
    const put = (m: T.InstancedMesh, k: string, b: { x: number; y: number; z: number; h: number; a: number; ux: number; uz: number }, mid: number) => { Q.setFromAxisAngle(Y, -b.h); if (b.a) { R.setFromAxisAngle(X.set(b.ux, 0, b.uz).normalize(), b.a); Q.premultiply(R); P.set(0, mid, 0).applyQuaternion(R).negate().add(X.set(b.x, b.y + mid, b.z)); } else P.set(b.x, b.y, b.z); m.setMatrixAt(n[k]++, M.compose(P, Q, U)); };
    const see = (b: { x: number; z: number }, r: number) => { const dx = b.x - x, dz = b.z - z; return dx * dx + dz * dz < r * r && dx * fx + dz * fz > -14; };
    for (const t of st.things) if (n[t.k] < 60 && see(t, 190)) put(tm[t.k], t.k, t, .5);
    for (const v of st.vehs) if (see(v, 480)) { vm[v.k].setColorAt(n[v.k], col[v.col]); put(vm[v.k], v.k, v, .8); if (!v.fly) { Q.setFromAxisAngle(Y, -v.h); vb.setMatrixAt(nb++, M.compose(P.set(v.x, v.y + .04, v.z), Q, X.set(v.W * 3.1, 1, v.L * 2.9))); } }
    for (const k of KS) { tm[k].count = n[k]; tm[k].visible = n[k] > 0; tm[k].instanceMatrix.needsUpdate = true; } for (const k of VS) { vm[k].count = n[k]; vm[k].visible = n[k] > 0; vm[k].instanceMatrix.needsUpdate = vm[k].instanceColor!.needsUpdate = true; } vb.count = nb; vb.instanceMatrix.needsUpdate = true;
  };
}

function signs(root: T.Group) {
  const arrow = (right: boolean) => canvasTex(256, 128, c => { c.fillStyle = '#c4231d'; c.fillRect(0, 0, 256, 128); c.strokeStyle = '#fff'; c.lineWidth = 26; for (const x of [50, 128, 206]) { const k = right ? 1 : -1; c.beginPath(); c.moveTo(x - 20 * k, 20); c.lineTo(x + 20 * k, 64); c.lineTo(x - 20 * k, 108); c.stroke(); } });
  const g = new T.PlaneGeometry(3, 1.5); g.translate(0, 1.9, 0);
  for (const right of [true, false]) {
    const l: any[] = []; for (let s = 0; s < main.length; s += 16) { const q = main.at(s); if (Math.abs(q.curv) < .0105 || (q.curv > 0) !== right) continue; const sd = right ? -1 : 1, e = main.at(s, sd * (q.hw + 1.2)); if (insideOther(main, e.x, e.z, 2)) continue; if (inTunnel(s) || s > golden[0] && s < golden[1]) continue; const nx = -q.tx - sd * -q.tz, nz = -q.tz - sd * q.tx; l.push({ x: e.x, y: e.y, z: e.z, r: Math.atan2(nx, nz), s: 1 }); }
    const t = arrow(right); scatter(root, g, new T.MeshLambertMaterial({ map: t, emissive: '#fff', emissiveMap: t, emissiveIntensity: .35, side: T.DoubleSide }), l, false);
  }
  // mắt phản quang dọc mép đường: lướt qua nhanh nên tạo cảm giác tốc độ
  const eyes: any[][] = [[], []]; for (let s = 0; s < main.length; s += 9) for (const sd of [-1, 1]) { const q = main.at(s), e = main.at(s, sd * (q.hw - .22)); if (insideOther(main, e.x, e.z, 0)) continue; eyes[sd < 0 ? 0 : 1].push({ x: e.x, y: e.y + .05, z: e.z, r: Math.atan2(-q.tx, -q.tz), s: 1 }); }
  const eg = new T.BoxGeometry(.1, .05, .16); eyes.forEach((l, i) => scatter(root, eg, new T.MeshBasicMaterial({ color: i ? new T.Color(3, .8, .2) : new T.Color(2.4, 1.9, .9) }), l, false, 160, 260));
  // khung đèn trên dốc nhảy
  const neon = [new T.Color(3.4, .5, 5), new T.Color(.4, 2.6, 5)].map(color => new T.MeshBasicMaterial({ color }));
  for (const rp of ramps) { const q = rp.path.at(rp.s0 + rp.len, rp.d), F = new T.Group(), gm = neon[rp.spin ? 0 : 1], w = rp.w / 2 + .5, H = 8.5; for (const [bx, by, sx, sy] of [[-w, H / 2, .16, H], [w, H / 2, .16, H], [0, H, w * 2 + .16, .16]]) { const m = new T.Mesh(new T.BoxGeometry(sx, sy, .16), gm); m.position.set(bx, by, 0); F.add(m); } F.position.set(q.x, q.y, q.z); F.rotation.y = Math.atan2(-q.tx, -q.tz); root.add(F); }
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
    const g = new T.BufferGeometry(); set(g, p, undefined, uv); g.setIndex(ix); const m = new T.Mesh(g, hdr(new T.MeshBasicMaterial({ map, side: T.DoubleSide, fog: false, depthWrite: false, depthTest: false }))); m.renderOrder = ord; m.frustumCulled = false; map.anisotropy = 2; return m;
  };
  G.add(part(A.tex.b360, -180, 180, -40, 50, 1900, -12), part(A.tex.skyL, -180, 0, -6, 48, 1800, -11), part(A.tex.skyR, 0, 180, -6, 48, 1800, -11)); return G;
}

/** Môi trường phản chiếu dựng từ chính bầu trời của game nên bóng trên xe sắc nét và khớp cảnh. */
export function makeEnv(R: T.WebGLRenderer, A: Assets) {
  const S = new T.Scene(), g = new T.Mesh(new T.SphereGeometry(900, 32, 12, 0, Math.PI * 2, Math.PI * .503, Math.PI * .5), new T.MeshBasicMaterial({ color: '#2a2a30', side: T.BackSide, depthTest: false })); g.renderOrder = 1; S.add(sky(A), g);
  const d = new T.Mesh(new T.CircleGeometry(38, 24), new T.MeshBasicMaterial({ color: new T.Color(70, 46, 26), depthTest: false, side: T.DoubleSide })); d.position.set(Math.sin(SUN_AZ), .19, -Math.cos(SUN_AZ)).multiplyScalar(800); d.lookAt(0, 0, 0); d.renderOrder = 2; S.add(d);
  const P = new T.PMREMGenerator(R), t = P.fromScene(S, 0, 1, 3000).texture; return t;
}
/** Gộp mesh tĩnh cùng vật liệu, cùng khu vực thành một để giảm số lệnh vẽ. */
function mergeStatic(root: T.Group) {
  root.updateMatrixWorld(true); const G = new Map<string, T.Mesh[]>(), v = new T.Vector3(), N = new T.Matrix3();
  root.traverse(o => { if (!(o instanceof T.Mesh) || o instanceof T.InstancedMesh || Array.isArray(o.material) || o.geometry.boundingSphere?.radius === Infinity) return; const g = o.geometry as T.BufferGeometry; g.computeBoundingSphere(); if (g.boundingSphere!.radius > 700) return; v.copy(g.boundingSphere!.center).applyMatrix4(o.matrixWorld); const m = o.material as T.Material, k = [m.uuid, o.castShadow, o.receiveShadow, Object.keys(g.attributes).sort().join(), Math.floor(v.x / 230), Math.floor(v.z / 230)].join('|'); (G.get(k) ?? G.set(k, []).get(k)!).push(o); });
  for (const l of G.values()) {
    if (l.length < 2) continue; const names = Object.keys(l[0].geometry.attributes), out: Record<string, number[]> = {}, ix: number[] = []; let base = 0; for (const n of names) out[n] = [];
    for (const o of l) { const g = o.geometry as T.BufferGeometry, c = g.attributes.position.count; N.getNormalMatrix(o.matrixWorld); for (const n of names) { const a = g.getAttribute(n), q = out[n]; for (let i = 0; i < c; i++) { if (n === 'position') { v.fromBufferAttribute(a as T.BufferAttribute, i).applyMatrix4(o.matrixWorld); q.push(v.x, v.y, v.z); } else if (n === 'normal') { v.fromBufferAttribute(a as T.BufferAttribute, i).applyMatrix3(N).normalize(); q.push(v.x, v.y, v.z); } else for (let e = 0; e < a.itemSize; e++) q.push(a.getComponent(i, e)); } } if (g.index) for (let i = 0; i < g.index.count; i++) ix.push(base + g.index.getX(i)); else for (let i = 0; i < c; i++) ix.push(base + i); base += c; }
    const g = new T.BufferGeometry(); for (const n of names) g.setAttribute(n, new T.Float32BufferAttribute(out[n], out[n].length / base)); g.setIndex(ix); const m = new T.Mesh(g, l[0].material); m.castShadow = l[0].castShadow; m.receiveShadow = l[0].receiveShadow; l.forEach(o => o.removeFromParent()); root.add(m);
  }
}
export function buildWorld(S: T.Scene, A: Assets) {
  const root = new T.Group(); S.add(root); const dome = sky(A); S.add(dome); S.background = new T.Color('#6f86b0');
  terrain(root);
  const low = new T.Vector3(Math.sin(SUN_AZ), .16, -Math.cos(SUN_AZ)), wm = waterMat(rippleTex(), low), water = new T.Mesh(new T.PlaneGeometry(5000, 5000), wm.m); water.rotation.x = -Math.PI / 2; root.add(water);
  const rt = A.tex.road; rt.wrapT = T.RepeatWrapping; rt.anisotropy = 8;
  // độ ướt: vệt bánh xe và vũng loang bóng hơn phần còn lại
  const wet = canvasTex(256, 512, c => { c.fillStyle = 'rgb(128,118,128)'; c.fillRect(0, 0, 256, 512); c.filter = 'blur(9px)'; for (let i = 0; i < 46; i++) { const x = Math.random() * 256, y = Math.random() * 512, v = 26 + Math.random() * 60 | 0; c.fillStyle = `rgba(128,${v},128,.8)`; for (const o of [-512, 0, 512]) { c.beginPath(); c.ellipse(x, y + o, 8 + Math.random() * 22, 26 + Math.random() * 60, 0, 0, 7); c.fill(); } } for (const x of [36, 74, 112, 146, 184, 222]) { c.fillStyle = 'rgba(128,52,128,.45)'; c.fillRect(x - 7, -20, 14, 560); } c.filter = 'none'; const im = c.getImageData(0, 0, 256, 512); for (let i = 0; i < im.data.length; i += 4) { const k = (Math.random() - .5) * 26; im.data[i] = 128 + (Math.random() - .5) * 200; im.data[i + 1] = clamp(im.data[i + 1] + k, 0, 255); im.data[i + 2] = 128 + (Math.random() - .5) * 200; } c.putImageData(im, 0, 0); }, false); wet.anisotropy = 8;
  road(root, main, slick(rt, wet, low), 0);
  const dirt = canvasTex(256, 1024, c => { c.fillStyle = '#8d6b45'; c.fillRect(0, 0, 256, 1024); for (let i = 0; i < 16000; i++) { const v = Math.random(); c.fillStyle = v < .5 ? 'rgba(90,62,36,.35)' : 'rgba(190,155,110,.3)'; c.fillRect(Math.random() * 256, Math.random() * 1024, 1 + Math.random() * 4, 2 + Math.random() * 14); } c.fillStyle = 'rgba(60,40,22,.35)'; for (const x of [66, 158]) c.fillRect(x, 0, 32, 1024); });
  const dm = new T.MeshLambertMaterial({ map: dirt }), sandM = new T.MeshLambertMaterial({ map: dirt, color: '#ffe2ae', emissive: '#6b5230', emissiveIntensity: .5 }); cuts.forEach((c, i) => road(root, c, i === 1 ? sandM : dm, -.05));
  const rm = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }); paths.forEach(p => rails(root, p, rm)); rampMesh(root);
  // cầu Rồng
  A.bridge.traverse(o => { if (o instanceof T.Mesh) { const m = o.material as T.MeshStandardMaterial; m.side = T.DoubleSide; o.castShadow = o.receiveShadow = true; if (m.name.startsWith('gold')) m.envMapIntensity = 1.6; if (m.name === 'lamp') m.emissiveIntensity = 5; } });
  for (let i = 0; i < 11; i++) { const g = new T.Group(); for (const n of ['bridge', i === 1 ? 'dhead' : i > 1 && i < 9 ? 'dfull' : i === 9 ? 'dtail' : '']) if (n) g.add(A.bridge.getObjectByName(n)!.clone()); g.position.set(0, BRIDGE.y, BRIDGE.z0 - i * 40); root.add(g); }
  const pier = new T.MeshLambertMaterial({ color: '#a8a39a' }); for (let z = 170; z > -230; z -= 80) { const m = new T.Mesh(new T.BoxGeometry(34, 9, 4), pier); m.position.set(-9, 2, z); root.add(m); }
  const used = buildings(root, A); sights(root, A, used); plants(root, A, used); signs(root);
  // bình nitro
  const can = new T.Group(), body = new T.Mesh(new T.CapsuleGeometry(.34, .8, 4, 12), new T.MeshStandardMaterial({ color: '#1aa7ff', emissive: '#0a6cff', emissiveIntensity: 1.2, roughness: .25, metalness: .4 })), ring = new T.Mesh(new T.TorusGeometry(.85, .06, 6, 28), new T.MeshBasicMaterial({ color: new T.Color(.6, 2.6, 4.5) })); body.rotation.z = .4; can.add(body, ring);
  const cans = bottles.map(b => { const c = can.clone(); c.position.set(b.x, b.y, b.z); root.add(c); return c; });
  mergeStatic(root);
  // cảnh tĩnh: tính ma trận một lần rồi thôi
  const live = new T.Group(); cans.forEach(c => live.add(c)); S.add(live); root.traverse(o => { o.matrixAutoUpdate = false; o.updateMatrix(); }); root.updateMatrixWorld(true); root.updateMatrixWorld = () => {};
  return { dome, sea: wm.u, cans };
}
