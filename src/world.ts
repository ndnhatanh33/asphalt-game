// Dựng cảnh Đà Nẵng quanh đường đua: địa hình, mặt đường, lan can, cầu Rồng, nhà, cây.
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { map, main, streetsAt, cuts, forks, paths, ramps, pads, rampHeight, bottles, insideOther, smooth, clamp, BRIDGE, START, overBridge, zoneAt, zone, tunnels, inTunnel, bridges, onBridge, type Path } from './track.ts';
import { ZI, type MapDef } from './maps.ts';
import { dim, type Street, type Kind, type VKind } from './street.ts';
import { MODELS, carBody } from './cars.ts';
import { slick, dropLite, waterMat, rocky, carMat } from './light.ts';
import type { Car } from './car.ts';
import { landmarks } from './landmarks.ts';
import { drawn } from './tex.ts';
import { bake, type Lod } from './bake.ts';
import { Town, NAMES } from './town.ts';
import type { Mood } from './mood.ts';

let seed = 11; const rnd = (a = 0, b = 1) => { seed = seed * 16807 % 2147483647; return a + (b - a) * seed / 2147483647; };
let md: Mood;
/** Thành phố của màn: màn đường thật dùng chung kiểu nhà, cây, cầu với màn cùng nơi. */
const base = () => map.base ?? map.id;

export interface Assets { car: T.Group; bridge: T.Group; props: T.Group; street: T.Group; rival: T.Group; tex: Record<string, T.Texture> }
const gl = new GLTFLoader(), tl = new T.TextureLoader(), url = (n: string) => './assets/' + n, tick = (l: Promise<any>[], on: (f: number) => void) => { let d = 0; return Promise.all(l.map(p => p.then(r => { on(++d / l.length); return r; }))); };
const texs = (A: Assets, names: string[]) => names.filter(n => !A.tex[n.split('.')[0]]).map(n => tl.loadAsync(url(n)).then(t => { t.colorSpace = T.SRGBColorSpace; A.tex[n.split('.')[0]] = t; }));
/** Phần dùng chung cho mọi màn. */
export async function load(on: (f: number) => void): Promise<Assets> {
  const A = { tex: {} } as Assets; await tick([...(['car', 'props', 'street', 'rival'] as const).map(n => gl.loadAsync(url(n + '.glb')).then(g => { A[n] = g.scene as T.Group; })), ...texs(A, ['road.jpg', 'shadow.png', 'ground.jpg', 'rock.jpg'])], on); return A;
}
/** Phần riêng của màn và thời điểm, tải khi cần. */
export async function loadMap(A: Assets, m: MapDef, d: Mood, on: (f: number) => void) {
  const o = m.base ?? m.id, F = ['up0', 'up1', 'shop', 'fac0', 'fac1', ...(o === 'dl' || o === 'hv' || o === 'dn' ? ['fac4'] : [])], l = texs(A, [...d.sky, 'wall.jpg', ...F.map(i => i + '.jpg'), ...(d.win ? F.map(i => i + 'n.jpg') : []), ...[...new Set(m.kinds)].map(k => `tr${k}.webp`)]);
  if (o === 'dn' && !A.bridge) l.push(gl.loadAsync(url('bridge.glb')).then(g => { A.bridge = g.scene; })); await tick(l, on);
}

/* ---------- Địa hình ---------- */
const natural = (x: number, z: number) => map.natural(x, z);
const CELL = 24, REACH = 3, grid = new Map<number, [Path, number][]>(), key = (x: number, z: number) => Math.floor(x / CELL) * 1000 + Math.floor(z / CELL);
const index = () => { grid.clear(); for (const p of paths) if (p.kind !== 'sky') for (let i = 0; i < p.n; i += 2) { const k = key(p.x[i], p.z[i]); (grid.get(k) ?? grid.set(k, []).get(k)!).push([p, i]); } };
/** Đường gần nhất trong khoảng 70 m. */
export function nearestRoad(x: number, z: number) {
  const best: { e: number; y: number; i: number; main: boolean; s: number; p: Path } = { e: 200, y: 0, i: -1, main: true, s: 0, p: main };
  for (let a = -REACH; a <= REACH; a++) for (let b = -REACH; b <= REACH; b++) for (const [p, i] of grid.get(key(x + a * CELL, z + b * CELL)) ?? []) { const e = Math.hypot(x - p.x[i], z - p.z[i]) - p.hw[i]; if (e < best.e) { best.e = e; best.y = p.y[i]; best.i = i; best.main = p === main; best.p = p; best.s = i * p.ds; } }
  return best;
}
const overWater = (x: number, z: number) => base() === 'dn' && Math.abs(x) < 60 && z < 204 && z > -246;
const hollow = (s: number, m: number) => tunnels.find(t => !t.rock && s > t.a - m && s < t.b + m);
function ground(x: number, z: number) {
  const n = natural(x, z); if (overWater(x, z)) return n;
  const r = nearestRoad(x, z); if (bridges.some(b => (b.on ?? main) === r.p && r.s > b.a + 24 && r.s < b.b - 20)) return n; if (r.main && hollow(r.s, -4)) return Math.max(n, r.y + (map.real ? 9.8 : 14) - Math.max(0, r.e - 10) * .4);
  return r.y - .55 + (n - r.y + .55) * smooth(8, 42, r.e);
}
/** Ô địa hình cắt ngang miệng hầm thì bỏ. */
const atMouth = (x: number, z: number) => { const r = nearestRoad(x, z); return r.main && r.e < 9 && tunnels.some(t => !t.rock && (Math.abs(r.s - t.a) < 19 || Math.abs(r.s - t.b) < 19)); };
/** Màn đường thật dài cả chục km: ô dày 10 m sát đường, ô thưa 40 m và 160 m ở xa, mép ô rủ xuống để không hở khe. */
function terrainReal(root: T.Group, A: Assets) {
  const [bx0, bz0, bx1, bz1] = map.real!.box, sand = new T.Color('#dcc496'), grass = new T.Color(map.grass), dry = new T.Color(map.grass).lerp(new T.Color('#b9a860'), .45), wood = new T.Color(map.wood), pave = new T.Color('#a29a8d'), mud = new T.Color('#6b5a3c'), c = new T.Color(), v = new T.Vector3();
  const m = new T.MeshLambertMaterial({ vertexColors: true, map: A.tex.ground }); A.tex.ground.wrapS = A.tex.ground.wrapT = T.RepeatWrapping; A.tex.ground.anisotropy = 4;
  const C = 160, near = new Set<string>(); for (const p of paths) if (p.kind !== 'sky') for (let i = 0; i < p.n; i += 15) for (const a of [-70, 0, 70]) for (const b of [-70, 0, 70]) near.add(Math.floor((p.x[i] + a) / C) + ',' + Math.floor((p.z[i] + b) / C));
  const tile = (x0: number, z0: number, S: number, N: number, skip: ((x: number, z: number) => boolean) | null, fine: boolean) => {
    const W = N + 3, h = new Float32Array(W * W); let top = -9; for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) h[j * W + i] = (fine ? ground : natural)(x0 + (i - 1) * S, z0 + (j - 1) * S);
    const p: number[] = [], n: number[] = [], k: number[] = [], uv: number[] = [], ix: number[] = [], put = (i: number, j: number, dy: number) => {
      const o = (j + 1) * W + i + 1, x = x0 + i * S, z = z0 + j * S, y = h[o]; top = Math.max(top, y); v.set(h[o - 1] - h[o + 1], 2 * S, h[o - W] - h[o + W]).normalize(); p.push(x, y - dy, z); n.push(v.x, v.y, v.z); uv.push(x / 14, z / 14);
      const [forest, city, sandy] = map.cover(x, z, y), nz = .5 + .5 * Math.sin(x * .031 + 2 * Math.sin(z * .023)) * Math.cos(z * .037); c.copy(grass).lerp(dry, nz * .6).lerp(wood, forest).lerp(pave, city).lerp(sand, sandy); if (!map.sea && y < 1.5) c.lerp(mud, 1 - smooth(-.5, 1.5, y)); k.push(c.r, c.g, c.b);
    };
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) { put(i, j, 0); if (i < N && j < N) { const x = x0 + (i + .5) * S, z = z0 + (j + .5) * S; if (skip?.(x, z)) continue; const a = j * (N + 1) + i; ix.push(a, a + N + 1, a + 1, a + 1, a + N + 1, a + N + 2); } }
    if (top < -1) return; const drop = fine ? 3 : 14; for (const [a, b, di, dj] of [[0, 0, 1, 0], [0, N, 1, 0], [0, 0, 0, 1], [N, 0, 0, 1]]) for (let e = 0; e < N; e++) { const i = a + di * e, j = b + dj * e; if (skip?.(x0 + clamp(i + .5, .5, N - .5) * S, z0 + clamp(j + .5, .5, N - .5) * S)) continue; const o = p.length / 3, q = j * (N + 1) + i, r = q + (di ? 1 : N + 1); put(i, j, drop); put(i + di, j + dj, drop); ix.push(q, r, o, r, o + 1, o, q, o, r, r, o, o + 1); }
    const g = new T.BufferGeometry(); set(g, p, n, uv, k); g.setIndex(ix); const q = new T.Mesh(g, m); q.receiveShadow = true; root.add(q);
  };
  for (const e of near) { const [i, j] = e.split(',').map(Number); tile(i * C, j * C, 10, 16, atMouth, true); }
  const isNear = (x: number, z: number) => near.has(Math.floor(x / C) + ',' + Math.floor(z / C)), B = 640, X0 = Math.floor(bx0 / B), X1 = Math.ceil(bx1 / B), Z0 = Math.floor(bz0 / B), Z1 = Math.ceil(bz1 / B);
  for (let j = Z0; j < Z1; j++) for (let i = X0; i < X1; i++) tile(i * B, j * B, 40, 16, isNear, false);
  for (let j = Z0 - 3; j < Z1 + 3; j++) for (let i = X0 - 3; i < X1 + 3; i++) if (i < X0 || i >= X1 || j < Z0 || j >= Z1) tile(i * B, j * B, 160, 4, null, false);
}
/** Đường nhánh thật quanh lộ trình: dải nhựa mỏng nằm trên đất. */
function sideStreets(root: T.Group) {
  const cells = new Map<string, { p: number[]; n: number[]; k: number[]; ix: number[] }>(), col = new T.Color(md.lamp > .5 ? '#3a3d46' : '#6a6a6c'), edge = new T.Color(md.lamp > .5 ? '#5a5a5e' : '#b8b2a6');
  for (const st of map.real!.streets) for (let a = 0; a + 1 < st.p.length; a++) {
    const [ax, az] = st.p[a], [bx, bz] = st.p[a + 1], L = Math.hypot(bx - ax, bz - az), N = Math.max(1, Math.round(L / 8)), rx = -(bz - az) / L, rz = (bx - ax) / L, key = Math.floor(ax / 320) + ',' + Math.floor(az / 320), b = cells.get(key) ?? cells.set(key, { p: [], n: [], k: [], ix: [] }).get(key)!;
    for (let i = 0; i <= N; i++) { const u = (i * (L + 1) / N - .5) / L, x = ax + (bx - ax) * u, z = az + (bz - az) * u, y = Math.max(ground(x + rx * st.w, z + rz * st.w), ground(x - rx * st.w, z - rz * st.w), ground(x, z)) + .16, o = b.p.length / 3; for (const [d, c] of [[-st.w - 1.6, edge], [-st.w, col], [st.w, col], [st.w + 1.6, edge]] as const) { b.p.push(x + rx * d, y - (Math.abs(d) > st.w ? .3 : 0), z + rz * d); b.n.push(0, 1, 0); b.k.push(c.r, c.g, c.b); } if (i < N && y > 1.6) for (let q = 0; q < 3; q++) b.ix.push(o + q, o + q + 1, o + q + 4, o + q + 1, o + q + 5, o + q + 4); }
  }
  const m = new T.MeshLambertMaterial({ vertexColors: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }); for (const b of cells.values()) if (b.ix.length) { const g = new T.BufferGeometry(); set(g, b.p, b.n, undefined, b.k); g.setIndex(b.ix); const q = new T.Mesh(g, m); q.userData.keep = true; q.receiveShadow = true; root.add(q); }
}
/** Biển tên đường xanh chữ trắng ở đầu mỗi đường thật. */
function plates(root: T.Group) {
  const list: { s: number; n: string; p: Path }[] = streetsAt.map(([s, n]) => ({ s: s + 34, n, p: main }));
  const ok = list.filter(l => !inTunnel(l.s) && !overBridge(l.p.at(l.s).x, l.p.at(l.s).z)), H = 64, n = ok.length; if (!n) return; const t = canvasTex(1024, H * n, c => ok.forEach((l, i) => { const y = i * H; c.fillStyle = '#0b5cab'; c.fillRect(0, y, 1024, H); c.strokeStyle = '#fff'; c.lineWidth = 4; c.strokeRect(5, y + 5, 1014, H - 10); c.fillStyle = '#fff'; c.font = '700 42px Saira,sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText((/^(Cầu|Hầm|Công trường|Vòng|Nhánh|Nút|Đèo|Đoạn)/.test(l.n) ? l.n : 'Đường ' + l.n).toUpperCase(), 512, y + H / 2 + 2, 980); }));
  const p: number[] = [], uv: number[] = [], N: number[] = [], ix: number[] = [], pole = new T.MeshLambertMaterial({ color: '#8b9298' }); ok.forEach((l, i) => { const q = l.p.at(l.s), e = l.p.at(l.s, q.hw + 5.4), rx = -q.tz, rz = q.tx, W = 4.6, y = q.y + 4.4, o = p.length / 3, v1 = 1 - i / n, v0 = 1 - (i + 1) / n; for (const [a, b, u, v] of [[-W, 0, 0, v0], [W, 0, 1, v0], [W, .58 * 1.7, 1, v1], [-W, .58 * 1.7, 0, v1]]) { p.push(e.x + rx * a, y + b, e.z + rz * a); N.push(-q.tx, 0, -q.tz); uv.push(u, v); } ix.push(o, o + 1, o + 2, o, o + 2, o + 3); for (const d of [-W + .3, W - .3]) { const m = new T.Mesh(new T.BoxGeometry(.18, 6.5, .18), pole); m.position.set(e.x + rx * d + q.tx * .15, y - 2.2, e.z + rz * d + q.tz * .15); root.add(m); } });
  const g = new T.BufferGeometry(); set(g, p, N, uv); g.setIndex(ix); const m = new T.Mesh(g, new T.MeshLambertMaterial({ map: t, emissive: '#fff', emissiveMap: t, emissiveIntensity: .45, side: T.DoubleSide })); m.userData.keep = true; m.frustumCulled = false; root.add(m);
}
function terrain(root: T.Group, A: Assets) {
  if (map.real) return terrainReal(root, A);
  const X0 = -480, Z0 = -1080, S = 10, CX = 4, CZ = 6, NX = 30, NZ = 32, W = CX * NX, h = new Float32Array((W + 1) * (CZ * NZ + 1));
  for (let j = 0; j <= CZ * NZ; j++) for (let i = 0; i <= W; i++) h[j * (W + 1) + i] = ground(X0 + i * S, Z0 + j * S);
  const H = (i: number, j: number) => h[clamp(j, 0, CZ * NZ) * (W + 1) + clamp(i, 0, W)], sand = new T.Color('#dcc496'), grass = new T.Color(map.grass), dry = new T.Color(map.grass).lerp(new T.Color('#b9a860'), .45), wood = new T.Color(map.wood), pave = new T.Color('#a29a8d'), c = new T.Color();
  const m = new T.MeshLambertMaterial({ vertexColors: true, map: A.tex.ground }); A.tex.ground.wrapS = A.tex.ground.wrapT = T.RepeatWrapping; A.tex.ground.anisotropy = 4;
  for (let cz = 0; cz < CZ; cz++) for (let cx = 0; cx < CX; cx++) {
    const p: number[] = [], n: number[] = [], k: number[] = [], uv: number[] = [], ix: number[] = []; let top = -9;
    for (let j = 0; j <= NZ; j++) for (let i = 0; i <= NX; i++) {
      const I = cx * NX + i, J = cz * NZ + j, x = X0 + I * S, z = Z0 + J * S, y = H(I, J), v = new T.Vector3(H(I - 1, J) - H(I + 1, J), 2 * S, H(I, J - 1) - H(I, J + 1)).normalize(); top = Math.max(top, y);
      p.push(x, y, z); n.push(v.x, v.y, v.z); uv.push(x / 14, z / 14);
      const [forest, city, sandy] = map.cover(x, z, y), nz = .5 + .5 * Math.sin(x * .031 + 2 * Math.sin(z * .023)) * Math.cos(z * .037);
      c.copy(grass).lerp(dry, nz * .6).lerp(wood, forest).lerp(pave, city).lerp(sand, clamp(sandy, 0, 1)); if (!map.sea && y < 1.5) c.lerp(new T.Color('#6b5a3c'), smooth(1.5, -.5, y) || 1 - smooth(-.5, 1.5, y)); k.push(c.r, c.g, c.b);
      if (i < NX && j < NZ && !atMouth(x + S / 2, z + S / 2)) { const a = j * (NX + 1) + i; ix.push(a, a + NX + 1, a + 1, a + 1, a + NX + 1, a + NX + 2); }
    }
    if (top < -1) continue; const g = new T.BufferGeometry(); set(g, p, n, uv, k); g.setIndex(ix); const q = new T.Mesh(g, m); q.receiveShadow = true; root.add(q);
  }
}
function set(g: T.BufferGeometry, p: number[], n?: number[], uv?: number[], c?: number[]) { g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); if (n) g.setAttribute('normal', new T.Float32BufferAttribute(n, 3)); if (uv) g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); if (c) g.setAttribute('color', new T.Float32BufferAttribute(c, 3)); }
const made: T.Texture[] = [];
/** Trả bộ nhớ GPU của màn cũ. Ảnh dùng chung sẽ tự nạp lại khi cần. */
/** Card đồ họa bị ngắt: bỏ mọi mã GPU cũ nhưng giữ nguyên cảnh, Three.js sẽ tự nạp lại ở lần vẽ sau. */
export function drop(A: Assets, S: T.Object3D) {
  S.traverse(o => { const m = o as T.Mesh; if (!m.geometry) return; m.geometry.dispose(); if (o instanceof T.InstancedMesh) o.dispose(); for (const q of [m.material].flat()) q.dispose(); }); for (const t of made) t.dispose(); for (const k in A.tex) A.tex[k].dispose();
}
export const refill = () => { for (const t of made) t.userData.refill?.(); };
export function release(A: Assets, holder: T.Object3D) {
  const mats = new Set<T.Material>(); holder.traverse(o => { const m = o as T.Mesh; if (!m.geometry) return; m.geometry.dispose(); if (o instanceof T.InstancedMesh) o.dispose(); for (const q of [m.material].flat()) mats.add(q); }); mats.forEach(m => m.dispose()); for (const t of made.splice(0)) t.dispose(); for (const k in A.tex) if (k !== 'shadow') A.tex[k].dispose();
}
function canvasTex(w: number, h: number, f: (c: CanvasRenderingContext2D) => void, srgb = true) { const t = drawn(w, h, f, srgb); t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 4; made.push(t); return t; }
function rippleTex() {   // normal map sóng, lặp được
  const N = 256, W = [[1, 2, .9], [3, -1, .8], [-2, 5, .6], [7, 3, .4], [5, -8, .35], [-11, 6, .25], [13, 9, .2]];
  return canvasTex(N, N, c => { const im = c.createImageData(N, N); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { let a = 0, b = 0; W.forEach(([kx, ky, m], i) => { const q = Math.cos((kx * x + ky * y) / N * Math.PI * 2 + i * 1.7) * m; a += q * Math.sign(kx) * Math.min(1, Math.abs(kx) / 4 + .4); b += q * Math.sign(ky) * Math.min(1, Math.abs(ky) / 4 + .4); }); const i = (y * N + x) * 4; im.data[i] = 128 + a * 36; im.data[i + 1] = 128 + b * 36; im.data[i + 2] = 235; im.data[i + 3] = 255; } c.putImageData(im, 0, 0); }, false);
}

/* ---------- Mặt đường, lan can, dốc ---------- */
const STEP = 90;   // số mẫu mỗi mảnh (180 m)
function road(root: T.Group, path: Path, mat: T.Material, lift: number) {
  const N = path.closed ? path.n : path.n - 1, avg = (a: number[], r: number) => a.map((_, i) => { let v = 0; for (let j = -r; j <= r; j++) v += a[path.idx(i + j)]; return v / (2 * r + 1); });
  // vệt cao su trên đường chạy lý tưởng: ngoài - trong - ngoài qua mỗi khúc cua
  const near = avg(path.curv, 5), wide = avg(avg(path.curv, 26), 10), line = near.map((c, i) => .5 + clamp((c * 1.5 - wide[i] * 1.6) * 20, -.3, .3)), gum = avg(path.curv.map(c => smooth(.004, .016, Math.abs(c))), 14);
  for (let a = 0; a < N; a += STEP) {
    const p: number[] = [], n: number[] = [], uv: number[] = [], oc: number[] = [], li: number[] = [], ru: number[] = [], ix: number[] = [], m = Math.min(STEP, N - a);
    for (let k = 0; k <= m; k++) {
      const i = path.idx(a + k), hw = path.hw[i] + .1, rx = -path.tz[i], rz = path.tx[i], y = path.y[i] + lift, v = (a + k) * path.ds / 40;
      for (const [d, dy, u] of [[-hw - .6, -3, 0], [-hw, 0, 0], [0, 0, .5], [hw, 0, 1], [hw + .6, -3, 1]]) { p.push(path.x[i] + rx * d, y + dy, path.z[i] + rz * d); n.push(0, 1, 0); uv.push(u, v); ru.push(line[i], gum[i]); oc.push(path === main ? 1 - dim((a + k) * path.ds) : 1); li.push(path === main && !inTunnel((a + k) * path.ds) && !onBridge((a + k) * path.ds)?.gold ? 1 : 0); }
      if (k < m) for (let q = 0; q < 4; q++) { const o = k * 5 + q; ix.push(o, o + 1, o + 5, o + 1, o + 6, o + 5); }
    }
    const g = new T.BufferGeometry(); set(g, p, n, uv); g.setAttribute('occ', new T.Float32BufferAttribute(oc, 1)); g.setAttribute('lit', new T.Float32BufferAttribute(li, 1)); g.setAttribute('rub', new T.Float32BufferAttribute(ru, 2)); g.setIndex(ix); const q = new T.Mesh(g, mat); q.receiveShadow = true; root.add(q);
  }
}
function rails(root: T.Group, path: Path, mat: T.Material) {
  // mặt cắt: [ra ngoài, cao, màu]
  const paved = path === main || forks[cuts.indexOf(path)].wide, PR: [number, number, string][] = paved ? [[.05, 0, '#b8b2a8'], [.3, .5, '#c4beb3'], [.35, .82, '#ece8df'], [.6, .82, '#ece8df'], [.72, -1.5, '#8f8a80']] : [[.1, 0, '#6b5134'], [.15, .55, '#8a6a45'], [.4, .55, '#9a7a52'], [.5, -1.5, '#5a4329']];
  const GO: [number, number, string][] = [[.05, 0, '#c98a1e'], [.25, .35, '#f0b429'], [.3, .9, '#ffcf4a'], [.55, .95, '#ffdf7a'], [.75, .3, '#d89a22'], [.8, -3.4, '#b57c1a']], GR: [number, number, string][] = [[.3, 1.25, '#e0a020'], [.34, 1.38, '#ffe08a'], [.5, 1.38, '#ffd25a'], [.52, 1.22, '#b98216']];
  const WH: [number, number, string][] = [[.05, 0, '#b9bcc0'], [.25, .4, '#d5d8da'], [.3, .95, '#eef0f0'], [.55, .98, '#f6f7f6'], [.75, .3, '#c9ccce'], [.8, -3.4, '#9ea2a6']], RL: [number, number, string][] = [[.44, 1.12, '#cfd6da'], [.4, 1.2, '#eef3f5'], [.52, 1.2, '#eef3f5'], [.5, 1.1, '#8f979c']], c = new T.Color();
  const N = path.closed ? path.n : path.n - 1;
  for (const sd of [-1, 1]) for (let a = 0; a < N; a += STEP) {
    const p: number[] = [], k: number[] = [], ix: number[] = [], m = Math.min(STEP, N - a);
    const KB: [number, number, string][] = [[.05, 0, '#a9a498'], [.1, .2, '#c9c3b5'], [.5, .2, '#d3cdbf'], [.52, .1, '#a9a498']], T1: [number, number, string][] = [[.28, .58, '#8d989c'], [.24, .63, '#dfe6e8'], [.32, .63, '#c3cccf'], [.28, .57, '#6f797d']], T2 = T1.map(([w, y, c]) => [w, y + .36, c] as [number, number, string]);
    const ok = (i: number) => { const e = path.at(i * path.ds, sd * (path.hw[path.idx(i)] + .3)); return !(path === main && overBridge(e.x, e.z)) && !insideOther(path, e.x, e.z, .3); };
    for (let j = 0; j < m; j++) {
      if (!ok(a + j) || !ok(a + j + 1)) continue;
      const br = onBridge((a + j) * path.ds, path), si = (a + j) * path.ds, city = path === main && !br && street(si, sd) && street(si + 4, sd) && !mouth(si, sd), gs = !!br || city;
      if (city && (a + j) % 2 === 0) { const i = path.idx(a + j), o = p.length / 3, d = sd * (path.hw[i] + .28); for (const e of [-.05, .05]) for (const y of [.15, .99]) { p.push(path.x[i] - path.tz[i] * d + path.tx[i] * e, path.y[i] + y, path.z[i] + path.tx[i] * d + path.tz[i] * e); c.set('#c9d1d4'); k.push(c.r, c.g, c.b); } ix.push(o, o + 2, o + 1, o + 1, o + 2, o + 3); }
      for (const pr of city ? [KB, T1, T2] : br ? br.gold ? [GO, GR] : [WH, RL] : paved ? [PR, RL] : [PR]) {
        const o = p.length / 3;
        for (const e of [0, 1]) { const i = path.idx(a + j + e), hw = path.hw[i]; for (const [w, y, col] of pr) { const d = sd * (hw + w); p.push(path.x[i] - path.tz[i] * d, path.y[i] + y, path.z[i] + path.tx[i] * d); c.set(paved && !gs && y === .5 && ((a + j) >> 2) % 2 ? '#c23a2c' : col); k.push(c.r, c.g, c.b); } }
        const L = pr.length; for (let q = 0; q < L - 1; q++) sd > 0 ? ix.push(o + q, o + q + 1, o + L + q, o + q + 1, o + L + q + 1, o + L + q) : ix.push(o + q, o + L + q, o + q + 1, o + q + 1, o + L + q, o + L + q + 1);
      }
    }
    if (!ix.length) continue; const g = new T.BufferGeometry(); set(g, p, undefined, undefined, k); g.setIndex(ix); g.computeVertexNormals(); const q = new T.Mesh(g, mat); q.castShadow = q.receiveShadow = true; root.add(q);
  }
}
/** Gờ đỏ trắng sát mép ở khúc cua, dải đèn dẫn hướng trên tường ngoài cua, và thảm tăng tốc. */
function trims(root: T.Group) {
  const cv = main.curv.map((_, i) => { let v = 0; for (let j = -6; j <= 6; j++) v += main.curv[main.idx(i + j)]; return v / 13; }), p: number[] = [], n: number[] = [], k: number[] = [], lp: number[] = [], lk: number[] = [], c = new T.Color(), at = (i: number, d: number, y: number) => { const q = main.idx(i); return [main.x[q] - main.tz[q] * d, main.y[q] + y, main.z[q] + main.tx[q] * d]; };
  const put = (P: number[], K: number[], q: number[][], col: T.Color, N?: number[]) => { for (const e of [0, 1, 2, 1, 3, 2]) { P.push(...q[e]); K.push(col.r, col.g, col.b); N?.push(0, 1, 0); } }, flush = () => { for (const [P, K, m] of [[p, k, new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide })], [lp, lk, new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide })]] as const) if (P.length) { const g = new T.BufferGeometry(); set(g, P.splice(0), P === p ? n.splice(0) : undefined, undefined, K.splice(0)); root.add(new T.Mesh(g, m)); } };
  for (let i = 0; i < main.n; i++) {
    if (i % 100 === 0) flush(); if (Math.abs(cv[i]) < .006) continue; const s = i * main.ds, side = Math.sign(cv[i]), hw = main.hw[i], hw2 = main.hw[main.idx(i + 1)];
    for (const sd of [side, -side]) {
      const e = at(i, sd * (hw + .3), 0); if (insideOther(main, e[0], e[2], 2.5) || overBridge(e[0], e[2])) continue; const w = sd === side ? 1.15 : .75; c.set((i >> 1) % 2 ? '#c81e16' : '#f1ede4'); put(p, k, [at(i, sd * (hw - w), .03), at(i, sd * hw, .09), at(i + 1, sd * (hw2 - w), .03), at(i + 1, sd * hw2, .09)], c, n);
      if (sd !== side && !onBridge(s) && i % 4 < 3) { const L = md.lamp > .5 ? 1 : .55; c.setRGB(2.6 * L, .95 * L, .12 * L); put(lp, lk, [at(i, sd * (hw + .3), .56), at(i, sd * (hw + .33), .74), at(i + 1, sd * (hw2 + .3), .56), at(i + 1, sd * (hw2 + .33), .74)], c); }
    }
  }
  flush();
}
function padMesh(root: T.Group) {
  const t = canvasTex(128, 128, c => { c.clearRect(0, 0, 128, 128); c.fillStyle = 'rgba(0,70,120,.55)'; c.fillRect(0, 0, 128, 128); c.strokeStyle = '#8ff2ff'; c.lineWidth = 20; c.beginPath(); c.moveTo(22, 92); c.lineTo(64, 42); c.lineTo(106, 92); c.stroke(); c.fillStyle = '#e8fdff'; c.fillRect(0, 0, 7, 128); c.fillRect(121, 0, 7, 128); }), p: number[] = [], uv: number[] = [], ix: number[] = [], NS = 6;
  for (const o of pads) for (let i = 0; i <= NS; i++) { for (const e of [-.5, .5]) { const q = o.path.at(o.s0 + o.len * i / NS, o.d + e * o.w); p.push(q.x, q.y + .045, q.z); uv.push(e + .5, i / NS * 4); } if (i < NS) { const b = p.length / 3 - 2; ix.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); } }
  const g = new T.BufferGeometry(); set(g, p, undefined, uv); g.setIndex(ix); const m = new T.Mesh(g, new T.MeshBasicMaterial({ map: t, color: new T.Color(1.5, 1.7, 1.9), transparent: true, depthWrite: false, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3 })); m.renderOrder = 1; root.add(m); return t;
}
function rampMesh(root: T.Group) {
  const tex = canvasTex(256, 256, c => { c.fillStyle = '#1d2733'; c.fillRect(0, 0, 256, 256); c.strokeStyle = '#ffb21a'; c.lineWidth = 30; for (const y of [70, 198]) { c.beginPath(); c.moveTo(40, y + 34); c.lineTo(128, y - 34); c.lineTo(216, y + 34); c.stroke(); } c.fillStyle = '#e9e4d8'; c.fillRect(0, 0, 10, 256); c.fillRect(246, 0, 10, 256); });
  const m = new T.MeshLambertMaterial({ map: tex, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: .35 }), sm = new T.MeshLambertMaterial({ color: '#39424c', side: T.DoubleSide }), lip = new T.MeshBasicMaterial({ color: new T.Color(1.5, .62, .08), side: T.DoubleSide });
  for (const r of ramps) {
    const NS = 16, ND = 6, p: number[] = [], uv: number[] = [], ix: number[] = [], sp: number[] = [], at = (i: number, j: number) => { const s = r.s0 + r.len * i / NS, d = r.d + r.w * (j / ND - .5), q = r.path.at(s, d); return [q.x, q.y + .04 + rampHeight(r.path, r.s0 + r.len * clamp(i / NS, 1e-4, 1 - 1e-4), r.d + r.w * clamp(j / ND - .5, -.4999, .4999)).h, q.z, q.y] as const; };
    for (let i = 0; i <= NS; i++) for (let j = 0; j <= ND; j++) { const q = at(i, j); p.push(q[0], q[1], q[2]); uv.push(j / ND, i / NS * r.len / 6); if (i < NS && j < ND) { const a = i * (ND + 1) + j; ix.push(a, a + 1, a + ND + 1, a + 1, a + ND + 2, a + ND + 1); } }
    const quad = (a: readonly number[], b: readonly number[]) => sp.push(a[0], a[3], a[2], b[0], b[3], b[2], b[0], b[1], b[2], a[0], a[3], a[2], b[0], b[1], b[2], a[0], a[1], a[2]);
    for (let i = 0; i < NS; i++) for (const j of [0, ND]) quad(at(i, j), at(i + 1, j)); for (let j = 0; j < ND; j++) quad(at(NS, j), at(NS, j + 1));
    const g = new T.BufferGeometry(); set(g, p, undefined, uv); g.setIndex(ix); g.computeVertexNormals(); const a = new T.Mesh(g, m); a.receiveShadow = true; root.add(a);
    const h = new T.BufferGeometry(); set(h, sp); h.computeVertexNormals(); const b = new T.Mesh(h, sm); b.castShadow = true; root.add(b);
    // gờ dẫn hai bên mép dốc
    { const e: number[] = []; for (let i = 0; i < NS; i++) for (const j of [0, ND]) { const A = at(i, j), B = at(i + 1, j); for (const [P, y] of [[A, 0], [B, 0], [B, .34], [A, 0], [B, .34], [A, .34]] as const) e.push(P[0], P[1] + y - .02, P[2]); } const g = new T.BufferGeometry(); set(g, e); g.computeVertexNormals(); root.add(new T.Mesh(g, lip)); }
  }
}

/* ---------- Gộp vật thể Blender thành 1 mesh màu theo đỉnh ---------- */
export function merged(node: T.Object3D): T.BufferGeometry {
  const p: number[] = [], n: number[] = [], k: number[] = [], f: number[] = [], ix: number[] = []; node.updateWorldMatrix(true, true);
  node.traverse(o => { if (!(o instanceof T.Mesh)) return; const g = real(o.geometry).applyMatrix4(o.matrixWorld), mt = o.material as T.MeshStandardMaterial, em = mt.name.startsWith('em') || mt.name === 'tail' || mt.name === 'head', pt = mt.name === 'paint' || mt.name === 'body', c = mt.name === 'tail' ? new T.Color(2.4, .06, .05) : mt.name === 'head' ? new T.Color(3, 2.9, 2.6) : pt ? new T.Color('#fff') : mt.color.clone().multiplyScalar(em ? 2.6 : 1), P = g.attributes.position, N = g.attributes.normal, b0 = p.length / 3; if (g.index) for (let i = 0; i < g.index.count; i++) ix.push(b0 + g.index.getX(i)); else for (let i = 0; i < P.count; i++) ix.push(b0 + i); for (let i = 0; i < P.count; i++) { p.push(P.getX(i), P.getY(i), P.getZ(i)); n.push(N.getX(i), N.getY(i), N.getZ(i)); k.push(c.r, c.g, c.b); f.push(em ? 2 : pt ? 1 : 0); } });
  const g = new T.BufferGeometry(); set(g, p, n, undefined, k); g.setAttribute('fl', new T.Float32BufferAttribute(f, 1)); g.setIndex(ix); return g;
}
/** Vật thể nhỏ chỉ vẽ trong bán kính r. */
const lod: Lod[] = [];
/** k < 1: máy yếu thì vẽ gần hơn. */
export const cull = (x: number, z: number, k = 1) => { for (const l of lod) l.m.visible = (l.x - x) ** 2 + (l.z - z) ** 2 < (l.r * k) ** 2; };
/** InstancedMesh chia theo ô 160 m để máy bỏ qua phần khuất tầm nhìn. */
function scatter(root: T.Group, g: T.BufferGeometry, m: T.Material, list: { x: number; y: number; z: number; r: number; s: number; sy?: number; c?: T.Color }[], cast: boolean, cell = 160, far = 0) {
  const cells = new Map<string, typeof list>(); for (const e of list) { const k = Math.floor(e.x / cell) + ',' + Math.floor(e.z / cell); (cells.get(k) ?? cells.set(k, []).get(k)!).push(e); }
  const M = new T.Matrix4(), Q = new T.Quaternion(), Y = new T.Vector3(0, 1, 0);
  for (const l of cells.values()) { const q = new T.InstancedMesh(g, m, l.length); l.forEach((e, i) => q.setMatrixAt(i, M.compose(new T.Vector3(e.x, e.y, e.z), Q.setFromAxisAngle(Y, e.r), new T.Vector3(e.s, e.sy ?? e.s, e.s)))); if (l[0].c) l.forEach((e, i) => q.setColorAt(i, e.c!)); q.castShadow = cast; q.computeBoundingSphere(); if (far) lod.push({ m: q, x: q.boundingSphere!.center.x, z: q.boundingSphere!.center.z, r: far + q.boundingSphere!.radius }); root.add(q); }
}

/** Có vật nào đã đặt nằm trong bán kính r không. Danh sách dài hàng nghìn nên tra theo ô 64 m. */
const hash = new WeakMap<object, { n: number; m: Map<number, [number, number, number][]> }>(), HK = (i: number, j: number) => i * 4096 + j;
function near(used: [number, number, number][], x: number, z: number, r: number) {
  const h = hash.get(used) ?? { n: 0, m: new Map() }; hash.set(used, h);
  for (; h.n < used.length; h.n++) { const u = used[h.n], a = u[2]; for (let i = Math.floor((u[0] - a) / 64); i <= Math.floor((u[0] + a) / 64); i++) for (let j = Math.floor((u[1] - a) / 64); j <= Math.floor((u[1] + a) / 64); j++) { const k = HK(i, j); (h.m.get(k) ?? h.m.set(k, []).get(k)!).push(u); } }
  for (let i = Math.floor((x - r) / 64); i <= Math.floor((x + r) / 64); i++) for (let j = Math.floor((z - r) / 64); j <= Math.floor((z + r) / 64); j++) for (const u of h.m.get(HK(i, j)) ?? []) if ((u[0] - x) ** 2 + (u[1] - z) ** 2 < (u[2] + r) ** 2) return true; return false;
}
const keep = (used: [number, number, number][], x: number, z: number, r: number) => { used.push([x, z, r]); };
function buildings(root: T.Group, A: Assets, used: [number, number, number][]) {
  const W = new Town(rnd, base()), dl = base() === 'dl', hcm = base() === 'hcm', ups = W.look.up, fl = () => ups[Math.floor(rnd(0, ups.length - 1e-6))], roofC = ['#a4512e', '#7d3a28', '#8a5a3a', '#9a3f2c'];
  const free = (x: number, z: number, r: number) => nearestRoad(x, z).e > r, put = (x: number, z: number, r: number) => { if (near(used, x, z, r)) return false; used.push([x, z, r]); return true; };
  const tower = (f: number, x: number, z: number, w: number, d: number, h: number, a: number, y: number) => f === 2 || f === 3 ? W.row(x, z, w, d, a, y, () => Math.round((h - 4) / 3.3), 1) : W.block(f as 0 | 1 | 4, x, z, w, d, h, a, y);
  landmarks({ root, md, used, ground, rnd, tower, road: (x, z) => nearestRoad(x, z).e });
  /** Biệt thự mái ngói kiểu Pháp. */
  const villa = (x: number, z: number, w: number, d: number, h: number, a: number, y: number, v: number) => { W.block(4, x, z, w, d, h, a, y, false); W.gable(W.frame(x, z, a), w, d, y + h, clamp(d * .4, 2, 5), roofC[v % 4], '#eadcb8', true, .7); };
  const slope = (x: number, z: number, w: number, d: number) => Math.min(ground(x, z), ground(x + w * .4, z), ground(x - w * .4, z), ground(x, z + d * .4), ground(x, z - d * .4));
  // nhà thật: mặt bằng, hướng lấy từ bản đồ; mặt tiền do game vẽ, luôn quay ra đường
  if (map.real) for (const b of map.real.houses) {
    if (near(used, b.x, b.z, 2)) continue; const hill = dl || base() === 'hv', v = Math.abs(Math.round(b.x * 7 + b.z * 13)); let { w, d, a } = b; const r = nearestRoad(b.x, b.z), close = r.e < 60; keep(used, b.x, b.z, Math.hypot(w, d) * .42);
    if (close) { const q = r.p.at(r.s), t = [0, 1, 2, 3].map(k => { const e = a + k * Math.PI / 2; return Math.sin(e) * (q.x - b.x) + Math.cos(e) * (q.z - b.z); }), k = t.indexOf(Math.max(...t)); a += k * Math.PI / 2; if (k % 2) [w, d] = [d, w]; } else if (d < w * .6) { a += Math.PI / 2; [w, d] = [d, w]; }
    const y = hill ? slope(b.x, b.z, b.w, b.d) - .4 : 4, lv = Math.max(0, Math.round((b.h - 3.6) / 3.3)), front = r.e - d / 2 < 16, nr = front ? 2 : r.e < 50 ? 1 : 0, u = map.real.urban(b.x, b.z);
    if (b.h > 27) W.block(b.h > 60 || v % 3 ? 1 : 0, b.x, b.z, w, d, b.h, a, y, true, front);
    else if (Math.min(w, d) > 21 || w * d > 520) W.hall(b.x, b.z, w, d, a, y, clamp(lv + 1, 1, 5));
    else if (hill && v % 5 < 2 && w < 30) villa(b.x, b.z, Math.max(w, 6), d, clamp(b.h, 4, 8), a, y, v);
    else if (base() === 'ct' && u < .3 && w < 13) W.tube(b.x, b.z, w, Math.min(d, 15), a, y, v % 4 ? 0 : 1, nr, v % 4 > 0);
    else if (w > 13 && lv > 3 && v % 2) W.block(0, b.x, b.z, w, d, b.h, a, y, true, front);
    else W.row(b.x, b.z, w, d, a, y, () => clamp(Math.round(lv * .4 + fl() * .7 + rnd(-.4, .4)), 0, 7), nr);
  }
  // nhà bám sát đường, lấp chỗ bản đồ chưa có
  const lot = map.real ? 5 : 16; for (let s = 0; s < main.length; s += map.real ? 2.6 : 6) for (const sd of [-1, 1]) {
    const q = main.at(s), zn = zoneAt(s), bd = ZI[zn].build; if (!bd || onBridge(s) || (map.real ? [90, 150, 210].some(d => { const e = main.at(s, sd * d); return map.natural(e.x, e.z) < 1; }) : bd === 'beach' && sd < 0)) continue; const beach = bd === 'beach', a = Math.atan2(-q.tz, q.tx) + (sd > 0 ? Math.PI : 0);
    if (dl) { if (rnd() < (map.real ? .55 : bd === 'villa' ? .72 : .3)) continue; const vl = rnd() < (map.real ? .3 : 1), w = vl ? rnd(10, 14) : rnd(4.6, 6.6), d = vl ? rnd(8, 10) : 12, off = q.hw + (vl ? rnd(7, 13) : 6) + d / 2, e = main.at(s, sd * off); if (map.natural(e.x, e.z) < 2 || !free(e.x, e.z, d / 2 + 3) || mouth(s, sd) || !put(e.x, e.z, w / 2 + (vl ? 2 : .05))) continue; const y = Math.min(ground(e.x, e.z), q.y) - .3; if (vl) villa(e.x, e.z, w, d, 7.4, a, y, Math.floor(s)); else W.tube(e.x, e.z, w, d, a, y, fl(), 2); continue; }
    const big = bd !== 'old' && rnd() < (map.real ? (beach ? .16 : hcm ? .06 : .02) : beach ? .75 : hcm ? .45 : .26), w = big ? rnd(18, 26) : lot, d = big ? 18 : rnd(11, 14), off = q.hw + 5.4 + d / 2, e = main.at(s, sd * off); if (natural(e.x, e.z) < 3 || !free(e.x, e.z, d / 2 + 2.5) || mouth(s, sd) || !put(e.x, e.z, w / 2 + .05)) continue;
    if (big) W.block(rnd() < (hcm ? .55 : .3) ? 1 : 0, e.x, e.z, w, d, 3.2 * Math.floor(rnd(7, beach ? 24 : hcm ? 26 : 14)), a, 4, true, true);
    else if (bd === 'old') villa(e.x, e.z, w, d, 8, a, 4, Math.floor(s)); else W.row(e.x, e.z, w, d, a, 4, fl, 2);
  }
  // các dãy phía sau
  if (!map.real) for (let i = 0; i < 1500; i++) { const x = rnd(-460, 700), z = rnd(-760, 760), [p, hi] = map.block(x, z); if (rnd() > p) continue; const tall = rnd() < hi, w = tall ? rnd(17, 27) : 16, d = tall ? w * rnd(.7, 1) : 13, nr = nearestRoad(x, z).e; if (map.natural(x, z) < 3 || nr < w * .75 + (dl ? 8 : 14) || nr > 175 || !put(x, z, w * .72)) continue; const a = Math.floor(rnd(0, 4)) * Math.PI / 2; if (dl) villa(x, z, 13, 9, 8, a, ground(x, z) - .4, i); else if (tall) W.block(rnd() < .6 ? 1 : 0, x, z, w, d, 3.2 * Math.floor(rnd(12, 38)), a, 3.5); else W.row(x, z, w, d, a, 3.5, fl, nr < 50 ? 1 : 0); }
  sidewalks(W);
  const glow = (n: string, k = 1) => { const t = A.tex[n], e = A.tex[n + 'n']; if (!t) return new T.MeshLambertMaterial(); for (const q of [t, e]) if (q) { q.wrapS = q.wrapT = T.RepeatWrapping; q.anisotropy = 4; } return new T.MeshLambertMaterial({ map: t, vertexColors: true, ...(md.win && e ? { emissiveMap: e, emissive: '#ffffff', emissiveIntensity: md.win * k } : {}) }); };
  const st = canvasTex(1024, 1024, c => W.signs(c)), pv = canvasTex(512, 512, c => W.paving(c)), mats = Object.fromEntries(NAMES.map(n => [n, n === 'sign' ? new T.MeshLambertMaterial({ map: st, vertexColors: true, ...(md.win ? { emissiveMap: st, emissive: '#ffffff', emissiveIntensity: md.win * .8 } : {}) }) : n === 'pave' ? new T.MeshLambertMaterial({ map: pv, vertexColors: true }) : n === 'plain' ? new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }) : glow(n, n === 'shop' ? .6 : 1)])) as any;
  for (const [m, r] of W.build(root, mats)) lod.push({ m, x: 0, z: 0, r });   // bake.ts chỉ đọc tầm vẽ r
}
/** Miệng đường nhánh: chỗ đó không có vỉa hè, nhà hay lan can. */
let mouths = new Map<number, number>();
const mouth = (s: number, sd: number) => ((mouths.get(Math.floor(((s % main.length) + main.length) % main.length / 4)) ?? 0) & (sd > 0 ? 1 : 2)) > 0;
function findMouths() { mouths = new Map(); for (const st of map.real?.streets ?? []) for (const [x, z] of [st.p[0], st.p[st.p.length - 1]]) { const r = nearestRoad(x, z); if (r.p !== main || r.e > 9) continue; const d = main.project(x, z).d, n = Math.ceil((st.w + 1.4) / 4); for (let k = -n; k <= n; k++) { const i = Math.floor((((r.s + k * 4) % main.length) + main.length) % main.length / 4); mouths.set(i, (mouths.get(i) ?? 0) | (d > 0 ? 1 : 2)); } } }
/** Phố có vỉa hè: khu dân cư, không nằm trên cầu, trong hầm, cạnh nước hay chỗ nhập đường. */
const street = (s: number, sd: number) => { const z = ZI[zoneAt(s)]; if (!z.city && !z.build || onBridge(s) || inTunnel(s) || inTunnel(s + 40) || inTunnel(s - 40)) return false; const q = main.at(s), e = main.at(s, sd * (q.hw + 3)); return natural(e.x, e.z) > 3 && !overBridge(e.x, e.z) && !insideOther(main, e.x, e.z, 6) && !bridges.some(b => b.on === undefined && s > b.a - 26 && s < b.b + 26); };
/** Vỉa hè lát gạch, xe máy, bàn ghế, cột và dây điện dọc đường. */
function sidewalks(W: Town) {
  W.fine = true; const w0 = .5, w1 = 5.3, hill = base() === 'dl', far = W.city === 'hv';
  for (const sd of [-1, 1]) {
    for (let s = 0; s < main.length; s += 4) { if (!street(s, sd) || !street(s + 4, sd) || mouth(s, sd)) continue; const a = main.at(s, sd * (main.at(s).hw + w0)), b = main.at(s, sd * (main.at(s).hw + w1)), t = main.at(s + 4), c = main.at(s + 4, sd * (t.hw + w1)), d = main.at(s + 4, sd * (t.hw + w0)), P = (q: { x: number; y: number; z: number }, k = .17): [number, number, number] => [q.x, q.y + k, q.z], u = s / 4;
      W.fine = false; sd > 0 ? W.quad('pave', P(a), P(b), P(c), P(d), '#ffffff', 0, u, 1.2, u + 1, 1, [0, 1, 0]) : W.quad('pave', P(b), P(a), P(d), P(c), '#ffffff', 1.2, u, 0, u + 1, 1, [0, 1, 0]);
      if (hill) { const k: [number, number, number] = [b.x, b.y - 2, b.z], l: [number, number, number] = [c.x, c.y - 2, c.z]; W.quad('plain', k, l, P(c), P(b), '#8d877c'); }
      W.fine = true; const q = main.at(s), ry = Math.atan2(-q.tz, q.tx) + (sd > 0 ? Math.PI : 0), at = (o: number, e = 0) => main.at(s + e, sd * (q.hw + o)), t0 = rnd();
      if (far) continue; if (t0 < (W.city === 'hcm' ? .2 : .13)) { const n = Math.floor(rnd(2, 5)); for (let i = 0; i < n; i++) { const e = at(3.7 + rnd(-.15, .15), i * .8); W.moto(e.x, e.z, ry + rnd(-.25, .25), e.y + .17); } } else if (t0 > .93) for (let i = 0; i < 2; i++) { const e = at(3.2 + rnd(-.5, .5), i * 2); W.stools(e.x, e.z, ry + rnd(0, 1), e.y + .17); }
    }
  }
  // cột điện chỉ chạy một bên đường, đổi bên theo từng đoạn phố
  let last: [number, number, number] | null = null, k = 0; for (let s = 12; s < main.length - 30; s += 33, k++) { const sd = Math.floor(s / 900) % 2 ? 1 : -1; if (!street(s, sd) || mouth(s, sd) || far) { last = null; continue; } const q = main.at(s), e = main.at(s, sd * (q.hw + 1.7)); if (nearestRoad(e.x, e.z).e < 1.2) { last = null; continue; } const p: [number, number, number] = [e.x, e.y, e.z]; W.pole(e.x, e.z, Math.atan2(-q.tz, q.tx) + Math.PI / 2, e.y, k % 5 === 2); if (last && Math.hypot(last[0] - p[0], last[2] - p[2]) < 42) W.wires(last, p); last = p; if (s % 900 > 860) last = null; }
}

const glowTex = () => canvasTex(64, 64, x => { const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, '#fff'); g.addColorStop(.18, '#ffffffb0'); g.addColorStop(.5, '#ffffff22'); g.addColorStop(1, '#fff0'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); });
function plants(root: T.Group, A: Assets, used: [number, number, number][]) {
  const clear = (x: number, z: number, r: number) => !near(used, x, z, r);
  const palms: any[] = [], posts: any[] = [];
  const T_ = map.kinds.map(() => [] as any[]), H = [13, 11, 15, 14, 10, 11], alley: any[] = [];
  for (let s = 0; s < main.length; s += 14) for (const sd of [-1, 1]) {
    const q = main.at(s), zn = zoneAt(s), city = street(s, sd), palmy = !city || zn === 'biển' || (zn === 'ven sông' && base() !== 'hcm') || map.id === 'dn', e = main.at(s, sd * (q.hw + (city ? 2.2 : rnd(3, 4.2)))); if (base() === 'dl' || overWater(e.x, e.z) || !ZI[zn].palm || onBridge(s) || inTunnel(s) || insideOther(main, e.x, e.z, 3) || mouth(s, sd) || !clear(e.x, e.z, .5)) continue;
    if (palmy) { if (map.real && s % 28) continue; palms.push({ x: e.x, y: ground(e.x, e.z), z: e.z, r: rnd(0, 6.3), s: rnd(.85, 1.15) }); } else if (rnd() < (base() === 'hcm' ? .7 : .5)) alley.push({ x: e.x, y: e.y - .1, z: e.z, r: rnd(0, 3.1), s: (base() === 'hcm' ? 15 : 9) * rnd(.8, 1.2), c: new T.Color().setHSL(.27, .2, rnd(.56, .74)) });
  }
  const ct = base() === 'ct'; if (ct || map.id === 'dn') for (let i = 0; i < (map.real ? 2200 : ct ? 520 : 170); i++) { let x = rnd(470, 552), z = rnd(-300, 300); if (ct) { const s = rnd(0, main.length); if (zoneAt(s) !== 'vườn dừa') continue; const q = main.at(s, (rnd() < .5 ? -1 : 1) * rnd(13, 60)); x = q.x; z = q.z; } if (nearestRoad(x, z).e < 3.4 || ground(x, z) < 1.4 || !clear(x, z, 1)) continue; palms.push({ x, y: ground(x, z), z, r: rnd(0, 6.3), s: rnd(.8, 1.25) }); }
  T_[0].push(...alley); const vista = map.real && base() === 'hv'; for (let i = 0, W = main.length, tries = map.real ? W * .8 : 9000; i < tries; i++) {
    let x = 0, z = 0; if (map.real) { const s = rnd(0, W), d = rnd() < .5 ? -1 : 1, q = main.at(s, d * (12 + 150 * rnd() ** 1.7)); x = q.x; z = q.z; } else { x = rnd(-470, 710); z = rnd(-1000, 800); }
    if (vista) { const p = main.project(x, z), g = map.natural(x, z), y = main.y[p.i]; if (Math.abs(p.d) < 90 && g < y - 2 && g > y - 26 && rnd() < .9) continue; }   // đèo: phát quang phía vực để nhìn thấy biển
    const nr = nearestRoad(x, z).e; if (nr > 199 || nr < 4.5 || rnd() > map.trees(x, z) * (nr > 90 ? .3 : nr > 40 ? .75 : 1)) continue; const y = ground(x, z); if (y < 3 || !clear(x, z, 3)) continue; const k = Math.floor(rnd(0, map.kinds.length)); T_[k].push({ x, y: y - .3, z, r: rnd(0, 3.1), s: H[map.kinds[k]] * rnd(.8, 1.3), c: map.real ? new T.Color().setHSL(.22 + rnd(0, .1), .2, rnd(.52, .8)) : new T.Color().setHSL(.2 + rnd(0, .1), .12, rnd(.78, 1)) });
  }
  // bụi rậm, hàng rào hoa sát lề ở đoạn không có vỉa hè
  if (map.real) { const bush = base() === 'dl' ? 4 : 0, kb = Math.max(0, map.kinds.indexOf(bush)), dense = base() === 'hv' ? .62 : .42; for (let s = 0; s < main.length; s += 4) for (const sd of [-1, 1]) { if (rnd() > dense || street(s, sd) || onBridge(s) || inTunnel(s) || mouth(s, sd)) continue; const flower = bush === 4 && Math.sin(s / 60 + sd) > .2, e = main.at(s, sd * (main.at(s).hw + (flower ? rnd(1.8, 3) : 2.4 + 13 * rnd() ** 1.8))), y = ground(e.x, e.z); if (y < 2.6 || nearestRoad(e.x, e.z).e < 1.6 || !clear(e.x, e.z, .6)) continue; if (bush === 4 && !flower) T_[Math.max(0, map.kinds.indexOf(2))].push({ x: e.x, y: y - .5, z: e.z, r: rnd(0, 3.1), s: rnd(2, 4), c: new T.Color('#cfd6bf') }); else T_[kb].push({ x: e.x, y: y - (flower ? .5 : .9), z: e.z, r: rnd(0, 3.1), s: flower ? rnd(1.7, 2.4) : rnd(2.4, 5.2), c: flower ? new T.Color(['#ffffff', '#c9d4ff', '#ffd9ee'][Math.floor(s / 90) % 3]) : new T.Color().setHSL(.26, .24, rnd(.42, .68)) }); } }
  for (const path of [main]) for (let i = 0, s = 20; s < path.length; s += 42, i++) { const sd = i % 2 ? 1 : -1, q = path.at(s), e = path.at(s, sd * (q.hw + 1.3)); if (overBridge(e.x, e.z) || path === main && inTunnel(s) || onBridge(s, path)?.gold || insideOther(path, e.x, e.z, 2)) continue; posts.push({ x: e.x, y: e.y - .3, z: e.z, r: Math.atan2(sd * q.tx, sd * q.tz), s: 1 }); }
  const vc = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }), P = (n: string) => merged(A.props.getObjectByName(n)!);
  scatter(root, P('palm'), vc, palms, true, 110, 300); scatter(root, P('post'), vc, posts, true, 160, 300);
  // cây rừng: 2 tấm ảnh chéo nhau, pháp tuyến hướng lên để sáng đều
  const p: number[] = [], n: number[] = [], uv: number[] = []; for (const a of [0, Math.PI / 2]) { const c = Math.cos(a) / 2, s = Math.sin(a) / 2, v = [[-c, 0, -s, 0, 0], [c, 0, s, 1, 0], [c, 1, s, 1, 1], [-c, 1, -s, 0, 1]]; for (const k of [0, 1, 2, 0, 2, 3, 0, 2, 1, 0, 3, 2]) { p.push(v[k][0], v[k][1], v[k][2]); n.push(0, .9, 0); uv.push(v[k][3], v[k][4]); } }
  const cg = new T.BufferGeometry(); set(cg, p, n, uv);
  const tms = map.kinds.map(k => k).filter((k, i, a) => a.indexOf(k) === i); for (const k of tms) { const l = T_.filter((_, i) => map.kinds[i] === k).flat(), t = A.tex['tr' + k]; t.anisotropy = 2; scatter(root, cg, new T.MeshLambertMaterial({ map: t, alphaTest: .42, color: md.id === 'day' ? '#b4bfa6' : '#fff', emissive: '#ffffff', emissiveMap: t, emissiveIntensity: md.tree }), l, false, 200, 520); }
  // quầng sáng đèn đường
  if (md.lamp) { const lp: number[] = []; for (const e of posts) lp.push(e.x + Math.cos(e.r) * 3.7, e.y + 9.1, e.z - Math.sin(e.r) * 3.7); const g = new T.BufferGeometry(); set(g, lp); g.boundingSphere = new T.Sphere(new T.Vector3(), Infinity); const q = new T.Points(g, new T.PointsMaterial({ map: glowTex(), color: new T.Color('#ffc27a').multiplyScalar(1.6), size: 7 * (md.lamp > .5 ? 1 : .55), blending: T.AdditiveBlending, transparent: true, depthWrite: false, opacity: md.lamp > .5 ? .9 : .6 })); q.frustumCulled = false; root.add(q); }
  if (map.id !== 'dn') return;
  const st = new T.Mesh(P('statue'), new T.MeshLambertMaterial({ color: '#f4f0e6', emissive: '#d9c3b0', emissiveIntensity: .45 })); st.position.set(150, ground(150, -620) - 1, -620); st.rotation.y = 0; st.scale.setScalar(1.05); root.add(st);
}

/** Lượng tử hóa làm applyMatrix4 mất độ chính xác nên chuyển về số thực trước. */
const real = (g: T.BufferGeometry) => { const o = new T.BufferGeometry(); for (const k of ['position', 'normal']) { const a = g.getAttribute(k); if (!a) continue; const v: number[] = []; for (let i = 0; i < a.count; i++) v.push(a.getX(i), a.getY(i), a.getZ(i)); o.setAttribute(k, new T.Float32BufferAttribute(v, 3)); } if (g.index) o.setIndex(g.index); if (!o.attributes.normal) o.computeVertexNormals(); return o; };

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
    if (!t.rock) { const f = canvasTex(1024, 128, x => { x.fillStyle = '#1a2230'; x.fillRect(0, 0, 1024, 128); x.fillStyle = '#ffd98a'; x.font = 'italic 800 84px Saira,sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(map.tunnel, 512, 70); }), b = new T.Mesh(new T.PlaneGeometry(20, 2.5), new T.MeshBasicMaterial({ map: f })); b.position.set(0, 11.9, 2.12); b.position.applyAxisAngle(new T.Vector3(0, 1, 0), m.rotation.y).add(m.position); b.rotation.y = m.rotation.y; root.add(b); }
  }
}

/* ---------- Danh thắng: Cầu Vàng, Ngũ Hành Sơn, phố đèn lồng, biển ---------- */
const rockT = (A: Assets) => { const t = A.tex.rock; t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 4; return t; };
function sights(root: T.Group, A: Assets, used: [number, number, number][]) {
  tunnels.forEach(t => tunnelMesh(root, t)); if (map.id !== 'dn') return; const golden = [bridges[0].a, bridges[0].b];
  const X = A.street, G = (n: string) => merged(X.getObjectByName(n)!), vc = new T.MeshLambertMaterial({ vertexColors: true }), rm = rocky(rockT(A), .055);
  // đôi bàn tay đá: ngón tay hướng vào cầu
  const hg = G('hand'), Lg = golden[1] - golden[0]; ([[.2, 1], [.34, -1], [.5, 1], [.66, -1]] as const).forEach(([f, sd]) => { const s = golden[0] + Lg * f, q = main.at(s, sd * (main.at(s).hw + 4.6)), h = new T.Mesh(hg, rocky(rockT(A), .16)); h.scale.setScalar(1.55); h.position.set(q.x, q.y + 5.4, q.z); h.rotation.y = Math.atan2(q.tx * sd, q.tz * sd); h.castShadow = true; root.add(h); });
  const pm = new T.MeshLambertMaterial({ color: '#9a917f' }); for (let s = golden[0] + 40; s < golden[1] - 20; s += 34) { const q = main.at(s), m = new T.Mesh(new T.CylinderGeometry(1.5, 2.4, q.y + 8, 8), pm); m.position.set(q.x, (q.y - 3.4 - 8) / 2 - .6, q.z); root.add(m); }
  // núi đá vôi
  const rock = (sd: number) => { const ig = new T.IcosahedronGeometry(1, 5); ig.deleteAttribute('uv'); ig.deleteAttribute('normal'); const g = mergeVertices(ig, 1e-4), P = g.attributes.position, k: number[] = [], v = new T.Vector3(); for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i); const a = Math.atan2(v.z, v.x), w = 1 + .16 * Math.sin(a * 5 + sd) + .1 * Math.sin(a * 11 - sd * 2 + v.y * 3) + .13 * Math.sin(v.y * 7 + a * 2 + sd * 3), t = Math.sign(v.y) * Math.pow(Math.abs(v.y), .72); P.setXYZ(i, v.x * w * (1 - .25 * Math.max(0, v.y)), t, v.z * w * (1 - .25 * Math.max(0, v.y))); } g.computeVertexNormals(); const N = g.attributes.normal, c = new T.Color(), gr = new T.Color('#5c8a3a'), st = new T.Color('#b0a796'), dk = new T.Color('#857c6e'); for (let i = 0; i < P.count; i++) { const n = Math.sin(P.getX(i) * 9 + P.getY(i) * 13 + sd) * Math.sin(P.getZ(i) * 11) * .25; c.copy(st).lerp(dk, .5 + n * 2).lerp(gr, smooth(.25, .5, N.getY(i) + n)); k.push(c.r, c.g, c.b); } g.setAttribute('color', new T.Float32BufferAttribute(k, 3)); return g; };
  const L: any[][] = [[], [], []]; let m = 0; for (let i = 0; i < 900 && m < 26; i++) { const x = rnd(330, 560), z = rnd(270, 700), R = rnd(12, 30) * (i < 500 ? 1 : .6), nr = nearestRoad(x, z); if (nr.e < R * 1.12 + 3 || used.some(u => Math.hypot(u[0] - x, u[1] - z) < (u[2] + R) * .85)) continue; used.push([x, z, R]); L[m++ % 3].push({ x, y: ground(x, z) - 6, z, r: rnd(0, 6), s: R, sy: R * rnd(1.7, 2.9) }); }
  L.forEach((l, i) => scatter(root, rock(i * 2.1 + 1), rm, l, false, 200, 900));
  const cv = tunnels[1], lumps: any[] = []; for (let s = cv.a - 6; s < cv.b + 8; s += 13) for (const sd of [-1, 1]) { const e = main.at(s, sd * 24); lumps.push({ x: e.x, y: e.y - 5, z: e.z, r: s, s: 11, sy: 26 + (s * 7 % 9) }); } scatter(root, rock(5), rm, lumps, false, 200, 900); for (let s = cv.a; s < cv.b; s += 14) { const e = main.at(s), q = new T.Mesh(rock(s), rm); q.position.set(e.x, e.y + 25, e.z); q.scale.set(19, 13, 19); root.add(q); }
  for (const s0 of [zone('núi đá')[0] + 70, zone('núi đá')[1] - 150]) for (let s = s0; s < s0 + 90; s += 5) { const q = main.at(s, -(17 + 5)); if (nearestRoad(q.x, q.z).e < 7 || used.some(u => Math.hypot(u[0] - q.x, u[1] - q.z) < u[2] * .95 + 5)) continue; const o = new T.Mesh(G('pagoda'), vc); o.position.set(q.x, ground(q.x, q.z) - .5, q.z); o.scale.setScalar(1.3); o.castShadow = true; root.add(o); used.push([q.x, q.z, 6]); break; }
  // tàu cá
  const boats: any[] = []; for (let i = 0; i < 22; i++) { const river = i > 13, x = river ? rnd(35, 250) * (i % 2 ? 1 : -1) : rnd(615, 860), z = river ? rnd(-190, 160) : rnd(-420, 320); if (natural(x, z) > -5) continue; boats.push({ x, y: .15, z, r: rnd(0, 6), s: river ? 1 : 1.5 }); } scatter(root, G('boat'), vc, boats, false, 300);
  // dây đèn lồng ngang phố
  const [a, b] = zone('đèn lồng'), lan: any[] = [], wire: number[] = [], C = ['#ff3a22', '#ffb020', '#ff6a2a', '#e8407a', '#30b8d8', '#ffd23d'].map(c => new T.Color(c).multiplyScalar(1.9)); let row = 0;
  for (let s = a + 6; s < b; s += 12, row++) { const W = main.at(s).hw + 3, N = 9; let P: T.Vector3 | null = null; for (let i = 0; i <= N; i++) { const u = i / N * 2 - 1, e = main.at(s + (row % 2 ? u : -u) * 5, u * W), y = e.y + 7.2 + 2.6 * u * u, Q = new T.Vector3(e.x, y, e.z); if (P) wire.push(P.x, P.y, P.z, Q.x, Q.y, Q.z); P = Q; if (i && i < N) lan.push({ x: Q.x, y: Q.y - .75, z: Q.z, r: 0, s: 1.25, c: C[(i * 5 + row * 7) % 6] }); } }
  scatter(root, G('lantern'), new T.MeshBasicMaterial({ vertexColors: true }), lan, false, 120, 420); const wg = new T.BufferGeometry(); set(wg, wire); root.add(new T.LineSegments(wg, new T.LineBasicMaterial({ color: '#2a1c18' })));
}

/** Xe cộ và đồ vật húc được: mỗi loại một InstancedMesh, chỉ vẽ thứ ở gần. */
export function streetView(S: T.Group, A: Assets, st: Street) {
  const M = new T.Matrix4(), Q = new T.Quaternion(), R = new T.Quaternion(), P = new T.Vector3(), U = new T.Vector3(1, 1, 1), Y = new T.Vector3(0, 1, 0), X = new T.Vector3(), col = ['#f4f4f2', '#c22a22', '#2f6fc0', '#e0b020', '#3a4048', '#3d8f6a'].map(c => new T.Color(c));
  const mk = (n: string, k: number, mat: T.Material) => { const m = new T.InstancedMesh(merged(A.street.getObjectByName(n)!), mat, k); m.frustumCulled = false; m.count = 0; S.add(m); return m; };
  const lam = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }), car = carMat(new T.MeshStandardMaterial({ roughness: .32, metalness: .15, envMapIntensity: 1.1 })), KS: Kind[] = ['cone', 'barrel', 'crate', 'barrier', 'umb', 'stall', 'moto'], VS: VKind[] = ['sedan', 'van', 'bus'];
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

/** Xe đối thủ: một InstancedMesh, thêm bóng đổ giả. */
/** Vật liệu mang tên dùng khi gộp xe (merged đọc tên và màu). */
export const CARMAT = Object.fromEntries(Object.entries({ paint: '#ffffff', glass: '#0b1016', dark: '#15171b', trim: '#a9afb6', head: '#ffffff', tail: '#ff2010', tyre: '#0d0e10', white: '#f1f2f0' }).map(([name, color]) => [name, new T.MeshStandardMaterial({ name, color })]));
const rivalGeo: T.BufferGeometry[] = [];
/** Xe đối thủ: thân gọn, bánh mượn của rival.glb, tất cả gộp thành một mesh. */
function rivalModel(A: Assets, i: number) {
  if (!i) return rivalGeo[0] ??= merged(A.rival); if (rivalGeo[i]) return rivalGeo[i];
  const m = MODELS[i], G = carBody(m, CARMAT, false), [zf, zr, r, x] = m.axle; A.rival.updateMatrixWorld(true);
  for (const w of A.rival.children) if (/^wheel/.test(w.name)) { const c = w.clone(); c.position.set(Math.sign(w.position.x) * x, r, w.name.startsWith('wheelF') ? zf : zr); c.scale.multiplyScalar(r / .384); G.add(c); }
  return rivalGeo[i] = merged(G);
}
/** look[i] = [mẫu xe, màu] của đối thủ thứ i. Mỗi mẫu một lệnh vẽ. */
export function rivalView(S: T.Group, A: Assets, max: number) {
  const mat = carMat(new T.MeshStandardMaterial({ roughness: .3, metalness: .3, envMapIntensity: 1.2, side: T.DoubleSide })), ms = MODELS.map((_, i) => { const m = new T.InstancedMesh(rivalModel(A, i), mat, max); m.setColorAt(0, new T.Color()); m.frustumCulled = false; m.count = 0; S.add(m); return m; }), col = new T.Color(), vb = new T.InstancedMesh(new T.PlaneGeometry(6, 8).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ map: A.tex.shadow, transparent: true, depthWrite: false, color: 0, polygonOffset: true, polygonOffsetFactor: -4 }), max); vb.frustumCulled = false; S.add(vb);
  const M = new T.Matrix4(), Q = new T.Quaternion(), E = new T.Euler(0, 0, 0, 'YXZ'), P = new T.Vector3(), O = new T.Vector3(1, 1, 1), Z0 = new T.Vector3(0, 0, 0);
  return (cars: Car[], t: number, look: [number, string][]) => { for (const m of ms) m.count = 0; cars.forEach((c, i) => { const [k, paint] = look[i], m = ms[k] ?? ms[0], n = m.count++; m.setColorAt(n, col.set(paint)); const blink = c.inv > 0 && Math.sin(t * 40) > .3; Q.setFromEuler(E.set(c.pitch, -c.heading, c.bank - c.roll + (c.drift ? -c.drift * .06 : c.steer * .03) + c.jolt)); m.setMatrixAt(n, M.compose(P.set(c.x, c.y + c.hover + (c.rolls ? Math.sin(c.air / c.airT * Math.PI) * .5 : 0), c.z), Q, blink ? Z0 : O)); Q.setFromEuler(E.set(0, -c.heading, 0)); vb.setMatrixAt(i, M.compose(P.set(c.x, c.p.y + .035, c.z), Q, O)); }); vb.count = cars.length; vb.instanceMatrix.needsUpdate = true; for (const m of ms) if (m.visible = m.count > 0) m.instanceMatrix.needsUpdate = m.instanceColor!.needsUpdate = true; };
}

function signs(root: T.Group) {
  const arrow = (right: boolean) => canvasTex(256, 128, c => { c.fillStyle = '#c4231d'; c.fillRect(0, 0, 256, 128); c.strokeStyle = '#fff'; c.lineWidth = 26; for (const x of [50, 128, 206]) { const k = right ? 1 : -1; c.beginPath(); c.moveTo(x - 20 * k, 20); c.lineTo(x + 20 * k, 64); c.lineTo(x - 20 * k, 108); c.stroke(); } });
  const g = new T.PlaneGeometry(3, 1.5); g.translate(0, 1.9, 0);
  for (const right of [true, false]) {
    const l: any[] = []; for (let s = 0; s < main.length; s += 8) { const q = main.at(s); if (Math.abs(q.curv) < (s % 16 ? .024 : .0105) || (q.curv > 0) !== right) continue; const sd = right ? -1 : 1, e = main.at(s, sd * (q.hw + 1.2)); if (insideOther(main, e.x, e.z, 2)) continue; if (inTunnel(s) || onBridge(s)) continue; const nx = -q.tx - sd * -q.tz, nz = -q.tz - sd * q.tx; l.push({ x: e.x, y: e.y, z: e.z, r: Math.atan2(nx, nz), s: 1 }); }
    const t = arrow(right); scatter(root, g, new T.MeshLambertMaterial({ map: t, emissive: '#fff', emissiveMap: t, emissiveIntensity: .35, side: T.DoubleSide }), l, false);
  }
  // ngã ba: biển chỉ hướng treo ngang đường và mũi phân luồng; cua tay áo: biển báo trước
  const board = (w: number, h: number, x: number, y: number, z: number, r: number, t: T.Texture) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshLambertMaterial({ map: t, emissive: '#fff', emissiveMap: t, emissiveIntensity: .45, side: T.DoubleSide })); m.position.set(x, y, z); m.rotation.y = r; root.add(m); }, steel = new T.MeshLambertMaterial({ color: '#8b9298' }), pole = (x: number, y: number, z: number, h: number, w = .3) => { const m = new T.Mesh(new T.BoxGeometry(w, h, w), steel); m.position.set(x, y + h / 2, z); root.add(m); };
  let noseT: T.Texture | null = null;
  for (const [i, f] of forks.entries()) {
    const q = main.at(f.s - 62), up = cuts[i].kind === 'sky', L = f.side < 0, r = Math.atan2(-q.tx, -q.tz), over = onBridge(f.s - 62) || inTunnel(f.s - 62);
    if (!over) {
      const t = canvasTex(1024, 256, c => { c.fillStyle = '#0b5cab'; c.fillRect(0, 0, 1024, 256); c.strokeStyle = '#fff'; c.lineWidth = 10; c.strokeRect(12, 12, 1000, 232); c.beginPath(); c.moveTo(512, 24); c.lineTo(512, 232); c.stroke(); c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle'; const cell = (x: number, name: string, a: number, warm: boolean) => { c.save(); c.translate(x, 82); c.rotate(a); c.fillStyle = warm ? '#ffd23d' : '#fff'; c.beginPath(); c.moveTo(0, -58); c.lineTo(48, 0); c.lineTo(18, 0); c.lineTo(18, 56); c.lineTo(-18, 56); c.lineTo(-18, 0); c.lineTo(-48, 0); c.fill(); c.restore(); c.fillStyle = warm ? '#ffd23d' : '#fff'; c.font = '700 60px Saira,sans-serif'; c.fillText(name, x, 194, 460); }; const mainName = zoneAt(f.s + 90); cell(L ? 256 : 768, f.name, up ? 0 : L ? -.8 : .8, true); cell(L ? 768 : 256, mainName[0].toUpperCase() + mainName.slice(1), 0, false); });
      board(12, 3, q.x, q.y + 8.2, q.z, r, t); for (const sd of [-1, 1]) { const e = main.at(f.s - 62, sd * (q.hw + 1.4)); pole(e.x, e.y - .5, e.z, 10.2, .4); } const b = new T.Mesh(new T.BoxGeometry(q.hw * 2 + 3, .35, .35), steel); b.position.set(q.x, q.y + 9.7, q.z); b.rotation.y = r; root.add(b);
    }
    const c = cuts[i]; if (c.kind === 'sky') continue; for (let s = 10; s < c.length / 2; s += 2) { const a = c.at(s), p = main.project(a.x, a.z); if (Math.abs(p.d) < main.halfWidth(p.i) + a.hw + 3) continue; const e = main.at(p.s, f.side * (main.halfWidth(p.i) + (Math.abs(p.d) - main.halfWidth(p.i) - a.hw) / 2)); const nose = noseT ??= canvasTex(256, 256, k => { k.fillStyle = '#ffc400'; k.fillRect(0, 0, 256, 256); k.strokeStyle = '#17181c'; k.lineWidth = 30; for (const d of [-1, 1]) { k.beginPath(); k.moveTo(128 + d * 28, 40); k.lineTo(128 + d * 96, 128); k.lineTo(128 + d * 28, 216); k.stroke(); } }); board(3, 3, e.x, e.y + 2.2, e.z, Math.atan2(-p.tx, -p.tz), nose); pole(e.x, e.y - 2, e.z, 3); break; }
  }
  { let busy = -1; const tex = [true, false].map(right => canvasTex(256, 256, c => { c.fillStyle = '#ffc400'; c.fillRect(0, 0, 256, 256); c.translate(128, 128); c.rotate(Math.PI / 4); c.fillStyle = '#ffc400'; c.fillRect(-88, -88, 176, 176); c.lineWidth = 8; c.strokeStyle = '#17181c'; c.strokeRect(-78, -78, 156, 156); c.rotate(-Math.PI / 4); if (!right) c.scale(-1, 1); c.lineWidth = 18; c.beginPath(); c.moveTo(-34, 62); c.lineTo(-34, -14); c.arc(0, -14, 34, Math.PI, 0); c.lineTo(34, 26); c.stroke(); c.fillStyle = '#17181c'; c.beginPath(); c.moveTo(6, 18); c.lineTo(62, 18); c.lineTo(34, 58); c.fill(); }));
    for (let s = 0; s < main.length; s += 4) { const q = main.at(s); if (Math.abs(q.curv) < 1 / 28) continue; const right = q.curv > 0; if (s > busy) { const e0 = main.at(s - 78), sd = right ? 1 : -1; for (const k of [sd, -sd]) { const e = main.at(s - 78, k * (e0.hw + 1.8)); if (insideOther(main, e.x, e.z, 1) || onBridge(s - 78) || inTunnel(s - 78)) continue; board(3.4, 3.4, e.x, e.y + 3.6, e.z, Math.atan2(-e0.tx, -e0.tz), tex[right ? 0 : 1]); pole(e.x, e.y - 1, e.z, 3.4, .18); } } busy = s + 60; } }
  // mắt phản quang dọc mép đường: lướt qua nhanh nên tạo cảm giác tốc độ
  const eyes: any[][] = [[], []]; for (let s = 0; s < main.length; s += 9) for (const sd of [-1, 1]) { const q = main.at(s), e = main.at(s, sd * (q.hw - .22)); if (insideOther(main, e.x, e.z, 0)) continue; eyes[sd < 0 ? 0 : 1].push({ x: e.x, y: e.y + .05, z: e.z, r: Math.atan2(-q.tx, -q.tz), s: 1 }); }
  const eg = new T.BoxGeometry(.1, .05, .16); eyes.forEach((l, i) => scatter(root, eg, new T.MeshBasicMaterial({ color: i ? new T.Color(3, .8, .2) : new T.Color(2.4, 1.9, .9) }), l, false, 160, 260));
  // khung đèn trên dốc nhảy
  const neon = [new T.Color(3.4, .5, 5), new T.Color(.4, 2.6, 5)].map(color => new T.MeshBasicMaterial({ color }));
  for (const rp of ramps) { const q = rp.path.at(rp.s0 + rp.len, rp.d), F = new T.Group(), gm = neon[rp.spin ? 0 : 1], w = rp.w / 2 + .5, H = 8.5; for (const [bx, by, sx, sy] of [[-w, H / 2, .16, H], [w, H / 2, .16, H], [0, H, w * 2 + .16, .16]]) { const m = new T.Mesh(new T.BoxGeometry(sx, sy, .16), gm); m.position.set(bx, by, 0); F.add(m); } F.position.set(q.x, q.y, q.z); F.rotation.y = Math.atan2(-q.tx, -q.tz); root.add(F); }
  // cổng xuất phát
  for (const [gp, gs] of [[main, START]] as [Path, number][]) {
  const q = gp.at(gs), G = new T.Group(), red = new T.MeshStandardMaterial({ color: '#c4231d', roughness: .4 });
  for (const x of [-10.6, 10.6]) { const m = new T.Mesh(new T.BoxGeometry(.9, 9, .9), red); m.position.set(x, 4.5, 0); m.castShadow = true; G.add(m); }
  const t = canvasTex(1024, 128, c => { c.fillStyle = '#c4231d'; c.fillRect(0, 0, 1024, 128); c.fillStyle = '#ffd23d'; c.font = 'italic 800 96px Saira,sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(map.banner, 512, 70); }), b = new T.Mesh(new T.BoxGeometry(22, 2.6, .8), [red, red, red, red, ...[0, 1].map(() => new T.MeshStandardMaterial({ map: t, emissive: '#fff', emissiveMap: t, emissiveIntensity: .4 }))]); b.position.y = 8.6; b.castShadow = true; G.add(b);
  const line = new T.Mesh(new T.PlaneGeometry(2 * q.hw, 2.4), new T.MeshStandardMaterial({ map: canvasTex(256, 32, c => { for (let i = 0; i < 16; i++) for (let j = 0; j < 2; j++) { c.fillStyle = (i + j) % 2 ? '#f2f2f2' : '#16181b'; c.fillRect(i * 16, j * 16, 16, 16); } }), roughness: .7 })); line.rotation.x = -Math.PI / 2; line.position.y = .06; line.receiveShadow = true; G.add(line);
  G.position.set(q.x, q.y, q.z); G.rotation.y = Math.atan2(-q.tx, -q.tz); root.add(G);
  }
}

/** Ảnh trời đã nén dải sáng; mở lại thành HDR để hậu kỳ xử lý chung và nắng tỏa sáng thật. */
const FAR = (s: any, z: number) => { s.vertexShader = s.vertexShader.replace('#include <fog_vertex>', `#include <fog_vertex>\ngl_Position.z=gl_Position.w*${z};`); };
const hdr = (m: T.MeshBasicMaterial, far: number) => { const warm = md.id === 'dusk'; m.onBeforeCompile = s => { FAR(s, far); s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `outgoingLight=outgoingLight*.5/(1.1-outgoingLight);${warm ? 'outgoingLight*=mix(vec3(1.),vec3(1.12,.98,.9),smoothstep(.3,1.5,outgoingLight.r));' : ''}\n#include <opaque_fragment>`); }; m.customProgramCacheKey = () => 'sky' + far + warm; return m; };
function sky(A: Assets) {
  const G = new T.Group(), D = Math.PI / 180, t = md.sky.map(n => A.tex[n.split('.')[0]]);
  const part = (map: T.Texture, l0: number, l1: number, a0: number, a1: number, rad: number, ord: number) => {
    const p: number[] = [], uv: number[] = [], ix: number[] = [], nx = 40, ny = 16; for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const lo = (l0 + (l1 - l0) * i / nx) * D, la = (a0 + (a1 - a0) * j / ny) * D; p.push(rad * Math.sin(lo) * Math.cos(la), rad * Math.sin(la), -rad * Math.cos(lo) * Math.cos(la)); uv.push(i / nx, j / ny); if (i < nx && j < ny) { const a = j * (nx + 1) + i; ix.push(a, a + 1, a + nx + 2, a, a + nx + 2, a + nx + 1); } }
    const g = new T.BufferGeometry(); set(g, p, undefined, uv); g.setIndex(ix); const m = new T.Mesh(g, hdr(new T.MeshBasicMaterial({ map, side: T.DoubleSide, fog: false, depthWrite: true }), ord === 902 ? .99999 : .99998)); m.renderOrder = ord; m.frustumCulled = false; map.anisotropy = 2; return m;
  };
  if (t.length === 3) { G.add(part(t[0], -180, 180, -40, 50, 1900, 902), part(t[1], -180, 0, -6, 48, 1800, 901), part(t[2], 0, 180, -6, 48, 1800, 901)); return G; }
  G.add(part(t[0], -180, 180, -4, 62, 1900, 902)); const under = new T.Mesh(new T.CylinderGeometry(1850, 1850, 700, 24, 1, true).translate(0, -440, 0), new T.MeshBasicMaterial({ color: md.fog, side: T.BackSide, fog: false })); under.material.onBeforeCompile = s => FAR(s, .99998); under.renderOrder = 901; under.frustumCulled = false; G.add(under);
  // đường chân trời: núi, rặng cây hoặc nhà cao tầng
  const W = 2048, H = 256, night = md.lamp > .5, fg = new T.Color(md.fog), sh = new T.Color(map.far === 'phố' ? '#6d7c92' : map.far === 'cây' ? '#47683f' : '#4d6480').lerp(fg, night ? .45 : .5).multiplyScalar(night ? .55 : 1), r1 = '#' + sh.getHexString(), r0 = '#' + sh.clone().lerp(fg, .45).getHexString(); let q = 3; const R = () => (q = q * 16807 % 2147483647) / 2147483647;
  const tex = canvasTex(W, H, c => { c.clearRect(0, 0, W, H); for (const lay of [0, 1]) { const rg = lay ? r1 : r0; c.fillStyle = rg; if (map.far === 'phố') for (let x = 0; x < W; x += 6 + R() * 16) { const h = (24 + R() * R() * (lay ? 95 : 175)) * (.6 + .4 * Math.sin(x / W * 6.283 * 3) ** 2), w = 9 + R() * 20; c.fillStyle = rg; c.fillRect(x, H - h, w, h); if (night) for (let i = 0; i < h * w / 34; i++) { c.fillStyle = R() < .7 ? '#ffcf8a' : '#cfe2ff'; c.fillRect(x + R() * w, H - R() * h, 1.6, 2); } } else { c.beginPath(); c.moveTo(0, H); for (let x = 0; x <= W; x += 4) { const a = x / W * 6.283, h = map.far === 'cây' ? 22 + lay * -4 + 5 * Math.sin(a * 90) * Math.sin(a * 37) + 5 * Math.sin(a * 13 + lay) + 3 * Math.sin(a * 171) : (lay ? 40 : 78) + 34 * Math.sin(a * 5 + lay * 2) + 20 * Math.sin(a * 11 + lay) + 9 * Math.sin(a * 27) + 4 * Math.sin(a * 61); c.lineTo(x, H - Math.max(5, h)); } c.lineTo(W, H); c.fill(); if (night) for (let i = 0; i < 260; i++) { c.fillStyle = R() < .8 ? '#ffc47a' : '#d8e6ff'; c.fillRect(R() * W, H - 2 - R() * R() * 26, 1.8, 1.8); } } } });
  const ring = new T.Mesh(new T.CylinderGeometry(1700, 1700, 330, 48, 1, true).translate(0, 145, 0), new T.MeshBasicMaterial({ map: tex, alphaTest: .5, side: T.BackSide, fog: false })); ring.material.onBeforeCompile = s => FAR(s, .99997); ring.material.customProgramCacheKey = () => 'ring'; under.material.customProgramCacheKey = () => 'under'; ring.renderOrder = 900; ring.frustumCulled = false; G.add(ring); return G;
}

/** Môi trường phản chiếu dựng từ chính bầu trời của game nên bóng trên xe sắc nét và khớp cảnh. */
export function makeEnv(R: T.WebGLRenderer, A: Assets, m: Mood) {
  md = m; const S = new T.Scene(), g = new T.Mesh(new T.SphereGeometry(900, 32, 12, 0, Math.PI * 2, Math.PI * .503, Math.PI * .5), new T.MeshBasicMaterial({ color: '#2a2a30', side: T.BackSide, depthTest: false })); g.renderOrder = 1000; S.add(sky(A), g);
  const lamp = (x: number, y: number, z: number, r: number, c: T.Color) => { const d = new T.Mesh(new T.CircleGeometry(r, 24), new T.MeshBasicMaterial({ color: c, depthTest: false, side: T.DoubleSide, fog: false })); d.position.set(x, y, z).multiplyScalar(800); d.lookAt(0, 0, 0); d.renderOrder = 1001; S.add(d); };
  if (md.id === 'dusk') lamp(md.low.x, .19, md.low.z, 38, new T.Color(70, 46, 26)); else if (md.id === 'day') lamp(md.low.x, md.low.y, md.low.z, 30, new T.Color(90, 84, 70)); else for (let i = 0; i < 12; i++) lamp(i % 2 ? .55 : -.55, .5 + (i % 3) * .12, -1.1 + i * .2, 46, i % 3 ? new T.Color(5, 3.2, 1.6) : new T.Color(1.6, 2.8, 5));
  const P = new T.PMREMGenerator(R), t = P.fromScene(S, 0, 1, 3000); P.dispose(); S.traverse(o => { if (o instanceof T.Mesh) { o.geometry.dispose(); o.material.dispose(); } }); return t;
}
/** Mặt nước. Chừa lỗ ở đoạn hào dẫn xuống hầm vượt sông, nếu không nước sẽ ngập mặt đường. */
function water(m: T.Material) {
  const S = new T.Shape(), R = map.sea ? 2500 : 0, b = map.real?.box, [x0, x1, z0, z1] = b ? [b[0] - 2200, b[2] + 2200, b[1] - 2200, b[3] + 2200] : R ? [-R, R, -R, R] : [-480, 720, -1080, 840]; S.moveTo(x0, -z0); S.lineTo(x1, -z0); S.lineTo(x1, -z1); S.lineTo(x0, -z1);
  for (const t of tunnels) for (const [a, dir] of [[t.a, 1], [t.b, -1]]) { let s = a; while (main.at(s).y < 1.2 && Math.abs(s - a) < 400) s -= dir * 4; let e = a; while (main.at(e).y > -11.5 && Math.abs(e - a) < 200) e += dir * 4; if (main.at(a).y > 0) continue; const h = new T.Path(), A = main.at(s), B = main.at(e), w = 40; [[A, -w], [B, -w], [B, w], [A, w]].forEach(([q, d]: any, i) => h[i ? 'lineTo' : 'moveTo'](q.x - q.tz * d, -(q.z + q.tx * d))); S.holes.push(h); }
  const q = new T.Mesh(new T.ShapeGeometry(S), m); q.rotation.x = -Math.PI / 2; return q;
}
export function buildWorld(S: T.Group, A: Assets, mood: Mood) {
  md = mood; seed = 11; lod.length = 0; dropLite(); index(); const root = new T.Group(); S.add(root); const dome = sky(A); S.add(dome);
  terrain(root, A); const wm = waterMat(rippleTex(), md); root.add(water(wm.m));
  if (!map.sea && !map.real) { const s = new T.Shape(), h = new T.Path(); [[-3000, 3000], [3000, 3000], [3000, -3000], [-3000, -3000]].forEach(([x, y], i) => s[i ? 'lineTo' : 'moveTo'](x, y)); [[-479, 1079], [719, 1079], [719, -839], [-479, -839]].forEach(([x, y], i) => h[i ? 'lineTo' : 'moveTo'](x, y)); s.holes.push(h); const f = new T.Mesh(new T.ShapeGeometry(s), new T.MeshLambertMaterial({ color: new T.Color(map.grass).multiplyScalar(.8) })); f.rotation.x = -Math.PI / 2; f.position.y = 2.5; root.add(f); }
  const rt = A.tex.road; rt.wrapT = T.RepeatWrapping; rt.anisotropy = 8;
  // độ ướt: vệt bánh xe và vũng loang bóng hơn phần còn lại
  const wet = canvasTex(256, 512, c => { c.fillStyle = 'rgb(128,118,128)'; c.fillRect(0, 0, 256, 512); c.filter = 'blur(9px)'; for (let i = 0; i < 46; i++) { const x = Math.random() * 256, y = Math.random() * 512, v = 26 + Math.random() * 60 | 0; c.fillStyle = `rgba(128,${v},128,.8)`; for (const o of [-512, 0, 512]) { c.beginPath(); c.ellipse(x, y + o, 8 + Math.random() * 22, 26 + Math.random() * 60, 0, 0, 7); c.fill(); } } for (const x of [36, 74, 112, 146, 184, 222]) { c.fillStyle = 'rgba(128,52,128,.45)'; c.fillRect(x - 7, -20, 14, 560); } c.filter = 'none'; const im = c.getImageData(0, 0, 256, 512); for (let i = 0; i < im.data.length; i += 4) { const k = (Math.random() - .5) * 26; im.data[i] = 128 + (Math.random() - .5) * 200; im.data[i + 1] = clamp(im.data[i + 1] + k, 0, 255); im.data[i + 2] = 128 + (Math.random() - .5) * 200; } c.putImageData(im, 0, 0); }, false); wet.anisotropy = 8;
  const tar = slick(rt, wet, md); road(root, main, tar, 0); if (map.real) { sideStreets(root); plates(root); }
  const dirt = canvasTex(256, 1024, c => { c.fillStyle = '#8d6b45'; c.fillRect(0, 0, 256, 1024); for (let i = 0; i < 16000; i++) { const v = Math.random(); c.fillStyle = v < .5 ? 'rgba(90,62,36,.35)' : 'rgba(190,155,110,.3)'; c.fillRect(Math.random() * 256, Math.random() * 1024, 1 + Math.random() * 4, 2 + Math.random() * 14); } c.fillStyle = 'rgba(60,40,22,.35)'; for (const x of [66, 158]) c.fillRect(x, 0, 32, 1024); });
  const dm = new T.MeshLambertMaterial({ map: dirt }), sandM = new T.MeshLambertMaterial({ map: dirt, color: '#ffe2ae', emissive: '#6b5230', emissiveIntensity: .5 }); cuts.forEach((c, i) => c.kind !== 'sky' && road(root, c, c.kind === 'water' ? dm : forks[i].wide ? tar : map.id === 'dn' && i === 1 ? sandM : dm, -.05));
  const rm = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }); paths.forEach(p => p.kind === 'road' && rails(root, p, rm)); rampMesh(root); trims(root); const padT = padMesh(root);
  // cầu Rồng
  if (base() === 'dn') {
    A.bridge.traverse(o => { if (o instanceof T.Mesh) { const m = o.material as T.MeshStandardMaterial; m.side = T.DoubleSide; o.castShadow = o.receiveShadow = true; if (m.name.startsWith('gold')) { m.envMapIntensity = 1.6; m.emissive?.set('#ff9a1a'); m.emissiveIntensity = md.lamp > .5 ? .16 : 0; } if (m.name === 'lamp') m.emissiveIntensity = 5; } });
    // thân rồng vàng: gộp mỗi 160 m thành một khối
    const gold: Record<number, { p: number[]; n: number[]; k: number[]; ix: number[] }> = {}; let gm: T.Material | null = null;
    for (let i = 0; i < 11; i++) { const g = new T.Group(); for (const n of ['bridge', i === 1 ? 'dhead' : i > 1 && i < 9 ? 'dfull' : i === 9 ? 'dtail' : '']) if (n) g.add(A.bridge.getObjectByName(n)!.clone()); g.position.set(0, BRIDGE.y, BRIDGE.z0 - i * 40); root.add(g); g.updateMatrixWorld(true);
      const take: T.Mesh[] = []; g.traverse(o => { if (o instanceof T.Mesh && (o.material as T.Material).name.startsWith('gold')) take.push(o); }); const b = gold[i >> 2] ??= { p: [], n: [], k: [], ix: [] };
      for (const o of take) { const m = o.material as T.MeshStandardMaterial, K = o.geometry.attributes.color, q = real(o.geometry).applyMatrix4(o.matrixWorld), P = q.attributes.position, N = q.attributes.normal, b0 = b.p.length / 3; if (m.name === 'gold' || !gm) gm = m; for (let e = 0; e < P.count; e++) { b.p.push(P.getX(e), P.getY(e), P.getZ(e)); b.n.push(N.getX(e), N.getY(e), N.getZ(e)); b.k.push(m.color.r * (K ? K.getX(e) : 1), m.color.g * (K ? K.getY(e) : 1), m.color.b * (K ? K.getZ(e) : 1)); } if (q.index) for (let e = 0; e < q.index.count; e++) b.ix.push(b0 + q.index.getX(e)); else for (let e = 0; e < P.count; e++) b.ix.push(b0 + e); o.removeFromParent(); } }
    if (gm) { const m = (gm as T.MeshStandardMaterial).clone(); m.color.set('#fff'); m.vertexColors = true; for (const b of Object.values(gold)) if (b.ix.length) { const g = new T.BufferGeometry(); set(g, b.p, b.n, undefined, b.k); g.setIndex(b.ix); const q = new T.Mesh(g, m); q.castShadow = q.receiveShadow = true; root.add(q); } }
    const pier = new T.MeshLambertMaterial({ color: '#a8a39a' }); for (let z = 170; z > -230; z -= 80) { const m = new T.Mesh(new T.BoxGeometry(34, 9, 4), pier); m.position.set(-9, 2, z); root.add(m); }
  }
  findMouths(); const used: [number, number, number][] = []; if (map.id === 'dn') { sights(root, A, used); buildings(root, A, used); } else { buildings(root, A, used); sights(root, A, used); } plants(root, A, used); signs(root);
  // bình nitro
  const gem = (() => { const a = new T.CapsuleGeometry(.34, .8, 3, 10), b = new T.TorusGeometry(.85, .06, 5, 22), P: number[] = [], K: number[] = [], X: number[] = []; a.rotateZ(.4); for (const [g, c] of [[a, [.1, .75, 1.7]], [b, [.6, 2.6, 4.5]]] as const) { const o = P.length / 3, q = g.attributes.position; for (let i = 0; i < q.count; i++) { P.push(q.getX(i), q.getY(i), q.getZ(i)); const f = g === a ? .7 + .5 * g.attributes.normal.getY(i) : 1; K.push(c[0] * f, c[1] * f, c[2] * f); } for (let i = 0; i < g.index!.count; i++) X.push(o + g.index!.getX(i)); } const g = new T.BufferGeometry(); set(g, P, undefined, undefined, K); g.setIndex(X); return g; })();
  const cm = new T.InstancedMesh(gem, new T.MeshBasicMaterial({ vertexColors: true }), bottles.length), cM = new T.Matrix4(), cY = new T.Matrix4(); cm.frustumCulled = false;
  const cans = (taken: number[], tm: number, x: number, z: number) => { let n = 0; bottles.forEach((b, i) => { if (taken[i] > 0 || (b.x - x) ** 2 + (b.z - z) ** 2 > 9e4) return; cM.makeTranslation(b.x, b.y + Math.sin(tm * 3 + i) * .12, b.z).multiply(cY.makeRotationY(tm * 2.5)); cm.setMatrixAt(n++, cM); }); cm.count = n; cm.visible = n > 0; cm.instanceMatrix.needsUpdate = true; };
  bake(root, lod, made, base() !== 'dl');
  for (const o of [...root.children]) if (o instanceof T.Mesh && !(o instanceof T.InstancedMesh) && !lod.some(l => l.m === o)) { o.geometry.computeBoundingSphere(); const b = o.geometry.boundingSphere!; if (b.radius < 300 && o.position.lengthSq() < 1) lod.push({ m: o, x: b.center.x, z: b.center.z, r: 1150 + b.radius }); }
  // cảnh tĩnh: tính ma trận một lần rồi thôi
  S.add(cm); root.traverse(o => { o.matrixAutoUpdate = false; o.updateMatrix(); }); root.updateMatrixWorld(true); root.updateMatrixWorld = () => {};
  /** Nhấn chìm hoặc dựng lại đoạn đường a..b (cầu sập): hạ các đỉnh của mặt đường và lan can trong đoạn đó. */
  const cached = new Map<number, { m: T.BufferAttribute; ix: number[] }[]>(); let down: { m: T.BufferAttribute; ix: number[] }[] | null = null;
  const find = (a: number, b: number) => { let r = cached.get(a); if (r) return r; r = []; const o = main.at(a), e = main.at(b), L = Math.hypot(e.x - o.x, e.z - o.z), ux = (e.x - o.x) / L, uz = (e.z - o.z) / L, cx = (o.x + e.x) / 2, cz = (o.z + e.z) / 2; for (const q of root.children) { if (!(q instanceof T.Mesh) || q instanceof T.InstancedMesh) continue; const g = q.geometry as T.BufferGeometry, s = g.boundingSphere ?? (g.computeBoundingSphere(), g.boundingSphere!); if (Math.hypot(s.center.x - cx, s.center.z - cz) > s.radius + 24) continue; const p = g.attributes.position as T.BufferAttribute, ix: number[] = []; for (let i = 0; i < p.count; i++) { const x = p.getX(i) - o.x, z = p.getZ(i) - o.z, u = x * ux + z * uz; if (u < .5 || u > L - .5 || Math.abs(-x * uz + z * ux) > o.hw + 2.2) continue; const y = p.getY(i) - (o.y + (e.y - o.y) * u / L); if (y > -4.5 && y < 1.7) ix.push(i); } if (ix.length) r.push({ m: p, ix }); } cached.set(a, r); return r; };
  const shift = (l: { m: T.BufferAttribute; ix: number[] }[], dy: number) => { for (const { m, ix } of l) { let lo = 1e9, hi = 0; for (const i of ix) { m.setY(i, m.getY(i) + dy); lo = Math.min(lo, i); hi = Math.max(hi, i); } m.clearUpdateRanges(); m.addUpdateRange(lo * 3, (hi - lo + 1) * 3); m.needsUpdate = true; } };
  const sink = (p: { a: number; b: number } | null) => { if (p && !down) shift(down = find(p.a, p.b), -30); else if (!p && down) { shift(down, 30); down = null; } };
  return { dome, sea: wm.u, water: wm.m, sink, find, cans, padT };
}
