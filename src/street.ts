// Đồ vật húc văng được và xe cộ trên đường. Toán thuần, không phụ thuộc Three.js.
import { ZI } from './maps.ts';
import { main, cuts, paths, lead, join, zoneOn, START, ramps, pads, rampHeight, tunnels, clamp, smooth, type Path } from './track.ts';
import type { Car } from './car.ts';

export type Kind = 'cone' | 'barrel' | 'crate' | 'barrier' | 'umb' | 'stall' | 'moto';
export type VKind = 'sedan' | 'van' | 'bus';
interface Body { x: number; y: number; z: number; h: number; vx: number; vy: number; vz: number; fly: number; a: number; wa: number; ux: number; uz: number; floor: number }
export interface Thing extends Body { k: Kind; home: [number, number, number, number]; r: number }
export interface Veh extends Body { k: VKind; s: number; d: number; lane: number; v: number; col: number; near: boolean; L: number; W: number }
const RAD: Record<Kind, number> = { cone: .25, barrel: .35, crate: .5, barrier: 1, umb: .5, stall: .8, moto: .4 }, /** [mất bao nhiêu phần tốc độ, gây hư hại bao nhiêu] */ HEAVY: Record<Kind, [number, number]> = { cone: [.012, 0], barrel: [.07, .05], crate: [.1, .07], barrier: [.34, .24], umb: [.05, .02], stall: [.22, .16], moto: [.18, .14] };
const DIM: Record<VKind, [number, number]> = { sedan: [2.2, .9], van: [2.75, 1], bus: [5.4, 1.25] }, G = 20;
const body = { vx: 0, vy: 0, vz: 0, fly: 0, a: 0, wa: 0, ux: 1, uz: 0, floor: 0 };

export class Street {
  things: Thing[] = []; vehs: Veh[] = []; /** va chạm vừa xảy ra, để vẽ mảnh vỡ */ hits: { x: number; y: number; z: number; k: Kind | VKind }[] = [];
  /** chơi mạng: xe cộ chạy theo giờ đua nên hai máy thấy giống nhau */ fixed = false; private T = 0; private homes: number[] = [];
  private seed = 7; private hint = -1; private rnd = (a = 0, b = 1) => { this.seed = this.seed * 16807 % 2147483647; return a + (b - a) * this.seed / 2147483647; };
  constructor(n = 5) {
    const R = this.rnd, put = (path: Path, k: Kind, s: number, d: number, dh = 0, up = 0) => {
      const q = path.at(s, d); if (Math.abs(d) > q.hw - .5 || ramps.some(r => r.path === path && s > r.s0 - 26 && s < r.s0 + r.len + 14 && Math.abs(d - r.d) < r.w / 2 + 1.6) || pads.some(r => r.path === path && s > r.s0 - 30 && s < r.s0 + r.len + 25 && Math.abs(d - r.d) < r.w / 2 + 1.4)) return;
      if (path === main && cuts.some(c => { const p = c.project(q.x, q.z); return p.s > 1 && p.s < c.length - 1 && Math.abs(p.d) < c.halfWidth(p.i); })) return;      // chừa cửa rẽ
      const h = Math.atan2(q.tx, -q.tz) + dh; this.things.push({ ...body, k, x: q.x, y: q.y + up, z: q.z, h, floor: q.y, home: [q.x, q.y + up, q.z, h], r: RAD[k] });
    };
    // thưa và có chủ đích: mỗi cụm chỉ chiếm một bên đường, luôn còn lối tránh
    for (const path of paths) for (let s = 90; s < path.length - 60; s += path === main || path === lead ? R(120, 210) : R(60, 95)) {
      const z = zoneOn(path, s), i = ZI[z], q = path.at(s), hw = q.hw, sd = R() < .5 ? -1 : 1, d = path === main || path === lead ? sd * R(2.6, hw - 2.6) : R(-2.2, 2.2), t = R(), box: Kind = i.green ? 'crate' : 'barrel';
      if (path === main && (Math.abs(q.curv) > .012 || Math.abs(((s - START + path.length * 1.5) % path.length) - path.length / 2) < 90)) continue;   // chừa cua gắt và vạch xuất phát
      if (i.city && t < .35) { for (let k = 0; k < 4; k++) put(path, 'moto', s + k * 1.1, sd * (hw - 1.7), sd * 1.3); }
      else if ((i.city || z === 'chợ nổi') && t < .6) for (let k = 0; k < 2; k++) put(path, k ? 'crate' : 'stall', s + k * 2.6, sd * (hw - 1.5), Math.PI / 2);
      else if (z === 'biển' && t < .6) for (let k = 0; k < 3; k++) put(path, 'umb', s + k * 4, -(hw - 1.4));
      else if (t < .72) { for (let k = 0; k < 4; k++) put(path, 'cone', s + k * 3.4, d - k * .3 * sd); if (path === main) put(path, 'barrier', s + 15, d - sd * .8); }
      else { for (const o of [-1.05, 0, 1.05]) put(path, box, s, d + o); put(path, box, s, d, .3, .92); }
    }
    this.fill(n); this.reset();
  }
  private fill(n: number) { const K: VKind[] = ['sedan', 'sedan', 'van', 'sedan', 'bus', 'sedan', 'van']; this.vehs = []; for (let i = 0; i < n; i++) { const k = K[i % 7]; this.vehs.push({ ...body, x: 0, y: 0, z: 0, h: 0, k, s: 0, d: 0, lane: 0, v: 0, col: i % 6, near: false, L: DIM[k][0], W: DIM[k][1] }); } }
  /** Chơi mạng: mỗi xe có chỗ và tốc độ cố định theo giờ đua, không phụ thuộc người chơi hay số ngẫu nhiên. */
  setFixed(on: boolean) { if (on === this.fixed) return; this.fixed = on; const n = Math.round(main.length / 260); this.fill(on ? n : 5); this.homes = this.vehs.map((_, i) => (START + 200 + (main.length - 300) * i / n) % main.length); this.reset(); }
  private hold(v: Veh, i: number) { v.lane = i % 5 % 2 ? -4 : 4; v.v = v.lane < 0 ? 31 : 25; const s = (this.homes[i] + v.v * this.T) % main.length; Object.assign(v, body, { s, d: v.lane, near: false }); this.place(v); }
  /** Giờ đua (chỉ dùng khi fixed). */
  sync(t: number) { this.T = t; }
  reset() { this.hint = -1; for (const t of this.things) this.rest(t); this.T = 0; this.vehs.forEach((v, i) => this.fixed ? this.hold(v, i) : this.spawn(v, START, 220 + i * 95)); }
  private rest(t: Thing) { [t.x, t.y, t.z, t.h] = t.home; t.fly = t.a = 0; }
  private spawn(v: Veh, s0: number, ahead: number) {
    const L = main.length, left = this.rnd() < .45; v.lane = left ? -4 : 4; v.v = left ? 31 : 25; let s = (s0 + ahead) % L;
    for (let k = 0; k < 12 && this.vehs.some(o => o !== v && !o.fly && o.v && Math.sign(o.lane) === Math.sign(v.lane) && Math.abs((o.s - s + L * 1.5) % L - L / 2) < 24); k++) s = (s + 26) % L;
    Object.assign(v, body, { s, d: v.lane, near: false }); this.place(v);
  }
  private place(v: Veh) { const q = main.at(v.s, v.d); v.x = q.x; v.z = q.z; v.floor = q.y; v.y = q.y + rampHeight(main, (v.s + main.length) % main.length, v.d).h; v.h = Math.atan2(q.tx, -q.tz); }
  private toss(b: Body, car: Car, lat: number, up: number, spin: number, k: number) {
    const s = Math.sin(car.course), c = -Math.cos(car.course), v = car.v * k, side = clamp(lat, -1.4, 1.4) * 7; b.fly = .001; b.vx = s * v - c * side; b.vz = c * v + s * side; b.vy = up; b.wa = spin; const a = this.rnd(-.7, .7); b.ux = -c * Math.cos(a) + s * Math.sin(a); b.uz = s * Math.cos(a) + c * Math.sin(a);
  }
  private fly(b: Body, dt: number, r: number) {
    b.fly += dt; b.vy -= G * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; b.a -= b.wa * dt; const f = b.floor + r;
    if (b.y < f && b.vy < 0) { b.y = f; b.vy *= -.42; b.vx *= .62; b.vz *= .62; b.wa *= .6; if (Math.abs(b.vy) < 1) { b.vy = 0; b.wa *= .5; } }
  }
  /** Đạn nổ trúng xe trên đường. */
  blow(x: number, z: number, r: number, h: number) { let n = 0; for (const v of this.vehs) if (!v.fly && (v.x - x) ** 2 + (v.z - z) ** 2 < r * r) { this.toss(v, { course: h, v: 40 } as Car, this.rnd(-1, 1), 9, this.rnd(3, 6), .8); this.hits.push({ x: v.x, y: v.y + .8, z: v.z, k: v.k }); n++; } return n; }
  /** car là xe người chơi (quyết định xe cộ xuất hiện ở đâu), rivals cũng va chạm được. */
  step(dt: number, car: Car, rivals: Car[] = []) {
    const all = [car, ...rivals];
    for (const t of this.things) {
      if (t.fly) { if (t.fly < 3) this.fly(t, dt, .2); else { t.fly += dt; if (t.fly > 9 && (t.x - car.x) ** 2 + (t.z - car.z) ** 2 > 3e4) this.rest(t); } continue; }
      for (const c of all) {
        const dx = t.x - c.x, dz = t.z - c.z; if (dx * dx + dz * dz > 14) continue; const fx = Math.sin(c.heading), fz = -Math.cos(c.heading), al = dx * fx + dz * fz, la = -dx * fz + dz * fx;
        if (Math.abs(al) < 2.3 + t.r * .5 && Math.abs(la) < .95 + t.r && t.y - c.y < 1.3 && c.y - t.y < 1.2) {
          const [slow, hurt] = HEAVY[t.k], k = c.boost > 1 ? .5 : 1; this.toss(t, c, la, this.rnd(3, 8.5), this.rnd(5, 13), this.rnd(.7, 1.12)); if (c.inv <= 0) { c.v *= 1 - slow * k; if (hurt) { c.hurt(hurt * k); c.jolt = clamp(-la, -1, 1) * slow; c.yv -= Math.sign(la || 1) * slow * 6; } }
          c.events.push('smash'); if (c === car) this.hits.push({ x: t.x, y: t.y + .5, z: t.z, k: t.k }); break;
        }
      }
    }
    const p = car.path === main ? car.p : car.path === lead ? { s: join, i: Math.round(join / main.ds) } : main.project(car.x, car.z, this.hint, 50); this.hint = p.i; const L = main.length;
    for (let vi = 0; vi < this.vehs.length; vi++) {
      const v = this.vehs[vi]; if (v.fly && this.fixed) { if (v.fly < 3.2) this.fly(v, dt, v.fly > .6 ? .75 : 0); else { v.fly += dt; const g = Math.abs((this.homes[vi] + v.v * this.T - p.s + L * 1.5) % L - L / 2); if (g > 220 && (v.x - car.x) ** 2 + (v.z - car.z) ** 2 > 2e4) this.hold(v, vi); } continue; }
      if (v.fly) { this.fly(v, dt, v.fly > .6 ? .75 : 0); if (v.fly > 3.2) this.spawn(v, p.s, this.rnd(360, 520)); continue; }
      const rel = ((v.s - p.s + L * 1.5) % L) - L / 2; if (!this.fixed && (rel < -70 || rel > 700)) { this.spawn(v, p.s, this.rnd(330, 640)); continue; }
      v.s = this.fixed ? (this.homes[vi] + v.v * this.T) % L : (v.s + v.v * dt) % L; let to = v.lane; const r = ramps.find(r => r.path === main && v.s > r.s0 - 60 && v.s < r.s0 + r.len + v.L + 2 && Math.abs(to - r.d) < r.w / 2 + v.W + .3); if (r) { const g = r.w / 2 + v.W + .5, a = r.d - g, b = r.d + g, m = main.at(v.s).hw - v.W - .3; to = a < -m ? b : b > m ? a : Math.abs(a - v.lane) < Math.abs(b - v.lane) ? a : b; }
      v.d += clamp(to - v.d, -4 * dt, 4 * dt); this.place(v);
      for (const c of all) {
        const dx = v.x - c.x, dz = v.z - c.z; if (dx * dx + dz * dz > 120 || c.inv > 0 || c.wreck > 0) continue; const fx = Math.sin(c.heading), fz = -Math.cos(c.heading), al = dx * fx + dz * fz, la = -dx * fz + dz * fx, gap = Math.abs(la) - 1 - v.W, hi = v.k === 'sedan' ? 1.35 : v.k === 'van' ? 2.2 : 3; if (c.y - v.y > hi) continue;
        if (Math.abs(al) < 2.2 + v.L && gap < 0) {
          const dv = c.v - v.v, side = gap > -.55 || dv < 8, big = v.k === 'bus' ? 1.5 : v.k === 'van' ? 1.2 : 1, sg = Math.sign(la || 1);
          if (side) {                                             // quẹt sườn: cả hai dạt ra, mất tốc, trầy xe
            c.yv -= sg * 1.5; v.d = clamp(v.d + sg * (.25 - gap), -main.at(v.s).hw + v.W, main.at(v.s).hw - v.W); this.place(v); c.course -= sg * .1; c.jolt = -sg * .16; if (c.hit <= 0) { c.hit = .5; c.v *= 1 - .13 * big; c.hurt(.14 * big); c.events.push('bump'); if (c === car) this.hits.push({ x: (v.x + c.x) / 2, y: v.y + .6, z: (v.z + c.z) / 2, k: 'cone' }); }
          } else if (c.boost > 1 || !c.ground) {                  // đủ lực: hất văng
            this.toss(v, c, la * .9, v.k === 'bus' ? 5 : this.rnd(6.5, 9.5), this.rnd(2.5, 5), .9); c.v *= .94; c.nitro = Math.min(1, c.nitro + .16); c.events.push('takedown'); if (c === car) this.hits.push({ x: v.x, y: v.y + .8, z: v.z, k: v.k });
          } else {                                                // tông đuôi: mất hơn nửa tốc độ; tông mạnh hoặc xe đã hỏng nặng thì nát
            const f = clamp(dv / 40, .3, 1.3) * big; this.toss(v, c, la * .9, 3 + f * 2, this.rnd(1, 3), .55); c.v *= clamp(1 - .5 * f, .3, .85); c.boost = 0; c.yv -= sg * (1.5 + Math.abs(la) * 2.2) * Math.min(1.4, f); c.jolt = -sg * .3; c.events.push('crash'); c.hurt(.5 * f); if (c === car) this.hits.push({ x: v.x, y: v.y + .8, z: v.z, k: v.k });
          }
          break;
        } else if (c === car && !v.near && Math.abs(al) < 1.5 && gap < 1.5 && c.v - v.v > 18) { v.near = true; c.nitro = Math.min(1, c.nitro + .06); c.events.push('near'); }
      }
    }
  }
}
/** 0 ngoài trời, 1 trong hầm. */
export const dim = (s: number) => { s = ((s % main.length) + main.length) % main.length; return Math.max(0, ...tunnels.map(t => smooth(t.a - 4, t.a + 16, s) * (1 - smooth(t.b - 16, t.b + 4, s)))); };
