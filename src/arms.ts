// Chế độ vũ khí: hộp vật phẩm, súng máy, tên lửa dẫn đường, hỏa tiễn, bom nước, vỏ chuối, nam châm, đĩa bay, khiên, nitro. Toán thuần, chạy test được.
import { main, cuts, forks, paths, ramps, inTunnel, lead, START, clamp, wrapAngle, type Path } from './track.ts';
import type { Car } from './car.ts';
import type { Race } from './race.ts';

export type Item = 'gun' | 'missile' | 'rocket' | 'bomb' | 'banana' | 'magnet' | 'ufo' | 'shield' | 'nitro';
export const ITEM: Record<Item, string> = { gun: 'Súng máy', missile: 'Tên lửa', rocket: 'Hỏa tiễn', bomb: 'Bom nước', banana: 'Vỏ chuối', magnet: 'Nam châm', ufo: 'Đĩa bay', shield: 'Khiên', nitro: 'Nitro' };
export const ITEMS = Object.keys(ITEM) as Item[];
/** Bom nước ném vồng theo mục tiêu. */
export interface Bomb { x: number; y: number; z: number; x0: number; y0: number; z0: number; tx: number; ty: number; tz: number; t: number; T: number; own: Car; aim: Car | null }
export interface Box { x: number; y: number; z: number; off: number }
export interface Shot { k: 'missile' | 'rocket'; x: number; y: number; z: number; h: number; v: number; t: number; own: Car; aim: Car | null; /** xe vừa né được, bỏ qua */ miss: Car | null; path: Path; s: number; d: number }
export interface Mine { x: number; y: number; z: number; t: number; own: Car }
export type Fx = { e: 'pick' | 'launch' | 'rocket' | 'gun' | 'banana' | 'shield' | 'boom' | 'hit' | 'kill' | 'miss' | 'warn' | 'throw' | 'splash' | 'trap' | 'slip' | 'magnet' | 'ufo' | 'nitro' | 'blocked'; k?: Item; x: number; y: number; z: number; car: Car | null; to?: Car | null; tx?: number; ty?: number; tz?: number };
const GAP = 235, BACK = 4, V_MISSILE = 118, V_ROCKET = 135, ROLL = .75, GUN_T = 1.5, GUN_N = 15;

interface Hold { items: Item[]; wait: number; gun: number; tick: number; /** vòng quay chọn vật phẩm, giây còn lại */ roll: number; mag: number; pull: Car | null }
/** Khoảng cách dọc đường từ a tới b (dương: b ở phía trước), tính theo vòng khép kín. */
const ahead = (a: Car, b: Car) => { const L = main.length, w = (c: Car) => { if (c.path === main) return c.p.s; if (c.path === lead) return (START + c.prog + L) % L; const f = forks[cuts.indexOf(c.path)]; return f.s + ((f.e - f.s + L) % L) * c.p.s / c.path.length; }; return ((w(b) - w(a) + L * 1.5) % L) - L / 2; };

export class Arms {
  boxes: Box[] = []; shots: Shot[] = []; mines: Mine[] = []; bombs: Bomb[] = []; fx: Fx[] = []; private hold = new Map<Car, Hold>(); private race: Race;
  private seed = 77; private rnd = (a = 0, b = 1) => { this.seed = this.seed * 16807 % 2147483647; return a + (b - a) * this.seed / 2147483647; };
  constructor(race: Race) {
    this.race = race; for (const c of this.cars) this.hold.set(c, { items: [], wait: 2, gun: 0, tick: 0, roll: 0, mag: 0, pull: null });
    const row = (p: Path, s: number) => { if (ramps.some(r => r.path === p && s > r.s0 - 25 && s < r.s0 + r.len + 45)) s += 80; const q = p.at(s), w = q.hw - 2.2, n = q.hw > 8 ? 4 : 3; for (let i = 0; i < n; i++) { const e = p.at(s, -w + 2 * w * i / (n - 1)); this.boxes.push({ x: e.x, y: e.y + 1, z: e.z, off: 0 }); } };
    for (let s = 200; s < main.length - 60; s += GAP) row(main, inTunnel(s) ? s + 30 : s); for (const c of cuts) row(c, c.length * .55); if (lead) for (let s = 330; s < lead.length - 120; s += GAP) row(lead, s);
  }
  get cars() { return [this.race.me, ...this.race.rivals.map(r => r.car)]; }
  items(c: Car) { return this.hold.get(c)?.items ?? []; }
  /** Chơi mạng: vũ khí do máy khác bắn ra. Đạn bay ở cả hai máy, trúng hay không do máy của xe bị bắn quyết định (xe ghost thì bỏ qua). */
  remote(c: Car, k: Item) { const h = this.hold.get(c); if (!h) return; h.items = [k]; h.roll = h.gun = 0; const w = c.wreck, b = c.bub; c.wreck = c.bub = 0; this.fire(c); c.wreck = w; c.bub = b; h.items = []; }
  /** Báo mỗi khi một xe do máy này tính dùng vũ khí. */ onFire: ((c: Car, k: Item) => void) | null = null;
  /** Đang bắn súng máy. */
  firing(c: Car) { return (this.hold.get(c)?.gun ?? 0) > 0; }
  /** Đang quay chọn vật phẩm: chưa bắn được. */
  rolling(c: Car) { const h = this.hold.get(c); return !!h && h.roll > 0 && h.items.length === 1; }
  /** Đổi chỗ hai vật phẩm đang giữ. */
  swap(c: Car) { const h = this.hold.get(c)!; if (h.items.length > 1) h.items.reverse(); }
  pulling(c: Car) { const h = this.hold.get(c); return h && h.mag > 0 ? h.pull : null; }
  /** Vật phẩm đang cầm nhắm vào ai. */
  lock(c: Car): Car | null { const h = this.hold.get(c); if (!h || !h.items.length || h.roll > 0 && h.items.length === 1) return null; const k = h.items[0]; return k === 'missile' ? this.target(c, 260) : k === 'bomb' ? this.target(c, 170) : k === 'magnet' ? this.target(c, 200) : k === 'gun' ? this.target(c, 85) : k === 'ufo' ? this.leader(c) : null; }
  /** Xe dẫn đầu; nếu mình đang dẫn thì là xe bám sát nhất. */
  private leader(c: Car): Car | null { const l = this.cars.filter(o => o !== c && o.wreck <= 0).sort((a, b) => b.prog - a.prog); return l[0] ?? null; }
  give(c: Car, k?: Item) {
    const h = this.hold.get(c)!; if (h.items.length > 1) return; if (!k) { h.roll = ROLL;   // xe sau dễ được tên lửa, xe dẫn đầu dễ được đồ thủ
      const n = this.cars.length, r = this.cars.filter(o => o.prog > c.prog).length / Math.max(1, n - 1), W: [Item, number][] = [['gun', .8], ['missile', .2 + 1.3 * r], ['rocket', .3 + .8 * r], ['bomb', .3 + .9 * r], ['banana', 1.3 - r], ['magnet', r ? .3 + .6 * r : 0], ['ufo', r > .3 ? .5 * r : 0], ['shield', 1.1 - .6 * r], ['nitro', .4 + .5 * r]]; let q = this.rnd(0, W.reduce((a, w) => a + w[1], 0)); k = W.find(w => (q -= w[1]) <= 0)?.[0] ?? 'gun';
    }
    h.items.push(k); h.wait = this.rnd(.9, 2.6) * [2, 1.3, .8][this.race.level]; this.fx.push({ e: 'pick', x: c.x, y: c.y, z: c.z, car: c });
  }
  /** Xe gần nhất phía trước trong tầm. */
  target(c: Car, far: number): Car | null { let b: Car | null = null, g = far; for (const o of this.cars) { if (o === c || o.wreck > 0) continue; const a = ahead(c, o); if (a > 2 && a < g) { g = a; b = o; } } return b; }
  /** Tên lửa nào đang nhắm vào xe này, còn cách bao xa. */
  threat(c: Car) { let g = 1e9; for (const s of this.shots) if (s.aim === c) g = Math.min(g, Math.hypot(s.x - c.x, s.z - c.z)); return g; }
  fire(c: Car): Item | null {
    const h = this.hold.get(c)!; if (!h.items.length || c.wreck > 0 || c.bub > 0 || h.gun > 0 || h.roll > 0 && h.items.length === 1) return null; const k = h.items.shift()!; if (!c.ghost) this.onFire?.(c, k); const fx = Math.sin(c.course), fz = -Math.cos(c.course); h.wait = this.rnd(.8, 2);
    if (k === 'gun') { h.gun = GUN_T; h.tick = 0; } if (k === 'shield') { c.shield = 7; this.fx.push({ e: 'shield', x: c.x, y: c.y, z: c.z, car: c }); }
    if (k === 'banana') { this.mines.push({ x: c.x - fx * BACK, y: c.p.y, z: c.z - fz * BACK, t: 0, own: c }); if (this.mines.length > 24) this.mines.shift(); this.fx.push({ e: 'banana', x: c.x, y: c.y, z: c.z, car: c }); }
    if (k === 'nitro') { c.nitro = 1; c.boost = 3; c.boostT = 0; this.fx.push({ e: 'nitro', x: c.x, y: c.y, z: c.z, car: c }); }
    if (k === 'bomb') { const aim = this.target(c, 170), e = c.path.at(c.p.s + 75, c.p.d), tx = aim?.x ?? e.x, tz = aim?.z ?? e.z, ty = aim?.y ?? e.y; this.bombs.push({ x: c.x, y: c.y + 1, z: c.z, x0: c.x, y0: c.y + 1, z0: c.z, tx, ty, tz, t: 0, T: clamp(Math.hypot(tx - c.x, tz - c.z) / 95, .55, 1.4), own: c, aim }); this.fx.push({ e: 'throw', x: c.x, y: c.y, z: c.z, car: c, to: aim }); }
    if (k === 'magnet') { h.pull = this.target(c, 200); h.mag = h.pull ? 2.4 : 0; this.fx.push({ e: 'magnet', x: c.x, y: c.y, z: c.z, car: c, to: h.pull }); }
    if (k === 'ufo') { const o = this.leader(c); if (o && !o.ghost) this.fx.push({ e: o.beam() ? 'ufo' : 'blocked', x: o.x, y: o.y, z: o.z, car: c, to: o, k }); }
    if (k === 'missile') { const aim = this.target(c, 260); this.shot('missile', c, 0, aim); this.fx.push({ e: 'launch', x: c.x, y: c.y, z: c.z, car: c }); if (aim) this.fx.push({ e: 'warn', x: c.x, y: c.y, z: c.z, car: c, to: aim }); }
    if (k === 'rocket') { for (const a of [-.045, 0, .045]) this.shot('rocket', c, a, null); this.fx.push({ e: 'rocket', x: c.x, y: c.y, z: c.z, car: c }); }
    return k;
  }
  private shot(k: Shot['k'], c: Car, a: number, aim: Car | null) { const h = c.course + a; this.shots.push({ k, own: c, aim, miss: null, h, v: Math.max(k === 'missile' ? V_MISSILE : V_ROCKET, c.v + 40), t: 0, path: c.path, s: c.p.s, d: c.p.d, x: c.x + Math.sin(h) * 3, y: c.y + .8, z: c.z - Math.cos(h) * 3 }); }
  private boom(x: number, y: number, z: number, r: number, k: number, own: Car, not: Car | null) {
    this.fx.push({ e: 'boom', x, y, z, car: own }); this.race.street?.blow(x, z, r, own.course);
    for (const c of this.cars) { if (c === not || Math.abs(c.y - y) > 4 || Math.hypot(c.x - x, c.z - z) > r) continue; if (c.ghost) continue; const w = c.wreck; const g = c.shield; if (c.blast(k)) this.fx.push({ e: c.wreck > 0 && !w ? 'kill' : 'hit', x: c.x, y: c.y, z: c.z, car: own, to: c, k: r > 5 ? 'rocket' : 'missile' }); else if (g > 0) this.fx.push({ e: 'blocked', x: c.x, y: c.y, z: c.z, car: own, to: c }); }
  }
  step(dt: number) {
    const C = this.cars; for (const b of this.boxes) { if (b.off > 0) { b.off -= dt; continue; } for (const c of C) if (c.wreck <= 0 && Math.abs(c.y - b.y) < 3 && (c.x - b.x) ** 2 + (c.z - b.z) ** 2 < 5.3) { b.off = 5; if (!c.ghost) this.give(c); break; } }
    // súng máy: bắn thẳng, có trợ ngắm nhẹ
    for (const c of C) { const h = this.hold.get(c)!; if (h.gun <= 0) continue; h.gun -= dt; h.tick -= dt; if (h.tick > 0 || c.wreck > 0) continue; h.tick += GUN_T / GUN_N; let hit: Car | null = null, g = 85; const fx = Math.sin(c.course), fz = -Math.cos(c.course); for (const o of C) { if (o === c || o.wreck > 0 || o.inv > 0 || Math.abs(o.y - c.y) > 4) continue; const dx = o.x - c.x, dz = o.z - c.z, al = dx * fx + dz * fz, la = Math.abs(-dx * fz + dz * fx); if (al > 2 && al < g && la < 1.5 + al * .035) { g = al; hit = o; } }
      const r = (a: number) => (Math.random() - .5) * a; this.fx.push({ e: 'gun', x: c.x + fx * 2.2, y: c.y + .7, z: c.z + fz * 2.2, car: c, to: hit, tx: hit ? hit.x + r(1.4) : c.x + fx * 85 + r(5), ty: hit ? hit.y + .6 + r(.5) : c.y + .8 + r(3), tz: hit ? hit.z + r(1.4) : c.z + fz * 85 + r(5) });
      if (hit) { if (hit.shield > 0) { hit.shield = Math.max(0, hit.shield - .35); } else { const w = hit.wreck; hit.v *= .978; hit.hurt(.03); if (hit.wreck > 0 && !w) this.fx.push({ e: 'kill', x: hit.x, y: hit.y, z: hit.z, car: c, to: hit, k: 'gun' }); } } }
    for (const c of C) { const h = this.hold.get(c)!; h.roll = Math.max(0, h.roll - dt); c.pull = 0; if (h.mag <= 0 || !h.pull) continue; h.mag -= dt; const o = h.pull, g = ahead(c, o); if (g < 5 || g > 260 || o.wreck > 0 || c.wreck > 0 || c.bub > 0 || c.skid > 0) { h.mag = 0; continue; }   // nam châm: hút tới sát đuôi xe trước
      c.pull = 14 + Math.min(20, g * .25); if (o.path === c.path && c.ground && Math.abs(c.p.curv) < .02) { const m = clamp(o.p.d - c.p.d, -4.5 * dt, 4.5 * dt); c.x += -c.p.tz * m; c.z += c.p.tx * m; } if (o.ground) o.v = Math.max(20, o.v - 5 * dt); }
    this.bombs = this.bombs.filter(b => {
      b.t += dt; const a = b.aim, u = Math.min(1, b.t / b.T); if (a) { if (a.spin > 0 && u > .55) { b.aim = null; this.fx.push({ e: 'miss', x: a.x, y: a.y, z: a.z, car: b.own, to: a }); } else { b.tx = a.x; b.ty = a.y; b.tz = a.z; } }
      b.x = b.x0 + (b.tx - b.x0) * u; b.z = b.z0 + (b.tz - b.z0) * u; b.y = b.y0 + (b.ty + .6 - b.y0) * u + 26 * u * (1 - u); if (u < 1) return true;
      this.fx.push({ e: 'splash', x: b.x, y: b.y, z: b.z, car: b.own }); for (const c of C) if (!c.ghost && c !== b.own && !(c === a && !b.aim) && Math.abs(c.y - b.y) < 5 && Math.hypot(c.x - b.x, c.z - b.z) < 5) { const g = c.shield; if (c.trap()) this.fx.push({ e: 'trap', x: c.x, y: c.y, z: c.z, car: b.own, to: c, k: 'bomb' }); else if (g > 0) this.fx.push({ e: 'blocked', x: c.x, y: c.y, z: c.z, car: b.own, to: c }); } return false;
    });
    // đạn bay
    this.shots = this.shots.filter(q => {
      q.t += dt; if (q.t > (q.k === 'rocket' ? 1.5 : 5)) { this.boom(q.x, q.y, q.z, 3, .2, q.own, q.own); return false; }
      if (q.k === 'missile') {
        const a = q.aim; if (a && a.spin > 0 && Math.hypot(a.x - q.x, a.z - q.z) < 26) { q.aim = null; q.miss = a; this.fx.push({ e: 'miss', x: a.x, y: a.y, z: a.z, car: q.own, to: a }); }   // xoay 360° đúng lúc thì né được
        const near = q.aim && Math.hypot(q.aim.x - q.x, q.aim.z - q.z) < 30 && Math.abs(wrapAngle(Math.atan2(q.aim.x - q.x, -(q.aim.z - q.z)) - q.h)) < 1.2;
        // xa thì bám theo đường, gần thì lao thẳng vào xe
        const e = q.path.at(q.s + 14, q.aim && q.aim.path === q.path ? clamp(q.aim.p.d, -q.path.halfWidth(0), q.path.halfWidth(0)) : q.d * .9), [tx, tz] = near ? [q.aim!.x, q.aim!.z] : [e.x, e.z]; q.h += clamp(wrapAngle(Math.atan2(tx - q.x, -(tz - q.z)) - q.h), -7 * dt, 7 * dt);
      }
      q.x += Math.sin(q.h) * q.v * dt; q.z -= Math.cos(q.h) * q.v * dt; let p = q.path.project(q.x, q.z, q.path.idx(Math.round(q.s / q.path.ds)));
      if (q.path !== main && p.s > q.path.length - 3) { q.path = main; p = main.project(q.x, q.z); } else if (q.path === main && q.aim && q.aim.path !== main && q.aim.path !== lead) { const f = forks[cuts.indexOf(q.aim.path)]; if (p.s > f.s && p.s < f.s + 30) { q.path = q.aim.path; p = q.path.project(q.x, q.z); } }
      q.s = p.s; q.d = p.d; q.y += (p.y + .9 - q.y) * Math.min(1, dt * 9);
      for (const c of C) if (c !== q.own && c !== q.miss && c.wreck <= 0 && c.inv <= 0 && Math.abs(c.y - q.y) < 3.4 && Math.hypot(c.x - q.x, c.z - q.z) < 2.9) { this.boom(q.x, q.y, q.z, q.k === 'rocket' ? 5.5 : 4, q.k === 'rocket' ? .3 : .36, q.own, q.own); return false; }
      for (const v of this.race.street?.vehs ?? []) if (!v.fly && q.k === 'rocket' && Math.hypot(v.x - q.x, v.z - q.z) < 2.8) { this.boom(q.x, q.y, q.z, 5.5, .4, q.own, q.own); return false; }
      if (Math.abs(q.d) > q.path.halfWidth(p.i) + .4 && !paths.some(o => o !== q.path && Math.abs(o.project(q.x, q.z).d) < o.halfWidth(0))) { this.boom(q.x, q.y, q.z, q.k === 'rocket' ? 5 : 3, .3, q.own, q.own); return false; }
      return true;
    });
    this.mines = this.mines.filter(m => { m.t += dt; if (m.t > 45) return false; for (const c of C) if ((c !== m.own || m.t > 1.5) && c.wreck <= 0 && c.inv <= 0 && c.y - m.y < 1.4 && Math.hypot(c.x - m.x, c.z - m.z) < 2) { const g = c.shield; if (c.ghost) return false; if (c.slipOut()) this.fx.push({ e: 'slip', x: c.x, y: c.y, z: c.z, car: m.own, to: c, k: 'banana' }); else if (g > 0) this.fx.push({ e: 'blocked', x: c.x, y: c.y, z: c.z, car: m.own, to: c }); return false; } return true; });
    // máy tự dùng vũ khí
    for (const r of this.race.rivals) { const c = r.car, h = this.hold.get(c)!; if (c.ghost || !h.items.length || h.roll > 0 || (h.wait -= dt) > 0 || r.done) continue; const k = h.items[0], t = this.target(c, 200), g = t ? ahead(c, t) : 1e9, back = this.target2(c); let go = false;
      if (k === 'missile') go = g < 180 && g > 14; else if (k === 'gun' || k === 'rocket') go = !!t && g < 60 && t.path === c.path && Math.abs(t.p.d - c.p.d) < 3 && Math.abs(c.p.curv) < .008; else if (k === 'banana') go = back < 45; else if (k === 'bomb' || k === 'magnet') go = g < 150 && g > 18; else if (k === 'ufo') go = true; else if (k === 'nitro') go = Math.abs(c.p.curv) < .006 && !c.boost; else go = this.threat(c) < 90 || h.wait < -5; if (h.wait < -14) go = true; if (go) this.fire(c); }
  }
  /** Xe đuổi sát nhất cách bao xa. */
  private target2(c: Car) { let g = 1e9; for (const o of this.cars) if (o !== c) { const a = -ahead(c, o); if (a > 3) g = Math.min(g, a); } return g; }
}
