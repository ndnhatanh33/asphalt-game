// Đường đua: toán thuần, không phụ thuộc Three.js để chạy test và dùng lại ở server sau này.
// Hệ trục: x sang phải, y lên, -z là hướng xuất phát. d > 0 là bên phải tim đường.
export type Pt = [x: number, y: number, z: number];
export interface Proj { i: number; s: number; d: number; y: number; tx: number; tz: number; slope: number; curv: number }
export interface Ramp { path: Path; s0: number; len: number; d: number; w: number; h: number; spin: -1 | 0 | 1 }

const STEP = 2;
export const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
export const smooth = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const wrapAngle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** Catmull-Rom centripetal qua các điểm điều khiển, trả về polyline dày. */
function catmull(p: Pt[], closed: boolean): Pt[] {
  const out: Pt[] = [], n = p.length;
  const at = (i: number): Pt => {
    if (closed) return p[(i + n) % n];
    if (i < 0) return [2 * p[0][0] - p[1][0], 2 * p[0][1] - p[1][1], 2 * p[0][2] - p[1][2]];
    if (i >= n) return [2 * p[n - 1][0] - p[n - 2][0], 2 * p[n - 1][1] - p[n - 2][1], 2 * p[n - 1][2] - p[n - 2][2]];
    return p[i];
  };
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const P = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    const t = [0]; for (let k = 1; k < 4; k++) t.push(t[k - 1] + Math.sqrt(Math.hypot(P[k][0] - P[k - 1][0], P[k][2] - P[k - 1][2])));
    const m = Math.max(4, Math.ceil(Math.hypot(P[2][0] - P[1][0], P[2][2] - P[1][2])));
    for (let j = 0; j < m; j++) {
      const u = t[1] + (t[2] - t[1]) * j / m, L = (a: Pt, b: Pt, ta: number, tb: number): Pt => { const f = (u - ta) / (tb - ta); return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f]; };
      const a1 = L(P[0], P[1], t[0], t[1]), a2 = L(P[1], P[2], t[1], t[2]), a3 = L(P[2], P[3], t[2], t[3]);
      out.push(L(L(a1, a2, t[0], t[2]), L(a2, a3, t[1], t[3]), t[1], t[2]));
    }
  }
  if (!closed) out.push(p[n - 1]);
  return out;
}

export class Path {
  x: number[] = []; y: number[] = []; z: number[] = []; tx: number[] = []; tz: number[] = []; curv: number[] = []; hw: number[] = [];
  n = 0; ds = STEP; length = 0; closed: boolean;
  constructor(ctrl: Pt[], closed: boolean, width: (x: number, z: number) => number) {
    this.closed = closed;
    const raw = catmull(ctrl, closed); if (closed) raw.push(raw[0]);
    const cum = [0]; for (let i = 1; i < raw.length; i++) cum.push(cum[i - 1] + Math.hypot(raw[i][0] - raw[i - 1][0], raw[i][2] - raw[i - 1][2]));
    this.length = cum[cum.length - 1]; const seg = Math.round(this.length / STEP); this.ds = this.length / seg; this.n = closed ? seg : seg + 1;
    for (let i = 0, k = 0; i < this.n; i++) {
      const s = i * this.ds; while (k < raw.length - 2 && cum[k + 1] < s) k++;
      const f = clamp((s - cum[k]) / (cum[k + 1] - cum[k]), 0, 1), a = raw[k], b = raw[k + 1];
      this.x.push(a[0] + (b[0] - a[0]) * f); this.y.push(a[1] + (b[1] - a[1]) * f); this.z.push(a[2] + (b[2] - a[2]) * f);
    }
    this.smoothY(8);
    for (let i = 0; i < this.n; i++) {
      const a = this.idx(i - 1), b = this.idx(i + 1), dx = this.x[b] - this.x[a], dz = this.z[b] - this.z[a], l = Math.hypot(dx, dz);
      this.tx.push(dx / l); this.tz.push(dz / l); this.hw.push(width(this.x[i], this.z[i]));
    }
    const c: number[] = []; for (let i = 0; i < this.n; i++) { const a = this.idx(i - 1), b = this.idx(i + 1); c.push((this.tx[a] * this.tz[b] - this.tz[a] * this.tx[b]) / (2 * this.ds)); }
    for (let i = 0; i < this.n; i++) { let v = 0; for (let k = -4; k <= 4; k++) v += c[this.idx(i + k)]; this.curv.push(v / 9); }
  }
  smoothY(times: number) { for (let r = 0; r < times; r++) this.y = this.y.map((v, i) => (this.y[this.idx(i - 1)] + 2 * v + this.y[this.idx(i + 1)]) / 4); }
  idx(i: number) { return this.closed ? ((i % this.n) + this.n) % this.n : clamp(i, 0, this.n - 1); }
  /** Chiếu một điểm lên tim đường. hint < 0: tìm toàn bộ. */
  project(x: number, z: number, hint = -1, span = 14): Proj {
    let best = 1e18, bi = 0; const a = hint < 0 ? 0 : hint - span, b = hint < 0 ? this.n - 1 : hint + span;
    for (let q = a; q <= b; q++) { const i = this.idx(q), dx = x - this.x[i], dz = z - this.z[i], e = dx * dx + dz * dz; if (e < best) { best = e; bi = i; } }
    let along = (x - this.x[bi]) * this.tx[bi] + (z - this.z[bi]) * this.tz[bi];
    let i = bi; if (along < 0) { i = this.idx(bi - 1); if (i === bi) along = 0; else along += this.ds; }
    const j = this.idx(i + 1), f = clamp(along / this.ds, 0, 1), m = (u: number[]) => u[i] + (u[j] - u[i]) * f;
    const tx = m(this.tx), tz = m(this.tz), l = Math.hypot(tx, tz), cx = m(this.x), cz = m(this.z);
    return { i: bi, s: (i + f) * this.ds, d: ((x - cx) * -tz + (z - cz) * tx) / l, y: m(this.y), tx: tx / l, tz: tz / l, slope: (this.y[j] - this.y[i]) / this.ds, curv: m(this.curv) };
  }
  at(s: number, d = 0) {
    const u = this.closed ? ((s % this.length) + this.length) % this.length : clamp(s, 0, this.length - .001), i = Math.floor(u / this.ds) % this.n, j = this.idx(i + 1), f = u / this.ds - Math.floor(u / this.ds);
    const m = (q: number[]) => q[i] + (q[j] - q[i]) * f, tx = m(this.tx), tz = m(this.tz), l = Math.hypot(tx, tz);
    return { x: m(this.x) - tz / l * d, y: m(this.y), z: m(this.z) + tx / l * d, tx: tx / l, tz: tz / l, hw: m(this.hw), curv: m(this.curv) };
  }
  halfWidth(i: number) { return this.hw[this.idx(i)]; }
}

// ---- Đà Nẵng ----
export const BRIDGE = { z0: 200, z1: -240, y: 8 };
const onBridge = (x: number, z: number) => Math.abs(x) < 30 ? smooth(-300, -245, z) * (1 - smooth(205, 260, z)) : 0;
export const main = new Path([
  [0, 8, 200], [0, 8, -260], [0, 8, -320], [30, 9, -410], [110, 11, -470], [210, 14, -462], [290, 20, -520], [385, 28, -560], [465, 26, -500], [455, 18, -390],
  [405, 10, -290], [418, 7, -180], [462, 6, -60], [458, 6, 70], [405, 6, 170], [310, 6, 215], [238, 6, 290], [245, 7, 385], [190, 7, 470], [85, 8, 480], [12, 8, 410], [0, 8, 320], [0, 8, 260],
], true, (x, z) => 9.5 - 2 * onBridge(x, z));
/** Đường tắt đất qua rừng Sơn Trà. */
export const cut = new Path([[205, 14, -463], [235, 14, -452], [285, 13, -432], [345, 12, -385], [385, 11, -330], [405, 10, -285], [408, 9.5, -260]], false, () => 5.5);
for (let i = 0; i < cut.n; i++) {               // độ cao khớp với đường chính ở hai đầu
  const p = main.project(cut.x[i], cut.z[i]); cut.y[i] = p.y + (cut.y[i] - p.y) * smooth(12, 40, Math.abs(p.d));
}

const rampAt = (path: Path, x: number, z: number, d: number, w: number, len: number, h: number, spin: -1 | 0 | 1): Ramp => ({ path, s0: path.project(x, z).s, len, d, w, h, spin });
export const ramps: Ramp[] = [
  rampAt(main, 0, 90, 3.4, 5.4, 22, 3.0, 0),
  rampAt(main, 0, -70, -3.4, 5.4, 22, 3.2, 1),
  rampAt(cut, 262, -442, 0, 7, 18, 2.5, 0),
  rampAt(main, 450, -95, 0, 6.5, 24, 3.6, 0),
  rampAt(main, 247, 350, -4.5, 5, 17, 2.2, -1),
  rampAt(main, 460, 40, -4.5, 5.4, 20, 2.9, 1),
];
/** Độ cao phần dốc tại (s,d), 0 nếu không có dốc. */
export function rampHeight(path: Path, s: number, d: number): { h: number; ramp: Ramp | null } {
  for (const r of ramps) {
    if (r.path !== path) continue; const u = (s - r.s0) / r.len, q = (d - r.d) / (r.w / 2);
    if (u >= 0 && u <= 1 && Math.abs(q) <= 1) return { h: r.h * Math.pow(u, 1.6) * (r.spin ? .7 - .3 * q * r.spin : 1), ramp: r };
  }
  return { h: 0, ramp: null };
}
export const bottles = [[0, 300, 3], [0, 20, -4], [0, -170, 3], [80, -455, 0], [385, -560, 4], [418, -180, -3], [440, 110, 3], [245, 385, 4], [85, 480, -4], [345, -385, 0]]
  .map(([x, z, d], i) => { const path = i === 9 ? cut : main, p = path.at(path.project(x, z).s, d); return { x: p.x, y: p.y + 1, z: p.z }; });
/** Mép đường này có đang nằm trong đường kia không (chỗ rẽ, chỗ nhập). */
export function insideOther(path: Path, x: number, z: number, margin: number) {
  const o = path === main ? cut : main, p = o.project(x, z); if (!o.closed && (p.s < 1 || p.s > o.length - 1)) return false;
  return Math.abs(p.d) < o.halfWidth(p.i) + margin;
}
