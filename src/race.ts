// Đối thủ và luật đua: máy lái dùng đúng vật lý của người chơi, va chạm xe với xe, xếp hạng, về đích. Toán thuần.
import { main, forks, ramps, rings, cuts, clamp } from './track.ts';
import { Car, pilot, wantDrift, type Input } from './car.ts';
import type { Street } from './street.ts';

/** Chơi mạng: hỏi xem xe nào do máy này tính. Xem net.ts. */
export interface Link { id(c: Car): number; follow(c: Car, id: number, dt: number): boolean; done(id: number): number; ram(a: number, b: number): void }

export const NAMES = ['Minh Tốc', 'Hải Drift', 'Lan Nitro', 'Tú Bay', 'Khoa Gió'];
export const LEVELS = ['Dễ', 'Vừa', 'Khó'] as const;
export interface Rival { car: Car; name: string; lane: number; skill: number; wish: number; think: number; tap: number; brave: number; done: number; /** nhánh định rẽ */ fork: number; seen: number }
export interface Row { name: string; me: boolean; time: number; prog: number }

export class Race {
  rivals: Rival[] = []; /** thời gian đua */ t = 0; done = 0; laps: number; level: number; me: Car; street: Street | null; net: Link | null; private rammed = new Map<Car, number>();
  private seed = 5; private rnd = (a = 0, b = 1) => { this.seed = this.seed * 16807 % 2147483647; return a + (b - a) * this.seed / 2147483647; };
  constructor(me: Car, n: number, level: number, laps: number, street: Street | null = null, net: Link | null = null, mate = '') {
    this.me = me; this.net = net; this.street = street; this.laps = laps; this.level = level; const base = [.885, .945, .995][level];
    for (let i = 0; i < n; i++) { const car = new Car(); this.rivals.push({ car, name: net ? i ? NAMES[i - 1] : mate : NAMES[i], lane: 0, skill: base - i * .012, wish: 0, think: 0, tap: 0, brave: this.rnd(.2, .9), done: 0, fork: -1, seen: -1 }); }
    this.reset();
  }
  reset() {   // người chơi xuất phát cuối hàng
    this.rammed.clear(); if (this.net) {   // chơi mạng: xe máy phía trước, hai người cùng một hàng cuối
      this.t = this.done = 0; const b = this.rivals.length - 1, role = this.net.id(this.me), put = (c: Car, id: number) => c.reset(8 + b * 7, id ? 2.8 : -2.8); put(this.me, role); this.rivals.forEach((r, i) => { r.car.ghost = false; if (i) r.car.reset(8 + (i - 1) * 7, i % 2 ? -2.8 : 2.8); else put(r.car, 1 - role); r.done = 0; r.fork = r.seen = -1; r.wish = r.car.p.d; }); return;
    }
    this.t = this.done = 0; const n = this.rivals.length; this.rivals.forEach((r, i) => { r.car.reset(8 + i * 7, i % 2 ? 2.8 : -2.8); r.done = 0; r.fork = r.seen = -1; r.wish = r.car.p.d; }); this.me.reset(8 + n * 7, n % 2 ? 2.8 : -2.8);
  }
  private drive(r: Rival, dt: number): Input {
    const c = r.car, v = c.v, L = main.length; r.think -= dt;
    if (c.path.kind === 'sky') { const g = rings.find(q => q.path === c.path && q.s > c.p.s + 4); r.seen = r.fork = -1; return { steer: clamp(((g && r.brave > .3 ? g.d : 0) - c.p.d) * .14 - (c.course - Math.atan2(c.p.tx, -c.p.tz)) * 1.2, -1, 1), brake: !!g && r.brave > .5 && g.alt < -2 && g.s - c.p.s < 70, nitro: false }; }
    if (r.think <= 0) {                                        // đổi làn: lên dốc, tránh xe
      r.think = this.rnd(.25, .5); const hw = main.at(c.p.s).hw - 2; let to = Math.sin(c.prog / 170 + r.brave * 9) * 3.4;
      const rp = ramps.find(q => q.path === c.path && q.s0 - c.p.s > 5 && q.s0 - c.p.s < 110); if (rp) to = rp.sky ? rp.d + (rp.d > 0 ? -1 : 1) * (rp.w / 2 + 2.4) : r.brave > .5 || rp.mound ? rp.d : rp.d > 0 ? rp.d - rp.w / 2 - 2.2 : rp.d + rp.w / 2 + 2.2;
      const block = (s: number, d: number, w: number, far: number) => { const g = ((s - c.p.s + L * 1.5) % L) - L / 2; if (g > 0 && g < far && Math.abs(d - to) < w) to = d > 0 ? d - w : d + w; };
      if (c.path === main) for (const o of this.street?.vehs ?? []) if (!o.fly) block(o.s, o.d, 3.6, 75); for (const o of [this.me, ...this.rivals.map(q => q.car)]) if (o !== c && o.path === c.path && o.v < v + 2) block(o.p.s, o.p.d, 2.7, 26);
      r.wish = clamp(to, -hw, hw);
    }
    // ngã ba: mỗi lần tới tự chọn nhánh
    let into = false; if (c.path === main) { const k = forks.findIndex(f => c.p.s > f.s - 150 && c.p.s < f.s + 70); if (k !== r.seen) { r.seen = k; r.fork = k >= 0 && this.rnd() < (forks[k].wide ? .5 : .3) ? k : -1; } if (r.fork >= 0) { const f = forks[r.fork]; const go = cuts[r.fork].kind === 'sky' ? ramps.find(q => q.sky) : null; if (go) r.wish = go.d; else r.wish = f.side * (c.p.s < f.s - 5 ? main.at(c.p.s).hw - 2.6 : 30); into = true; } } else { r.wish = clamp(r.wish, -3, 3); r.seen = r.fork = -1; }
    const sharp = Math.max(...[.1, .3, .55, .9].map(t => Math.abs(c.path.at(c.p.s + v * t).curv)));
    r.tap -= dt; let nitro = false; if (!c.boost && c.nitro > .55 && sharp < .005 && r.tap <= 0) { nitro = true; r.tap = this.rnd(.5, .9); } else if (c.boost === 1 && r.tap <= 0 && r.tap > -.1) nitro = true;
    return { steer: pilot(c, r.wish, into ? .42 : .2), brake: (!into || Math.abs(r.wish) < 20) && wantDrift(c, .6 + .15 * r.brave), nitro };
  }
  step(dt: number) {
    this.t += dt; const P = this.me, L = main.length * this.laps;
    for (const r of this.rivals) {
      if (this.net) { const id = this.net.id(r.car); if (this.net.follow(r.car, id, dt)) { r.done = this.net.done(id) || r.done; continue; } }
      const c = r.car, gap = c.prog - P.prog; c.pace = r.done ? .8 : clamp(r.skill - gap / 4200, r.skill - .075, r.skill + .06);   // bám đuổi vừa phải
      c.step(dt, this.drive(r, dt)); if (!r.done && c.prog >= L) r.done = this.t;
    }
    if (!this.done && P.prog >= L) this.done = this.t; this.collide();
  }
  private collide() {
    const all = [this.me, ...this.rivals.map(r => r.car)];
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
      const a = all[i], b = all[j], dx = b.x - a.x, dz = b.z - a.z; if (dx * dx + dz * dz > 22 || Math.abs(a.y - b.y) > 1.3 || a.ghost && b.ghost || a.wreck > 0 || b.wreck > 0 || a.inv > 0 || b.inv > 0) continue;
      const q = a.p, al = dx * q.tx + dz * q.tz, la = -dx * q.tz + dz * q.tx, ox = 2 - Math.abs(la), oz = 4.3 - Math.abs(al); if (ox <= 0 || oz <= 0) continue; const sg = Math.sign(la || 1);
      const [f, r] = al > 0 ? [b, a] : [a, b], dv = r.v - f.v, ram = r.boost > 1 && dv > 4;
      if (ram && this.net) { if (r.ghost || (this.rammed.get(f) ?? 0) > this.t) continue; if (r === this.me || f === this.me || r === this.rivals[0].car || f === this.rivals[0].car) { this.rammed.set(f, this.t + 2); r.events.push('takedown'); r.nitro = Math.min(1, r.nitro + .2); if (f.ghost) this.net.ram(this.net.id(r), this.net.id(f)); else { f.crash(sg); f.v = Math.max(f.v, r.v * .9); } continue; } }
      if (ram && (r === this.me || f === this.me)) { r.events.push('takedown'); r.nitro = Math.min(1, r.nitro + .2); f.crash(sg); f.v = Math.max(f.v, r.v * .9); continue; }   // nitro mạnh húc trúng: hạ gục
      // tách hai xe ra rồi trao đổi động lượng (hai xe nặng như nhau, độ nảy 0,25)
      const push = Math.min(ox, .5) / (a.ghost || b.ghost ? 1 : 2); a.x += q.tz * push * sg; a.z -= q.tx * push * sg; b.x -= q.tz * push * sg; b.z += q.tx * push * sg;
      const lat = (c: Car) => c.v * Math.sin(c.course - Math.atan2(c.p.tx, -c.p.tz)), E = .625;
      if (ox > .7 && dv > 0) { const J = dv * E, off = clamp((r === a ? la : -la) / 2, -1, 1); r.push(-J, 0, -off * dv * .07); f.push(J, 0, off * dv * .12); if (r.hit <= 0 && dv > 5) { r.hit = .5; r.hurt(dv * .009); f.hurt(dv * .006); r.events.push('bump'); f.events.push('bump'); } }
      else { const vn = (lat(a) - lat(b)) * sg; if (vn > 0) { const J = vn * E * sg, lever = clamp(al / 3, -1, 1); a.push(0, -J, lever * J * -.09); b.push(0, J, lever * J * -.09); if (a.hit <= 0 && vn > 2) { a.hit = .45; a.events.push('bump'); b.events.push('bump'); a.hurt(vn * .006); b.hurt(vn * .006); a.v *= .99; b.v *= .99; } } }
    }
  }
  /** Bảng xếp hạng: ai xong trước đứng trước, còn lại theo quãng đường. */
  table(): Row[] {
    const L = main.length * this.laps, rows: Row[] = [{ name: 'Bạn', me: true, time: this.done, prog: this.me.prog }, ...this.rivals.map(r => ({ name: r.name, me: false, time: r.done, prog: r.car.prog }))];
    return rows.sort((a, b) => a.time && b.time ? a.time - b.time : a.time ? -1 : b.time ? 1 : b.prog - a.prog).map(r => ({ ...r, prog: Math.min(r.prog, L) }));
  }
  get rank() { return this.table().findIndex(r => r.me) + 1; }
}
