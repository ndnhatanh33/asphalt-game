// Chế độ Biến hình: đường sông, đường trời, sóng xung kích và đường biến đổi.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as TR from '../src/track.ts';
import { Car, pilot, wantDrift } from '../src/car.ts';
import { Race } from '../src/race.ts';
import { Chaos, WARN } from '../src/chaos.ts';
import { MAPS, type MapId } from '../src/maps.ts';
const put = (c: Car, p: TR.Path, s: number, d = 0, v = 50) => { const a = p.at(s, d); c.path = p; c.p = p.project(a.x, a.z); Object.assign(c, { x: a.x, y: a.y, z: a.z, v, course: Math.atan2(a.tx, -a.tz), ground: p.kind !== 'sky', inv: 0, alt: 0 }); c.ghost = true; c.resume(); };
const bot = (c: Car) => ({ steer: pilot(c, 0, .3), brake: c.path.kind !== 'sky' && wantDrift(c), nitro: false });
for (const id of Object.keys(MAPS) as MapId[]) test(`biến hình ${id}: có đường sông và đường trời, đi hết được, tiến độ không nhảy vòng`, () => {
  TR.setMap(id, true); const { main, cuts, forks } = TR;
  for (const kind of ['water', 'sky'] as const) {
    const p = cuts.find(c => c.kind === kind)!, f = forks[cuts.indexOf(p)]; assert.ok(p.length > 250); for (let i = 1; i < p.n; i++) assert.ok(Math.abs(p.y[i] - p.y[i - 1]) / p.ds < .9, `${kind} dốc quá ở ${i * p.ds}`);
    const c = new Car(); put(c, p, 5, 0, 50); const p0 = c.prog; let t = 0, seen = 0; for (; t < 90 && c.path === p; t += 1 / 120) { c.step(1 / 120, bot(c)); seen |= 1 << c.form; assert.ok(Number.isFinite(c.x + c.y + c.v)); }
    for (let k = 0; k < 240; k++) { c.step(1 / 120, bot(c)); if (c.ground) seen |= 8; } assert.equal(c.path, main, kind + ' phải về đường chính'); assert.ok(seen & (kind === 'water' ? 2 : 4)); assert.ok(seen & 8, 'phải chạm đất'); assert.equal(c.form, 0);
    const want = (f.e - f.s + main.length) % main.length; assert.ok(Math.abs(c.prog - p0 - want) < 250, `tiến độ ${c.prog - p0} so với ${want}`);
  }
  const r = TR.ramps.find(r => r.sky)!, c = new Car(); put(c, main, (r.s0 - 30 + main.length) % main.length, r.d, 45); for (let k = 0; k < 200 && c.path === main; k++) c.step(1 / 120, { steer: pilot(c, r.d, .2), brake: false, nitro: false }); assert.equal(c.path.kind, 'sky', 'lên bệ phóng phải bay');
  TR.setMap(id); assert.ok(TR.cuts.every(c => c.kind === 'road')); assert.ok(!TR.ramps.some(r => r.sky)); });
test('sóng xung kích hất xe bên cạnh, không đụng xe ở xa và xe của máy khác', () => {
  TR.setMap('ct', true); const me = new Car(), race = new Race(me, 3, 1, 1), ch = new Chaos(race), [a, b, g] = race.rivals.map(r => r.car); put(me, TR.main, 900, 0); put(a, TR.main, 903, 3); put(b, TR.main, 960, 0); put(g, TR.main, 897, -3); g.ghost = true;
  me.rel = .95; const v = a.v, vb = b.v; ch.step(1 / 60); assert.ok(a.v < v * .6 && a.dmg > 0, 'xe sát bên phải bị hất'); assert.equal(b.v, vb); assert.equal(g.dmg, 0); assert.equal(me.dmg, 0); });
test('vệt lửa chỉ đốt xe khác', () => {
  TR.setMap('ct', true); const me = new Car(), race = new Race(me, 1, 1, 1), ch = new Chaos(race), a = race.rivals[0].car; put(me, TR.main, 900); put(a, TR.main, 900.5); ch.fires.push({ x: me.x, y: me.y, z: me.z, t: 1, T: 5, r: 1.4, own: me }); ch.step(1 / 60); assert.ok(a.burn > 0); assert.equal(me.burn, 0); });
test('sập cầu: chạy nhanh thì bay qua, chậm thì rơi rồi được đặt sang bờ kia; hết giờ thì đường lành lại', () => {
  TR.setMap('ct', true); const me = new Car(), race = new Race(me, 0, 1, 1), ch = new Chaos(race), i = ch.sites.findIndex(s => s.k === 'gap'), s = ch.sites[i]; assert.ok(i >= 0); race.t = 10; ch.start(i, 10, null); race.t = 10 + WARN + .1; ch.step(1 / 60); assert.ok(TR.live.pit);
  for (const [v, fell] of [[60, false], [9, true]] as const) { put(me, TR.main, s.a - 6, 0, v); me.events.length = 0; let hit = false; for (let k = 0; k < 600 && me.p.s < s.b + 5; k++) { if (!fell) me.v = v; else me.v = Math.min(me.v, 14); me.step(1 / 120, { steer: 0, brake: false, nitro: false }); ch.step(0); hit ||= me.events.includes('fell'); } assert.equal(hit, fell, 'v=' + v); assert.ok(me.p.s > s.b); assert.ok(me.y > me.p.y - .5); }
  race.t = 40; ch.step(1 / 60); assert.equal(TR.live.pit, null); assert.equal(ch.events.length, 0); });
test('ngập thì thành ca nô, sạt lở có đống đất để bay và tự dọn', () => {
  TR.setMap('hcm', true); const me = new Car(), race = new Race(me, 0, 1, 1), ch = new Chaos(race), n = TR.ramps.length, f = ch.sites.findIndex(s => s.k === 'flood'); race.t = 10; ch.start(f, 10, null); race.t = 15; ch.step(1 / 60); put(me, TR.main, ch.sites[f].a + 60); me.step(1 / 120, bot(me)); assert.equal(me.form, 1);
  TR.setMap('hv', true); const c = new Car(), r2 = new Race(c, 0, 1, 1), c2 = new Chaos(r2), n2 = TR.ramps.length, k = c2.sites.findIndex(s => s.k === 'rock'); r2.t = 10; c2.start(k, 10, null); r2.t = 13; c2.step(1 / 60); assert.equal(TR.ramps.length, n2 + 1); assert.ok(c2.rocks.length > 1); r2.t = 60; c2.step(1 / 60); assert.equal(TR.ramps.length, n2); assert.equal(c2.rocks.length, 0); assert.ok(n > 0); });
test('hai máy nhận cùng lệnh biến đường thì lửa rồng nằm cùng chỗ', () => {
  const run = (lag: number, dt: number) => { TR.setMap('dn', true); const me = new Car(), race = new Race(me, 0, 1, 1), ch = new Chaos(race), i = ch.sites.findIndex(s => s.k === 'dragon'); for (race.t = 10; race.t < 16; race.t += dt) { if (race.t >= 10 + lag && !ch.events.length) ch.start(i, 10, null, true); ch.step(dt); } return new Set(ch.fires.map(f => f.x.toFixed(1) + ',' + f.z.toFixed(1))); }, a = run(0, 1 / 60), b = run(.4, 1 / 41); assert.ok(a.size > 40); assert.deepEqual([...a].sort(), [...b].sort()); });
