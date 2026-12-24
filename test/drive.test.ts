import { test } from 'node:test';
import assert from 'node:assert/strict';
import { main, cut, ramps } from '../src/track.ts';
import { Car, type Input } from '../src/car.ts';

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
  const a = c.path.at(c.p.s + c.v * .6), e = lane(c) - c.p.d, rel = Math.atan2(c.p.tx, -c.p.tz) - c.course, st = e * .12 + Math.atan2(Math.sin(rel), Math.cos(rel)) * 1.5;
  return { steer: st > .12 ? 1 : st < -.12 ? -1 : 0, brake: !!o.drift && Math.abs(a.curv) > .0085, nitro: !!o.nitro && c.nitro > .5 && t % 1 < .1 };
};
test('đường đua hợp lệ', () => {
  const r = 1 / Math.max(...main.curv.map(Math.abs)); console.log('dài', main.length.toFixed(0), 'bán kính nhỏ nhất', r.toFixed(0), 'đường tắt', cut.length.toFixed(0), 'dốc', ramps.map(r => r.s0.toFixed(0)).join());
  assert.ok(main.length > 2200 && main.length < 3200); assert.ok(r > 38);
});
test('không chạm gì vẫn chạy hết vòng', () => { const r = drive(() => ({ steer: 0, brake: false, nitro: false }), 120); console.log(r); assert.ok(r.laps.length >= 1); });
test('bot chạy sạch, có drift và nitro', () => { const r = drive(bot(() => 0, { drift: true, nitro: true }), 130); console.log(r); assert.ok(r.laps.length >= 2); });
test('dốc bay, lộn vòng', () => {
  const r = drive(bot(c => { const n = ramps.filter(r => r.path === c.path && r.s0 - c.p.s > -r.len && r.s0 - c.p.s < 130)[0]; return n ? n.d : 0; }, { nitro: true, drift: true }), 100); console.log(r); assert.ok(r.ev.jump > 0 && r.ev.roll > 0); assert.ok(r.maxAir > .8 && r.maxAir < 2.6);
});
test('đi được đường tắt', () => {
  const s = main.project(205, -463).s, r = drive(bot(c => c.path === main && Math.abs(c.p.s - s) < 70 ? 30 : 0, { drift: false }), 100); console.log(r); assert.ok(r.ev.cut >= 1); assert.ok(r.laps.length >= 1);
});
test('xoay 360 khi chạm đúp phanh', () => { const r = drive((c, t) => ({ steer: 0, brake: t > 4 && t < 4.08 || t > 4.2 && t < 4.28, nitro: false }), 8); assert.equal(r.ev.spin, 1); });
test('nitro hoàn hảo và nitro sốc', () => {
  const p = drive((_, t) => ({ steer: 0, brake: false, nitro: t > 2 && t < 2.05 || t > 2.6 && t < 2.65 }), 5); assert.equal(p.ev.perfect, 1);
  const c = new Car(); c.nitro = 1; for (let i = 0; i < 60; i++) c.step(1 / 120, { steer: 0, brake: false, nitro: i < 5 || i > 15 && i < 20 }); assert.equal(c.boost, 4);
});
