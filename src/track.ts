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
    let best = 1e18, bi = 0;
    if (hint < 0) { for (let i = 0; i < this.n; i += 4) { const dx = x - this.x[i], dz = z - this.z[i], e = dx * dx + dz * dz; if (e < best) { best = e; hint = i; } } span = 6; best = 1e18; }   // dò thô rồi dò tinh
    const a = hint < 0 ? 0 : hint - span, b = hint < 0 ? this.n - 1 : hint + span;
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
export const overBridge = (x: number, z: number) => Math.abs(x) < 14 && z < BRIDGE.z0 + 5 && z > BRIDGE.z1 - 5;
export const main = new Path([
  [0, 8, 200], [0, 8, -260], [0, 8, -335], [-45, 9, -420], [-35, 12, -520], [50, 16, -578], [135, 20, -530], [165, 23, -440], [240, 27, -390], [312, 31, -445], [300, 36, -540], [225, 41, -610], [205, 46, -700],
  [270, 50, -785], [370, 50, -812], [470, 48, -785], [560, 46, -705], [588, 42, -600], [545, 36, -510], [470, 28, -465], [408, 22, -395], [430, 15, -300], [500, 9, -230], [505, 6.5, -130], [432, 6, -45], [436, 6, 62], [510, 6, 150],
  [495, 6, 250], [415, 7, 315], [400, 9, 410], [455, 8, 490], [430, 7, 585], [335, 7, 610], [265, 6, 550], [280, 6, 455], [245, 6, 370], [160, 6, 358], [118, 6, 440], [130, 7, 530], [70, 8, 600], [-20, 8, 590], [-52, 8, 500], [-6, 8, 410], [0, 8, 330], [0, 8, 262],
], true, (x, z) => 9.5 - 2 * (Math.abs(x) < 30 ? smooth(-300, -245, z) * (1 - smooth(205, 260, z)) : 0) - .8 * (x > 420 ? smooth(-520, -560, z) : 0));
const S = (x: number, z: number) => main.project(x, z).s;
/** Các đoạn cảnh theo quãng đường trên đường chính. */
export type Zone = 'phố' | 'cầu Rồng' | 'rừng' | 'hầm' | 'Cầu Vàng' | 'ven biển' | 'biển' | 'núi đá' | 'đèn lồng';
const marks: [number, Zone][] = [[0, 'cầu Rồng'], [S(0, -245), 'rừng'], [S(300, -800), 'hầm'], [S(440, -800), 'Cầu Vàng'], [S(530, -497), 'ven biển'], [S(500, -230), 'biển'], [S(505, 215), 'núi đá'], [S(300, 595), 'phố'], [S(268, 400), 'đèn lồng'], [S(128, 520), 'phố']];
export const zoneAt = (s: number): Zone => { let z: Zone = 'phố'; for (const [a, n] of marks) if (s >= a) z = n; return z; };
export const zone = (n: Zone): [number, number] => { const i = marks.findIndex(m => m[1] === n); return [marks[i][0], marks[i + 1]?.[0] ?? main.length]; };
/** Hầm: a..b là quãng đường, rock = hang đá Ngũ Hành Sơn. */
export const tunnels = [{ a: zone('hầm')[0], b: zone('hầm')[1], rock: false }, { a: S(448, 470), b: S(446, 565), rock: true }];
export const inTunnel = (s: number) => tunnels.some(t => s > t.a && s < t.b);
export const golden = zone('Cầu Vàng');

/** Đường tắt: rừng Sơn Trà, bãi cát Mỹ Khê, khe núi Ngũ Hành Sơn. */
export const cuts: Path[] = ([
  [[165, 23, -440], [190, 24, -417], [230, 27, -416], [266, 30, -442], [288, 33, -488], [297, 36, -530], [283, 38, -566]],
  [[503, 7, -192], [512, 6, -140], [521, 5, -80], [524, 4.6, -10], [522, 4.6, 70], [514, 6, 135], [507, 6, 175]],
  [[400, 9, 405], [406, 9, 440], [398, 9, 495], [374, 8, 560], [335, 7, 606], [310, 7, 610]],
] as Pt[][]).map(c => new Path(c, false, () => 5.5));
export const cutNames = ['Đường rừng!', 'Đường cát!', 'Khe núi!'];
for (const cut of cuts) for (let i = 0; i < cut.n; i++) {               // độ cao khớp với đường chính ở hai đầu
  const p = main.project(cut.x[i], cut.z[i]); cut.y[i] = p.y + (cut.y[i] - p.y) * smooth(12, 34, Math.abs(p.d));
}
export const paths = [main, ...cuts];
export const others = (p: Path) => p === main ? cuts : [main];

const rampAt = (path: Path, x: number, z: number, d: number, w: number, len: number, h: number, spin: -1 | 0 | 1): Ramp => ({ path, s0: path.project(x, z).s, len, d, w, h, spin });
export const ramps: Ramp[] = [
  rampAt(main, 0, 90, 3.4, 5.4, 22, 3.0, 0), rampAt(main, 0, -70, -3.4, 5.4, 22, 3.2, 1),
  rampAt(main, -47, -455, 4, 5.4, 20, 2.6, 0), rampAt(cuts[0], 245, -424, 0, 7, 18, 2.4, 0),
  rampAt(main, 466, -786, 0, 6.5, 22, 3.6, 0), rampAt(main, 588, -625, -3.6, 5, 20, 2.8, -1),
  rampAt(main, 412, -350, 4, 5.4, 20, 3, 1), rampAt(main, 503, -165, 4.4, 5.4, 20, 2.8, 0),
  rampAt(cuts[1], 523, -45, 0, 7, 18, 2.6, 0), rampAt(cuts[1], 523, 60, 0, 7, 18, 2.4, 1), rampAt(main, 429, 10, 4.4, 5.4, 20, 3, 1),
  rampAt(main, 400, 380, -4, 5.4, 20, 2.8, 0), rampAt(cuts[2], 400, 480, 0, 7, 18, 2.6, 0),
  rampAt(main, 262, 500, 0, 6, 20, 3, -1), rampAt(main, 100, 575, -4.4, 5.4, 18, 2.6, -1), rampAt(main, -53, 515, 4.2, 5.4, 18, 2.6, 0),
];
/** Độ cao phần dốc tại (s,d), 0 nếu không có dốc. */
export function rampHeight(path: Path, s: number, d: number): { h: number; ramp: Ramp | null } {
  for (const r of ramps) {
    if (r.path !== path) continue; const u = (s - r.s0) / r.len, q = (d - r.d) / (r.w / 2);
    if (u >= 0 && u <= 1 && Math.abs(q) <= 1) return { h: r.h * Math.pow(u, 1.6) * (r.spin ? .7 - .3 * q * r.spin : 1), ramp: r };
  }
  return { h: 0, ramp: null };
}
export const bottles = ([[0, 0, 290, 3], [0, 0, 20, -4], [0, 0, -190, 3], [0, -20, -550, 0], [0, 150, -490, 3], [0, 312, -470, -4], [0, 212, -650, 4], [0, 370, -812, 0], [0, 582, -660, 3], [0, 500, -480, -3], [0, 420, -330, -4], [0, 470, -90, 3], [0, 505, 205, -4], [0, 440, 545, 3], [0, 275, 480, -4], [0, 200, 356, 3], [0, 20, 605, 4], [1, 268, -446, 0], [2, 524, 15, 0], [3, 380, 545, 0]])
  .map(([i, x, z, d]) => { const path = paths[i], p = path.at(path.project(x, z).s, d); return { x: p.x, y: p.y + 1, z: p.z }; });
/** Mép đường này có đang nằm trong đường kia không (chỗ rẽ, chỗ nhập). */
export const insideOther = (path: Path, x: number, z: number, margin: number) => others(path).some(o => { const p = o.project(x, z); return !(!o.closed && (p.s < 1 || p.s > o.length - 1)) && Math.abs(p.d) < o.halfWidth(p.i) + margin; });
