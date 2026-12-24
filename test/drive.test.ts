import { test } from 'node:test';
import assert from 'node:assert/strict';
import { main, cuts, ramps } from '../src/track.ts';
import { Car, type Input } from '../src/car.ts';
import { Street } from '../src/street.ts';

type Bot = (c: Car, t: number) => Input;
function drive(bot: Bot, secs: number) {
  const c = new Car(), ev: Record<string, number> = {}, laps: number[] = []; let maxAir = 0, minV = 99, maxV = 0;
  for (let i = 0; i < secs * 120; i++) {
    c.step(1 / 120, bot(c, i / 120)); for (const e of c.events.splice(0)) { ev[e] = (ev[e] ?? 0) + 1; if (e === 'lap') laps.push(+c.last.toFixed(1)); }
    maxAir = Math.max(maxAir, c.air * +!c.ground); maxV = Math.max(maxV, c.v); if (i > 600) minV = Math.min(minV, c.v);
    assert.ok(Number.isFinite(c.x + c.y + c.z + c.v + c.course), 'NaN'); assert.ok(Math.abs(c.p.d) <= c.path.halfWidth(c.p.i) + .2, `ra ngoài đường d=${c.p.d} s=${c.p.s}`);
    assert.ok(c.y >= c.p.y - .5, `lún đường y=${c.y} mặt=${c.p.y}`);
  }
  return { ev, laps, maxAir: +maxAir.toFixed(2), minV: +minV.toFixed(0), maxV: +maxV.toFixed(0) };
}
/** Bot đơn giản: giữ làn mong muốn, drift khi cua gấp. */
const bot = (lane: (c: Car) => number, o: { drift?: boolean; nitro?: boolean } = {}): Bot => (c, t) => {
  const a = c.path.at(c.p.s + c.v * .6), e = lane(c) - c.p.d, rel = Math.atan2(c.p.tx, -c.p.tz) - c.course, st = e * .22 + Math.atan2(Math.sin(rel), Math.cos(rel)) * 1.5;
  return { steer: st > .12 ? 1 : st < -.12 ? -1 : 0, brake: !!o.drift && Math.abs(a.curv) > .0085, nitro: !!o.nitro && c.nitro > .5 && t % 1 < .1 };
};
test('đường đua hợp lệ', () => {
  const r = 1 / Math.max(...main.curv.map(Math.abs)); console.log('dài', main.length.toFixed(0), 'bán kính nhỏ nhất', r.toFixed(0), 'đường tắt', cuts.map(c => c.length.toFixed(0)).join(), 'dốc', ramps.map(r => r.s0.toFixed(0)).join());
  assert.ok(main.length > 4200 && main.length < 6500); assert.ok(r > 34);
});
test('không chạm gì vẫn chạy hết vòng', () => { const r = drive(() => ({ steer: 0, brake: false, nitro: false }), 120); console.log(r); assert.ok(r.laps.length >= 1); });
test('bot chạy sạch, có drift và nitro', () => { const r = drive(bot(() => 0, { drift: true, nitro: true }), 170); console.log(r); assert.ok(r.laps.length >= 2); });
test('dốc bay, lộn vòng', () => {
  const r = drive(bot(c => { const n = ramps.filter(r => r.path === c.path && r.s0 - c.p.s > -r.len && r.s0 - c.p.s < 130)[0]; return n ? n.d : 0; }, { nitro: true, drift: true }), 110); console.log(r); assert.ok(r.ev.jump > 0 && r.ev.roll > 0); assert.ok(r.maxAir > .8 && r.maxAir < 3);
});
cuts.forEach((cut, k) => test('đi được đường tắt ' + (k + 1), () => {
  const s = main.project(cut.x[0], cut.z[0]).s, m = main.project(cut.at(45).x, cut.at(45).z), side = Math.sign(m.d), c = new Car(), a = main.at(s - 120), L: number[] = [];
  for (const go of [true, false]) { Object.assign(c, { path: main, p: main.project(a.x, a.z), x: a.x, y: a.y, z: a.z, v: 62, course: Math.atan2(a.tx, -a.tz), ground: true }); const b = bot(c => go && c.path === main && c.p.s < s + 70 ? side * (c.p.s < s + 12 ? 6.5 : 30) : 0), end = main.project(cut.x[cut.n - 1], cut.z[cut.n - 1]).s; let t = 0, on = false; for (; t < 40 && !(c.path === main && c.p.s > end); t += 1 / 120) { c.step(1 / 120, b(c, t)); on ||= c.path === cut; } assert.equal(on, go); L.push(+t.toFixed(1)); }
  console.log('tắt / đường chính', L); assert.ok(L[0] < L[1] + .5);
}));
test('xoay 360 khi chạm đúp phanh', () => { const r = drive((c, t) => ({ steer: 0, brake: t > 4 && t < 4.08 || t > 4.2 && t < 4.28, nitro: false }), 8); assert.equal(r.ev.spin, 1); });
test('nitro hoàn hảo và nitro sốc', () => {
  const p = drive((_, t) => ({ steer: 0, brake: false, nitro: t > 2 && t < 2.05 || t > 2.6 && t < 2.65 }), 5); assert.equal(p.ev.perfect, 1);
  const c = new Car(); c.nitro = 1; for (let i = 0; i < 60; i++) c.step(1 / 120, { steer: 0, brake: false, nitro: i < 5 || i > 15 && i < 20 }); assert.equal(c.boost, 4);
});

test('xe cộ và đồ vật', () => {
  const c = new Car(), st = new Street(), ev: Record<string, number> = {}, b = bot(() => 3.6, { drift: true, nitro: true }); let ms = performance.now();
  for (let i = 0; i < 150 * 120; i++) { c.step(1 / 120, b(c, i / 120)); st.step(1 / 120, c); st.hits.length = 0; for (const e of c.events.splice(0)) ev[e] = (ev[e] ?? 0) + 1; for (const v of st.vehs) assert.ok(Number.isFinite(v.x + v.y + v.z) && (v.fly || Math.abs(v.d) < 9)); }
  ms = performance.now() - ms; console.log(st.things.length, 'đồ vật', ev, 'mỗi bước', (ms / 18000).toFixed(4), 'ms'); assert.ok(ev.smash > 5 && ev.takedown + ev.crash > 3 && ev.near > 0 && ev.lap >= 1);
});
