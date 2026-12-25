// Hai máy giả lập nối qua đường truyền trễ, giật và rơi gói; đồng hồ hai máy lệch nhau.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { main, setMap } from '../src/track.ts';
import { Car, steerFor } from '../src/car.ts';
import { Race } from '../src/race.ts';
import { Street } from '../src/street.ts';
import { Arms } from '../src/arms.ts';
import { Net, pack, Puppet, PACE, type Cfg, type PeerLike, type RoomLike, type NetEv } from '../src/net.ts';

const CFG: Cfg = { map: 'dn', mood: 'dusk', mode: 0, level: 1, laps: 1, bots: 3 }, MP = ['dn', 'hv', 'ct', 'hcm', 'dl'], MO = ['dusk'];
class Wire {
  t = 1e6; q: { at: number; to: string; from: string; p: string }[] = []; seen = new Map<string, Map<string, unknown>>(); seed = 3; down = new Set<string>(); lag: number; jit: number; loss: number; max = 0;
  constructor(lag: number, jit: number, loss: number) { this.lag = lag; this.jit = jit; this.loss = loss; }
  rnd() { this.seed = this.seed * 16807 % 2147483647; return this.seed / 2147483647; }
  add(id: string): RoomLike { this.seen.set(id, new Map()); return { connected: () => true, peers: () => [...this.seen.get(id)!].map(([peer, presence]) => ({ peer, sameTab: false, presence } as PeerLike)), presence: async p => { const s = JSON.stringify(p); this.max = Math.max(this.max, Buffer.byteLength(s)); if (this.down.has(id)) return; for (const o of this.seen.keys()) if (o !== id && !this.down.has(o) && this.rnd() >= this.loss) this.q.push({ at: this.t + this.lag + this.rnd() * this.jit, to: o, from: id, p: s }); } }; }
  drop(id: string) { this.seen.delete(id); for (const m of this.seen.values()) m.delete(id); this.q = this.q.filter(e => e.from !== id); }
  step(dt: number) { this.t += dt; this.q = this.q.filter(e => { if (e.at > this.t) return true; this.seen.get(e.to)?.set(e.from, JSON.parse(e.p)); return false; }); }
}
class Phone {
  net: Net; car = new Car(); race!: Race; street!: Street; arms: Arms | null = null; sim = 0; on = true; notes: string[] = []; ev: NetEv[] = []; wrecks = 0; drv = 0; tick = 0; adopted: boolean[] = [];
  constructor(w: Wire, id: string, off: number) { this.net = new Net(w.add(id), 'uid-' + id, MP, MO, () => w.t + off); this.net.nick = id; const n = this.net; n.onNote = t => this.notes.push(t); n.onLoad = () => { this.build(); n.loaded(); }; n.onAdopt = (_g, ok) => { this.adopted.push(ok); this.sim = n.raceT; this.race.t = this.sim; }; n.onEvent = e => { this.ev.push(e); if (e[0] === 'f') { const c = n.car(e[1]); if (c) this.arms?.remote(c, e[2] as any); } if (e[0] === 'r') { const c = n.car(e[2]); if (c && !c.ghost) c.crash(); } }; }
  build() { const c = this.net.cfg!; this.street = new Street(); this.street.setFixed(true); this.net.attach(null as any); this.race = new Race(this.car, c.bots + 1, c.level, c.laps, this.street, { id: q => q === this.car ? this.net.role : (i => i < 0 ? -1 : i ? i + 1 : 1 - this.net.role)(this.race?.rivals.findIndex(r => r.car === q) ?? 0), follow: (q, i, d) => this.net.follow(q, i, d), done: i => this.net.done(i), ram: (a, b) => this.net.ram(a, b) }, 'bạn'); this.net.attach(this.race); this.race.reset(); this.arms = c.mode === 2 ? new Arms(this.race) : null; if (this.arms) this.arms.onFire = (q, k) => this.net.say(['f', this.net.id(q), k]); this.sim = 0; }
  frame(dt: number) {
    if (!this.on) return; if ((this.tick += dt) >= 50) { this.tick = 0; this.net.tick(); } if (!this.net.live) return; const want = this.net.raceT - this.sim; if (this.net.adopting) return; if (want > .8 && !this.net.adopting) { this.net.away(want); return; }
    this.net.simAt = this.net.now; if (want <= 0) return; this.sim += want; const n = Math.max(1, Math.ceil(want * 120)), c = this.car; for (let i = 0; i < n; i++) { const b = c.path.at(c.p.s + c.v * .3), r = Math.atan2(b.tx, -b.tz) + Math.max(-.3, Math.min(.3, -c.p.d * .05)) - c.course; c.step(want / n, { steer: steerFor(c, b.curv * c.v + Math.atan2(Math.sin(r), Math.cos(r)) * 2.4), brake: c.v > 30 && Math.abs(b.curv) * c.v > 45 / c.v, nitro: false }); }
    this.race.step(want); this.street.sync(this.race.t); this.street.step(want, c, this.race.rivals.map(r => r.car)); this.arms?.step(want); if (this.arms && this.arms.items(c).length) this.arms.fire(c); this.arms?.fx.splice(0); for (const q of [c, ...this.race.rivals.map(r => r.car)]) { if (q.events.includes('wreck')) this.wrecks++; q.events.length = 0; }
  }
}
function pair(lag: number, jit: number, loss: number, cfg = CFG, off = 73000) { setMap('dn'); const w = new Wire(lag, jit, loss), a = new Phone(w, 'A', 0), b = new Phone(w, 'B', off), run = (ms: number, f?: () => void) => { for (let i = 0; i < ms; i += 16) { w.step(16); a.frame(16); b.frame(16); f?.(); } }; a.net.host(cfg); run(800); const r = b.net.rooms(); assert.equal(r.length, 1); assert.equal(r[0].n, 'A'); b.net.join(r[0]); run(2500); assert.equal(a.net.mateName, 'B'); assert.ok(a.net.go()); run(1500 + lag * 6); return { w, a, b, run }; }

test('hai máy vào phòng, xuất phát cùng lúc, thấy xe nhau đúng chỗ', () => {
  for (const [lag, jit, loss] of [[40, 20, 0], [120, 80, .05], [250, 150, .1]] as const) {
    const { w, a, b, run } = pair(lag, jit, loss); assert.ok(a.net.live && b.net.live); assert.ok(Math.abs(a.net.wait - b.net.wait) < .09, `lệch xuất phát ${a.net.wait - b.net.wait}`);
    const e: number[] = [], jump: number[] = []; let px = NaN, pz = 0; run(25000, () => { const mine = b.car, seen = a.race.rivals[0].car; if (a.net.wait > -4) return; e.push(Math.hypot(mine.x - seen.x, mine.z - seen.z)); if (px === px) jump.push(Math.abs(Math.hypot(seen.x - px, seen.z - pz) - seen.v * PACE * .016)); px = seen.x; pz = seen.z; });
    e.sort((x, y) => x - y); jump.sort((x, y) => x - y); const q = (v: number[], p: number) => v[Math.floor(v.length * p)]; console.log(`trễ ${lag}+${jit} ms, rơi ${loss * 100}%: lệch vị trí giữa ${q(e, .5).toFixed(2)} m, 95% ${q(e, .95).toFixed(2)} m, giật khung 99% ${q(jump, .99).toFixed(2)} m, gói lớn nhất ${w.max} byte, rtt ${a.net.rtt.toFixed(0)}`);
    assert.ok(q(e, .5) < (lag > 200 ? 3.5 : 2) && q(e, .95) < 9); assert.ok(q(jump, .99) < .7); assert.ok(w.max < 3400);
    const bots = a.race.rivals.slice(1).map((r, i) => Math.hypot(r.car.x - b.race.rivals[i + 1].car.x, r.car.z - b.race.rivals[i + 1].car.z)); assert.ok(Math.max(...bots) < 12, 'xe máy lệch ' + bots); assert.equal(a.notes.filter(n => /mất kết nối/.test(n)).length, 0);
    const v = a.street.vehs.map((q, i) => q.fly || b.street.vehs[i].fly ? 0 : Math.abs(q.s - b.street.vehs[i].s)).filter(d => d < main.length / 2); assert.ok(Math.max(...v) < 5, 'xe cộ hai máy khác nhau');
  }
});
test('tắt màn hình: máy kia lái thay, mở lại thì nhận lại xe', () => {
  const { a, b, run } = pair(80, 40, .02); run(12000); const p0 = b.car.prog; b.on = false; run(8000); assert.ok(a.net.stale); assert.ok(!a.race.rivals[0].car.ghost); const p1 = a.race.rivals[0].car.prog; assert.ok(p1 > p0 + 100, `xe đứng yên ${p0} ${p1}`);
  b.on = true; run(1500); assert.deepEqual(b.adopted, [true]); assert.ok(!a.net.stale); assert.ok(a.race.rivals[0].car.ghost); assert.ok(b.car.prog > p1, 'phải nhận chỗ mới'); assert.ok(Math.abs(b.sim - a.sim) < .3); assert.ok(a.notes.some(n => /máy lái thay/.test(n)) && a.notes.some(n => /quay lại/.test(n)));
});
test('chủ phòng tắt máy: khách vẫn đua tiếp với xe máy', () => { const { a, b, run } = pair(80, 40, 0); run(9000); a.on = false; const p = b.race.rivals.map(r => r.car.prog); run(6000); assert.ok(b.net.live); b.race.rivals.forEach((r, i) => assert.ok(r.car.prog > p[i] + 80, 'xe ' + i + ' đứng')); a.on = true; run(1500); assert.deepEqual(a.adopted, [true]); assert.ok(b.race.rivals.every(r => r.car.ghost)); });
test('tải lại trang giữa trận thì vào lại đúng trận', () => {
  const { w, a, b, run } = pair(80, 40, 0); run(12000); const s = JSON.parse(JSON.stringify(b.net.saved())); b.on = false; w.drop('B'); run(5000); const c = new Phone(w, 'C', 73000); const loop = (ms: number) => { for (let i = 0; i < ms; i += 16) { w.step(16); a.frame(16); c.frame(16); } }; loop(700);
  assert.ok(c.net.canRejoin(s)); c.net.cfg = s.c; c.net.role = s.h; c.build(); c.net.rejoin(s); loop(1500); assert.deepEqual(c.adopted, [true]); assert.ok(c.car.prog > 200); loop(4000); assert.ok(a.race.rivals[0].car.ghost && !a.net.stale); assert.ok(Math.hypot(a.race.rivals[0].car.x - c.car.x, a.race.rivals[0].car.z - c.car.z) < 6);
});
test('mất mạng ngắn cả hai chiều rồi nối lại', () => { const { w, a, b, run } = pair(80, 40, 0); run(9000); w.down.add('B'); run(4000); assert.ok(a.net.stale && b.net.stale); w.down.delete('B'); run(1500); assert.ok(!a.net.stale && !b.net.stale); assert.ok(a.race.rivals[0].car.ghost && b.race.rivals[0].car.ghost); assert.ok(Math.hypot(a.race.rivals[0].car.x - b.car.x, a.race.rivals[0].car.z - b.car.z) < 6); });
test('về đích: hai máy cùng thứ hạng; đua lại được', () => {
  const { a, b, run } = pair(100, 50, .03); for (let i = 0; i < 40 && !(a.race.done && b.race.done); i++) run(8000); run(1500); const ta = a.race.table(), tb = b.race.table(); console.log(ta.map(r => r.name + ' ' + r.time.toFixed(2)).join(), '|', tb.map(r => r.name + ' ' + r.time.toFixed(2)).join());
  assert.ok(a.race.done && b.race.done); assert.equal(ta.findIndex(r => r.me), tb.findIndex(r => r.name === 'bạn')); assert.equal(tb.findIndex(r => r.me), ta.findIndex(r => r.name === 'bạn')); assert.ok(a.net.go()); run(8000); assert.ok(a.net.live && b.net.live && a.net.round === 2 && b.net.round === 2); assert.ok(b.race.done === 0 && b.car.prog < 200);
});
test('rời trận thì máy kia biết', () => { const { a, b, run } = pair(80, 40, 0); run(6000); b.net.leave(); run(800); assert.ok(a.net.left); assert.ok(a.notes.some(n => /rời trận/.test(n))); assert.ok(!a.net.go()); });
test('vũ khí: đạn bắn ở máy này trúng xe ở máy kia', () => { const { a, b, run } = pair(80, 40, .02, { ...CFG, mode: 2, laps: 3 }); let hit = 0; run(60000, () => { if (b.car.inv > 0 || b.car.bub > 0 || b.car.skid > 0 || b.car.ufo > 0) hit++; }); const f = b.ev.filter(e => e[0] === 'f').length; console.log('khách nhận', f, 'phát bắn, trúng', hit, 'khung'); assert.ok(f > 5 && a.ev.length > 0 && hit > 10); });
test('dữ liệu hỏng hoặc phá hoại bị bỏ qua', () => {
  setMap('dn'); const bad = [null, 5, 'x', {}, { r: null }, { r: 7 }, { r: { u: 'x', x: [[1, 2]], q: 'zz', c: { map: '__proto__' } } }, { r: { u: 'h', n: '\u202e<b>x</b>'.repeat(20), p: 1, h: 0, g: 'g', c: CFG, x: [Array(26).fill(NaN), Array(26).fill(1e99)], q: [[1, 1, 'f', 99, 'constructor']] } }]; const n = new Net({ connected: () => true, peers: () => bad.map((presence, i) => ({ peer: '' + i, sameTab: false, presence: presence as any ?? {} })), presence: async () => {} }, 'me', MP, MO); n.tick(); assert.equal(n.rooms().length, 1); assert.ok(n.rooms()[0].n.length <= 14 && !/\u202e/.test(n.rooms()[0].n)); assert.equal(n.recs.at(-1)!.x.length, 0);
});
test('gói xe đi vòng: đóng gói rồi dựng lại vẫn đúng chỗ', () => { setMap('dl'); const c = new Car(), d = new Car(); for (let i = 0; i < 900; i++) c.step(1 / 60, { steer: 0, brake: false, nitro: false }); const p = new Puppet(); p.put(JSON.parse(JSON.stringify(pack(1, c, 0))), 5); p.apply(d, 5, 0, false); assert.ok(Math.hypot(c.x - d.x, c.y - d.y, c.z - d.z) < .1); });
