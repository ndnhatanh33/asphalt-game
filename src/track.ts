// Đường đua: toán thuần, không phụ thuộc Three.js để chạy test và dùng lại ở server sau này.
// Hệ trục: x sang phải, y lên, -z là hướng xuất phát. d > 0 là bên phải tim đường.
import { MAPS, type MapDef, type MapId, type Zone } from './maps.ts';
import { WILD } from './wild.ts';
export type { Zone, MapId } from './maps.ts';
export type Pt = [x: number, y: number, z: number];
export interface Proj { i: number; s: number; d: number; y: number; tx: number; tz: number; slope: number; curv: number }
export interface Ramp { path: Path; s0: number; len: number; d: number; w: number; h: number; spin: -1 | 0 | 1; /** bệ phóng: đường trời sẽ bay vào */ sky?: Path; /** đống đất do núi lở */ mound?: boolean }

/** Thảm tăng tốc trên mặt đường. */
export interface Pad { path: Path; s0: number; len: number; d: number; w: number }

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
  n = 0; ds = STEP; length = 0; closed: boolean; /** đường bộ, đường nước (ca nô) hay đường trời (tàu lượn) */ kind: 'road' | 'water' | 'sky' = 'road'; /** tốc độ thường trên đường nước, đường trời */ cruise = 0;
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
    if (closed) {   // nới rộng ở cua gắt cho dễ ôm cua, chuyển tiếp êm, không lấn quá tâm cua
      let w = this.curv.map((_, i) => { let k = 0; for (let j = -10; j <= 10; j++) k = Math.max(k, Math.abs(this.curv[this.idx(i + j)])); return k > .012 ? Math.min(1.4 * smooth(.012, .032, k), Math.max(0, 1 / k - 2.8 - this.hw[i])) : 0; });
      for (let r = 0; r < 3; r++) w = w.map((_, i) => { let v = 0; for (let j = -5; j <= 5; j++) v += w[this.idx(i + j)]; return v / 11; }); this.hw = this.hw.map((h, i) => h + w[i]);
    }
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

// ---- Màn đua đang dùng ---- (live binding: gọi setMap thì mọi nơi import đều thấy giá trị mới)
/** Cầu chỉ để ngắm, không có xe chạy lên (cầu Cần Thơ). */
export let view: Path | null = null;
/** Tên đường thật theo quãng đường. */
export let streetsAt: [number, string][] = [];
export let map: MapDef, main: Path, cuts: Path[], paths: Path[], ramps: Ramp[], pads: Pad[], bottles: { x: number; y: number; z: number }[], START = 0;
/** Hầm: a..b là quãng đường, rock = hang đá. */
export let tunnels: { a: number; b: number; rock: boolean }[] = [];
/** Đoạn cầu do game tự dựng lan can: gold = Cầu Vàng. */
export let bridges: { a: number; b: number; gold: boolean; on?: Path }[] = [];
/** Ngã ba: s..e là đoạn trên đường chính, side = nhánh rẽ sang bên nào (1 phải, -1 trái). */
export let forks: { s: number; e: number; side: number; name: string; wide: boolean }[] = [];
/** Vòng sáng trên đường trời: alt là cao hơn hay thấp hơn đường bay. */
export let rings: { path: Path; s: number; d: number; alt: number }[] = [];
/** Đường đang biến đổi (xem chaos.ts): đoạn ngập và đoạn sập trên đường chính. */
export const live: { floods: { a: number; b: number; k: number }[]; pit: { a: number; b: number } | null } = { floods: [], pit: null };
export const flooded = (s: number) => live.floods.some(f => f.k > .5 && s > f.a && s < f.b);
let marks: [number, Zone][] = [];
/** wild: có thêm đường sông, đường trời của chế độ Biến hình. */
export function setMap(id: MapId, wild = false) {
  const m = map = MAPS[id]; main = new Path(m.ctrl, true, m.width); const S = (p: [number, number]) => main.project(p[0], p[1]).s;
  // gập ghềnh: cộng thêm các gợn đồi trọn chu kỳ nên hai đầu vẫn liền mạch
  for (const [x0, z0, x1, z1, amp, len] of m.waves ?? []) { const a = S([x0, z0]), L = (S([x1, z1]) - a + main.length) % main.length, n = Math.max(1, Math.round(L / len)); for (let i = 0; i < main.n; i++) { const u = ((i * main.ds - a + main.length) % main.length) / L; if (u < 1) main.y[i] += amp * (.5 - .5 * Math.cos(u * n * 2 * Math.PI)); } }
  START = m.startS ?? S(m.start); marks = m.real ? m.real.zones.map(([s, z]) => [s, z] as [number, Zone]) : m.marks.map(([x, z, n], i) => [i ? S([x, z]) : 0, n]);
  tunnels = m.tunnels.map(t => ({ a: S(t.a), b: S(t.b), rock: !!t.rock })); bridges = m.bridges.map(t => ({ a: S(t.a), b: S(t.b), gold: !!t.gold }));
  cuts = m.cuts.map(c => new Path(c, false, () => m.wide.includes(m.cuts.indexOf(c)) ? 7.4 : 5.5)); live.floods = []; live.pit = null; rings = []; const nc = cuts.length; if (wild) cuts.push(river(id), glide(id)); paths = [main, ...cuts]; view = m.real?.lead ? new Path(m.real.lead, false, () => 9.4) : null; streetsAt = m.real?.streetsAt ?? [];
  for (const cut of cuts) if (cut.kind === 'road') for (let i = 0; i < cut.n; i++) { const p = main.project(cut.x[i], cut.z[i]); cut.y[i] = p.y + (cut.y[i] - p.y) * smooth(12, 34, Math.abs(p.d)); }   // độ cao khớp đường chính ở hai đầu
  forks = cuts.map((c, i) => { const q = c.at(60); return { s: main.project(c.x[0], c.z[0]).s, e: main.project(c.x[c.n - 1], c.z[c.n - 1]).s, side: Math.sign(main.project(q.x, q.z).d) || 1, name: i < nc ? m.cutNames[i] : WILD[id].names[i - nc], wide: m.wide.includes(i) || i >= nc }; });
  ramps = m.ramps.map(([k, x, z, d, w, len, h, spin]) => ({ path: paths[k], s0: paths[k].project(x, z).s, len, d, w, h, spin: spin as -1 | 0 | 1 }));
  if (m.real) autoItems(); else if (!m.ramps.length) twistyRamps();
  if (wild) { const sky = cuts[nc + 1], f = forks[nc + 1], a = WILD[id].sky[0]; ramps = ramps.filter(r => !(r.path === main && [f, forks[nc]].some(q => near(r.s0, q.s) < 110 || near(r.s0, q.e) < 90))); f.s = a; const hw = main.at(a).hw, sd = f.side; ramps.push({ path: main, s0: a, len: 16, d: sd * (hw - 3.7), w: 6, h: 3.6, spin: 0, sky }); }
  // thảm tăng tốc: đặt ở đoạn thẳng, xen kẽ trái, giữa, phải, tránh dốc và ngã ba
  pads = []; for (let s = START + 130, k = 0; s < START + main.length - 60; s += 10) {
    const w = s % main.length, dist = (a: number) => ((w - a + main.length * 1.5) % main.length) - main.length / 2; let ok = true; for (let e = -10; e <= (m.real ? 50 : 80); e += 10) if (Math.abs(main.at(s + e).curv) > .0075) ok = false;
    if (!ok || ramps.some(r => r.path === main && dist(r.s0) > -60 && dist(r.s0) < r.len + 45) || forks.some(f => Math.abs(dist(f.s) - 20) < 75 || Math.abs(dist(f.e)) < 60)) continue; pads.push({ path: main, s0: w, len: 11, d: [-.48, .48, 0][k++ % 3] * main.at(s).hw, w: 3.6 }); s += 250;
  }
  cuts.forEach((c, i) => { if (forks[i].wide && c.kind === 'road') for (const s of [c.length * .3, c.length * .8]) if (!ramps.some(r => r.path === c && s > r.s0 - 40 && s < r.s0 + r.len + 50)) pads.push({ path: c, s0: s, len: 11, d: 0, w: 3.6 }); });
  bottles = m.real ? autoBottles() : !m.bottles.length ? apexBottles() : m.bottles.map(([i, x, z, d]) => { const path = paths[i], p = path.at(path.project(x, z).s, d); return { x: p.x, y: p.y + 1, z: p.z }; });
}
/** Màn đường thật: tự tìm đoạn thẳng để đặt dốc nhảy, cách đều nhau, luân phiên bên trái phải. */
function autoItems() {
  let k = 0; const flat = (p: Path, s: number) => { for (let e = -30; e <= 120; e += 10) if (Math.abs(p.at(s + e).curv) > .0045) return false; return true; };
  for (let s = START + 420; s < START + main.length - 200; s += 20) { const w = s % main.length; if (!flat(main, w) || tunnels.some(t => w > t.a - 160 && w < t.b + 60) || w > main.length - 60 || w < 5) continue; const mid = k % 5 === 4 && main.at(w).hw > 7; ramps.push({ path: main, s0: w, len: mid ? 22 : 20, d: mid ? 0 : k % 2 ? 4 : -4, w: mid ? 6.4 : 5.4, h: mid ? 3.4 : 2.8, spin: ([0, 1, 0, -1, 1] as const)[k % 5] }); k++; s += 640; }
}
/** Màn nhiều cua: dốc chỉ đặt ở đoạn đủ thẳng để kịp đáp xuống trước khúc cua kế. */
function twistyRamps() {
  let k = 0; for (let s = START + 100; s < START + main.length - 110; s += 6) {
    const w = s % main.length; let ok = true; for (let e = -12; e <= 66; e += 6) if (Math.abs(main.at(w + e).curv) > .008) ok = false;
    if (!ok || w < 5 || w > main.length - 110 || tunnels.some(t => w > t.a - 70 && w < t.b + 4) || forks.some(f => Math.abs(w - f.s) < 60 || Math.abs(w - f.e) < 50)) continue; const mid = k % 3 === 1; ramps.push({ path: main, s0: w, len: 20, d: mid ? 0 : k % 2 ? 4 : -4, w: mid ? 6.4 : 5.4, h: mid ? 3 : 2.6, spin: ([1, 0, -1] as const)[k % 3] }); k++; s += 200;
  }
}
/** Bình nitro nằm ở mép trong đỉnh cua: ôm cua đúng đường thì ăn được. */
function apexBottles() {
  const o: typeof bottles = []; let last = START + 60; const put = (p: Path, s: number, d: number) => { const q = p.at(s, d); o.push({ x: q.x, y: q.y + 1, z: q.z }); };
  for (let s = START + 60; s < START + main.length - 60; s += 2) { const c = main.at(s).curv, a = Math.abs(c); if (a < .022 || a < Math.abs(main.at(s - 2).curv) || a < Math.abs(main.at(s + 2).curv) || s - last < 190) continue; put(main, s, Math.sign(c) * (main.at(s).hw - 3.4)); last = s; }
  for (const c of cuts) if (c.kind === 'road') put(c, c.length / 2, 0); return o;
}
function autoBottles() {
  const o: typeof bottles = []; let k = 0; const row = (p: Path, a: number, b: number) => { for (let s = a; s < b; s += 330, k++) { const q = p.at(s, [-4, 3, 0, 4, -3][k % 5]); if (ramps.some(r => r.path === p && s > r.s0 - 12 && s < r.s0 + r.len + 40)) continue; o.push({ x: q.x, y: q.y + 1, z: q.z }); } };
  row(main, START + 260, START + main.length - 100); return o;
}
/** Tên đường đang chạy; rỗng ở các màn cũ. */
export const streetAt = (p: Path, s: number) => { if (p !== main || !streetsAt.length) return ''; s = ((s % main.length) + main.length) % main.length; let n = streetsAt[streetsAt.length - 1][1]; for (const [a, t] of streetsAt) if (s >= a) n = t; return n; };
export const zoneOn = (p: Path, s: number): Zone => p === main ? zoneAt(s) : 'rừng';
export const zoneAt = (s: number): Zone => { s = ((s % main.length) + main.length) % main.length; let z = marks[marks.length - 1][1]; for (const [a, n] of marks) if (s >= a) z = n; return z; };
export const zone = (n: Zone): [number, number] => { const i = marks.findIndex(m => m[1] === n); return i < 0 ? [0, 0] : [marks[i][0], marks[i + 1]?.[0] ?? main.length]; };
export const inTunnel = (s: number) => tunnels.some(t => s > t.a && s < t.b);
export const onBridge = (s: number, p: Path = main) => bridges.find(t => s > t.a && s < t.b && (t.on ?? main) === p);
/** Cầu Rồng là mô hình Blender riêng, có lan can riêng. */
export const BRIDGE = { z0: 200, z1: -240, y: 8 };
export const overBridge = (x: number, z: number) => (map.base ?? map.id) === 'dn' && Math.abs(x) < 14 && z < BRIDGE.z0 + 5 && z > BRIDGE.z1 - 5;
export const others = (p: Path) => p === main ? cuts.filter(c => c.kind !== 'sky') : p.kind === 'sky' ? [] : [main];
const near = (a: number, b: number) => Math.abs(((a - b + main.length * 1.5) % main.length) - main.length / 2);
/** Quãng đường quy về đường chính. Đường sông, đường trời cắt ngang phía trên hay phía dưới đường khác nên tính theo tỉ lệ, không chiếu. */
export const along = (p: Path, s: number, x: number, z: number) => { if (p === main) return s; if (p.kind === 'road') return main.project(x, z).s; const f = forks[cuts.indexOf(p)], L = main.length; return (f.s + ((f.e - f.s + L) % L) * s / p.length) % L; };
/** Đường sông: dốc xuống nước, chạy trên mặt nước rồi lên lại. */
function river(id: MapId) {
  const w = WILD[id].water, p = new Path(w.map(([x, z]) => [x, 0, z] as Pt), false, () => 9); p.kind = 'water'; const n = p.n, y0 = main.project(p.x[0], p.z[0]).y, y1 = main.project(p.x[n - 1], p.z[n - 1]).y, L = p.length;
  for (let i = 0; i < n; i++) { const s = i * p.ds, r = L - s, h = s < L / 2 ? y0 : y1, u = Math.min(s, r), a = main.project(p.x[i], p.z[i]).y; p.y[i] = u < 34 ? a : -.35 + (h + .35) * (1 - smooth(34, 34 + clamp(h * 6, 36, L / 2 - 50), u)); }
  p.smoothY(4); pace(p); return p;
}
/** Tốc độ thường: mọi ngả đi mất thời gian gần bằng nhau, hơn thua ở tay lái. */
function pace(p: Path) { const a = main.project(p.x[0], p.z[0]).s, b = main.project(p.x[p.n - 1], p.z[p.n - 1]).s, L = main.length; p.cruise = clamp(p.length / ((b - a + L) % L) * (map.real ? 64 : 58) / .95, 42, 64); }
/** Đường trời: rời bệ phóng, lượn qua mọi thứ rồi hạ xuống đúng hướng đường. */
function glide(id: MapId) {
  const [s0, s1] = WILD[id].sky, a = main.at(s0 + 16), c = main.at(s1), ch = Math.hypot(c.x - a.x, c.z - a.z) * 1.15, pts: Pt[] = []; for (let i = 0; i <= 24; i++) { const t = i / 24, h0 = 2 * t ** 3 - 3 * t * t + 1, h1 = t ** 3 - 2 * t * t + t, h2 = -2 * t ** 3 + 3 * t * t, h3 = t ** 3 - t * t; pts.push([h0 * a.x + h1 * ch * a.tx + h2 * c.x + h3 * ch * c.tx, 0, h0 * a.z + h1 * ch * a.tz + h2 * c.z + h3 * ch * c.tz]); }
  const p = new Path(pts, false, () => 13), n = p.n, up = (t: number) => smooth(0, .3, t) * (1 - smooth(.5, 1, t)), lin = (t: number) => a.y + 3.6 + (c.y + 2.4 - a.y - 3.6) * smooth(.05, 1, t); p.kind = 'sky'; let B = 26;
  for (let i = 0; i < n; i++) { const t = i / (n - 1); if (t > .12 && t < .82) B = Math.max(B, Math.min(150, (map.natural(p.x[i], p.z[i]) + 30 - lin(t)) / up(t))); } for (let i = 0; i < n; i++) { const t = i / (n - 1); p.y[i] = lin(t) + B * up(t); } p.smoothY(6);
  for (let s = 110, k = 0; s < p.length - 90; s += 62, k++) rings.push({ path: p, s, d: 7 * Math.sin(k * 1.35), alt: [1, 1, -5, -5][k % 4] }); pace(p); return p;
}

/** Độ cao phần dốc tại (s,d), 0 nếu không có dốc. */
export function rampHeight(path: Path, s: number, d: number): { h: number; ramp: Ramp | null } {
  for (const r of ramps) {
    if (r.path !== path) continue; const u = (s - r.s0) / r.len, q = (d - r.d) / (r.w / 2);
    if (u >= 0 && u <= 1 && Math.abs(q) <= 1) return { h: r.h * Math.pow(u, 1.6) * (r.spin ? .7 - .3 * q * r.spin : 1), ramp: r };
  }
  return { h: 0, ramp: null };
}
/** Mép đường này có đang nằm trong đường kia không (chỗ rẽ, chỗ nhập). */
export const insideOther = (path: Path, x: number, z: number, margin: number) => others(path).some(o => { const p = o.project(x, z); if ((o.kind === 'water' || path.kind === 'water') && Math.abs((o === main ? path : main).project(x, z).y - p.y) > 3) return false; return !(!o.closed && (p.s < 1 || p.s > o.length - 1)) && Math.abs(p.d) < o.halfWidth(p.i) + margin; });
setMap('dn');
