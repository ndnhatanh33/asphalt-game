// Vật lý xe kiểu arcade: hướng chạy (course) và góc trượt (slip) tách riêng nên drift luôn điều khiển được.
import { main, others, ramps, pads, rampHeight, bottles, clamp, wrapAngle, START, type Path, type Proj, cuts, forks, along, live, flooded } from './track.ts';

export interface Input { steer: number; brake: boolean; nitro: boolean }
export type Boost = 0 | 1 | 2 | 3 | 4;   // 0 không, 1 vàng, 2 cam, 3 hoàn hảo, 4 sốc
export type Ev = 'jump' | 'roll' | 'land' | 'spin' | 'wall' | 'perfect' | 'shock' | 'bottle' | 'lap' | 'cut' | 'nitro' | 'smash' | 'takedown' | 'crash' | 'near' | 'bump' | 'wreck' | 'respawn' | 'blast' | 'block' | 'pad' | 'trap' | 'slip' | 'ufo' | 'hop' | 'touch' | 'flick' | 'exit' | 'glide' | 'drop' | 'boat' | 'ashore' | 'ring' | 'fell' | 'burn';
export const VMAX = 68, G = 21.5;
const BOOST_V = [0, 17, 23, 30, 46], BOOST_USE = [0, .15, .21, .24, .42];
/** Lực bám ngang (m/s²) khi drift: tốc độ qua cua hợp lý là căn(DGRIP * bán kính). */
export const DGRIP = 98;
export const PERFECT: [number, number] = [.45, .8];
/** Nâng cấp trong garage, cộng thẳng vào thông số gốc. */
export interface Stats { top: number; acc: number; grip: number; tank: number }
export const STOCK: Stats = { top: 0, acc: 1, grip: 1, tank: 1 };

export class Car {
  x = 0; y = 0; z = 0; v = 0; vy = 0; course = 0; slip = 0; steer = 0;
  ground = true; air = 0; airT = 1; roll = 0; rolls = 0; pitch = 0; spin = 0; spinDir = 1;
  drift = 0; nitro = .5; boost: Boost = 0; boostT = 0; onDirt = false;
  path: Path = main; p: Proj; time = 0; lapT = 0; best = 0; last = 0; lap = 1; hit = 0;
  /** hư hại 0..1, đầy là nát xe */ dmg = 0; /** giây còn lại của cú nát xe */ wreck = 0; /** thời gian miễn va chạm sau khi hồi */ inv = 0; /** góc xoay văng khi nát xe */ tumble = 0; /** giật thân xe sau va chạm */ jolt = 0;
  /** xe bị xoay vì va đập: góc và tốc độ góc */ yaw = 0; yv = 0; /** 0..1: lốp đang trượt vì quá tải */ over = 0; /** khiên, giây */ shield = 0;
  /** nghiêng theo mặt dốc xoắn */ bank = 0; /** thảm tăng tốc, giây còn lại */ pad = 0; /** bị nhốt trong bong bóng, giây */ bub = 0; /** trượt vỏ chuối, giây */ skid = 0; /** bị UFO hút, giây */ ufo = 0; /** nam châm kéo: cộng thêm tốc độ tối đa */ pull = 0; /** nhấc xe lên khi nằm trong bong bóng (chỉ để vẽ) */ hover = 0; private wig = 0;
  /** thân xe trên hệ thống treo: chúi/ngóc, nghiêng, nhún */ bp = 0; br = 0; bh = 0; private bpv = 0; private brv = 0; private bhv = 0;
  /** quãng đường đã đua tính từ vạch xuất phát */ prog = 0; pace = 1; /** xe do máy khác tính (chơi mạng): va chạm và vũ khí ở máy này không làm hỏng nó */ ghost = false; stats: Stats = { ...STOCK };
  /** giây drift trong cua đã tích, thoát cua thì đổi thành cú vọt */ charge = 0; /** giây vọt còn lại */ kick = 0; private anti = 0;
  /** 0 xe, 1 ca nô, 2 tàu lượn */ form: 0 | 1 | 2 = 0; /** tàu lượn: cao hơn hay thấp hơn đường bay */ alt = 0; /** sức nổ đang tích trong cú drift này, 0..1 */ pow = 0; /** vừa nhả drift với sức nổ này (chaos.ts lấy rồi xóa) */ rel = 0; /** năng lượng biến đường, 0..1 */ en = 0; /** đang cháy, giây */ burn = 0; /** vừa dính sóng, giây miễn nhiễm */ shk = 0;
  taken = bottles.map(() => 0); events: Ev[] = [];
  private pB = false; private pN = false; private tapB = -9; private tapN = -9; private vs = 0; private ms = 0;

  constructor() { this.p = main.project(main.x[0], main.z[0]); this.reset(); }
  /** Đặt xe ở vạch xuất phát. back: lùi sau vạch bao nhiêu mét, d: làn. */
  reset(back = 20, d = 2.4) {
    const a = main.at(START - back, d); this.path = main; this.p = main.project(a.x, a.z); this.ms = this.p.s;
    Object.assign(this, { x: a.x, y: a.y, z: a.z, v: 0, vy: 0, course: Math.atan2(a.tx, -a.tz), slip: 0, steer: 0, ground: true, air: 0, roll: 0, rolls: 0, spin: 0, drift: 0, nitro: .5, boost: 0, lapT: 0, lap: 1, time: 0, hit: 0, dmg: 0, wreck: 0, inv: 0, tumble: 0, jolt: 0, yaw: 0, yv: 0, over: 0, shield: 0, charge: 0, kick: 0, anti: 0, form: 0, alt: 0, pow: 0, rel: 0, en: 0, burn: 0, shk: 0, bank: 0, pad: 0, bub: 0, skid: 0, ufo: 0, pull: 0, hover: 0, bp: 0, br: 0, bh: 0, bpv: 0, brv: 0, bhv: 0, prog: -back, pitch: 0, best: 0, last: 0 });
    this.taken = bottles.map(() => 0); this.events.length = 0;
  }
  get heading() { return this.course + this.slip + this.tumble + this.yaw + (this.spin > 0 ? this.spinDir * Math.PI * 2 * ease(1 - this.spin) : 0); }
  /** Nhận hư hại. Đầy thì nát xe. */
  hurt(k: number) { if (this.ghost || this.inv > 0 || this.wreck > 0) return; this.dmg += k; if (this.dmg >= 1) this.crash(); }
  crash(dir = Math.random() < .5 ? -1 : 1) { if (this.ghost || this.inv > 0 || this.wreck > 0) return; this.dmg = 1; this.wreck = 1.8; this.spinDir = dir; this.boost = 0; this.drift = 0; this.spin = 0; this.nitro *= .5; this.bub = this.skid = this.ufo = this.pull = this.pad = 0; this.events.push('wreck'); }
  /** Máy này nhận lái chiếc xe vừa do máy khác tính: dựng lại những gì gói tin không mang theo. */
  resume() {
    const L = main.length; this.ghost = false; this.ms = along(this.path, this.p.s, this.x, this.z); if (this.path.kind === 'sky') this.alt = clamp(this.y - this.p.y, -9, 5); this.lap = Math.max(1, Math.floor(this.prog / L) + 1); this.lapT = Infinity; this.vs = 0; this.yv = 0; this.over = 0; this.rolls = 0; this.roll = 0; this.airT = 1; this.air = 0; this.pB = this.pN = true;
    if (this.wreck <= 0 && this.skid <= 0) { this.yaw = this.tumble; this.tumble = 0; } this.events.length = 0;
  }
  /** Khiên hoặc lúc mới hồi thì vũ khí không ăn. */
  private guard() { if (this.ghost || this.inv > 0 || this.wreck > 0) return true; if (this.shield > 0) { this.shield = 0; this.inv = .8; this.events.push('block'); return true; } return false; }
  /** Nhốt vào bong bóng nước. Lắc trái phải để thoát sớm. */
  trap(t = 2.4) { if (this.bub > 0 || this.guard()) return false; this.bub = t; this.boost = 0; this.drift = 0; this.spin = this.skid = this.pull = this.pad = 0; this.events.push('trap'); return true; }
  /** Trượt vỏ chuối: xoay hai vòng, mất lái. */
  slipOut(dir = Math.random() < .5 ? -1 : 1) { if (this.skid > 0 || this.bub > 0 || this.guard()) return false; this.skid = 1.15; this.spinDir = dir; this.boost = 0; this.drift = 0; this.spin = this.pull = this.pad = 0; this.events.push('slip'); return true; }
  /** Đĩa bay hút: chạy chậm hẳn, không dùng được nitro. */
  beam(t = 3.6) { if (this.guard()) return false; this.ufo = t; this.boost = 0; this.pad = this.pull = 0; this.events.push('ufo'); return true; }

  /** Trúng đạn nổ: hất lên, xoay, mất phần lớn tốc độ. Trả về false nếu khiên đỡ được. */
  blast(k: number, dir = Math.random() < .5 ? -1 : 1) {
    if (this.guard()) return false;
    this.boost = 0; this.drift = 0; this.spin = 0; if (this.dmg + k >= 1) { this.crash(dir); return true; } this.dmg += k; this.v *= .38; this.yv = dir * 13; this.hit = .6; this.inv = 1.7; this.bub = this.skid = this.pull = this.pad = 0; this.events.push('blast');
    if (this.ground) { this.ground = false; this.air = 0; this.airT = .75; this.vy = 7.6; this.rolls = 0; } return true;
  }
  /** Va chạm giữa hai xe hoặc với vật nặng: đổi vận tốc theo xung lực (dọc, ngang so với mặt đường) và xoay thân xe. */
  push(dl: number, dn: number, spin: number) {
    const t = Math.atan2(this.p.tx, -this.p.tz), a = this.course - t, vl = Math.max(4, this.v * Math.cos(a) + dl), vn = this.v * Math.sin(a) + dn; this.v = Math.hypot(vl, vn); this.course = t + clamp(Math.atan2(vn, vl), -.9, .9); this.yv += spin; this.brv += dn * .12; this.bpv -= dl * .05;
  }
  /** Rơi xuống hố: đặt lại ở mép bên kia, mất tốc. */
  fall(s: number) { if (this.ghost) return; const a = main.at(s, 0); this.path = main; this.p = main.project(a.x, a.z); Object.assign(this, { x: a.x, y: a.y, z: a.z, v: 14, vy: 0, course: Math.atan2(a.tx, -a.tz), slip: 0, ground: true, roll: 0, rolls: 0, drift: 0, boost: 0, inv: 2.4, yaw: 0, yv: 0, pow: 0, charge: 0 }); this.events.push('fell'); }
  step(dt: number, inp: Input) {
    this.time += dt; this.lapT += dt; this.hit = Math.max(0, this.hit - dt); this.inv = Math.max(0, this.inv - dt); this.jolt *= Math.exp(-dt * 6); this.shield = Math.max(0, this.shield - dt); const v0 = this.v, c0 = this.course;
    this.yv += (-this.yaw * 26 - this.yv * 5.2) * dt; this.yaw += this.yv * dt; if (this.ground && Math.abs(this.yaw) > .2) this.v = Math.max(8, this.v - Math.abs(Math.sin(this.yaw)) * 22 * dt);
    if (this.wreck > 0) {
      this.wreck -= dt; this.tumble += this.spinDir * dt * clamp(this.v * .16, 0, 9); this.v *= Math.exp(-dt * 1.5); inp = { steer: 0, brake: false, nitro: false };
      if (this.wreck <= 0) { const pit = live.pit, a = this.path.at(pit && this.path === main && this.p.s > pit.a - 3 && this.p.s < pit.b ? pit.b + 8 : this.p.s, 0); Object.assign(this, { wreck: 0, tumble: 0, dmg: 0, inv: 2.2, v: 26, yaw: 0, yv: 0, x: a.x, z: a.z, course: Math.atan2(a.tx, -a.tz), slip: 0 }); this.p = this.path.project(a.x, a.z, this.p.i); if (this.ground) this.y = this.surface(this.p).h; this.events.push('respawn'); }
    } else this.dmg = Math.max(0, this.dmg - dt * .03);
    // hiệu ứng vũ khí
    this.pad = Math.max(0, this.pad - dt); this.ufo = Math.max(0, this.ufo - dt); if (this.ufo > 0) inp = { ...inp, nitro: false };
    if (this.bub > 0) { const g = Math.abs(inp.steer) > .35 ? Math.sign(inp.steer) : 0; if (g && g !== this.wig) { if (this.wig) this.bub -= .3; this.wig = g; } this.bub -= dt; this.v = Math.max(5, this.v * Math.exp(-dt * 3.2)); inp = { steer: 0, brake: false, nitro: false }; if (this.bub <= 0) { this.bub = this.wig = 0; this.inv = 1.2; } }
    if (this.skid > 0) { this.skid -= dt; this.v = Math.max(14, this.v * Math.exp(-dt * 1.05)); inp = { steer: 0, brake: false, nitro: false }; this.tumble = this.spinDir * Math.PI * 4 * ease(1 - clamp(this.skid / 1.15, 0, 1)); if (this.skid <= 0) { this.skid = this.tumble = 0; this.inv = .9; } }
    this.hover += ((this.bub > 0 ? 1.15 + Math.sin(this.time * 5) * .12 : 0) - this.hover) * Math.min(1, dt * (this.bub > 0 ? 6 : 11));
    const tap = inp.brake && !this.pB, tapN = inp.nitro && !this.pN; this.pB = inp.brake; this.pN = inp.nitro;
    this.steer += clamp(inp.steer - this.steer, -dt * 9, dt * 9);
    // xoay 360: chạm đúp phanh, chỉ ở đoạn thẳng để nhấp drift trong cua không bị xoay nhầm
    if (tap) { if (this.time - this.tapB < .32 && this.spin <= 0 && this.v > 20 && Math.max(Math.abs(this.p.curv), Math.abs(this.path.at(this.p.s + this.v * .4).curv)) < .012) { this.spin = 1; this.spinDir = (inp.steer || Math.sign(this.p.curv) || 1) > 0 ? 1 : -1; this.events.push('spin'); this.tapB = -9; } else this.tapB = this.time; }
    if (this.spin > 0) this.spin = Math.max(0, this.spin - dt / .85);
    this.updateNitro(dt, tapN); this.burn = Math.max(0, this.burn - dt); this.shk = Math.max(0, this.shk - dt); if (this.burn > 0) this.v = Math.max(16, this.v * Math.exp(-dt * .5));
    if (this.path.kind === 'sky') return this.fly(dt, inp);
    { const f = this.path.kind === 'water' ? this.p.y < .25 : this.path === main && flooded(this.p.s) && this.y - this.p.y < 1.5; if (f !== (this.form === 1)) { this.form = f ? 1 : 0; this.events.push(f ? 'boat' : 'ashore'); } } const boat = this.form === 1;

    const c = this.p.curv, tang = Math.atan2(this.p.tx, -this.p.tz);
    // drift: theo hướng đang bẻ lái; không bẻ thì theo khúc cua phía trước
    const ahead = this.path.at(this.p.s + this.v * .4).curv, bend = Math.abs(ahead) > Math.abs(c) ? ahead : c;
    // đang trả lái mà bấm drift ngay trước cua thì vẫn vào đúng phía cua, không khóa ngược
    const sg = Math.abs(inp.steer) > .12 ? Math.sign(inp.steer) : 0, turnDir = Math.abs(bend) > .012 && sg !== Math.sign(ahead) && sg !== Math.sign(c) ? Math.sign(bend) : sg || (Math.abs(bend) > .006 ? Math.sign(bend) : 0);
    if (this.ground && inp.brake && this.v > (this.drift ? 20 : 26) && this.spin <= 0) {
      if (!this.drift) { if (turnDir) { this.drift = turnDir; this.anti = 0; } }
      else {   // cua chữ S: giữ drift, bẻ hẳn sang bên kia thì xe lật đuôi sang bên đó
        this.anti = this.steer * this.drift < -.55 && c * this.drift < .02 ? this.anti + dt : 0; if (this.anti > (ahead * this.drift < -.008 ? .1 : .45)) { this.drift = -this.drift; this.anti = 0; this.events.push('flick'); }
        if (Math.abs(c) > .011 && c * this.drift > 0) { this.charge = Math.min(2, this.charge + dt); const hug = this.path.halfWidth(this.p.i) - 1.1 - Math.abs(this.p.d) < 2.6 ? 2 : 1; this.pow = Math.min(1, this.pow + dt * .55 * hug); this.en = Math.min(1, this.en + dt * .07 * hug); }   // sát tường thì tích nhanh gấp đôi
      }
    } else { if (this.drift && this.charge > .45 && this.ground && !this.wreck) { this.kick = .45 + .4 * this.charge; this.nitro += .05 * this.charge; this.events.push('exit'); } if (this.drift && this.ground && !this.wreck) this.rel = this.pow; this.drift = 0; this.charge = 0; this.pow = 0; }
    this.kick = Math.max(0, this.kick - dt);
    const sl = this.drift ? this.drift * (.42 + .2 * this.steer * this.drift) : this.steer * (boat ? .2 : .08) * (this.ground ? 1 : .5);
    this.slip += (sl - this.slip) * Math.min(1, dt * (this.drift ? 5 : 4));
    // tốc độ
    let vmax = (VMAX + this.stats.top) * this.pace * (1 - .1 * this.dmg) + BOOST_V[this.boost] - (this.onDirt && this.ground ? 5 : 0); if (this.drift) vmax -= 5; else if (this.kick > 0) vmax += 9; if (this.spin > 0 && this.ground) vmax -= 6;
    if (this.path.kind === 'water' && boat) vmax += this.path.cruise - VMAX; else if (boat) vmax *= .9; if (this.pad > 0) vmax += 15; if (this.pull > 0) vmax += this.pull; if (this.ufo > 0) vmax *= .52;
    if (this.wreck > 0 || this.bub > 0 || this.skid > 0) { /* đang văng, trượt hay bị nhốt: chỉ mất tốc */ }
    else if (inp.brake && !this.drift && this.ground && this.spin <= 0 && this.time - this.tapB > .12) this.v = Math.max(12, this.v - 34 * dt);
    else if (this.v < vmax) this.v = Math.min(vmax, this.v + (vmax - this.v + 6) * dt * (this.pad > 0 || this.pull > 0 ? 2.6 : this.boost || this.kick > 0 ? 1.5 : .56 * this.stats.acc)); else this.v = Math.max(vmax, this.v - (this.ground ? this.ufo > 0 ? 38 : 11 : 3) * dt);
    if (this.drift && !this.wreck) { const lim = Math.sqrt(DGRIP * this.stats.grip / Math.max(.004, Math.abs(bend))); if (this.v > lim) this.v = Math.max(lim, this.v - clamp((this.v / lim - 1) * 130, 6, 42) * dt); }   // thân xe quay ngang ghì tốc xuống mức cua cho phép
    if (this.ground && !this.wreck) this.v = Math.max(8, this.v - G * .5 * this.p.slope * Math.cos(this.course - tang) * dt);   // lên dốc ì hơn, xuống dốc trôi nhanh hơn
    // hướng chạy: tay lái quyết định tốc độ quay, có trợ lái một phần theo cua, giới hạn bởi độ bám.
    // Cua gắt mà chạy hết tốc thì không đủ bám: phải drift hoặc phanh.
    let w: number, over = 0; const hold = inp.brake && !this.drift ? .8 : 1, gr = this.stats.grip * hold * (this.onDirt ? .86 : 1) * (1 - Math.min(.5, Math.abs(this.yaw) * .5)) * (boat ? .88 : 1);   // lốp vừa phanh vừa bẻ lái thì bám kém đi
    if (!this.ground) w = c * this.v * .8 + this.steer * .3;
    else if (this.wreck > 0) w = c * this.v;
    else if (this.drift) { const cap = 132 * gr / this.v; w = clamp(c * this.v * .8 + this.steer * .85 + this.drift * .22, -cap, cap); }
    else { const cap = Math.max(62 * gr, this.v * .7) / Math.max(18, this.v); const want = c * this.v * .55 + this.steer * .82; w = clamp(want, -cap, cap); over = clamp((Math.abs(want) / cap - 1) * 1.6, 0, 1); }
    if (!this.drift) w += clamp(wrapAngle(tang - this.course), -.5, .5) * Math.max(0, 1 - Math.abs(inp.steer) * 3);   // buông tay thì xe tự thẳng dần
    this.over += (over - this.over) * Math.min(1, dt * 8); if (this.over > .05 && !this.wreck) this.v = Math.max(20, this.v - this.over * 13 * dt);   // quá giới hạn bám: đầu xe trượt ra ngoài và mất tốc
    this.course = tang + clamp(wrapAngle(this.course + w * dt - tang), -.95, .95);
    // di chuyển
    const s0 = this.surface(this.p), px = this.x, pz = this.z;
    this.x += Math.sin(this.course) * this.v * dt; this.z -= Math.cos(this.course) * this.v * dt;
    let q = this.edge(this.follow(dt), dt); let s1 = this.surface(q);
    if (s1.h - Math.max(this.y, s0.h) > .45) {   // húc vào thành dốc
      this.x = px + q.tx * this.v * dt; this.z = pz + q.tz * this.v * dt; this.course = tang + Math.sign(wrapAngle(this.course - tang)) * -.05; this.v *= .985; q = this.follow(dt); s1 = this.surface(q);
      if (s1.h - Math.max(this.y, s0.h) > .45) { const r = ramps.find(r => r.path === this.path && Math.abs(q.s - r.s0 - r.len / 2) < r.len); if (r) { const sd = Math.sign(q.d - r.d) || 1, m = r.d + sd * (r.w / 2 + .05) - q.d; this.x += -q.tz * m; this.z += q.tx * m; q = this.follow(dt); s1 = this.surface(q); } }
    }
    this.p = q; for (const o of pads) if (this.ground && !this.wreck && this.bub <= 0 && o.path === this.path && q.s > o.s0 && q.s < o.s0 + o.len && Math.abs(q.d - o.d) < o.w / 2 + .5) { if (this.pad < .7) this.events.push('pad'); this.pad = 1.3; }
    { const r = this.ground ? s1.ramp : null, u = r ? Math.pow(clamp((q.s - r.s0) / r.len, 0, 1), 1.6) : 0; this.bank += ((r ? Math.atan(-.6 * r.spin * r.h * u / r.w) : 0) - this.bank) * Math.min(1, dt * (r ? 14 : 5)); }
    this.onDirt = this.path !== main && !forks[cuts.indexOf(this.path)].wide && !insideMain(this.x, this.z);
    // tiến độ và vòng đua tính theo hình chiếu trên đường chính
    this.advance(q);
    // lên xuống
    if (this.ground) {
      if (s0.h - s1.h > .3 && s0.ramp?.sky && this.wreck <= 0 && this.bub <= 0) return this.takeoff(s0.ramp.sky);
      if (s0.h - s1.h > .3) this.launch(this.wreck > 0 ? 0 : s0.ramp?.spin ?? 0);
      else if (!s1.ramp && !this.wreck && this.v > 38 && this.vs > 1 && this.crest(q)) { this.ground = false; this.air = 0; this.vy = this.vs; this.rolls = 0; this.airT = 1; this.events.push('hop'); }
      else { this.vs += ((s1.h - s0.h) / dt - this.vs) * Math.min(1, dt * 30); this.y = s1.h; this.pitch += (Math.atan2(this.vs, Math.max(20, this.v)) - this.pitch) * Math.min(1, dt * 14); }
    }
    if (!this.ground) {
      this.air += dt; this.vy -= G * dt; this.y += this.vy * dt;
      this.pitch += (clamp(Math.atan2(this.vy, this.v), -.22, .3) - this.pitch) * Math.min(1, dt * 5);
      this.roll = this.rolls * Math.PI * 2 * ease(clamp(this.air / this.airT, 0, 1));
      if (this.y <= s1.h) { const im = -this.vy; this.bhv -= im * .28; if (im > 12) this.v *= 1 - clamp((im - 12) * .012, 0, .14); this.y = s1.h; this.ground = true; this.vs = clamp(q.slope * this.v * Math.cos(this.course - tang), -14, 14); this.vy = 0; this.roll = 0; this.rolls = 0; this.events.push(im - this.vs * -1 > 4.5 || this.air > .8 ? 'land' : 'touch'); }
    }
    // hệ thống treo: lò xo và giảm chấn, chịu lực dọc và lực ngang thật của xe
    { const al = clamp((this.v - v0) / dt, -60, 40), an = this.ground ? clamp(wrapAngle(this.course - c0) / dt * this.v, -90, 90) : 0; this.bpv += ((this.ground ? al * .0021 : 0) * 130 - this.bp * 130 - this.bpv * 13) * dt; this.brv += (an * .0014 * 120 - this.br * 120 - this.brv * 11) * dt; this.bhv += (-this.bh * 190 - this.bhv * 15) * dt; this.bp = clamp(this.bp + this.bpv * dt, -.12, .12); this.br = clamp(this.br + this.brv * dt, -.17, .17); this.bh = clamp(this.bh + this.bhv * dt, -.16, .12); }
    // nạp nitro
    if (!this.boost && !this.wreck) this.nitro += dt * (.02 + (this.drift ? .2 : 0) + (this.ground ? 0 : .16) + (this.spin > 0 ? .14 : 0));
    for (let i = 0; i < bottles.length; i++) {
      if (this.taken[i] > 0) { this.taken[i] -= dt; continue; }
      const b = bottles[i]; if ((b.x - this.x) ** 2 + (b.z - this.z) ** 2 < 6.5 && Math.abs(b.y - this.y) < 3) { this.taken[i] = 8; this.nitro += .34; this.events.push('bottle'); }
    }
    this.nitro = clamp(this.nitro, 0, 1);
  }
  private advance(q: Proj) {
    const L = main.length, ms = along(this.path, q.s, this.x, this.z), ds = ((ms - this.ms + L * 1.5) % L) - L / 2; this.ms = ms; this.prog += ds;
    if (this.prog >= this.lap * L) { this.lap++; this.last = this.lapT; if (!this.best || this.lapT < this.best) this.best = this.lapT; this.lapT = 0; this.events.push('lap'); }
  }
  /** Rời bệ phóng: bung cánh. */
  private takeoff(sky: Path) { this.path = sky; this.p = sky.project(this.x, this.z, 0); this.form = 2; this.ground = false; this.drift = 0; this.spin = 0; this.rolls = this.roll = 0; this.alt = clamp(this.y - this.p.y, -3, 3); this.v = Math.max(this.v, sky.cruise); this.pow = this.charge = 0; this.events.push('glide'); }
  /** Tàu lượn: bẻ lái để nghiêng cánh, giữ drift để bổ nhào (nhanh hơn, thấp hơn), qua vòng sáng thì vọt. Hết đường trời thì rơi xuống đường chính. */
  private fly(dt: number, inp: Input) {
    const P = this.path, tang = Math.atan2(this.p.tx, -this.p.tz), dead = this.wreck > 0 || this.skid > 0 || this.bub > 0, left = P.length - this.p.s; this.ground = false; this.drift = 0; this.onDirt = false; this.form = 2;
    let top = (P.cruise + this.stats.top) * this.pace + BOOST_V[this.boost] * .8 + (inp.brake ? 9 : 0) + (this.pad > 0 ? 12 : 0) + this.pull; if (this.ufo > 0) top *= .6; if (!dead) this.v += clamp(top - this.v, -14 * dt, (Math.max(0, top - this.v) * 1.3 + 4) * dt);
    this.course = tang + clamp(wrapAngle(this.course - tang + (this.steer * 1.05 - wrapAngle(this.course - tang) * (Math.abs(inp.steer) > .1 ? .9 : 2.6)) * dt), -.6, .6); this.slip += (this.steer * .06 - this.slip) * Math.min(1, dt * 4);
    this.x += Math.sin(this.course) * this.v * dt; this.z -= Math.cos(this.course) * this.v * dt; let q = P.project(this.x, this.z, this.p.i); const lim = P.halfWidth(q.i) - 1.5;
    if (Math.abs(q.d) > lim) { const m = Math.sign(q.d) * lim - q.d; this.x += -q.tz * m; this.z += q.tx * m; q = { ...q, d: q.d + m }; this.course = Math.atan2(q.tx, -q.tz) - Math.sign(q.d) * .04; }
    this.alt += ((inp.brake && !dead ? -8 : 2) - this.alt) * Math.min(1, dt * 1.5); const k = clamp(left / 120, 0, 1), y = q.y + this.alt * k; this.pitch += (clamp(Math.atan2(q.slope * this.v + (y - q.y - (this.y - this.p.y)) / dt, Math.max(20, this.v)), -.5, .5) - this.pitch) * Math.min(1, dt * 5); this.y = y; this.bank += (-this.steer * .6 - this.bank) * Math.min(1, dt * 6); this.br += (0 - this.br) * dt * 5; this.bp += (0 - this.bp) * dt * 5; this.p = q; if (!this.boost && !dead) this.nitro = Math.min(1, this.nitro + dt * .05);
    if (q.s > P.length - 3) { this.path = main; q = this.p = main.project(this.x, this.z); this.form = 0; this.alt = 0; this.vy = -4; this.air = 0; this.airT = .5; this.rolls = 0; this.events.push('drop'); }
    this.advance(q);
  }
  private updateNitro(dt: number, tap: boolean) {
    this.boostT += dt;
    if (tap) {
      if (this.boost && this.time - this.tapN < .3 && this.nitro > .93) { this.boost = 4; this.nitro = 1; this.events.push('shock'); }
      else if (!this.boost && this.nitro > .08) { this.boost = 1; this.boostT = 0; this.events.push('nitro'); }
      else if (this.boost === 1 && this.boostT > .3) { const ok = this.boostT >= PERFECT[0] && this.boostT <= PERFECT[1]; this.boost = ok ? 3 : 2; if (ok) this.events.push('perfect'); }
      this.tapN = this.time;
    }
    if (this.boost) { this.nitro -= BOOST_USE[this.boost] / this.stats.tank * dt; if (this.nitro <= 0) { this.nitro = 0; this.boost = 0; } }
  }
  private surface(q: Proj) { const pit = live.pit; if (pit && this.path === main && q.s > pit.a && q.s < pit.b) return { h: q.y - 24, ramp: null }; const r = rampHeight(this.path, q.s, q.d); return { h: q.y + r.h, ramp: r.ramp }; }
  /** Mép dốc là vật cứng tính theo cả bề ngang xe: vào sát mép thì được dẫn hẳn lên dốc hoặc hẳn ra ngoài, không bao giờ nửa trong nửa ngoài. */
  private edge(q: Proj, dt: number): Proj {
    for (const r of ramps) {
      if (r.path !== this.path) continue; const u = q.s - r.s0; if (u < -18 || u > r.len + 2.4) continue; const off = q.d - r.d, a = Math.abs(off), sd = Math.sign(off) || 1, inn = r.w / 2 - .95, out = r.w / 2 + 1.12; if (a <= inn || a >= out) continue;
      const h = rampHeight(r.path, r.s0 + clamp(u, .01, r.len - .01), r.d + clamp(off, -r.w / 2 + .01, r.w / 2 - .01)).h; if ((!this.ground || u > r.len) && this.y - q.y > (u > r.len ? .4 : h + .25)) continue;   // đang bay phía trên
      const room = r.d * sd + out <= this.path.halfWidth(q.i) - 1.1, to = u < r.len && (a < r.w / 2 + .1 || !room) ? inn : out, m = (to - a) * sd * (u < -2.2 ? Math.min(1, this.v * dt / Math.max(.5, -2.2 - u)) : 1);
      this.x += -q.tz * m; this.z += q.tx * m; const t = Math.atan2(q.tx, -q.tz), rel = wrapAngle(this.course - t); if (rel * m < 0) this.course = t + rel * Math.max(0, 1 - dt * 9); return { ...q, d: q.d + m };
    }
    return q;
  }
  /** Qua đỉnh dốc nhanh tới mức mặt đường rơi xa hơn quỹ đạo bay thì xe nhấc bánh. */
  private crest(q: Proj) { const t = .3, d = this.path.at(q.s + this.v * t).y - q.y; return this.vs * t - .5 * G * t * t - d > .7; }
  private launch(spin: number) {
    this.ground = false; this.air = 0; this.vy = clamp(this.vs * 1.06, 8, 21);
    let t = 0, y = this.y, vy = this.vy, s = this.p.s; do { t += .02; vy -= G * .02; y += vy * .02; s += this.v * .02; } while (y > this.path.at(s).y && t < 4);
    this.airT = t; this.rolls = spin * (t > 2 ? 2 : 1); this.events.push(spin ? 'roll' : 'jump');
  }
  /** Bám theo đường hiện tại, đổi đường ở chỗ rẽ, chặn ở lan can. */
  private follow(dt: number): Proj {
    let q = this.path.project(this.x, this.z, this.p.i);
    if (this.path !== main) { const m = main.project(this.x, this.z); if (q.s > this.path.length - 3 || (q.s > 60 && Math.abs(m.d) < main.halfWidth(m.i) - 1.5 && (this.path.kind === 'road' || Math.abs(m.y - q.y) < 2.5))) { this.path = main; q = m; } }
    const lim = this.path.halfWidth(q.i) - 1.1;
    if (Math.abs(q.d) > lim) {
      for (const o of others(this.path)) { const r = o.project(this.x, this.z); if (Math.abs(r.d) <= o.halfWidth(r.i) - 1.1 && Math.abs(r.y - q.y) < 3 && (o.closed || (r.s > 1 && r.s < o.length - 40))) { this.path = o; if (o !== main) this.events.push('cut'); return r; } }
      // cửa rẽ hình phễu: vẫn trong lòng một trong hai đường thì cho qua
      const sd = Math.sign(q.d), tang = Math.atan2(q.tx, -q.tz), rel = wrapAngle(this.course - tang), imp = Math.max(0, Math.sin(rel) * sd) * this.v;
      this.x += -q.tz * (sd * lim - q.d); this.z += q.tx * (sd * lim - q.d); q = this.path.project(this.x, this.z, q.i);
      if (imp > .5) {
        if (imp <= 3 || this.hit > 0) { this.course = tang - sd * Math.min(.06, imp * .005); this.v *= 1 - .55 * dt; } else {   // nảy ra: giữ phần vận tốc dọc tường (trừ ma sát), phần đâm thẳng chỉ còn 30%
          const vt = this.v * Math.cos(rel) * (1 - clamp(imp * .013, .03, .4)), vn = imp * .3; this.v = Math.max(9, Math.hypot(vt, vn)); this.course = tang - sd * Math.atan2(vn, Math.max(6, vt)); this.yv -= sd * clamp(imp * .11, .3, 3.6); this.hit = .32; this.charge = 0; this.pow *= .4; this.jolt = clamp(imp * .012, .06, .3) * sd; this.events.push('wall'); if (imp > 10 && this.ground) this.hurt((imp - 6) * .011);
        }
      } else this.course = tang + (rel * sd > 0 ? 0 : rel);
    }
    return q;
  }
}
const insideMain = (x: number, z: number) => { const m = main.project(x, z); return Math.abs(m.d) < main.halfWidth(m.i); };
const ease = (t: number) => t * t * (3 - 2 * t);
/** Có nên giữ drift lúc này không: nhìn trước theo tốc độ, vào sớm và nhả khi hết cua. Dùng cho máy lái. */
export function wantDrift(c: Car, eye = .7) {
  const v = c.v, k0 = Math.abs(c.p.curv), k1 = Math.abs(c.path.at(c.p.s + v * .4).curv), k2 = Math.abs(c.path.at(c.p.s + v * eye).curv), k = Math.max(k0, k1, k2) * v * v;
  return v > 24 && (c.drift ? (k0 > .012 || k1 > .014) && k > 42 : (k0 > .012 || k1 > .012) && k > 66);
}
/** Tay lái cho máy: bám hướng đường ngay trước mũi xe và kéo về làn d. lim: góc chếch tối đa khi đổi làn. */
export function pilot(c: Car, d: number, lim = .2) {
  const b = c.path.at(c.p.s + c.v * .1), k = Math.abs(b.curv), hw = c.path.halfWidth(c.p.i) - 2.6; if (Math.abs(d) < 20) d = clamp(k > .012 ? Math.sign(b.curv) * hw * .35 + d * .3 : d, -hw, hw);
  return steerFor(c, b.curv * c.v + wrapAngle(Math.atan2(b.tx, -b.tz) + clamp((d - c.p.d) * .055, -lim, lim) - c.course) * 4);
}
/** Tay lái cần bẻ để đạt tốc độ quay w (rad/s): dùng cho máy lái và bot test. */
export const steerFor = (c: Car, w: number) => clamp(c.drift ? (w - c.p.curv * c.v * .8 - c.drift * .22) / .85 : (w - c.p.curv * c.v * .55) / .82, -1, 1);
