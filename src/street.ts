// Đồ vật húc văng được và xe cộ trên đường. Toán thuần, không phụ thuộc Three.js.
import { main, cuts, paths, ramps, rampHeight, zoneAt, tunnels, clamp, smooth, type Path } from './track.ts';
import type { Car } from './car.ts';

export type Kind = 'cone' | 'barrel' | 'crate' | 'barrier' | 'umb' | 'stall' | 'moto';
export type VKind = 'sedan' | 'van' | 'bus';
interface Body { x: number; y: number; z: number; h: number; vx: number; vy: number; vz: number; fly: number; a: number; wa: number; ux: number; uz: number; floor: number }
export interface Thing extends Body { k: Kind; home: [number, number, number, number]; r: number }
export interface Veh extends Body { k: VKind; s: number; d: number; lane: number; v: number; col: number; near: boolean; L: number; W: number }
const RAD: Record<Kind, number> = { cone: .25, barrel: .35, crate: .5, barrier: 1, umb: .5, stall: .8, moto: .4 }, HEAVY: Record<Kind, number> = { cone: 0, barrel: .008, crate: .008, barrier: .01, umb: .004, stall: .016, moto: .02 };
const DIM: Record<VKind, [number, number]> = { sedan: [2.2, .9], van: [2.75, 1], bus: [5.4, 1.25] }, G = 20;
const body = { vx: 0, vy: 0, vz: 0, fly: 0, a: 0, wa: 0, ux: 1, uz: 0, floor: 0 };

export class Street {
  things: Thing[] = []; vehs: Veh[] = []; /** va chạm vừa xảy ra, để vẽ mảnh vỡ */ hits: { x: number; y: number; z: number; k: Kind | VKind }[] = [];
  private seed = 7; private hint = -1; private rnd = (a = 0, b = 1) => { this.seed = this.seed * 16807 % 2147483647; return a + (b - a) * this.seed / 2147483647; };
  constructor(n = 11) {
    const R = this.rnd, put = (path: Path, k: Kind, s: number, d: number, dh = 0, up = 0) => {
      const q = path.at(s, d); if (Math.abs(d) > q.hw - .5 || ramps.some(r => r.path === path && s > r.s0 - 26 && s < r.s0 + r.len + 14 && Math.abs(d - r.d) < r.w / 2 + 1.6)) return;
      if (path === main && cuts.some(c => { const p = c.project(q.x, q.z); return p.s > 1 && p.s < c.length - 1 && Math.abs(p.d) < c.halfWidth(p.i); })) return;      // chừa cửa rẽ
      const h = Math.atan2(q.tx, -q.tz) + dh; this.things.push({ ...body, k, x: q.x, y: q.y + up, z: q.z, h, floor: q.y, home: [q.x, q.y + up, q.z, h], r: RAD[k] });
    };
    for (const path of paths) for (let s = path === main ? 60 : 50; s < path.length - 40; s += path === main ? R(48, 84) : R(26, 44)) {
      const z = path === main ? zoneAt(s) : path === cuts[1] ? 'biển' : 'núi đá', hw = path.at(s).hw, sd = R() < .5 ? -1 : 1, d = path === main ? sd * R(1.5, hw - 2.4) : R(-2.4, 2.4), t = R();
      if (z === 'phố' || z === 'đèn lồng') { if (t < .4) { for (let i = 0; i < 4; i++) put(path, 'moto', s + i * 1.1, sd * (hw - 1.7), sd * 1.3); } else if (t < .75) for (let i = 0; i < 3; i++) put(path, i === 1 ? 'crate' : 'stall', s + i * 2.6, sd * (hw - 1.5), Math.PI / 2); }
      if (z === 'biển') { if (t < .6) { for (let i = 0; i < 3; i++) put(path, 'umb', s + i * 4, path === main ? -(hw - 1.4) : d + (i - 1) * 1.6); continue; } }
      if (t < .3 || z === 'hầm') for (let i = 0; i < 6; i++) put(path, 'cone', s + i * 3.2, d + i * .28 * -sd);
      else if (t < .55) { for (const o of [-1.05, 0, 1.05]) put(path, z === 'rừng' || z === 'núi đá' ? 'crate' : 'barrel', s, d + o); for (const o of [-.5, .5]) put(path, z === 'rừng' || z === 'núi đá' ? 'crate' : 'barrel', s, d + o, .3, .92); }
      else if (t < .8) { put(path, 'barrier', s, d); put(path, 'cone', s - 2, d - 1.5); put(path, 'cone', s - 2, d + 1.5); }
      else for (let i = 0; i < 3; i++) put(path, 'barrel', s + i * 4, d);
    }
    const K: VKind[] = ['sedan', 'sedan', 'van', 'sedan', 'bus', 'sedan', 'van']; for (let i = 0; i < n; i++) { const k = K[i % 7]; this.vehs.push({ ...body, x: 0, y: 0, z: 0, h: 0, k, s: 0, d: 0, lane: 0, v: 0, col: i % 6, near: false, L: DIM[k][0], W: DIM[k][1] }); }
    this.reset();
  }
  reset() { this.hint = -1; for (const t of this.things) this.rest(t); this.vehs.forEach((v, i) => this.spawn(v, main.project(0, 235).s, 110 + i * 36)); }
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
  step(dt: number, car: Car) {
    const fx = Math.sin(car.heading), fz = -Math.cos(car.heading), power = car.boost > 0 || car.spin > 0 || !!car.drift || !car.ground;
    for (const t of this.things) {
      const dx = t.x - car.x, dz = t.z - car.z, q = dx * dx + dz * dz;
      if (t.fly) { if (t.fly < 3) this.fly(t, dt, .2); else { t.fly += dt; if (t.fly > 9 && q > 3e4) this.rest(t); } continue; }
      if (q > 14) continue; const al = dx * fx + dz * fz, la = -dx * fz + dz * fx;
      if (Math.abs(al) < 2.3 + t.r * .5 && Math.abs(la) < .95 + t.r && t.y - car.y < 1.3 && car.y - t.y < 1.2) { this.toss(t, car, la, this.rnd(3, 8.5), this.rnd(5, 13), this.rnd(.7, 1.12)); if (!car.boost) car.v *= 1 - HEAVY[t.k]; car.nitro = Math.min(1, car.nitro + .02); car.events.push('smash'); this.hits.push({ x: t.x, y: t.y + .5, z: t.z, k: t.k }); }
    }
    const p = car.path === main ? car.p : main.project(car.x, car.z, this.hint, 50); this.hint = p.i; const L = main.length;
    for (const v of this.vehs) {
      if (v.fly) { this.fly(v, dt, v.fly > .6 ? .75 : 0); if (v.fly > 3.2) this.spawn(v, p.s, this.rnd(300, 420)); continue; }
      const rel = ((v.s - p.s + L * 1.5) % L) - L / 2; if (rel < -70 || rel > 460) { this.spawn(v, p.s, this.rnd(290, 440)); continue; }
      v.s = (v.s + v.v * dt) % L; let to = v.lane; const r = ramps.find(r => r.path === main && v.s > r.s0 - 60 && v.s < r.s0 + r.len + 4 && Math.abs(to - r.d) < r.w / 2 + v.W + .3); if (r) { const g = r.w / 2 + v.W + .5, a = r.d - g, b = r.d + g, m = main.at(v.s).hw - v.W - .3; to = a < -m ? b : b > m ? a : Math.abs(a - v.lane) < Math.abs(b - v.lane) ? a : b; }
      v.d += clamp(to - v.d, -4 * dt, 4 * dt); this.place(v); if (Math.abs(rel) > 14) continue;
      const dx = v.x - car.x, dz = v.z - car.z, al = dx * fx + dz * fz, la = -dx * fz + dz * fx, gap = Math.abs(la) - 1 - v.W, hi = v.k === 'sedan' ? 1.35 : v.k === 'van' ? 2.2 : 3; if (car.y - v.y > hi) continue;
      if (Math.abs(al) < 2.2 + v.L && gap < 0) {
        const rear = gap < -.6, up = v.k === 'bus' ? 5 : this.rnd(6.5, 9.5); this.toss(v, car, la * .9, up, this.rnd(2.5, 5) * (v.k === 'bus' ? .5 : 1), rear ? .85 : .6);
        if (power) { car.nitro = Math.min(1, car.nitro + .16); car.events.push('takedown'); } else { car.v *= rear ? .62 : .9; car.events.push('crash'); }
        this.hits.push({ x: v.x, y: v.y + .8, z: v.z, k: v.k });
      } else if (!v.near && Math.abs(al) < 1.5 && gap < 1.5 && car.v - v.v > 18) { v.near = true; car.nitro = Math.min(1, car.nitro + .06); car.events.push('near'); }
    }
  }
}
/** 0 ngoài trời, 1 trong hầm. */
export const dim = (s: number) => { s = ((s % main.length) + main.length) % main.length; return Math.max(...tunnels.map(t => smooth(t.a - 4, t.a + 16, s) * (1 - smooth(t.b - 16, t.b + 4, s)))); };
