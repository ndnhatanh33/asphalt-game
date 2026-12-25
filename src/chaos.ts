// Chế độ Biến hình: drift tích sức nổ và để lại vệt lửa, đủ năng lượng thì làm đường biến đổi (sập cầu, núi lở, ngập, rồng phun lửa). Toán thuần, chạy test được.
import { main, forks, ramps, rings, live, tunnels, overBridge, onBridge, inTunnel, map, START, clamp, type Ramp } from './track.ts';
import type { Car } from './car.ts';
import type { Race } from './race.ts';

export type Kind = 'gap' | 'rock' | 'flood' | 'dragon';
export const KIND: Record<Kind, [string, string]> = { gap: ['Sập cầu', 'giữ tốc độ để bay qua'], rock: ['Sạt lở', 'leo đống đất mà bay'], flood: ['Triều cường', 'xe thành ca nô'], dragon: ['Rồng phun lửa', 'lách theo khoảng trống'] };
export interface Site { k: Kind; a: number; b: number }
export interface Event { site: Site; i: number; t0: number; age: number; own: Car | null; side: number; on: boolean; ramp: Ramp | null }
export interface Fire { x: number; y: number; z: number; t: number; T: number; r: number; own: Car | null }
export interface Rock { x: number; y: number; z: number; r: number; /** hướng lăn tới */ ux: number; uz: number; gone: boolean; ev: Event }
export type CFx = { e: 'wave' | 'hit' | 'kill' | 'push' | 'burn' | 'warn' | 'event' | 'rock' | 'ring' | 'full'; x: number; y: number; z: number; car: Car | null; to?: Car | null; p?: number; ev?: Event };
/** Giây báo trước và giây tồn tại của mỗi loại. */
export const WARN = 2.4;
const LIFE: Record<Kind, number> = { gap: 15, rock: 17, flood: 15, dragon: 13 };

export class Chaos {
  sites: Site[] = []; events: Event[] = []; fires: Fire[] = []; rocks: Rock[] = []; fx: CFx[] = []; /** máy này có quyền cho đường tự biến đổi không */ boss = () => true; private race: Race; private next = 650; private last = -1;
  /** báo cho máy kia */ onEvent: ((i: number, t0: number, c: Car | null) => void) | null = null; onWave: ((c: Car, p: number) => void) | null = null;
  private lay = new Map<Car, [number, number]>(); private from = new Map<Car, number>(); private full = false; private seed = 31; private rnd = () => (this.seed = this.seed * 16807 % 2147483647) / 2147483647;
  constructor(race: Race) {
    this.race = race; live.floods = []; live.pit = null; for (let i = ramps.length; i--;) if (ramps[i].mound) ramps.splice(i, 1);
    const L = main.length, near = (a: number, b: number) => ((a - b + L * 1.5) % L) - L / 2, dn = (map.base ?? map.id) === 'dn', steep = ['hv', 'dl'].includes(map.base ?? map.id);
    let k = 0; for (let s = START + 300; s < START + L - 260; s += steep && !map.real ? 15 : 45) {
      const a = s % L, q = main.at(a), clear = (m0: number, m1: number) => !forks.some(f => [f.s, f.e].some(e => near(e, a) > -m0 && near(e, a) < m1)) && !tunnels.some(t => near(t.b, a) > -40 && near(t.a, a) < m1) && !ramps.some(r => r.path === main && near(r.s0, a) > -m0 && near(r.s0, a) < m1), flat = (len: number, k: number) => { for (let e = -20; e <= len; e += 10) if (Math.abs(main.at(a + e).curv) > k) return false; return true; };
      const drag = dn && (overBridge(q.x, q.z) || !!map.real && !!onBridge(a));
      if (drag) { if (clear(20, 230)) this.sites.push({ k: 'dragon', a, b: a + 210 }); }
      else if (onBridge(a) && onBridge(a + 34) && !onBridge(a)!.gold) { if (clear(40, 130) && flat(90, .005)) this.sites.push({ k: 'gap', a, b: a + 30 }); }
      else if (q.hw > 7 && !onBridge(a) && !inTunnel(a) && (steep || q.y > 9 || k++ % 3 === 0)) { if (clear(35, 70) && flat(45, .014)) this.sites.push({ k: 'rock', a, b: a + 16 }); }
      else if (clear(20, 200) && !onBridge(a) && !onBridge(a + 170)) { let lo = 1e9, hi = -1e9; for (let e = 0; e <= 180; e += 10) { const y = main.at(a + e).y; lo = Math.min(lo, y); hi = Math.max(hi, y); } if (hi - lo < 4 && !inTunnel(a)) this.sites.push({ k: 'flood', a, b: a + 180 }); }
    }
    this.sites = this.sites.filter(s => s.a < L && s.b < L);
  }
  get cars() { return [this.race.me, ...this.race.rivals.map(r => r.car)]; }
  private s(c: Car) { const L = main.length; return (((START + c.prog) % L) + L) % L; }
  private gap(s: number, from: number) { const L = main.length; return ((s - from + L * 1.5) % L) - L / 2; }
  private free(s: Site) { return !this.events.some(e => Math.abs(this.gap(e.site.a, s.a)) < 260 || e.site.k === s.k && (s.k === 'gap' || s.k === 'dragon')); }

  /** Biến đường tại chỗ thứ i, tính từ giờ đua t0. force: máy kia báo sang thì phải làm theo để hai máy thấy giống nhau. */
  start(i: number, t0: number, own: Car | null, force = false) {
    const site = this.sites[i]; if (!site || (force ? this.events.some(e => e.i === i) : !this.free(site))) return false; const ev: Event = { site, i, t0, age: 0, own, side: i % 2 ? 1 : -1, on: false, ramp: null }; this.events.push(ev); this.last = i;
    const q = main.at(site.a); this.fx.push({ e: 'warn', x: q.x, y: q.y, z: q.z, car: own, ev }); return true;
  }
  /** Chỗ sẽ biến đổi nếu xe này bấm lúc này: người dẫn đầu nhắm xe bám sau, người phía sau nhắm xe dẫn đầu; không có chỗ hợp thì nhắm xe kế tiếp. */
  pick(c: Car): number {
    const o = this.cars.filter(q => q !== c && !(this.race.rivals.find(r => r.car === q)?.done)).sort((a, b) => b.prog - a.prog), lead = o[0], ahead = !!lead && lead.prog > c.prog;
    for (const t of o.length ? o : [c]) { const d = c.prog - t.prog, s0 = this.s(t); let b = -1, g = 1e9; this.sites.forEach((s, i) => { if (!this.free(s)) return; const a = this.gap(s.a, s0); if (a < 115 || a > 620) return; const w = !ahead && t !== c && a > d + c.v * 1.7 ? a + 400 : a; if (w < g) { g = w; b = i; } }); if (b >= 0) return b; }
    return -1;
  }
  /** Bấm nút biến đường. */
  use(c: Car) { if (c.en < 1 || c.ghost || c.wreck > 0) return false; const i = this.pick(c); if (i < 0 || !this.start(i, this.race.t, c)) return false; c.en = 0; this.onEvent?.(i, this.race.t, c); return true; }

  /** Sóng xung kích quanh xe c; chỉ tác động lên xe do máy này tính. */
  wave(c: Car, p: number, x = c.x, z = c.z) {
    this.fx.push({ e: 'wave', x, y: c.y, z, car: c, p }); if (p > .45) this.race.street?.blow(x, z, 4 + 5 * p, c.course); const R = 8 + 10 * p;
    for (const o of this.cars) {
      if (o === c || o.ghost || Math.abs(o.y - c.y) > 4 || o.inv > 0 || o.wreck > 0 || o.shk > 0) continue; const dx = o.x - x, dz = o.z - z, D = Math.hypot(dx, dz); if (D > R) continue; o.shk = 2.5; const side = Math.sign(-dx * o.p.tz + dz * o.p.tx) || 1, k = p * (1 - .5 * D / R);
      if (p > .7 && D < R * .55 && o.path.kind !== 'sky') { const w = o.wreck; if (o.blast(.12, side)) { this.fx.push({ e: o.wreck > 0 && !w ? 'kill' : 'hit', x: o.x, y: o.y, z: o.z, car: c, to: o, p }); c.en = Math.min(1, c.en + .1); } }
      else { o.push(-10 * k, side * 15 * k, side * 3 * k); o.hurt(.05 * k); this.fx.push({ e: 'push', x: o.x, y: o.y, z: o.z, car: c, to: o, p }); }
    }
    for (const r of this.rocks) if (!r.gone && Math.hypot(r.x - x, r.z - z) < R) this.smash(r);
  }
  private smash(r: Rock) { r.gone = true; this.fx.push({ e: 'rock', x: r.x, y: r.y, z: r.z, car: null }); }
  private flame(x: number, y: number, z: number, T: number, r: number, own: Car | null) { this.fires.push({ x, y, z, t: 0, T, r, own }); if (this.fires.length > 230) this.fires.shift(); }

  step(dt: number) {
    const C = this.cars, t = this.race.t, lead = Math.max(...C.map(c => c.prog));
    // đường tự biến đổi theo người dẫn đầu, mỗi vòng một chỗ khác
    if (lead > this.next && lead < main.length * this.race.laps - 500) { this.next = lead + 900 + 500 * this.rnd(); if (this.boss()) { const c = C.find(q => q.prog === lead)!, s = this.s(c), ok = this.sites.map((q, i) => [i, this.gap(q.a, s)] as const).filter(([i, g]) => g > 170 && g < 520 && i !== this.last && this.free(this.sites[i])); if (ok.length) { const ks = [...new Set(ok.map(([i]) => this.sites[i].k))], k = ks[Math.floor(this.rnd() * ks.length)], l = ok.filter(([i]) => this.sites[i].k === k), i = l[Math.floor(this.rnd() * l.length)][0]; this.start(i, t, null); this.onEvent?.(i, t, null); } } }
    this.events = this.events.filter(e => { const was = e.age; e.age = t - e.t0; if (!e.on && e.age >= WARN) { e.on = true; this.open(e); } if (e.on) this.run(e, Math.max(WARN, was)); if (e.age < LIFE[e.site.k]) return true; this.close(e); return false; });
    for (const c of C) {
      const sky = c.path.kind === 'sky'; if (c.ghost) { c.form = sky ? 2 : c.path.kind === 'water' ? c.p.y < .25 ? 1 : 0 : c.path === main && live.floods.some(f => f.k > .5 && c.p.s > f.a && c.p.s < f.b) ? 1 : 0; c.pow = c.drift && c.ground ? Math.min(1, c.pow + dt * .5) : 0; c.rel = 0; }
      // vòng sáng trên trời
      if (sky && !c.ghost) { const s1 = c.p.s, s0 = Math.min(s1, this.from.get(c) ?? 0); for (const r of rings) if (r.path === c.path && r.s > s0 && r.s <= s1 && Math.abs(r.d - c.p.d) < 4.6 && Math.abs(r.alt - c.alt) < 4) { c.pad = 1.1; c.nitro = Math.min(1, c.nitro + .12); c.en = Math.min(1, c.en + .09); c.events.push('ring'); this.fx.push({ e: 'ring', x: c.x, y: c.y, z: c.z, car: c }); } this.from.set(c, s1); } else this.from.delete(c);
      // vệt lửa của cú drift
      const p = c.pow * (c === this.race.me || c.ghost ? 1 : .75), l = this.lay.get(c); if (c.drift && c.ground && p > .38 && c.wreck <= 0 && c.form === 0) { if (!l || Math.hypot(l[0] - c.x, l[1] - c.z) > 2.6) { const fx = Math.sin(c.heading), fz = -Math.cos(c.heading); this.flame(c.x - fx * 2, c.p.y, c.z - fz * 2, 4.2, 1.35, c); this.lay.set(c, [c.x, c.z]); } }
      if (c.rel > 0) { const r = c.rel * (c === this.race.me ? 1 : .8); c.rel = 0; if (r > .3 && !c.ghost) { this.wave(c, r); this.onWave?.(c, r); } }
      // hố sập
      const pit = live.pit; if (pit && !c.ghost && c.path === main && c.p.s > pit.a - 2 && c.p.s < pit.b + 3 && c.y < c.p.y - 2.2) { c.hurt(.15); if (c.wreck <= 0) c.fall(pit.b + 9); }
      if (c.ghost || c.wreck > 0 || c.inv > 0 || sky) continue;
      for (const r of this.rocks) if (!r.gone && r.ev.on && c.y - r.y < 1.4 && (c.x - r.x) ** 2 + (c.z - r.z) ** 2 < (r.r + 1) ** 2) { this.smash(r); const w = c.wreck; if (c.blast(.2)) this.fx.push({ e: c.wreck > 0 && !w ? 'kill' : 'hit', x: c.x, y: c.y, z: c.z, car: r.ev.own, to: c }); break; }
      for (const f of this.fires) if (f.own !== c && f.t > .2 && f.t < f.T - .3 && c.y - f.y < 1.1 && (c.x - f.x) ** 2 + (c.z - f.z) ** 2 < (f.r + .7) ** 2) { if (c.burn <= 0) { c.events.push('burn'); this.fx.push({ e: 'burn', x: c.x, y: c.y, z: c.z, car: f.own, to: c }); } c.burn = .7; const w = c.wreck; c.hurt(.13 * dt); if (c.wreck > 0 && !w) this.fx.push({ e: 'kill', x: c.x, y: c.y, z: c.z, car: f.own, to: c }); break; }
    }
    for (const f of this.fires) f.t += dt; this.fires = this.fires.filter(f => f.t < f.T);
    const me = this.race.me; if (me.en >= 1 !== this.full) { this.full = me.en >= 1; if (this.full) this.fx.push({ e: 'full', x: me.x, y: me.y, z: me.z, car: me }); }
    // xe máy tự biến đường
    for (const r of this.race.rivals) if (!r.car.ghost && !r.done && r.car.en >= 1 && this.rnd() < dt * .35) this.use(r.car);
  }
  private open(e: Event) {
    const { k, a, b } = e.site, q = main.at(a); this.fx.push({ e: 'event', x: q.x, y: q.y, z: q.z, car: e.own, ev: e });
    if (k === 'gap') { live.pit = { a, b }; for (const c of this.cars) if (!c.ghost && c.path === main && c.ground && c.p.s > a && c.p.s < b) { c.ground = false; c.air = 0; c.airT = 1; c.vy = 9; } }
    if (k === 'flood') live.floods.push({ a, b, k: 0 });
    if (k === 'rock') { const hw = q.hw, d = e.side * (hw - 4); e.ramp = { path: main, s0: a, len: 13, d, w: 6.6, h: 2.7, spin: 0, mound: true }; ramps.push(e.ramp); for (let x = -hw + 1.2, i = 0; x < hw - .8; x += 3.1, i++) { if (Math.abs(x - d) < 4.7) continue; const p = main.at(a + 3 + (i % 2) * 5, x); this.rocks.push({ x: p.x, y: p.y, z: p.z, r: 1.35 + (i * 7 % 5) * .12, ux: -p.tz, uz: p.tx, gone: false, ev: e }); } }
  }
  private run(e: Event, was: number) {
    const { k, a, b } = e.site; if (k === 'flood') { const f = live.floods.find(f => f.a === a); if (f) f.k = clamp(Math.min((e.age - WARN) / 1.2, (LIFE.flood - e.age) / 1.5), 0, 1); }
    // rồng bay dọc cầu, phun lửa nửa mặt đường rồi đổi bên
    if (k === 'dragon') for (let s = Math.ceil((was - WARN) * 11) * 6; s < (e.age - WARN) * 66 && s < b - a; s += 6) { const side = Math.floor(s / 54) % 2 ? -e.side : e.side, hw = main.at(a + s).hw; for (let i = 0; i < 3; i++) { const q = main.at(a + s, side * (1.6 + (hw - 3) * i / 2.4)); this.flame(q.x, q.y, q.z, 8, 1.7, null); } }
  }
  private close(e: Event) { const k = e.site.k; if (k === 'gap') live.pit = null; if (k === 'flood') live.floods = live.floods.filter(f => f.a !== e.site.a); if (k === 'rock') { const i = ramps.indexOf(e.ramp!); if (i >= 0) ramps.splice(i, 1); this.rocks = this.rocks.filter(r => r.ev !== e); } }
  /** Biến đổi gần nhất phía trước mũi xe, để báo cho người lái. */
  coming(c: Car): { ev: Event; far: number } | null { if (c.path !== main) return null; let r: { ev: Event; far: number } | null = null; for (const ev of this.events) { const far = this.gap(ev.site.a, c.p.s); if (far > -10 && far < 420 && (!r || far < r.far)) r = { ev, far }; } return r; }
}
