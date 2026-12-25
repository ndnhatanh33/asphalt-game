// Công trình riêng của TP.HCM, Cần Thơ, Đà Lạt, dựng bằng khối cơ bản có màu theo đỉnh.
import * as T from 'three';
import { map, main, view, zone, bridges, type Path } from './track.ts';
import { LAKE, saigon } from './maps.ts';
import type { Mood } from './mood.ts';

/** Gom nhiều khối nhỏ thành một mesh. glow: khối tự sáng ban đêm. */
export class Kit {
  private cells = new Map<string, { p: number[]; n: number[]; k: number[]; ix: number[] }>(); private M = new T.Matrix4(); private N = new T.Matrix3(); private v = new T.Vector3(); private c = new T.Color(); size = 0;
  /** Gốc tọa độ, dùng chung giữa bộ khối thường và bộ khối sáng. */
  constructor(private at = new T.Matrix4(), private cell = 230) {}
  /** Đặt gốc tọa độ cho các khối tiếp theo. */
  origin(x: number, y: number, z: number, r = 0, s = 1) { this.at.compose(new T.Vector3(x, y, z), new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), r), new T.Vector3(s, s, s)); return this; }
  add(g: T.BufferGeometry, x: number, y: number, z: number, col: string, rx = 0, ry = 0, rz = 0, gain = 1) {
    this.M.compose(this.v.set(x, y, z).clone(), new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz)), new T.Vector3(1, 1, 1)).premultiply(this.at); this.N.getNormalMatrix(this.M); this.c.set(col).multiplyScalar(gain);
    const e = this.M.elements, key = Math.floor(e[12] / this.cell) + ',' + Math.floor(e[14] / this.cell), o = this.cells.get(key) ?? this.cells.set(key, { p: [], n: [], k: [], ix: [] }).get(key)!, b0 = o.p.length / 3, P = g.attributes.position, O = g.attributes.normal; this.size++;
    if (g.index) for (let i = 0; i < g.index.count; i++) o.ix.push(b0 + g.index.getX(i)); else for (let i = 0; i < P.count; i++) o.ix.push(b0 + i);
    for (let i = 0; i < P.count; i++) { this.v.fromBufferAttribute(P, i).applyMatrix4(this.M); o.p.push(this.v.x, this.v.y, this.v.z); this.v.fromBufferAttribute(O, i).applyMatrix3(this.N).normalize(); o.n.push(this.v.x, this.v.y, this.v.z); o.k.push(this.c.r, this.c.g, this.c.b); } return this;
  }
  /** Hộp, y là đáy. */
  box(x: number, y: number, z: number, w: number, h: number, d: number, col: string, ry = 0, gain = 1) { return this.add(new T.BoxGeometry(w, h, d), x, y + h / 2, z, col, 0, ry, 0, gain); }
  cyl(x: number, y: number, z: number, r1: number, r0: number, h: number, col: string, seg = 10, gain = 1) { return this.add(new T.CylinderGeometry(r1, r0, h, seg), x, y + h / 2, z, col, 0, 0, 0, gain); }
  /** Thanh nối hai điểm. */
  bar(a: [number, number, number], b: [number, number, number], r: number, col: string, seg = 5, gain = 1) { const A = new T.Vector3(...a), B = new T.Vector3(...b), d = B.clone().sub(A), g = new T.CylinderGeometry(r, r, d.length(), seg, 1, true); g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize())); const m = A.add(B).multiplyScalar(.5); return this.add(g, m.x, m.y, m.z, col, 0, 0, 0, gain); }
  /** Mái dốc hai phía, sống mái dọc trục z. */
  roof(x: number, y: number, z: number, w: number, h: number, d: number, col: string, ry = 0) { const s = new T.Shape(); s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(0, h); const g = new T.ExtrudeGeometry(s, { depth: d, bevelEnabled: false }); g.translate(0, 0, -d / 2); return this.add(g, x, y, z, col, 0, ry); }
  /** Mỗi ô 230 m thành một mesh để máy bỏ qua phần khuất. */
  meshes(m: T.Material, cast = true) { return [...this.cells.values()].map(o => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(o.p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(o.n, 3)); g.setAttribute('color', new T.Float32BufferAttribute(o.k, 3)); g.setIndex(o.ix); const q = new T.Mesh(g, m); q.castShadow = cast; return q; }); }
}
export interface Ctx { root: T.Group; md: Mood; used: [number, number, number][]; ground: (x: number, z: number) => number; rnd: (a?: number, b?: number) => number; tower: (f: number, x: number, z: number, w: number, d: number, h: number, a: number, y: number) => void; road: (x: number, z: number) => number }

/** Cầu dây văng: trụ chữ A hai bên đường và dây hai mặt phẳng. */
function stay(K: Kit, L: Kit, s0: number, H: number, span: number, col: string, wire: string, lean = 0, main_: Path = main, k = 1) {
  const main = main_, q = main.at(s0), w = q.hw + 1.6, ry = Math.atan2(-q.tx, -q.tz), f = (d: number, y: number, a = 0): [number, number, number] => [q.x - q.tz * d + q.tx * a, q.y + y, q.z + q.tx * d + q.tz * a];
  for (const sd of [-1, 1]) { K.bar(f(sd * (w + 1.4 * k), -24 * k), f(sd * (w + .6), 12), 1.7 * k, col, 6); K.bar(f(sd * (w + .6), 12), f(sd * 1.6, H * .72, lean * .7), 1.35 * k, col, 6); }
  K.bar(f(0, H * .68, lean * .66), f(0, H, lean), 1.9 * k, col, 6); K.bar(f(-w - .6, 11), f(w + .6, 11), 1, col, 6);
  for (const dir of [-1, 1]) for (let i = 1, N = k > 1 ? 20 : 9; i <= N; i++) for (const sd of [-1, 1]) { const e = main.at(s0 + dir * i * span / N, sd * w), y = H * (.7 + .28 * i / N); K.bar([e.x, e.y + .8, e.z], f(sd * .5, y, lean * y / H), .1 * (k > 1 ? 3.4 : 1), wire, 3); }
  for (const sd of [-1, 1]) for (let i = 0; i < 9; i++) { const a = f(sd * (w + .6 - i * (w - 1) / 9 * 1), 12 + i * (H * .72 - 12) / 9, lean * .08 * i); L.box(a[0], a[1], a[2], .5, 1.6, .5, i % 2 ? '#35b8ff' : '#ffb63a', ry, 2.6); }
}

export function landmarks(c: Ctx) {
  const O = new T.Matrix4(), K = new Kit(O), L = new Kit(O), { rnd, ground, used, tower } = c, keep = (x: number, z: number, r: number) => used.push([x, z, r]);
  // công trình đặt được ở bất kỳ đâu: (x, z) là tâm, r là hướng mặt tiền
  const lm81 = (x: number, z: number, k = 1) => { const y = ground(x, z); keep(x, z, 42 * k); for (const [i, j, h] of [[0, 0, 262], [-1, 0, 205], [1, 0, 222], [0, -1, 188], [0, 1, 236], [-1, -1, 128], [1, 1, 158], [-1, 1, 146], [1, -1, 112]]) tower(1, x + i * 13 * k, z + j * 13 * k, 12.6 * k, 12.6 * k, h * k, 0, y); K.cyl(x, y + 262 * k, z, .5, 1.6 * k, 38 * k, '#dfe6ea', 6); L.box(x, y + 262 * k, z, 9 * k, 1.2, 9 * k, '#ffe2a8', 0, 2.4); };
  const bitexco = (x: number, z: number) => { const y = ground(x, z); keep(x, z, 26); const g = new T.CylinderGeometry(1, 1, 1, 20, 14, false), P = g.attributes.position; for (let i = 0; i < P.count; i++) { const t = P.getY(i) + .5, r = 15 * Math.sin(Math.PI * (.24 + .7 * Math.pow(t, 1.25))) + 1; P.setXYZ(i, P.getX(i) * r, t * 178, P.getZ(i) * r * .78 - t * t * 5); } g.computeVertexNormals(); K.add(g, x, y, z, '#5f86a8'); for (let i = 1; i < 26; i++) { const t = i / 26, r = 15 * Math.sin(Math.PI * (.24 + .7 * Math.pow(t, 1.25))) + 1.15; const o = new T.TorusGeometry(r, .16, 3, 20); o.rotateX(Math.PI / 2); o.scale(1, 1, .78); (i % 3 ? K : L).add(o, x, y + t * 178, z - t * t * 5, i % 3 ? '#cfdde8' : '#9fd8ff', 0, 0, 0, i % 3 ? 1 : 1.6); } K.cyl(x, y + 132, z + 15, 11, 9, 1.6, '#e8ebec', 20); L.cyl(x, y + 133.5, z + 15, 11.2, 11.2, .5, '#ff4a3a', 20, 2); };
  const benThanh = (x: number, z: number, r0: number) => { const y = ground(x, z); keep(x, z, 34); const w = '#e9d3a2', r = '#a44a2e'; K.origin(x, y, z, r0); K.box(0, 0, 0, 52, 8, 34, w); for (const e of [-13, 0, 13]) K.roof(e, 8, 0, 14, 4, 36, r); K.box(0, 0, 18.5, 11, 17, 7, w).box(0, 17, 18.5, 12, .8, 8, '#f6ead0').box(0, 17.8, 18.5, 7, 4.5, 6, w); K.add(new T.ConeGeometry(6, 4.5, 4), 0, 24.4, 18.5, r, 0, Math.PI / 4); L.add(new T.CircleGeometry(2, 20), 0, 13, 22.1, '#fff3d0', 0, 0, 0, 1.3); K.box(0, 12.9, 22.2, .3, 1.5, .1, '#222').box(.5, 12.9, 22.2, 1.1, .25, .1, '#222'); K.box(0, 0, 22.1, 5, 6.5, .2, '#4a3020'); for (let i = -4; i < 5; i++) if (i) L.box(i * 5.4, .8, 17.2, 3.6, 3.4, .2, '#ffc070', 0, .9); K.origin(0, 0, 0); };
  const nhaLong = (x: number, z: number, r: number) => { const y = ground(x, z); keep(x, z, 17); K.origin(x, y, z, r); K.box(0, 0, 0, 17, 6, 30, '#efd9a0').roof(0, 6, 0, 20, 5, 33, '#b0452a').box(0, 11, 0, 5, 2.6, 7, '#efd9a0').roof(0, 13.6, 0, 6.6, 2.4, 9, '#b0452a'); for (let i = -4; i < 5; i++) L.box(-8.6, .6, i * 3.2, .15, 3.6, 2.2, '#ffc070', 0, 1); K.origin(0, 0, 0); };
  const conGa = (x: number, z: number, r: number) => { const y = ground(x, z), pk = '#c99478', rf = '#8c3f2c', lt = '#ecd6c2'; keep(x, z, 26); K.origin(x, y, z, r); K.box(0, 0, -12, 13, 11, 34, pk).roof(0, 11, -12, 15, 8, 35, rf).box(0, 0, -16, 26, 10, 9, pk).roof(0, 10, -16, 9, 6, 27, rf, Math.PI / 2); K.box(0, 0, 8, 9, 27, 8, pk); for (const h of [9, 18, 26.6]) K.box(0, h, 8, 9.6, .6, 8.6, lt); for (const e of [-2, 0, 2]) K.box(e, 19.5, 12.05, 1, 5, .15, '#5a2c22'); K.add(new T.ConeGeometry(5.6, 19, 4), 0, 36.7, 8, rf, 0, Math.PI / 4).box(0, 46, 8, .25, 3, .25, '#ddd').box(0, 47.5, 8, 1.6, .3, .2, '#ddd'); K.box(0, 0, 12.2, 3.6, 6, .3, '#5a2c22'); L.box(0, 10.6, 12.1, 2.6, 5.4, .15, '#ffb860', 0, 1.3); for (let i = 0; i < 5; i++) for (const e of [-6.6, 6.6]) L.box(e, 3, -24 + i * 6, .15, 4.6, 1.4, '#ffb860', 0, 1.1); K.origin(0, 0, 0); };
  const ga = (x: number, z: number, r0: number) => { const y = ground(x, z), w = '#edc873', r = '#a5472c'; keep(x, z, 30); K.origin(x, y, z, r0); K.box(0, 0, 0, 46, 7, 13, w).roof(0, 7, 0, 15, 4, 47, r, Math.PI / 2); for (const e of [-9, 0, 9]) { const h = e ? 14 : 17; K.box(e, 0, 5, 8, h - 6, 6, w).roof(e, h - 6, 5, 9, 8, 7, r); L.box(e, 1, 8.1, 4.6, h - 8, .15, '#ffcf80', 0, 1.1); K.box(e, 4, 8.2, 4.8, .3, .1, '#8a5a30'); } K.box(0, 13, 8.1, 0.1, .1, .1, w); L.add(new T.CircleGeometry(1.1, 16), 0, 13, 8.6, '#fff3d0', 0, 0, 0, 1.4); K.origin(0, 0, 0); };
  const daQuy = (x: number, z: number) => { const y = ground(x, z); keep(x, z, 14); for (let k = 0; k < 3; k++) for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283 + k * .26, g = new T.SphereGeometry(1, 6, 4); g.scale(1.9 - k * .3, .35, 5.2 - k * 1.1); g.rotateX(-.5 - k * .32); g.translate(0, 2.2 + k * 1.9, 5.4 - k * 1.7); g.rotateY(a); (k === 1 ? L : K).add(g, x, y, z, k ? '#ffc21e' : '#f2a516', 0, 0, 0, k === 1 ? 1 : 1); } L.add(new T.SphereGeometry(3, 12, 8), x, y + 5.5, z, '#ffdf6a', 0, 0, 0, 1.1); };
  const atiso = (x: number, z: number) => { const y = ground(x, z); keep(x, z, 11); for (let k = 0; k < 4; k++) for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283 + k * .39, g = new T.SphereGeometry(1, 6, 5); g.scale(2.2, 5.5 - k * .5, .5); g.rotateX(-.36 + k * .1); g.translate(0, 4.6 + k * 2.3, 3.9 - k * .95); g.rotateY(a); (k === 2 ? L : K).add(g, x, y, z, ['#5fa84a', '#74bd55', '#9fe07a', '#c78ad0'][k]); } };
  const tauNhaHang = (x: number, z: number, r: number) => { K.origin(x, .2, z, r); K.box(0, 0, 0, 9, 2, 34, '#f1efe8').box(0, 2, -1, 8, 3, 28, '#e8ddc4').box(0, 5, -1, 8.6, .4, 29, '#b0452a').box(0, 5.4, -1, 7, 2.6, 22, '#e8ddc4').box(0, 8, -1, 8, .4, 24, '#b0452a'); for (const e of [-4.1, 4.1]) { L.box(e, 2.9, -1, .15, 1.4, 27, '#ffcf80', 0, 1.5); L.box(e * .87, 6, -1, .15, 1.2, 21, '#ffcf80', 0, 1.5); L.box(e * 1.06, 5, -1, .12, .15, 29, '#ff4a8a', 0, 2.6); } K.origin(0, 0, 0); };
  const tauSong = (x: number, z: number, r: number) => { K.origin(x, .2, z, r); K.box(0, 0, 0, 6, 1.6, 19, '#efece4').box(0, 1.6, 1, 5, 2.6, 13, '#d8b48a').box(0, 4.2, 1, 5.6, .4, 14, '#a44a2e'); L.box(0, 2, 1, 5.1, 1.2, 12, '#ffc070', 0, 1); K.origin(0, 0, 0); };
  const FR = ['#ffb52e', '#e8542a', '#7bb53a', '#f2d64a', '#c23a5a'], ghe = (x: number, z: number, r: number, n: number) => {
      const big = rnd() < .45, Z = big ? 14 : 9, W = big ? 3.8 : 2.4, cl = ['#7a4a2a', '#5a3a26', '#2f6a78', '#8a3a2a'][n % 4]; K.origin(x, .1, z, r); const h = new T.CylinderGeometry(W / 2, W * .3, Z, 8, 1); h.rotateX(Math.PI / 2); h.scale(1, .62, 1); K.add(h, 0, .35, 0, cl).box(0, .8, 0, W * .92, .25, Z * .96, '#a9784a'); K.box(0, .5, Z * .48, W * .5, 1.1, .8, '#c23a2a');
      const f = FR[n % 5]; for (let k = 0; k < (big ? 12 : 6); k++) K.add(new T.IcosahedronGeometry(.55, 0), rnd(-W * .3, W * .3), 1.15 + rnd(0, .5), rnd(-Z * .05, Z * .38), f); if (big) { K.box(0, 1, -Z * .25, W * .85, 1.8, Z * .38, '#c9a878').box(0, 2.8, -Z * .25, W, .2, Z * .42, '#6d4a30'); L.box(0, 1.5, -Z * .25, W * .87, .7, Z * .3, '#ffc070', 0, 1.2); } K.cyl(W * .3, 1, Z * .3, .05, .07, 5.5, '#d9c08a', 4); K.add(new T.IcosahedronGeometry(.35, 0), W * .3, 5.4, Z * .3, f).add(new T.IcosahedronGeometry(.3, 0), W * .3, 4.7, Z * .3, f); L.add(new T.IcosahedronGeometry(.22, 0), W * .3, 3.6, Z * .3, '#ffd890', 0, 0, 0, 3);  };
  const quan = (s0: number) => { const p = { s: s0 }, q = main.at(p.s), w = q.hw + 4.2, ry = Math.atan2(-q.tx, -q.tz), br = '#a4654a', dk = '#7d4836', st = '#b9ab98'; for (const sd of [-1, 1]) { const e = main.at(p.s, sd * w); keep(e.x, e.z, 7); K.origin(e.x, ground(e.x, e.z) - 2, e.z, ry); K.box(0, 0, 0, 7, 15, 9, br).box(0, 0, 0, 7.8, 3.4, 9.8, st).box(0, 11, 0, 7.5, .7, 9.5, st); for (let i = -1; i < 2; i++) for (const f of [-4, 4]) K.box(i * 2.5, 15, f, 1.4, 1.5, 1, dk); L.box(0, 8, 4.7, 1.2, 1.8, .2, '#ffc070', 0, 1.6).box(0, 8, -4.7, 1.2, 1.8, .2, '#ffc070', 0, 1.6); }
      K.origin(q.x, q.y, q.z, ry); K.box(0, 9.2, 0, w * 2, 3.6, 6.5, br).box(0, 8.8, 0, w * 2, .6, 7.2, st).box(0, 12.8, 0, w * 2, .6, 7.2, st); for (let i = -4; i < 5; i++) for (const f of [-3, 3]) K.box(i * 2.5, 13.4, f, 1.4, 1.4, .8, dk); K.box(0, 13.4, 0, 11, 4.4, 4.6, br).roof(0, 17.8, 0, 6.6, 3, 13, '#5f6b52', Math.PI / 2); K.origin(0, 0, 0); };
  const tauCa = (x: number, z: number, big: boolean, i: number) => { K.origin(x, .1, z, rnd(0, 6.3), big ? 1.35 : 1); if (big) { const h = new T.CylinderGeometry(2, .7, 13, 8, 1); h.rotateX(Math.PI / 2); h.scale(1, .7, 1); K.add(h, 0, .6, 0, ['#2f6fa8', '#c23a2a', '#2f8a6a'][i % 9 / 3 | 0]).box(0, 1.4, 0, 3.6, .3, 12, '#c9a878').box(0, 1.7, -2.6, 2.6, 2.4, 3.6, '#f0ece0').box(0, 4.1, -2.6, 3, .25, 4.2, '#c23a2a').cyl(0, 1.7, 2.4, .08, .1, 5.5, '#8a6a4a', 4); L.add(new T.IcosahedronGeometry(.4, 0), 0, 5.4, -2.6, '#ffe0a0', 0, 0, 0, 3); } else K.cyl(0, .1, 0, 1.4, .9, .9, '#8a6238', 10).cyl(0, .85, 0, 1.45, 1.4, .18, '#3f6f8a', 10); K.origin(0, 0, 0); };
  const thienNga = (x: number, z: number) => { K.origin(x, .2, z, rnd(0, 6)); const g = new T.SphereGeometry(1, 8, 6); g.scale(1.4, .9, 2.2); K.add(g, 0, .4, 0, '#fbfaf6').bar([0, .8, 1.6], [0, 3, 2.2], .22, '#fbfaf6').box(0, 2.8, 2.5, .5, .5, 1, '#fbfaf6').box(0, 2.85, 3.1, .3, .25, .5, '#f08a2a'); K.origin(0, 0, 0); };
  /** Nhà hát Thành phố: mặt tiền vòm, hai cánh thấp. */
  const nhaHat = (x: number, z: number, r: number) => { const y = ground(x, z), w = '#ecdcb8', lt = '#fbf3df'; keep(x, z, 26); K.origin(x, y, z, r); K.box(0, 0, -8, 24, 15, 38, w).roof(0, 15, -8, 25, 6, 39, '#7a4a3c'); K.box(0, 0, 13, 27, 12, 8, w).box(0, 12, 13, 28, .8, 9, lt); { const g = new T.CylinderGeometry(9.5, 9.5, 5, 24, 1, false, -Math.PI / 2, Math.PI); g.rotateX(-Math.PI / 2); K.add(g, 0, 12.6, 14.5, lt); } L.add(new T.CircleGeometry(7, 24, 0, Math.PI), 0, 12.9, 17.1, '#ffd48a', 0, 0, 0, .95); for (let i = -3; i < 4; i++) { if (i % 2) K.cyl(i * 3, 0, 18.4, .5, .6, 11.4, lt, 8); else L.box(i * 3, 1, 17.1, 2.6, 8, .15, '#ffc070', 0, .9); } for (let i = 0; i < 4; i++) K.box(0, 0, 21 - i * .7, 18, .35 * (i + 1), .7, '#cfc6b4'); K.origin(0, 0, 0); };
  /** Trụ sở UBND thành phố: khối dài, tháp đồng hồ giữa. */
  const uyBan = (x: number, z: number, r: number) => { const y = ground(x, z), w = '#f1dcae', lt = '#fff6e0', rf = '#a5472c'; keep(x, z, 34); keep(x + Math.cos(r) * 22, z - Math.sin(r) * 22, 15); keep(x - Math.cos(r) * 22, z + Math.sin(r) * 22, 15); K.origin(x, y, z, r); K.box(0, 0, 0, 64, 11, 16, w).box(0, 11, 0, 65, .8, 17, lt).roof(0, 11.8, 0, 17, 5, 64, rf, Math.PI / 2); for (const e of [-28, 28]) K.box(e, 0, 1, 11, 14, 18, w).add(new T.ConeGeometry(8.4, 6, 4), e, 17, 1, rf, 0, Math.PI / 4); K.box(0, 0, 3, 15, 16, 16, w).box(0, 16, 3, 16, .8, 17, lt).box(0, 16.8, 5, 7, 9, 7, w).add(new T.ConeGeometry(5.4, 7, 4), 0, 29.2, 5, rf, 0, Math.PI / 4).box(0, 32, 5, .2, 5, .2, '#ddd'); L.add(new T.CircleGeometry(1.7, 20), 0, 22, 8.6, '#fff3d0', 0, 0, 0, 1.4); for (let i = -10; i < 11; i++) if (Math.abs(i) > 2) { L.box(i * 3, 1, 8.1, 1.6, 3.6, .1, '#ffc070', 0, .9); L.box(i * 3, 6, 8.1, 1.6, 3.4, .1, '#ffd890', 0, .9); K.box(i * 3 + 1.5, 0, 8.2, .5, 11, .5, lt); } K.origin(0, 0, 0); };
  /** Chợ hai tầng có biển tên (chợ Hàn, chợ Đà Lạt). */
  const cho = (x: number, z: number, r: number, W: number, D: number, w: string, rf: string) => { const y = ground(x, z); keep(x, z, Math.max(W, D) * .55); K.origin(x, y, z, r); K.box(0, 0, 0, W, 9, D, w).box(0, 4.4, 0, W + 2.4, .5, D + 2.4, '#e9e4d6').box(0, 9, 0, W + 1.4, .7, D + 1.4, '#f4eedd').roof(0, 9.7, 0, W * .8, 3.4, D * .9, rf); K.box(0, 0, D / 2 + .6, W * .34, 12.5, 2, w); L.box(0, 9.8, D / 2 + 1.7, W * .3, 1.8, .15, '#ff5a3a', 0, 1.6); for (let i = -4; i < 5; i++) L.box(i * W / 10, .6, D / 2 + .1, W / 13, 3, .15, '#ffd08a', 0, .9); K.origin(0, 0, 0); };
  /** Thủy Tạ: nhà trắng trên cọc ngoài mép hồ. */
  const thuyTa = (x: number, z: number, r: number) => { K.origin(x, .2, z, r); for (const a of [-8, 0, 8]) for (const b of [-6, 6]) K.cyl(a, -5, b, .5, .5, 6.6, '#c9c4b8', 6); K.box(0, 1.4, 0, 22, .6, 17, '#e8e2d4').box(0, 2, 0, 16, 4.2, 11, '#fbfaf4').box(0, 6.2, 0, 19, .5, 14, '#ece6d8').box(0, 6.7, 0, 8, 2.6, 6, '#fbfaf4').box(0, 9.3, 0, 10, .4, 8, '#ece6d8'); for (let i = -3; i < 4; i++) L.box(i * 2.2, 3, 5.6, 1.6, 2.2, .1, '#ffd08a', 0, 1.1); K.origin(0, 0, 0); };
  if (map.real) {
    const P = map.real.places, wet = (x: number, z: number) => map.real!.water(x, z), face = (x: number, z: number) => { const p = main.project(x, z), q = main.at(p.s); return Math.atan2(q.x - x, q.z - z); }, put = (k: string, f: (x: number, z: number, r: number) => void) => { const p = P[k]; if (!p) return; f(p[0], p[1], face(p[0], p[1]));
      // chừa khoảng trống hình quạt từ mặt đường tới công trình để chạy ngang là thấy
      const m = main.project(p[0], p[1]); if (Math.abs(m.d) < 190) for (const o of [-60, -30, 0, 30, 60]) { const q = main.at(m.s + o), D = Math.hypot(q.x - p[0], q.z - p[1]), e = q.hw + 7; for (let t = e; t < D - 8; t += 12) keep(p[0] + (q.x - p[0]) * (1 - t / D), p[1] + (q.z - p[1]) * (1 - t / D), 7); } };
    /** Rải thuyền quanh một điểm trên mặt nước, chừa trụ cầu. */
    const boats = (cx: number, cz: number, R: number, n: number, deep: number, f: (x: number, z: number, i: number) => void, gap = 9) => { for (let i = 0, m = 0; i < n * 14 && m < n; i++) { const a = rnd(0, 6.283), r = R * Math.sqrt(rnd()), x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r; if (wet(x, z) < deep || c.road(x, z) < 11 || view && Math.abs(view.project(x, z).d) < 16 || used.some(u => (u[0] - x) ** 2 + (u[1] - z) ** 2 < (u[2] + gap) ** 2)) continue; keep(x, z, gap * .6); f(x, z, m++); } };
    const piers = (p: Path, a: number, b: number, step: number, r: number) => { for (let s = a; s < b; s += step) { const q = p.at(s); if (q.y > 3) for (const d of [-4, 4]) { const e = p.at(s, d); K.cyl(e.x, -9, e.z, r, r, q.y + 7.4, '#b9b6ac', 8); } } };
    for (const b of bridges) if (!b.on) piers(main, b.a + 22, b.b - 12, 36, 1.3);
    if (map.base === 'hcm') {
      const b = bridges[0], m = (b.a + b.b) / 2, q = main.at(m); stay(K, L, m - 60, 74, 170, '#eef0f0', '#f4f4f2', 20);
      put('benThanh', benThanh); put('nhaHat', nhaHat); put('uyBan', uyBan); put('bitexco', bitexco);
      const k = .52; lm81(q.x + (P.lm81[0] - q.x) * k, q.z + (P.lm81[1] - q.z) * k, k);   // ở ngoài tầm vẽ: kéo lại gần và thu nhỏ cùng tỉ lệ nên nhìn từ cầu vẫn đúng góc
      boats(q.x - 60, q.z + 420, 700, 16, 30, (x, z) => tauSong(x, z, rnd(-.4, .4)), 26);
    } else if (map.base === 'dn') {
      const b = bridges[0]; stay(K, L, (b.a + b.b) / 2, 40, 104, '#f2f3f1', '#ffd23d'); put('choHan', (x, z, r) => cho(x, z, r, 44, 52, '#f0d9a0', '#a5472c')); put('conGa', conGa);
      for (const x of [-1000, -500, 500]) boats(x, -60, 300, 7, 26, (x, z, i) => i % 3 ? tauSong(x, z, Math.PI / 2 + rnd(-.3, .3)) : tauNhaHang(x, z, Math.PI / 2 + rnd(-.2, .2)), 28);
      for (let s = 2600; s < 7000; s += 260) { const q = main.at(s, 250); boats(q.x, q.z, 150, 5, 40, (x, z, i) => tauCa(x, z, i % 3 === 0, i * 3), 12); }
    } else if (map.base === 'ct') {
      // bờ sông Hậu để trống thành công viên, chạy dọc đường luôn thấy cầu
      for (let s = 4550; s < 6660; s += 12) for (let d = 13; d < 230; d += 16) { const q = main.at(s, -d); if (c.road(q.x, q.z) > 3) keep(q.x, q.z, 9); }
      // cầu Cần Thơ: gom riêng, không cắt theo tầm vẽ và ít chìm vào sương để từ bến Ninh Kiều đã thấy
      const mid = map.real.leadBridge[2], VK = new Kit(new T.Matrix4(), 1e6), p = view!; for (const e of [-1, 1]) stay(VK, VK, mid + e * 275, 122, 262, '#e4e0d4', '#f0b93a', 0, p, 2.6);
      for (let s = 0; s < p.length - 1; s += 40) { const L_ = Math.min(40, p.length - s), a = p.at(s), q = p.at(s + L_ / 2), c = p.at(s + L_), ry = Math.atan2(-q.tx, -q.tz), rx = Math.atan2(c.y - a.y, L_); const deck = (d: number, y: number, w: number, h: number, col: string) => { const e = p.at(s + L_ / 2, d); VK.add(new T.BoxGeometry(w, h, L_ + .3).rotateX(rx), e.x, (a.y + c.y) / 2 + y, e.z, col, 0, ry); }; deck(0, -1.3, 24, 2.4, '#cfcabd'); deck(0, .02, 21, .3, '#6a6b6e'); for (const e of [-1, 1]) deck(e * 11.6, .7, .5, 1.3, '#f1eee4'); deck(0, .5, .6, .9, '#d9d5c9'); if (s % 80 === 0 && a.y > 6) for (const e of [-9.8, 9.8]) { const t = p.at(s, e); VK.cyl(t.x, t.y, t.z, .1, .16, 9, '#b9bdc0', 4); } }
      for (let s = 20; s < p.length; s += 42) { if (Math.abs(s - mid) < 300) continue; const q = p.at(s); if (q.y < 7 || c.road(q.x, q.z) < 12) continue; const ry = Math.atan2(-q.tx, -q.tz); for (const e of [-6, 6]) { const t = p.at(s, e); VK.cyl(t.x, -6, t.z, 1.3, 1.5, q.y + 3.4, '#c2bcae', 8); } VK.box(q.x, q.y - 4, q.z, 17, 1.7, 2.8, '#c9c3b5', ry); }
      for (let s = 2600; s < p.length; s += 14) { const q = p.at(s); keep(q.x, q.z, 15); }
      { const m = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }); m.onBeforeCompile = o => { o.fragmentShader = o.fragmentShader.replace('#include <fog_fragment>', 'gl_FragColor.rgb=mix(gl_FragColor.rgb,fogColor,min(.5,smoothstep(300.,2600.,vFogDepth)*.62));'); }; for (const q of VK.meshes(m, false)) { q.userData.keep = true; q.name = 'cauCanTho'; c.root.add(q); } }
      put('nhaLong', nhaLong); boats(P.nhaLong[0] + 130, P.nhaLong[1], 420, 9, 24, (x, z) => tauNhaHang(x, z, rnd(-.5, .5)), 34);
      const cr = bridges.find(b => b.b - b.a > 600 && !b.on)!; for (const d of [-150, 150]) { const q = main.at((cr.a + cr.b) / 2, d); boats(q.x, q.z, 190, 46, 9, (x, z, i) => ghe(x, z, Math.atan2(q.tz, -q.tx) + rnd(-.4, .4), i), 6.5); }
      { const q = view!.at(mid, 260), g = view!.at(mid, -260), n = view!.at(2580, -300), o = main.at(3700, -200); for (const e of [q, g, n, o]) boats(e.x, e.z, 330, 9, 30, (x, z, i) => i % 2 ? tauSong(x, z, rnd(0, 6)) : tauCa(x, z, true, i * 3), 30); }
    } else if (map.base === 'dl') {
      put('lamVien', (x, z) => { daQuy(x, z); atiso(x + 34, z + 26); K.box(x + 14, ground(x, z) - .3, z + 10, 92, .5, 62, '#c9bca6'); }); put('ga', ga); put('conGa', conGa); put('cho', (x, z, r) => cho(x, z, r, 56, 38, '#efe6d2', '#8c3f2c')); { const p = main.project(P.thuyTa[0], P.thuyTa[1]); for (let d = 26; d < 110; d += 6) { const q = main.at(p.s, d * (Math.sign(p.d) || 1)); if (wet(q.x, q.z) > 12) { thuyTa(q.x, q.z, face(q.x, q.z)); keep(q.x, q.z, 15); break; } } }
      boats(-300, 420, 700, 22, 16, (x, z) => thienNga(x, z), 12);
    } else if (map.base === 'hv') {
      quan(main.project(P.quan[0], P.quan[1]).s); for (let s = 12600; s < 15200; s += 260) for (const d of [180, -180]) { const q = main.at(s, d); boats(q.x, q.z, 150, 4, 34, (x, z, i) => tauCa(x, z, i % 3 === 0, i * 3), 14); }
    }
  }
  if (map.id === 'hcm') {
    // cầu Ba Son: một trụ nghiêng
    const b = bridges[0]; stay(K, L, (b.a + b.b) / 2 - 30, 62, 120, '#eef0f0', '#f4f4f2', 16);
    // Landmark 81: bó tháp vuông bậc thang
    lm81(590, -400);
    // Bitexco: búp sen cong và sân đỗ trực thăng
    bitexco(30, -372);
    // Nhà thờ Đức Bà, mặt tiền quay ra đường xuất phát
    { const x = -66, z = -40, y = ground(x, z); keep(x, z, 30); for (const e of [-20, 0, 20]) keep(-30, z + e, 9); const br = '#b5573c', lt = '#e2c9b0', dk = '#7c3524'; K.origin(x, y, z, Math.PI / 2); K.box(0, 0, -16, 17, 15, 44, br).roof(0, 15, -16, 18, 8, 45, '#8a4a36'); K.box(0, 0, 8, 8, 21, 4, br).roof(0, 21, 8, 9, 5, 4.4, '#8a4a36'); for (const sd of [-1, 1]) { K.box(sd * 8, 0, 8, 7, 26, 7, br); for (const h of [8, 17, 25.6]) K.box(sd * 8, h, 8, 7.6, .7, 7.6, lt); for (const e of [-1.5, 1.5]) K.box(sd * 8 + e, 18.6, 11.55, 1.4, 5.5, .2, dk); K.add(new T.ConeGeometry(4.6, 17, 4), sd * 8, 34.7, 8, '#8f9aa2', 0, Math.PI / 4); K.box(sd * 8, 43, 8, .25, 2.6, .25, '#e8e8e4').box(sd * 8, 44.2, 8, 1.3, .25, .25, '#e8e8e4'); L.box(sd * 8, 2.5, 11.6, 2, 5, .15, '#ffb860', 0, 1.2); } K.box(0, 0, 10.4, 5, 8, .5, lt); K.box(0, 1, 10.7, 3, 5.6, .2, dk); { const o = new T.TorusGeometry(2, .3, 6, 18); K.add(o, 0, 14, 10.3, lt); L.add(new T.CircleGeometry(1.8, 16), 0, 14, 10.35, '#ffcf80', 0, 0, 0, 1.2); } K.origin(0, 0, 0); }
    // chợ Bến Thành
    benThanh(-195, 70, Math.PI / 2); for (const e of [-22, 0, 22]) keep(-166, 70 + e, 9);
    // tàu trên sông
    for (let i = 0; i < 9; i++) { const z = -900 + i * 190, x = saigon(z) + rnd(-26, 26); if (Math.abs(z + 290) < 40) continue; tauSong(x, z, rnd(-.3, .3)); }
  }
  if (map.id === 'ct') {
    const b = bridges[0], m = (b.a + b.b) / 2; stay(K, L, m - 72, 58, 84, '#e9e6dc', '#ffcf4a'); stay(K, L, m + 72, 58, 84, '#e9e6dc', '#ffcf4a');
    for (const br of bridges) for (let s = br.a + 34; s < br.b - 20; s += 36) { const q = main.at(s); if (q.y > 2) K.cyl(q.x, -9, q.z, 1.6, 1.6, q.y + 6, '#b8b2a6', 8); }
    // chợ nổi Cái Răng: ghe chở trái cây, cây bẹo treo hàng
    const [za, zb] = zone('chợ nổi'); let n = 0;
    for (let i = 0; i < 400 && n < 64; i++) { const s = rnd(za, zb), sd = rnd() < .5 ? -1 : 1, d = sd * rnd(16, 62), q = main.at(s, d); if (map.natural(q.x, q.z) > -4 || used.some(u => Math.hypot(u[0] - q.x, u[1] - q.z) < u[2] + 6)) continue; keep(q.x, q.z, 6); n++; ghe(q.x, q.z, Math.atan2(q.tx, q.tz) + rnd(-.35, .35), n); }
    // bến Ninh Kiều: nhà lồng cổ và tàu nhà hàng
    nhaLong(31, 70, 0);
    for (const [x, z] of [[92, 0], [96, 150], [94, -110]]) tauNhaHang(x, z, 0);
    // ruộng lúa: luống mạ và bờ
    for (let i = 0; i < 900; i++) { const [r0, r1] = zone('ruộng'), [w0, w1] = [main.project(-385, 381).s, main.project(-215, 93).s], s = i % 2 ? rnd(r0, r1) : rnd(w0, w1), q = main.at(s, (rnd() < .5 ? -1 : 1) * rnd(16, 70)); if (c.road(q.x, q.z) < 5 || map.natural(q.x, q.z) < 2) continue; K.box(q.x, ground(q.x, q.z) - .1, q.z, 7, .75, 1.1, i % 3 ? '#8cc63a' : '#a6cf45', 0); }
  }
  if (map.id === 'hv') {
    // cầu vượt vịnh: trụ tháp trắng và chân cầu
    const b = bridges[0], m = (b.a + b.b) / 2; stay(K, L, m, 56, 118, '#f0f1ee', '#ff8a3a'); for (let s = b.a + 20; s < b.b - 14; s += 34) { const q = main.at(s); K.cyl(q.x, -9, q.z, 1.7, 1.9, q.y + 6, '#c2c4c0', 8); }
    // Hải Vân Quan: cổng gạch cổ bắc ngang đường ở đỉnh đèo
    quan(main.project(118, -749).s);
    // lô cốt cũ trên đỉnh
    for (const [s, d] of [[60, 34], [-70, -30]]) { const p = main.project(118, -749).s, q = main.at(p + s, d), y = ground(q.x, q.z); if (c.road(q.x, q.z) < 9) continue; keep(q.x, q.z, 7); K.cyl(q.x, y - 1, q.z, 5, 5.4, 6, '#8d8a7c', 8).cyl(q.x, y + 5, q.z, 5.8, 5.8, .7, '#77746a', 8); }
    // hải đăng ở mũi đá
    { const x = 474, z = 290, y = Math.max(1, ground(x, z)); keep(x, z, 7); K.cyl(x, y - 3, z, 6, 7.5, 4, '#9a9486', 10); for (let i = 0; i < 5; i++) K.cyl(x, y + 1 + i * 5, z, 2.9 - i * .28, 3.2 - i * .28, 5, i % 2 ? '#d43a2a' : '#f4f1ea', 12); K.cyl(x, y + 26, z, 2.6, 2.6, .6, '#3a4048', 12); L.cyl(x, y + 26.6, z, 1.3, 1.3, 2.4, '#fff0c0', 10, 3); K.add(new T.ConeGeometry(2.1, 2, 12), x, y + 30, z, '#d43a2a'); }
    // tàu cá và thúng chai ngoài khơi
    for (let i = 0; i < 60; i++) { const big = i % 3 === 0, x = rnd(330, 760), z = rnd(-520, 640); if (map.natural(x, z) > -5.5 || c.road(x, z) < 12) continue; tauCa(x, z, big, i); }
  }
  if (map.id === 'dl') {
    // nhà thờ Con Gà
    conGa(-58, 70, Math.PI / 2); for (let e = -30; e < 50; e += 14) keep(-24, 70 + e, 10);
    // ga Đà Lạt: ba mái nhọn
    ga(-40, -58, Math.PI / 2);
    // quảng trường Lâm Viên: hoa dã quỳ và nụ atiso bằng kính
    daQuy(36, 96);
    atiso(36, 140);
    // nhà kính và luống hoa: ban đêm cả đồi sáng đèn
    const [a, e] = zone('vườn hoa'), FC = ['#c23a8a', '#8a55d8', '#f0c02a', '#e8452e', '#f4f0ea', '#e87ab0'];
    for (let s = a - 60, i = 0; s < e + 60; s += 13, i++) for (const sd of [-1, 1]) for (const off of [24, 46, 68, 90]) {
      const q = main.at(s, sd * off); if (c.road(q.x, q.z) < 9 || used.some(u => Math.hypot(u[0] - q.x, u[1] - q.z) < u[2] + 9)) continue; keep(q.x, q.z, 9); const ry = Math.atan2(q.tx, q.tz), y = ground(q.x, q.z);
      if ((i + off) % 3) { const g = new T.CylinderGeometry(4, 4, 19, 10, 1, false, -Math.PI / 2, Math.PI); g.rotateX(-Math.PI / 2); (c.md.lamp > .5 ? L : K).origin(q.x, y - .3, q.z, ry + Math.PI / 2).add(g, 0, 0, 0, c.md.lamp > .5 ? ['#ff9a3c', '#ff6fb0', '#ffbe5c'][(i + off) % 3 || 0] : '#e8eef0', 0, 0, 0, 1.15); K.origin(q.x, y - .3, q.z, ry + Math.PI / 2); for (let k = -2; k < 3; k++) { const o = new T.TorusGeometry(4.04, .1, 3, 8, Math.PI); K.add(o, 0, 0, k * 4.6, '#8a9498'); } }
      else { K.origin(q.x, y, q.z, ry + Math.PI / 2); for (let k = -3; k < 4; k++) K.box(k * 2, -.2, 0, 1.3, 1.1, 18, FC[(i + off + k + 60) % 6]); }
      K.origin(0, 0, 0); L.origin(0, 0, 0);
    }
    // thuyền thiên nga trên hồ
    for (let i = 0; i < 12; i++) { const t = rnd(0, 6.3), r = rnd(.2, .72), x = LAKE.x + Math.cos(t) * LAKE.a * r, z = LAKE.z + Math.sin(t) * LAKE.b * r; thienNga(x, z); }
    // tua bin gió Cầu Đất
    for (const [x, z] of [[-330, -430], [-250, -520], [-400, -330], [560, -330], [600, -470]]) { const y = ground(x, z); keep(x, z, 4); K.cyl(x, y, z, 1, 2, 62, '#f4f5f5', 8); const t = rnd(0, 2); for (let i = 0; i < 3; i++) { const w = t + i * 2.094; K.bar([x, y + 62, z + 2.6], [x + Math.cos(w) * 27, y + 62 + Math.sin(w) * 27, z + 2.6], .5, '#f4f5f5', 4); } L.box(x, y + 63, z, .8, .8, .8, '#ff3020', 0, 3); }
  }
  if (K.size) c.root.add(...K.meshes(new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }), (map.base ?? map.id) !== 'dl'));
  if (L.size) { const m = c.md.win > 0 ? new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide, color: new T.Color().setScalar(.72) }) : new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide, color: '#b8b8b8' }); c.root.add(...L.meshes(m, false)); }
}
