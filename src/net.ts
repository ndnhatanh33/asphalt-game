// Chơi 2 người qua "phòng" của trang: mỗi máy chỉ gửi TRẠNG THÁI mới nhất của mình (khoảng 20 lần mỗi giây), mất gói nào thì gói sau bù.
// Ai tính xe nào: mỗi máy tính xe của mình nên lái không trễ; chủ phòng tính thêm các xe máy.
// Máy kia im quá STALE thì máy này lái thay mọi xe của nó, có tin trở lại thì trả. Toán thuần, chạy test được.
import { main, paths, rampHeight, clamp, wrapAngle, type Path } from './track.ts';
import { Car, G, type Boost } from './car.ts';
import type { Race, Link } from './race.ts';

export interface PeerLike { peer: string; sameTab: boolean; presence: Readonly<Record<string, unknown>> }
export interface RoomLike { presence(p: Record<string, unknown>): Promise<void>; peers(): readonly PeerLike[]; connected(): boolean; /** đang nối bằng đường nào */ via?(): string }
export interface Cfg { map: string; mood: string; mode: number; level: number; laps: number; bots: number }
export type NetEv = ['f', number, string] | ['r', number, number] | ['x', string, number, number, string] | /** biến đường: chỗ, giờ đua, xe kích hoạt */ ['c', number, number, number] | /** sóng xung kích: xe, sức, x, z */ ['w', number, number, number, number];
export type Phase = 0 | 1 | 2 | 3;   // 0 rảnh, 1 trong phòng chờ, 2 đang tải đường, 3 đang đua
interface Msg { u: string; n: string; /** mẫu xe, màu */ v: [number, number]; p: Phase; g: string; h: number; to: string; k: number; c: Cfg | null; r: boolean; s: number; t: number; e: [number, number]; a: number; q: [number, number, ...unknown[]][]; x: number[][] }
/** Hệ số giờ mô phỏng / giờ thật. */
export const PACE = .8;
export const STALE = 1000;
const LEAD = 4000, r2 = (v: number) => Math.round(v * 100) / 100, r3 = (v: number) => Math.round(v * 1000) / 1000;

/* ---------- Mã hóa trạng thái xe: theo tọa độ dọc đường nên đoán trước được cả khi vào cua ---------- */
const T_KEYS = ['inv', 'bub', 'skid', 'ufo', 'shield', 'wreck', 'spin', 'pad'] as const, LEN = 26;
export function pack(id: number, c: Car, done: number): number[] {
  const t = Math.atan2(c.p.tx, -c.p.tz);
  return [id, Math.max(0, paths.indexOf(c.path)), r2(c.p.s), r2(c.p.d), r2(c.v), r3(wrapAngle(c.course - t)), r3(c.slip), r3(wrapAngle(c.yaw + c.tumble)), r2(c.y - c.p.y), r2(c.vy), r3(c.pitch), r3(c.roll), (c.ground ? 1 : 0) | (c.drift + 1) << 1 | c.boost << 3 | (c.spinDir > 0 ? 64 : 0), r2(c.steer), r2(c.dmg), r2(c.nitro), r2(c.prog), r2(done), ...T_KEYS.map(k => r2(Math.max(0, c[k])))];
}
/** Gói tin từ máy khác là dữ liệu không tin được: chỉ nhận mảng số hợp lệ. */
const okCar = (a: unknown): a is number[] => Array.isArray(a) && a.length === LEN && a.every(v => typeof v === 'number' && Number.isFinite(v)) && a[1] >= 0 && a[1] < paths.length && Math.abs(a[4]) < 250 && Math.abs(a[3]) < 60;

/** Xe do máy khác tính: đoán vị trí hiện tại từ gói cuối, sai lệch khi có gói mới thì trượt dần về cho êm. */
export class Puppet {
  a: number[] | null = null; at = 0; private fresh = false; private ex = 0; private ey = 0; private ez = 0; private eh = 0; private boomed = false; done = 0;
  put(a: number[], at: number) { if (at <= this.at) return; this.a = a; this.at = at; this.fresh = true; this.done = a[17]; }
  /** now và at là giờ máy này (ms). */
  apply(c: Car, now: number, dt: number, soft = true) {
    const a = this.a; if (!a) return; const age = clamp((now - this.at) / 1000 * PACE, 0, 1.3), was = { x: c.x + Math.sin(c.course) * c.v * dt, y: c.y, z: c.z - Math.cos(c.course) * c.v * dt, h: c.course };
    let path: Path = paths[a[1]], s = a[2] + a[4] * Math.cos(a[5]) * age, d = a[3] + a[4] * Math.sin(a[5]) * Math.min(age, .18), base = main;
    if (!path.closed && s > path.length - 2) { const e = path.at(path.length - 2, 0), over = s - path.length + 2; path = base; const p = main.project(e.x, e.z); s = p.s + over; d = clamp(p.d, -4, 4); }
    const hw = path.at(s).hw - 1.1; d = clamp(d, -hw, hw); const q = path.at(s, d), ss = path.closed ? ((s % path.length) + path.length) % path.length : s, g = (a[12] & 1) === 1, y = path.kind === 'sky' ? q.y + a[8] : g ? q.y + rampHeight(path, ss, d).h : Math.max(q.y, q.y + a[8] + a[9] * age - .5 * G * age * age), h = Math.atan2(q.tx, -q.tz) + a[5];
    if (this.fresh) { this.fresh = false; const x = was.x - q.x, z = was.z - q.z; if (soft && x * x + z * z < 900) { this.ex = x; this.ey = was.y - y; this.ez = z; this.eh = wrapAngle(was.h - h); } else this.ex = this.ey = this.ez = this.eh = 0; }
    const k = Math.exp(-dt * 7); this.ex *= k; this.ey *= Math.exp(-dt * 14); this.ez *= k; this.eh *= k;
    c.path = path; c.x = q.x + this.ex; c.z = q.z + this.ez; c.y = y + this.ey; c.p = path.project(c.x, c.z, path.idx(Math.round(ss / path.ds))); if (Math.abs(this.ex) + Math.abs(this.ez) > 6) c.p = path.project(c.x, c.z);
    c.course = h + this.eh; c.v = a[4]; c.slip = a[6]; c.yaw = 0; c.tumble = a[7]; c.vy = a[9]; c.pitch = a[10]; c.roll = a[11]; c.rolls = 0; c.ground = g; c.drift = (a[12] >> 1 & 3) - 1; c.boost = clamp(a[12] >> 3 & 7, 0, 4) as Boost; c.spinDir = a[12] & 64 ? 1 : -1; c.steer = clamp(a[13], -1, 1); c.dmg = clamp(a[14], 0, 1); c.nitro = clamp(a[15], 0, 1); c.prog = a[16] + a[4] * age;
    T_KEYS.forEach((key, i) => { c[key] = Math.max(0, a[18 + i] - (key === 'spin' ? age / .85 : age)); }); c.hover += ((c.bub > 0 ? 1.15 : 0) - c.hover) * Math.min(1, dt * 8); c.events.length = 0; if (c.wreck > 0 && !this.boomed) c.events.push('wreck'); this.boomed = c.wreck > 0;
  }
}

const str = (v: unknown, n: number) => typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff]/g, '').trim().slice(0, n) : '', num = (v: unknown, a = -1e15, b = 1e15) => typeof v === 'number' && Number.isFinite(v) ? clamp(v, a, b) : 0;
function parse(v: unknown, maps: string[], moods: string[]): Msg | null {
  const m = v as Record<string, any>; if (!m || typeof m !== 'object' || !str(m.u, 24)) return null; const c = m.c;
  return { u: str(m.u, 24), v: Array.isArray(m.v) ? [num(m.v[0], 0, 30) | 0, num(m.v[1], 0, 30) | 0] : [0, 0], n: str(m.n, 14) || 'Người chơi', p: (num(m.p, 0, 3) | 0) as Phase, g: str(m.g, 24), h: num(m.h, -1, 1), to: str(m.to, 24), k: num(m.k), r: m.r === true, s: num(m.s), t: num(m.t), e: Array.isArray(m.e) ? [num(m.e[0]), num(m.e[1])] : [0, 0], a: num(m.a),
    c: c && maps.includes(c.map) && moods.includes(c.mood) ? { map: c.map, mood: c.mood, mode: [0, 2, 3].includes(c.mode) ? c.mode : 0, level: num(c.level, 0, 2) | 0, laps: num(c.laps, 1, 3) | 0, bots: num(c.bots, 0, 4) | 0 } : null,
    q: Array.isArray(m.q) ? m.q.filter((e: any) => Array.isArray(e) && Number.isFinite(e[0]) && Number.isFinite(e[1])).slice(0, 24) : [], x: Array.isArray(m.x) ? m.x.filter(okCar).slice(0, 6) : [] };
}
export interface Saved { u: string; g: string; h: number; to: string; pn: string; k: number; s: number; c: Cfg; t: number }

export class Net implements Link {
  uid: string; nick = ''; look: [number, number] = [0, 0]; mateLook: [number, number] = [0, 0]; role = -1; phase: Phase = 0; game = ''; round = 0; cfg: Cfg | null = null; start = 0; ready = false;
  mate = ''; mateName = ''; /** thời gian đi về, ms */ rtt = 0; private off = 0; private best = 1e9; private seenT = 0; private seenAt = 0; private heard = 0; /** lần cuối nhận được xe của máy kia */ private carsAt = 0; private wasStale = false;
  /** máy kia đã chủ động rời trận */ left = false; /** đang nhận lại xe sau khi vắng mặt */ adopting: { since: number; gap: number; until: number } | null = null; /** lần cuối mô phỏng chạy: đứng lâu thì không gửi xe nữa */ simAt = 0;
  private out: [number, number, ...unknown[]][] = []; private ids: number; private ack = 0; puppets = new Map<number, Puppet>(); race: Race | null = null;
  recs: Msg[] = []; readonly room: RoomLike; private maps: string[]; private moods: string[]; private clock: () => number; private last = ''; private sent = 0;
  onLoad = (_c: Cfg) => {}; onStart = () => {}; onEvent = (_e: NetEv) => {}; onChange = () => {}; onNote = (_t: string) => {}; onAdopt = (_gap: number, _ok: boolean) => {};
  constructor(room: RoomLike, uid: string, maps: string[], moods: string[], clock: () => number = Date.now) { this.room = room; this.uid = uid; this.maps = maps; this.moods = moods; this.clock = clock; this.ids = clock(); }

  /* ----- Phòng ----- */
  get now() { return this.clock(); }
  get live() { return this.phase === 3; }
  /** Giây thật còn lại tới lúc xuất phát (âm: đã chạy). */
  get wait() { return (this.start - this.off * (this.role === 1 ? 1 : 0) - this.now) / 1000; }
  /** Giờ đua tính theo mô phỏng, giống nhau trên hai máy. */
  get raceT() { return Math.max(0, -this.wait) * PACE; }
  /** Máy kia không gửi xe nữa (mất mạng, tắt màn hình, tải lại trang): máy này lái thay. */
  get stale() { return this.left || this.now - (this.phase === 3 ? Math.max(this.carsAt, this.now + this.wait * 1000) : this.heard) > STALE; }
  rooms() { return this.recs.filter(m => m.h === 0 && m.p === 1 && m.g && m.c && (!m.to || m.to === this.uid)); }
  /** trong phòng chờ: máy kia im quá 2,5 giây */
  get quiet() { return !!this.mate && this.now - this.heard > 2500; }
  /** Mọi người đang mở game (trừ máy này), bản mới nhất của từng người. */
  people() {
    const by = new Map<string, Msg>(); for (const m of this.recs) { const o = by.get(m.u); if (!o || m.t > o.t) by.set(m.u, m); }
    return [...by.values()].map(m => { const boss = m.h === 1 ? by.get(m.to) : null, mine = this.role >= 0 && m.g === this.game; return { u: m.u, n: m.n, mine, st: m.p === 3 ? 'đang đua' : m.p === 2 ? 'đang tải đường' : m.p === 1 ? m.h === 0 ? m.to ? 'chủ phòng, đã đủ 2 người' : 'đã mở phòng, đang chờ người' : mine ? 'đã vào phòng này' : 'đang ở phòng của ' + (boss?.n ?? 'người khác') : 'đang ở menu' }; }).sort((a, b) => +b.mine - +a.mine || a.n.localeCompare(b.n, 'vi'));
  }
  host(cfg: Cfg) { this.reset(); this.role = 0; this.phase = 1; this.cfg = cfg; this.game = this.uid.slice(0, 6) + (this.now % 1e6).toString(36); this.tick(); this.onChange(); }
  join(m: { u: string; g: string; n: string }) { this.reset(); this.role = 1; this.phase = 1; this.game = m.g; this.mate = m.u; this.mateName = m.n; this.heard = this.now; this.tick(); this.onChange(); }
  setCfg(c: Cfg) { if (this.role === 0 && this.phase === 1) this.cfg = c; }
  leave() { this.reset(); this.tick(); this.onChange(); }
  private reset() { this.role = -1; this.phase = 0; this.game = this.mate = this.mateName = ''; this.round = 0; this.cfg = null; this.ready = this.left = false; this.start = 0; this.best = 1e9; this.off = this.seenT = this.seenAt = this.heard = this.ack = 0; this.out = []; this.adopting = null; this.carsAt = 0; this.wasStale = false; this.puppets.clear(); }
  /** Chủ phòng bấm đua (lần đầu hoặc đua lại). */
  go() { if (this.role !== 0 || !this.cfg || !this.mate || this.stale) return false; this.round++; this.load(); return true; }
  private load() { this.phase = 2; this.ready = false; this.start = 0; this.carsAt = 0; this.wasStale = false; this.out = []; this.puppets.clear(); this.adopting = null; this.onChange(); this.onLoad(this.cfg!); }
  loaded() { if (this.phase === 2) { this.ready = true; this.tick(); } }

  /* ----- Vào lại trận sau khi tải lại trang ----- */
  saved(): Saved | null { return this.phase === 3 && this.cfg ? { u: this.uid, g: this.game, h: this.role, to: this.mate, pn: this.mateName, k: this.round, s: this.start, c: this.cfg, t: this.now } : null; }
  canRejoin(s: Saved) { return this.recs.some(m => m.u === s.to && m.g === s.g && m.p === 3 && m.k === s.k); }
  rejoin(s: Saved) { this.reset(); Object.assign(this, { uid: s.u, game: s.g, role: s.h, mate: s.to, mateName: s.pn, round: s.k, start: s.s, cfg: s.c, phase: 3 }); this.heard = this.now; this.adopting = { since: this.now, gap: 0, until: this.now + 10000 }; }
  /** Màn hình tắt hoặc trang bị treo lâu: xin lại xe mà máy kia lái hộ; không có thì tự chạy bù. */
  away(gap: number) { if (!this.adopting) this.adopting = { since: this.now, gap, until: this.now + 1500 }; }

  /* ----- Xe ----- */
  attach(race: Race) { this.race = race; }
  id(c: Car) { const r = this.race; if (!r || c === r.me) return this.role; const i = r.rivals.findIndex(q => q.car === c); return i < 0 ? -1 : i ? i + 1 : 1 - this.role; }
  car(id: number): Car | null { const r = this.race!; return id === this.role ? r.me : id === 1 - this.role ? r.rivals[0]?.car ?? null : r.rivals[id - 1]?.car ?? null; }
  /** Xe này vốn do máy này tính. */
  natural(id: number) { return id === this.role || this.role === 0 && id > 1; }
  drives(id: number) { return this.natural(id) || this.live && this.wait < 0 && this.stale; }
  /** Trả về true nếu xe đang do máy kia tính (đã cập nhật xong). */
  follow(c: Car, id: number, dt: number) {
    let p = this.puppets.get(id); if (!p) this.puppets.set(id, p = new Puppet()); if (this.drives(id)) { if (c.ghost) { p.a = null; c.resume(); } return false; }
    c.ghost = true; p.apply(c, this.now, dt); return true;
  }
  done(id: number) { return this.puppets.get(id)?.done ?? 0; }
  ram(a: number, b: number) { this.say(['r', a, b]); }
  say(e: NetEv) { if (this.live && !this.left) { this.out.push([++this.ids, this.now, ...e]); if (this.out.length > 20) this.out.shift(); } }

  /* ----- Gửi và nhận ----- */
  /** Gọi khoảng 50 ms một lần. */
  tick() {
    this.poll(); const now = this.now, x: number[][] = [];
    if (this.live && this.race && !this.adopting && now - this.simAt < 300) for (let i = 0; i <= this.race.rivals.length; i++) if (this.drives(i)) { const c = this.car(i); if (c) x.push(pack(i, c, c === this.race.me ? this.race.done : this.race.rivals.find(r => r.car === c)!.done)); }
    const head = { u: this.uid, n: this.nick, v: this.look, p: this.phase, g: this.game, h: this.role, to: this.mate, k: this.round, c: this.cfg, r: this.ready, s: this.start }, key = JSON.stringify(head);
    if (this.role < 0 && key === this.last && now - this.sent < 4000) return; this.last = key; this.sent = now;
    let q = this.out; while (q.length && JSON.stringify(q).length > 1200) q = q.slice(0, -1);
    this.room.presence({ r: { ...head, t: now, e: [this.seenT, now - this.seenAt], a: this.ack, q, x } }).catch(() => {});
  }
  poll() {
    const now = this.now; this.recs = []; for (const p of this.room.peers()) if (!p.sameTab) { const m = parse(p.presence.r, this.maps, this.moods); if (m) this.recs.push(m); }
    if (this.role < 0) return; const A = this.adopting;
    if (this.role === 0 && this.phase === 1 && !this.mate) { const g = this.recs.find(m => m.h === 1 && m.p === 1 && m.g === this.game && m.to === this.uid); if (g) { this.mate = g.u; this.mateName = g.n; this.heard = now; this.onChange(); } }
    if (this.mate) {
      const all = this.recs.filter(m => m.u === this.mate).sort((a, b) => b.t - a.t), m = all.find(q => q.g === this.game) ?? null;
      if (!m && all.length && all[0].t > this.seenT && !this.left && all[0].g !== this.game) if (this.phase < 3) this.heard = -1e15; else { this.left = true; this.onNote(`${this.mateName} đã rời trận, máy lái thay`); this.onChange(); }
      if (m && m.t > this.seenT) this.hear(m, now);
      else if (now - this.heard > (this.phase === 2 ? 45000 : 6000) && this.phase < 3) { const n = this.mateName; if (this.role === 0) { this.mate = this.mateName = ''; this.phase = 1; this.ready = false; this.out = []; } else this.reset(); this.onNote(`${n} đã rời phòng`); this.onChange(); }
    }
    if (this.phase === 3 && this.mate && this.wait < 0) { const st = this.stale; if (st !== this.wasStale) { this.wasStale = st; if (!this.left) this.onNote(st ? `${this.mateName} mất kết nối, máy lái thay` : `${this.mateName} đã quay lại`); this.onChange(); } }
    if (A && now > A.until && this.adopting === A) { this.adopting = null; this.onAdopt(A.gap, false); }
  }
  private hear(m: Msg, now: number) {
    this.seenT = m.t; this.seenAt = this.heard = now; this.mateName = m.n; this.mateLook = m.v; if (this.left) this.left = false; if (m.x.length) this.carsAt = now;
    if (m.e[0] > 0) { const rtt = now - m.e[0] - m.e[1]; if (rtt >= 0 && rtt < 5000) { this.rtt += (rtt - this.rtt) * (this.rtt ? .1 : 1); this.best *= 1.004; if (rtt <= this.best) { this.best = rtt + .5; this.off = m.t + rtt / 2 - now; } } } if (this.best > 1e8) this.off = m.t - now;
    if (this.role === 1) {
      if (this.phase === 1 && m.to && m.to !== this.uid) { this.reset(); this.onNote('Phòng đã đủ người'); this.onChange(); return; }
      if (this.phase === 1 && m.c) this.cfg = m.c;
      if (m.p === 2 && m.k > this.round && m.c) { this.round = m.k; this.cfg = m.c; this.load(); return; }
      if (m.p === 3 && this.phase === 2 && this.ready && m.k === this.round && m.s) { this.start = m.s; this.phase = 3; this.onChange(); this.onStart(); }
    } else if (this.phase === 2 && this.ready && m.p === 2 && m.r && m.k === this.round) { this.start = now + LEAD; this.phase = 3; this.onChange(); this.onStart(); }
    if (this.phase !== 3 || m.k !== this.round) return;
    const at = m.t - this.off; if (this.adopting && this.race) { const mine = m.x.filter(a => this.natural(a[0])); if (at > this.adopting.since + 30 && mine.some(a => a[0] === this.role)) { const A = this.adopting; for (const a of mine) { const c = this.car(a[0]); if (!c) continue; const p = new Puppet(); p.put(a, at); p.apply(c, now, 0, false); c.resume(); if (c === this.race.me) this.race.done ||= a[17]; else { const r = this.race.rivals.find(q => q.car === c); if (r) r.done ||= a[17]; } } this.adopting = null; this.onAdopt(A.gap, true); } }
    for (const a of m.x) if (!this.natural(a[0])) { let p = this.puppets.get(a[0]); if (!p) this.puppets.set(a[0], p = new Puppet()); p.put(a, at); }
    this.out = this.out.filter(e => e[0] > m.a); for (const [id, t, ...e] of m.q) if (id > this.ack) { this.ack = id; if (m.t - t < 2500) this.onEvent(e as unknown as NetEv); }
  }
}
