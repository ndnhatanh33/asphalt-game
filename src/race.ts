// Đối thủ và luật đua: máy lái dùng đúng vật lý của người chơi, va chạm xe với xe, xếp hạng, về đích. Toán thuần.
import { main, ramps, clamp, wrapAngle } from './track.ts';
import { Car, steerFor, type Input } from './car.ts';
import type { Street } from './street.ts';

export const NAMES = ['Minh Tốc', 'Hải Drift', 'Lan Nitro', 'Tú Bay', 'Khoa Gió'];
export const LEVELS = ['Dễ', 'Vừa', 'Khó'] as const;
export interface Rival { car: Car; name: string; lane: number; skill: number; wish: number; think: number; tap: number; brave: number; done: number }
export interface Row { name: string; me: boolean; time: number; prog: number }

export class Race {
  rivals: Rival[] = []; /** thời gian đua */ t = 0; done = 0; laps: number; me: Car; street: Street | null;
  private seed = 5; private rnd = (a = 0, b = 1) => { this.seed = this.seed * 16807 % 2147483647; return a + (b - a) * this.seed / 2147483647; };
  constructor(me: Car, n: number, level: number, laps: number, street: Street | null = null) {
    this.me = me; this.street = street; this.laps = laps; const base = [.885, .945, .995][level];
    for (let i = 0; i < n; i++) { const car = new Car(); this.rivals.push({ car, name: NAMES[i], lane: 0, skill: base - i * .012, wish: 0, think: 0, tap: 0, brave: this.rnd(.2, .9), done: 0 }); }
    this.reset();
  }
  reset() {   // người chơi xuất phát cuối hàng
    this.t = this.done = 0; const n = this.rivals.length; this.rivals.forEach((r, i) => { r.car.reset(8 + i * 7, i % 2 ? 2.8 : -2.8); r.done = 0; r.wish = r.car.p.d; }); this.me.reset(8 + n * 7, n % 2 ? 2.8 : -2.8);
  }
  private drive(r: Rival, dt: number): Input {
    const c = r.car, v = c.v, L = main.length; r.think -= dt;
    if (r.think <= 0) {                                        // đổi làn: lên dốc, tránh xe
      r.think = this.rnd(.25, .5); const hw = main.at(c.p.s).hw - 2; let to = Math.sin(c.prog / 170 + r.brave * 9) * 3.4;
      const rp = ramps.find(q => q.path === c.path && q.s0 - c.p.s > 5 && q.s0 - c.p.s < 110); if (rp) to = r.brave > .5 ? rp.d : rp.d > 0 ? rp.d - rp.w / 2 - 2.2 : rp.d + rp.w / 2 + 2.2;
      const block = (s: number, d: number, w: number, far: number) => { const g = ((s - c.p.s + L * 1.5) % L) - L / 2; if (g > 0 && g < far && Math.abs(d - to) < w) to = d > 0 ? d - w : d + w; };
      for (const o of this.street?.vehs ?? []) if (!o.fly) block(o.s, o.d, 3.6, 75); for (const o of [this.me, ...this.rivals.map(q => q.car)]) if (o !== c && o.path === c.path && o.v < v + 2) block(o.p.s, o.p.d, 2.7, 26);
      r.wish = clamp(to, -hw, hw);
    }
    const a = c.path.at(c.p.s + v * .55), b = c.path.at(c.p.s + v * .25), ta = Math.atan2(b.tx, -b.tz), e = r.wish - c.p.d, need = b.curv * v + wrapAngle(ta + clamp(e * .055, -.2, .2) - c.course) * 2.4, cap = 58 / Math.max(18, v), sharp = Math.max(Math.abs(b.curv), Math.abs(a.curv));
    r.tap -= dt; let nitro = false; if (!c.boost && c.nitro > .55 && sharp < .005 && r.tap <= 0) { nitro = true; r.tap = this.rnd(.5, .9); } else if (c.boost === 1 && r.tap <= 0 && r.tap > -.1) nitro = true;
    return { steer: steerFor(c, need), brake: v > 34 && Math.abs(b.curv) * v > cap * .92, nitro };
  }
  step(dt: number) {
    this.t += dt; const P = this.me, L = main.length * this.laps;
    for (const r of this.rivals) {
      const c = r.car, gap = c.prog - P.prog; c.pace = r.done ? .8 : clamp(r.skill - gap / 4200, r.skill - .075, r.skill + .06);   // bám đuổi vừa phải
      c.step(dt, this.drive(r, dt)); if (!r.done && c.prog >= L) r.done = this.t;
    }
    if (!this.done && P.prog >= L) this.done = this.t; this.collide();
  }
  private collide() {
    const all = [this.me, ...this.rivals.map(r => r.car)];
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
      const a = all[i], b = all[j], dx = b.x - a.x, dz = b.z - a.z; if (dx * dx + dz * dz > 22 || Math.abs(a.y - b.y) > 1.3 || a.wreck > 0 || b.wreck > 0 || a.inv > 0 || b.inv > 0) continue;
      const q = a.p, al = dx * q.tx + dz * q.tz, la = -dx * q.tz + dz * q.tx, ox = 2 - Math.abs(la), oz = 4.3 - Math.abs(al); if (ox <= 0 || oz <= 0) continue; const sg = Math.sign(la || 1);
      const [f, r] = al > 0 ? [b, a] : [a, b], dv = r.v - f.v, ram = r.boost > 1 && dv > 4;
      if (ram && (r === this.me || f === this.me)) { r.events.push('takedown'); r.nitro = Math.min(1, r.nitro + .2); f.crash(sg); f.v = Math.max(f.v, r.v * .9); continue; }   // nitro mạnh húc trúng: hạ gục
      const push = Math.min(ox, .5) / 2; a.x += q.tz * push * sg; a.z -= q.tx * push * sg; b.x -= q.tz * push * sg; b.z += q.tx * push * sg;
      if (ox > .7 && dv > 0) { const m = (r.v + f.v) / 2; r.v = m - .5; f.v = m + 1.5; if (r.hit <= 0 && dv > 6) { r.hit = .5; r.hurt(dv * .008); r.events.push('bump'); f.events.push('bump'); f.jolt = sg * .1; } }
      else { a.course -= sg * .012; b.course += sg * .012; if (a.hit <= 0) { a.hit = .45; a.jolt = -sg * .1; b.jolt = sg * .1; a.events.push('bump'); a.v *= .985; b.v *= .985; } }
    }
  }
  /** Bảng xếp hạng: ai xong trước đứng trước, còn lại theo quãng đường. */
  table(): Row[] {
    const L = main.length * this.laps, rows: Row[] = [{ name: 'Bạn', me: true, time: this.done, prog: this.me.prog }, ...this.rivals.map(r => ({ name: r.name, me: false, time: r.done, prog: r.car.prog }))];
    return rows.sort((a, b) => a.time && b.time ? a.time - b.time : a.time ? -1 : b.time ? 1 : b.prog - a.prog).map(r => ({ ...r, prog: Math.min(r.prog, L) }));
  }
  get rank() { return this.table().findIndex(r => r.me) + 1; }
}
