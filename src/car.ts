// Vật lý xe kiểu arcade: hướng chạy (course) và góc trượt (slip) tách riêng nên drift luôn điều khiển được.
import { main, others, ramps, rampHeight, bottles, clamp, wrapAngle, type Path, type Proj } from './track.ts';

export interface Input { steer: number; brake: boolean; nitro: boolean }
export type Boost = 0 | 1 | 2 | 3 | 4;   // 0 không, 1 vàng, 2 cam, 3 hoàn hảo, 4 sốc
export type Ev = 'jump' | 'roll' | 'land' | 'spin' | 'wall' | 'perfect' | 'shock' | 'bottle' | 'lap' | 'cut' | 'nitro' | 'smash' | 'takedown' | 'crash' | 'near';
export const VMAX = 68, G = 21.5;
const BOOST_V = [0, 17, 23, 30, 46], BOOST_USE = [0, .15, .21, .24, .42];
export const PERFECT: [number, number] = [.45, .8];

export class Car {
  x = 0; y = 0; z = 0; v = 0; vy = 0; course = 0; slip = 0; steer = 0;
  ground = true; air = 0; airT = 1; roll = 0; rolls = 0; pitch = 0; spin = 0; spinDir = 1;
  drift = 0; nitro = .5; boost: Boost = 0; boostT = 0; onDirt = false;
  path: Path = main; p: Proj; time = 0; lapT = 0; best = 0; lap = 1; hit = 0;
  taken = bottles.map(() => 0); events: Ev[] = [];
  private mid = false; private pB = false; private pN = false; private tapB = -9; private tapN = -9; private vs = 0;

  constructor() { this.p = main.project(0, 235); this.reset(); }
  reset() {
    const a = main.at(main.project(0, 235).s, 2.4); this.path = main; this.p = main.project(a.x, a.z); Object.assign(this, { x: a.x, y: a.y, z: a.z, v: 0, vy: 0, course: Math.atan2(a.tx, -a.tz), slip: 0, steer: 0, ground: true, air: 0, roll: 0, rolls: 0, spin: 0, drift: 0, nitro: .5, boost: 0, lapT: 0, lap: 1, time: 0, mid: false, hit: 0 });
    this.taken.fill(0);
  }
  get heading() { return this.course + this.slip + (this.spin > 0 ? this.spinDir * Math.PI * 2 * ease(1 - this.spin) : 0); }

  step(dt: number, inp: Input) {
    this.time += dt; this.lapT += dt; this.hit = Math.max(0, this.hit - dt);
    const tap = inp.brake && !this.pB, tapN = inp.nitro && !this.pN; this.pB = inp.brake; this.pN = inp.nitro;
    this.steer += clamp(inp.steer - this.steer, -dt * 9, dt * 9);
    // xoay 360: chạm đúp phanh
    if (tap) { if (this.time - this.tapB < .32 && this.spin <= 0 && this.v > 20) { this.spin = 1; this.spinDir = (inp.steer || Math.sign(this.p.curv) || 1) > 0 ? 1 : -1; this.events.push('spin'); this.tapB = -9; } else this.tapB = this.time; }
    if (this.spin > 0) this.spin = Math.max(0, this.spin - dt / .85);
    this.updateNitro(dt, tapN);

    const c = this.p.curv, tang = Math.atan2(this.p.tx, -this.p.tz);
    // drift
    const ahead = this.path.at(this.p.s + this.v * .45).curv, bend = Math.abs(ahead) > Math.abs(c) ? ahead : c;
    const turnDir = Math.abs(inp.steer) > .15 ? Math.sign(inp.steer) : Math.abs(bend) > .004 ? Math.sign(bend) : 0;
    if (this.ground && inp.brake && this.v > 26 && this.spin <= 0) { if (!this.drift && turnDir) this.drift = turnDir; } else this.drift = 0;
    const sl = this.drift ? this.drift * (.44 + .2 * this.steer * this.drift) : (this.steer * .08 + clamp(c * this.v, -1.5, 1.5) * .035) * (this.ground ? 1 : .5);
    this.slip += (sl - this.slip) * Math.min(1, dt * (this.drift ? 5 : 4));
    // tốc độ
    let vmax = VMAX + BOOST_V[this.boost] - (this.onDirt && this.ground ? 3 : 0); if (this.drift) vmax -= 5; if (this.spin > 0 && this.ground) vmax -= 6;
    if (inp.brake && !this.drift && this.ground && this.spin <= 0 && this.time - this.tapB > .12) this.v = Math.max(12, this.v - 34 * dt);
    else if (this.v < vmax) this.v = Math.min(vmax, this.v + (vmax - this.v + 6) * dt * (this.boost ? 1.5 : .62)); else this.v = Math.max(vmax, this.v - (this.ground ? 11 : 3) * dt);
    // Lái theo đường: xe tự bám hướng đường, tay lái chỉ chọn lệch trái/phải bao nhiêu, buông ra là chạy thẳng theo đường.
    // Vào cua xe bị văng ra ngoài theo tốc độ nên vẫn phải bẻ lái hoặc drift.
    const cv = c * this.v, rel = clamp(wrapAngle(this.course - tang), -.95, .95), low = 1 + .5 * clamp(1 - this.v / 45, 0, 1); let goal: number, rate: number;
    if (!this.ground) { goal = this.steer * .17; rate = 2.5; }
    else if (this.drift) { goal = this.drift * .07 + this.steer * .36; rate = 5; }
    else { goal = this.steer * .29 * low - clamp(cv, -2, 2) * .075 * clamp(this.v / VMAX, 0, 1.5); rate = 6.5; }
    this.course = tang + cv * dt + rel + (goal - rel) * (1 - Math.exp(-rate * dt));
    // di chuyển
    const s0 = this.surface(this.p), px = this.x, pz = this.z;
    this.x += Math.sin(this.course) * this.v * dt; this.z -= Math.cos(this.course) * this.v * dt;
    let q = this.follow(); let s1 = this.surface(q);
    if (s1.h - Math.max(this.y, s0.h) > .45) {   // húc vào thành dốc
      this.x = px + q.tx * this.v * dt; this.z = pz + q.tz * this.v * dt; this.course = tang + Math.sign(wrapAngle(this.course - tang)) * -.05; this.v *= .985; q = this.follow(); s1 = this.surface(q);
      if (s1.h - Math.max(this.y, s0.h) > .45) { const r = ramps.find(r => r.path === this.path && Math.abs(q.s - r.s0 - r.len / 2) < r.len); if (r) { const sd = Math.sign(q.d - r.d) || 1, m = r.d + sd * (r.w / 2 + .05) - q.d; this.x += -q.tz * m; this.z += q.tx * m; q = this.follow(); s1 = this.surface(q); } }
    }
    this.p = q; this.onDirt = this.path !== main && !insideMain(this.x, this.z);
    // lên xuống
    if (this.ground) {
      if (s0.h - s1.h > .3) this.launch(s0.ramp?.spin ?? 0);
      else { this.vs += ((s1.h - s0.h) / dt - this.vs) * Math.min(1, dt * 30); this.y = s1.h; this.pitch += (Math.atan2(this.vs, Math.max(20, this.v)) - this.pitch) * Math.min(1, dt * 14); }
    }
    if (!this.ground) {
      this.air += dt; this.vy -= G * dt; this.y += this.vy * dt;
      this.pitch += (clamp(Math.atan2(this.vy, this.v), -.22, .3) - this.pitch) * Math.min(1, dt * 5);
      this.roll = this.rolls * Math.PI * 2 * ease(clamp(this.air / this.airT, 0, 1));
      if (this.y <= s1.h) { this.y = s1.h; this.ground = true; this.vs = 0; this.vy = 0; this.roll = 0; this.rolls = 0; this.events.push('land'); }
    }
    // nạp nitro
    if (!this.boost) this.nitro += dt * (.025 + (this.drift ? .2 : 0) + (this.ground ? 0 : .16) + (this.spin > 0 ? .14 : 0));
    this.taken.forEach((t, i) => {
      if (t > 0) { this.taken[i] = t - dt; return; }
      const b = bottles[i]; if ((b.x - this.x) ** 2 + (b.z - this.z) ** 2 < 6.5 && Math.abs(b.y - this.y) < 3) { this.taken[i] = 8; this.nitro += .34; this.events.push('bottle'); }
    });
    this.nitro = clamp(this.nitro, 0, 1);
  }
  private updateNitro(dt: number, tap: boolean) {
    this.boostT += dt;
    if (tap) {
      if (this.boost && this.time - this.tapN < .3 && this.nitro > .93) { this.boost = 4; this.nitro = 1; this.events.push('shock'); }
      else if (!this.boost && this.nitro > .08) { this.boost = 1; this.boostT = 0; this.events.push('nitro'); }
      else if (this.boost === 1 && this.boostT > .3) { const ok = this.boostT >= PERFECT[0] && this.boostT <= PERFECT[1]; this.boost = ok ? 3 : 2; if (ok) this.events.push('perfect'); }
      this.tapN = this.time;
    }
    if (this.boost) { this.nitro -= BOOST_USE[this.boost] * dt; if (this.nitro <= 0) { this.nitro = 0; this.boost = 0; } }
  }
  private surface(q: Proj) { const r = rampHeight(this.path, q.s, q.d); return { h: q.y + r.h, ramp: r.ramp }; }
  private launch(spin: number) {
    this.ground = false; this.air = 0; this.vy = clamp(this.vs * 1.06, 8, 21);
    let t = 0, y = this.y, vy = this.vy, s = this.p.s; do { t += .02; vy -= G * .02; y += vy * .02; s += this.v * .02; } while (y > this.path.at(s).y && t < 4);
    this.airT = t; this.rolls = spin * (t > 2 ? 2 : 1); this.events.push(spin ? 'roll' : 'jump');
  }
  /** Bám theo đường hiện tại, đổi đường ở chỗ rẽ, chặn ở lan can. */
  private follow(): Proj {
    let q = this.path.project(this.x, this.z, this.p.i);
    if (this.path !== main) { const m = main.project(this.x, this.z); if (q.s > this.path.length - 3 || (q.s > 60 && Math.abs(m.d) < main.halfWidth(m.i) - 1.5)) { this.path = main; q = m; } }
    const lim = this.path.halfWidth(q.i) - 1.1;
    if (Math.abs(q.d) > lim) {
      for (const o of others(this.path)) { const r = o.project(this.x, this.z); if (Math.abs(r.d) <= o.halfWidth(r.i) - 1.1 && (o.closed || (r.s > 1 && r.s < o.length - 40))) { this.path = o; if (o !== main) this.events.push('cut'); return r; } }
      // cửa rẽ hình phễu: vẫn trong lòng một trong hai đường thì cho qua
      const sd = Math.sign(q.d), tang = Math.atan2(q.tx, -q.tz), rel = wrapAngle(this.course - tang), imp = Math.max(0, Math.sin(rel) * sd) * this.v;
      this.x += -q.tz * (sd * lim - q.d); this.z += q.tx * (sd * lim - q.d); q = this.path.project(this.x, this.z, q.i);
      if (imp > .5) { this.course = tang - sd * Math.min(.05, imp * .004); if (imp <= 3 || this.hit > 0) this.v *= .9992; else { this.v *= 1 - clamp(imp * .009, .02, .2); this.hit = .5; this.events.push('wall'); } }
      else this.course = tang + (rel * sd > 0 ? 0 : rel);
    }
    if (this.path === main) {
      const half = main.length / 2, st = START; const rel = ((q.s - st) % main.length + main.length) % main.length; if (rel > half - 200 && rel < half + 200) this.mid = true;
      if (this.mid && rel < 60) { this.mid = false; this.lap++; if (!this.best || this.lapT < this.best) this.best = this.lapT; this.last = this.lapT; this.lapT = 0; this.events.push('lap'); }
    }
    return q;
  }
  last = 0;
}
export const START = main.project(0, 215).s;
const insideMain = (x: number, z: number) => { const m = main.project(x, z); return Math.abs(m.d) < main.halfWidth(m.i); };
const ease = (t: number) => t * t * (3 - 2 * t);
