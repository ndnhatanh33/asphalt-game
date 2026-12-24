// Chế độ vũ khí: hộp vật phẩm, súng máy, tên lửa dẫn đường, hỏa tiễn, mìn, khiên. Toán thuần, chạy test được.
import { main, cuts, forks, paths, ramps, inTunnel, clamp, wrapAngle, type Path } from './track.ts';
import type { Car } from './car.ts';
import type { Race } from './race.ts';

export type Item = 'gun' | 'missile' | 'rocket' | 'mine' | 'shield';
export const ITEM: Record<Item, string> = { gun: 'Súng máy', missile: 'Tên lửa', rocket: 'Hỏa tiễn', mine: 'Mìn', shield: 'Khiên' };
export interface Box { x: number; y: number; z: number; off: number }
export interface Shot { k: 'missile' | 'rocket'; x: number; y: number; z: number; h: number; v: number; t: number; own: Car; aim: Car | null; /** xe vừa né được, bỏ qua */ miss: Car | null; path: Path; s: number; d: number }
export interface Mine { x: number; y: number; z: number; t: number; own: Car }
export type Fx = { e: 'pick' | 'launch' | 'rocket' | 'gun' | 'mine' | 'shield' | 'boom' | 'hit' | 'kill' | 'miss' | 'warn'; x: number; y: number; z: number; car: Car | null; to?: Car | null; tx?: number; ty?: number; tz?: number };
const GAP = 330, BOX_BACK = 4, V_MISSILE = 118, V_ROCKET = 135, GUN_T = 1.5, GUN_N = 15;

interface Hold { items: Item[]; wait: number; gun: number; tick: number }
/** Khoảng cách dọc đường từ a tới b (dương: b ở phía trước), tính theo vòng khép kín. */
const ahead = (a: Car, b: Car) => { const L = main.length, w = (c: Car) => { if (c.path === main) return c.p.s; const f = forks[cuts.indexOf(c.path)]; return f.s + ((f.e - f.s + L) % L) * c.p.s / c.path.length; }; return ((w(b) - w(a) + L * 1.5) % L) - L / 2; };

export class Arms {
  boxes: Box[] = []; shots: Shot[] = []; mines: Mine[] = []; fx: Fx[] = []; private hold = new Map<Car, Hold>(); private race: Race;
  private seed = 77; private rnd = (a = 0, b = 1) => { this.seed = this.seed * 16807 % 2147483647; return a + (b - a) * this.seed / 2147483647; };
  constructor(race: Race) {
    this.race = race; for (const c of this.cars) this.hold.set(c, { items: [], wait: 2, gun: 0, tick: 0 });
    const row = (p: Path, s: number) => { if (ramps.some(r => r.path === p && s > r.s0 - 25 && s < r.s0 + r.len + 45)) s += 80; const q = p.at(s), w = q.hw - 2.2, n = q.hw > 8 ? 4 : 3; for (let i = 0; i < n; i++) { const e = p.at(s, -w + 2 * w * i / (n - 1)); this.boxes.push({ x: e.x, y: e.y + 1, z: e.z, off: 0 }); } };
    for (let s = 230; s < main.length - 60; s += GAP) row(main, inTunnel(s) ? s + 30 : s); for (const c of cuts) row(c, c.length * .55);
  }
  get cars() { return [this.race.me, ...this.race.rivals.map(r => r.car)]; }
  items(c: Car) { return this.hold.get(c)?.items ?? []; }
  /** Đang bắn súng máy. */
  firing(c: Car) { return (this.hold.get(c)?.gun ?? 0) > 0; }
  give(c: Car, k?: Item) {
    const h = this.hold.get(c)!; if (h.items.length > 1) return; if (!k) {   // xe sau dễ được tên lửa, xe dẫn đầu dễ được đồ thủ
      const n = this.cars.length, r = this.cars.filter(o => o.prog > c.prog).length / Math.max(1, n - 1), W: [Item, number][] = [['gun', 1.1], ['missile', .15 + 1.5 * r], ['rocket', .4 + r], ['mine', 1.1 - .8 * r], ['shield', 1 - .5 * r]]; let q = this.rnd(0, W.reduce((a, w) => a + w[1], 0)); k = W.find(w => (q -= w[1]) <= 0)?.[0] ?? 'gun';
    }
    h.items.push(k); h.wait = this.rnd(.9, 2.6) * [2, 1.3, .8][this.race.level]; this.fx.push({ e: 'pick', x: c.x, y: c.y, z: c.z, car: c });
  }
  /** Xe gần nhất phía trước trong tầm. */
  target(c: Car, far: number): Car | null { let b: Car | null = null, g = far; for (const o of this.cars) { if (o === c || o.wreck > 0) continue; const a = ahead(c, o); if (a > 2 && a < g) { g = a; b = o; } } return b; }
  /** Tên lửa nào đang nhắm vào xe này, còn cách bao xa. */
  threat(c: Car) { let g = 1e9; for (const s of this.shots) if (s.aim === c) g = Math.min(g, Math.hypot(s.x - c.x, s.z - c.z)); return g; }
  fire(c: Car): Item | null {
    const h = this.hold.get(c)!; if (!h.items.length || c.wreck > 0 || h.gun > 0) return null; const k = h.items.shift()!, fx = Math.sin(c.course), fz = -Math.cos(c.course); h.wait = this.rnd(.8, 2);
    if (k === 'gun') { h.gun = GUN_T; h.tick = 0; } if (k === 'shield') { c.shield = 7; this.fx.push({ e: 'shield', x: c.x, y: c.y, z: c.z, car: c }); }
    if (k === 'mine') { this.mines.push({ x: c.x - fx * BOX_BACK, y: c.p.y, z: c.z - fz * BOX_BACK, t: 0, own: c }); if (this.mines.length > 24) this.mines.shift(); this.fx.push({ e: 'mine', x: c.x, y: c.y, z: c.z, car: c }); }
    if (k === 'missile') { const aim = this.target(c, 260); this.shot('missile', c, 0, aim); this.fx.push({ e: 'launch', x: c.x, y: c.y, z: c.z, car: c }); if (aim) this.fx.push({ e: 'warn', x: c.x, y: c.y, z: c.z, car: c, to: aim }); }
    if (k === 'rocket') { for (const a of [-.045, 0, .045]) this.shot('rocket', c, a, null); this.fx.push({ e: 'rocket', x: c.x, y: c.y, z: c.z, car: c }); }
    return k;
  }
  private shot(k: Shot['k'], c: Car, a: number, aim: Car | null) { const h = c.course + a; this.shots.push({ k, own: c, aim, miss: null, h, v: Math.max(k === 'missile' ? V_MISSILE : V_ROCKET, c.v + 40), t: 0, path: c.path, s: c.p.s, d: c.p.d, x: c.x + Math.sin(h) * 3, y: c.y + .8, z: c.z - Math.cos(h) * 3 }); }
  private boom(x: number, y: number, z: number, r: number, k: number, own: Car, not: Car | null) {
    this.fx.push({ e: 'boom', x, y, z, car: own }); this.race.street?.blow(x, z, r, own.course);
    for (const c of this.cars) { if (c === not || Math.abs(c.y - y) > 4 || Math.hypot(c.x - x, c.z - z) > r) continue; const w = c.wreck; if (c.blast(k)) this.fx.push({ e: c.wreck > 0 && !w ? 'kill' : 'hit', x: c.x, y: c.y, z: c.z, car: own, to: c }); }
  }
  step(dt: number) {
    const C = this.cars; for (const b of this.boxes) { if (b.off > 0) { b.off -= dt; continue; } for (const c of C) if (c.wreck <= 0 && Math.abs(c.y - b.y) < 3 && (c.x - b.x) ** 2 + (c.z - b.z) ** 2 < 5.3) { b.off = 5; this.give(c); break; } }
    // súng máy: bắn thẳng, có trợ ngắm nhẹ
    for (const c of C) { const h = this.hold.get(c)!; if (h.gun <= 0) continue; h.gun -= dt; h.tick -= dt; if (h.tick > 0 || c.wreck > 0) continue; h.tick += GUN_T / GUN_N; let hit: Car | null = null, g = 85; const fx = Math.sin(c.course), fz = -Math.cos(c.course); for (const o of C) { if (o === c || o.wreck > 0 || o.inv > 0 || Math.abs(o.y - c.y) > 4) continue; const dx = o.x - c.x, dz = o.z - c.z, al = dx * fx + dz * fz, la = Math.abs(-dx * fz + dz * fx); if (al > 2 && al < g && la < 1.5 + al * .035) { g = al; hit = o; } }
      const r = (a: number) => (Math.random() - .5) * a; this.fx.push({ e: 'gun', x: c.x + fx * 2.2, y: c.y + .7, z: c.z + fz * 2.2, car: c, to: hit, tx: hit ? hit.x + r(1.4) : c.x + fx * 85 + r(5), ty: hit ? hit.y + .6 + r(.5) : c.y + .8 + r(3), tz: hit ? hit.z + r(1.4) : c.z + fz * 85 + r(5) });
      if (hit) { if (hit.shield > 0) { hit.shield = Math.max(0, hit.shield - .35); } else { const w = hit.wreck; hit.v *= .978; hit.hurt(.036); if (hit.wreck > 0 && !w) this.fx.push({ e: 'kill', x: hit.x, y: hit.y, z: hit.z, car: c, to: hit }); } } }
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
      if (q.path !== main && p.s > q.path.length - 3) { q.path = main; p = main.project(q.x, q.z); } else if (q.path === main && q.aim && q.aim.path !== main) { const f = forks[cuts.indexOf(q.aim.path)]; if (p.s > f.s && p.s < f.s + 30) { q.path = q.aim.path; p = q.path.project(q.x, q.z); } }
      q.s = p.s; q.d = p.d; q.y += (p.y + .9 - q.y) * Math.min(1, dt * 9);
      for (const c of C) if (c !== q.own && c !== q.miss && c.wreck <= 0 && c.inv <= 0 && Math.abs(c.y - q.y) < 3.4 && Math.hypot(c.x - q.x, c.z - q.z) < 2.9) { this.boom(q.x, q.y, q.z, q.k === 'rocket' ? 5.5 : 4, q.k === 'rocket' ? .45 : .5, q.own, q.own); return false; }
      for (const v of this.race.street?.vehs ?? []) if (!v.fly && q.k === 'rocket' && Math.hypot(v.x - q.x, v.z - q.z) < 2.8) { this.boom(q.x, q.y, q.z, 5.5, .4, q.own, q.own); return false; }
      if (Math.abs(q.d) > q.path.halfWidth(p.i) + .4 && !paths.some(o => o !== q.path && Math.abs(o.project(q.x, q.z).d) < o.halfWidth(0))) { this.boom(q.x, q.y, q.z, q.k === 'rocket' ? 5 : 3, .3, q.own, q.own); return false; }
      return true;
    });
    this.mines = this.mines.filter(m => { m.t += dt; if (m.t > 45) return false; for (const c of C) if ((c !== m.own || m.t > 1.5) && c.wreck <= 0 && c.inv <= 0 && c.y - m.y < 1.4 && Math.hypot(c.x - m.x, c.z - m.z) < 2.3) { this.boom(m.x, m.y + .4, m.z, 4, .42, m.own, null); return false; } return true; });
    // máy tự dùng vũ khí
    for (const r of this.race.rivals) { const c = r.car, h = this.hold.get(c)!; if (!h.items.length || (h.wait -= dt) > 0 || r.done) continue; const k = h.items[0], t = this.target(c, 200), g = t ? ahead(c, t) : 1e9, back = this.target2(c); let go = false;
      if (k === 'missile') go = g < 180 && g > 14; else if (k === 'gun' || k === 'rocket') go = !!t && g < 60 && t.path === c.path && Math.abs(t.p.d - c.p.d) < 3 && Math.abs(c.p.curv) < .008; else if (k === 'mine') go = back < 45; else go = this.threat(c) < 90 || h.wait < -5; if (h.wait < -14) go = true; if (go) this.fire(c); }
  }
  /** Xe đuổi sát nhất cách bao xa. */
  private target2(c: Car) { let g = 1e9; for (const o of this.cars) if (o !== c) { const a = -ahead(c, o); if (a > 3) g = Math.min(g, a); } return g; }
}
