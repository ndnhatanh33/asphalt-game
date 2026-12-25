import { test } from 'node:test';
import assert from 'node:assert/strict';
import { main, map, cuts, paths, pads, ramps, rampHeight, setMap, bottles, type MapId } from '../src/track.ts';
import { MAPS } from '../src/maps.ts';
import { Car, pilot, wantDrift, type Input } from '../src/car.ts';
import { Arms } from '../src/arms.ts';
import { Street } from '../src/street.ts';
import { Race } from '../src/race.ts';

// Số ngẫu nhiên cố định: test chạy lần nào cũng ra cùng kết quả
let sd = 1; Math.random = () => { sd = sd + 0x6D2B79F5 | 0; let t = Math.imul(sd ^ sd >>> 15, 1 | sd); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

type Bot = (c: Car, t: number) => Input;
function drive(bot: Bot, secs: number) {
  const c = new Car(), ev: Record<string, number> = {}, laps: number[] = []; let maxAir = 0, maxV = 0;
  for (let i = 0; i < secs * 120; i++) {
    c.step(1 / 120, bot(c, i / 120)); for (const e of c.events.splice(0)) { ev[e] = (ev[e] ?? 0) + 1; if (e === 'lap') laps.push(+c.last.toFixed(1)); }
    maxAir = Math.max(maxAir, c.air * +!c.ground); maxV = Math.max(maxV, c.v);
    assert.ok(Number.isFinite(c.x + c.y + c.z + c.v + c.course), 'NaN'); assert.ok(Math.abs(c.p.d) <= c.path.halfWidth(c.p.i) + .2, `ra ngoài đường d=${c.p.d} s=${c.p.s}`); assert.ok(c.y >= c.p.y - .5, `lún đường y=${c.y} mặt=${c.p.y}`);
  }
  return { ev, laps, maxAir: +maxAir.toFixed(2), maxV: +maxV.toFixed(0) };
}
const bot = (lane: (c: Car) => number, o: { nitro?: boolean } = {}, lim = .2): Bot => (c, t) => ({ steer: pilot(c, lane(c), lim), brake: Math.abs(lane(c)) < 20 && wantDrift(c), nitro: !!o.nitro && c.nitro > .5 && t % 1 < .1 && Math.abs(c.path.at(c.p.s + c.v * .8).curv) < .01 });
for (const id of Object.keys(MAPS) as MapId[]) test('màn ' + id, async t => {
  setMap(id); const r = 1 / Math.max(...main.curv.map(Math.abs)), sl = Math.max(...main.y.map((y, i) => Math.abs(main.y[main.idx(i + 1)] - y) / main.ds));
  // hai đoạn đường khác nhau không được đè lên nhau
  let gap = 1e9; for (let i = 0; i < main.n; i += 6) for (let j = i + 60; j < main.n - 60 + i; j += 6) if (j < main.n) gap = Math.min(gap, Math.hypot(main.x[i] - main.x[j], main.z[i] - main.z[j]));
  console.log(id, 'dài', main.length.toFixed(0), 'bán kính nhỏ nhất', r.toFixed(0), 'dốc nhất', sl.toFixed(2), 'gần nhau nhất', gap.toFixed(0), 'tắt', cuts.map(c => c.length.toFixed(0)).join());
  const real = !!map.real, lapSecs = Math.max(150, main.length / 36); assert.ok(main.length > (real ? 8000 : 3000) && main.length < (real ? 22500 : 6500)); assert.ok(r > 13 && (real || r < 30), 'phải có cua tay áo'); assert.ok(sl < .27); assert.ok(gap > 36);
  for (const q of ramps) assert.ok(q.s0 > 1 && Math.abs(q.d) + q.w / 2 < q.path.at(q.s0).hw + 2, 'dốc lệch'); assert.ok(bottles.length > 10);
  await t.test('không chạm gì vẫn hết vòng', () => { const r = drive(() => ({ steer: 0, brake: false, nitro: false }), lapSecs); console.log('  buông tay', JSON.stringify(r)); assert.ok(r.laps.length >= 1); });
  await t.test('lái tốt nhanh hơn, có nhảy dốc', () => { const r = drive(bot(c => { const n = ramps.find(r => r.path === c.path && r.s0 - c.p.s > -r.len && r.s0 - c.p.s < 130); return n ? n.d : 0; }, { nitro: true }), lapSecs); console.log('  bot', JSON.stringify(r)); assert.ok(r.laps.length >= 1 && r.ev.jump > 0 && r.ev.roll > 0 && r.maxAir < 3.6); });
  for (const [k, cut] of cuts.entries()) await t.test('đường tắt ' + (k + 1), () => {
    const s = main.project(cut.x[0], cut.z[0]).s, side = Math.sign(main.project(cut.at(60).x, cut.at(60).z).d), c = new Car(), a = main.at(s - 120), L: number[] = [];
    for (const go of [true, false]) { c.reset(); Object.assign(c, { path: main, p: main.project(a.x, a.z), x: a.x, y: a.y, z: a.z, v: 62, course: Math.atan2(a.tx, -a.tz) }); const b = bot(c => go && c.path === main && c.p.s < s + 80 ? side * (c.p.s < s - 5 ? 6.8 : 30) : 0, {}, .42), end = main.project(cut.x[cut.n - 1], cut.z[cut.n - 1]).s; let t = 0, on = false; for (; t < 40 && !(c.path === main && c.p.s > end); t += 1 / 120) { c.step(1 / 120, b(c, t)); on ||= c.path === cut; } assert.equal(on, go, 'vào đường tắt'); L.push(+t.toFixed(1)); }
    console.log('  tắt / đường chính', L.join(' / ')); assert.ok(L[0] < L[1] + .6);
  });
  await t.test('đua với 5 đối thủ', () => {
    const me = new Car(), st = new Street(), rc = new Race(me, 5, 1, real ? 1 : 2, st), ev: Record<string, number> = {}, b = bot(() => 3.4, { nitro: true }); let ms = performance.now(), n = 0;
    for (; n < (real ? 520 : 240) * 60 && !(rc.done && rc.rivals.every(r => r.done)); n++) { me.step(1 / 60, b(me, n / 60)); rc.step(1 / 60); st.step(1 / 60, me, rc.rivals.map(r => r.car)); st.hits.length = 0; for (const e of me.events.splice(0)) ev[e] = (ev[e] ?? 0) + 1; for (const r of rc.rivals) { r.car.events.length = 0; assert.ok(Number.isFinite(r.car.x + r.car.v)); } }
    ms = performance.now() - ms; const tb = rc.table(); console.log('  ', st.things.length, 'đồ vật;', tb.map(r => r.name + ' ' + r.time.toFixed(1)).join(', '), JSON.stringify(ev), (ms / n).toFixed(3), 'ms/bước');
    assert.ok(tb.every(r => r.time > 0), 'có xe không về đích'); assert.ok(ms / n < 1.5);
  });
});
test('xoay 360, nitro hoàn hảo, nitro sốc', () => {
  setMap('dn'); assert.equal(drive((_, t) => ({ steer: 0, brake: t > 4 && t < 4.08 || t > 4.2 && t < 4.28, nitro: false }), 8).ev.spin, 1);
  assert.equal(drive((_, t) => ({ steer: 0, brake: false, nitro: t > 2 && t < 2.05 || t > 2.6 && t < 2.65 }), 5).ev.perfect, 1);
  const c = new Car(); c.nitro = 1; for (let i = 0; i < 60; i++) c.step(1 / 120, { steer: 0, brake: false, nitro: i < 5 || i > 15 && i < 20 }); assert.equal(c.boost, 4);
});
test('va chạm có hậu quả', () => {
  setMap('dn'); const go = (boost: 0 | 3, k: 'sedan' | 'bus') => { const c = new Car(), st = new Street(); st.things.length = 0; for (let i = 0; i < 300; i++) c.step(1 / 120, { steer: 0, brake: false, nitro: false }); c.v = 66; c.boost = boost; c.nitro = 1; const v = st.vehs.find(v => v.k === k)!; st.vehs = [v]; Object.assign(v, { s: c.p.s + 12, d: c.p.d, lane: c.p.d, v: 25, fly: 0 }); const v0 = c.v; for (let i = 0; i < 90; i++) { c.step(1 / 120, { steer: 0, brake: false, nitro: false }); st.step(1 / 120, c); } return { giữ: +(c.v / v0).toFixed(2), hỏng: +c.dmg.toFixed(2), ev: c.events.join() }; };
  const a = go(0, 'sedan'), b = go(3, 'sedan'), c = go(0, 'bus'); console.log(a, b, c); assert.ok(a.giữ < .75 && a.hỏng > .3 && a.ev.includes('crash')); assert.ok(b.giữ > .85 && b.ev.includes('takedown')); assert.ok(c.ev.includes('wreck') || c.hỏng > .6);
});

for (const id of Object.keys(MAPS) as MapId[]) test('đua vũ khí ' + id, () => {
  const sum: Record<string, number> = {}; for (const seed of [1, 2, 3]) {   // số lần trúng mỗi trận dao động nhiều nên chấm trên tổng 3 trận
  sd = seed; setMap(id); const me = new Car(), st = new Street(), real = !!MAPS[id].real, rc = new Race(me, 5, 1, real ? 1 : 2, st), ar = new Arms(rc), n: Record<string, number> = {}, b = bot(() => 0, { nitro: true }); let ms = performance.now(), i = 0, mineHits = 0;
  for (; i < (real ? 620 : 300) * 60 && !(rc.done && rc.rivals.every(r => r.done)); i++) { me.step(1 / 60, b(me, i / 60)); rc.step(1 / 60); st.step(1 / 60, me, rc.rivals.map(r => r.car)); ar.step(1 / 60); if (i % 90 === 0) ar.fire(me); st.hits.length = 0; for (const f of ar.fx.splice(0)) { n[f.e] = (n[f.e] ?? 0) + 1; if ((f.e === 'hit' || f.e === 'kill') && f.to === me) mineHits++; } for (const c of ar.cars) { c.events.length = 0; assert.ok(Number.isFinite(c.x + c.v + c.y)); assert.ok(Math.abs(c.p.d) <= c.path.halfWidth(c.p.i) + .3); } }
  ms = performance.now() - ms; console.log('  vũ khí', id, rc.table().map(r => r.name + ' ' + r.time.toFixed(0)).join(', '), JSON.stringify(n), 'mình trúng', mineHits, (ms / i).toFixed(3), 'ms/bước');
  assert.ok(rc.table().every(r => r.time > 0)); for (const k in n) sum[k] = (sum[k] ?? 0) + n[k]; assert.ok(mineHits < 26, 'bị bắn quá nhiều'); assert.ok(ms / i < 2); }
  assert.ok(sum.pick > 60 && sum.boom > 15 && sum.hit > 6 && sum.gun > 30, JSON.stringify(sum));
});
test('tên lửa bám cua, khiên đỡ được, xoay 360 né được', () => {
  setMap('ct'); const run = (pre: (o: Car) => void) => { const me = new Car(), rc = new Race(me, 1, 0, 9, null), ar = new Arms(rc), o = rc.rivals[0].car, put = (c: Car, s: number) => { const q = main.at(s); Object.assign(c, { x: q.x, y: q.y, z: q.z, p: main.project(q.x, q.z), v: 40, course: Math.atan2(q.tx, -q.tz), path: main, inv: 0 }); }; const s = main.project(-352, 127).s; put(me, s - 70); put(o, s + 60); ar.boxes.length = 0; ar.give(me, 'missile'); assert.equal(ar.fire(me), 'missile'); const e: string[] = []; for (let i = 0; i < 480; i++) { pre(o); o.step(1 / 120, { steer: pilot(o, 0), brake: wantDrift(o), nitro: false }); ar.step(1 / 120); e.push(...ar.fx.splice(0).filter(f => f.to === o).map(f => f.e), ...o.events.splice(0)); } return e; };
  const a = run(() => {}), b = run(o => { o.shield = 5; }), c = run(o => { o.spin = .5; }); assert.ok(a.includes('hit') || a.includes('kill'), a.join()); assert.ok(b.includes('block') && !b.includes('hit')); assert.ok(c.includes('miss') && !c.includes('hit'), c.join());
});

test('mép dốc: xe không bao giờ nửa trong nửa ngoài', () => {
  for (const id of Object.keys(MAPS) as MapId[]) { setMap(id); assert.ok(pads.length > 3); for (const r of ramps) {
    // dốc không được lấn sang lòng đường khác
    for (const o of paths) if (o !== r.path) for (const u of [0, .5, 1]) for (const e of [-.5, .5]) { const q = r.path.at(r.s0 + r.len * u, r.d + r.w * e), p = o.project(q.x, q.z); if (o.closed || p.s > 1 && p.s < o.length - 1) assert.ok(Math.abs(p.d) > o.halfWidth(p.i), `${id} dốc s=${r.s0 | 0} lấn đường khác`); }
    for (let off = -r.w / 2 - 1.4; off <= r.w / 2 + 1.4; off += .2) for (const st of [-1, 0, 1]) {
      const hw = r.path.at(r.s0).hw - 1.15, d = Math.max(-hw, Math.min(hw, r.d + off)), a = r.path.at(r.s0 - 30, d), c = new Car(); Object.assign(c, { path: r.path, p: r.path.project(a.x, a.z), x: a.x, y: a.y, z: a.z, v: 55, course: Math.atan2(a.tx, -a.tz), inv: 9 });
      for (let i = 0; i < 90 && c.p.s < r.s0 + r.len + 1; i++) { c.step(1 / 120, { steer: st * .5, brake: false, nitro: false }); const u = c.p.s - r.s0; if (c.path !== r.path || u < 0 || u > r.len) continue; const e = Math.abs(c.p.d - r.d), top = rampHeight(r.path, c.p.s, r.d + Math.max(-r.w / 2 + .01, Math.min(r.w / 2 - .01, c.p.d - r.d))).h; assert.ok(e <= r.w / 2 - .9 || e >= r.w / 2 + 1 || c.y - c.p.y > top - .05, `${id} s=${r.s0 | 0} u=${u.toFixed(1)} lệch=${(c.p.d - r.d).toFixed(2)} xe đâm xuyên mép dốc`); }
    }
  } }
});
test('đạo cụ: bom nước nhốt xe, lắc thoát sớm; vỏ chuối; nam châm; đĩa bay; đổi món', () => {
  setMap('dn'); const mk = () => { const me = new Car(), rc = new Race(me, 2, 0, 9, null), ar = new Arms(rc), put = (c: Car, s: number, d: number) => { const q = main.at(s, d); Object.assign(c, { x: q.x, y: q.y, z: q.z, p: main.project(q.x, q.z), path: main, v: 50, course: Math.atan2(q.tx, -q.tz), inv: 0 }); }; put(me, 100, 0); put(rc.rivals[0].car, 160, 2); put(rc.rivals[1].car, 60, -6); ar.boxes.length = 0; return { me, a: rc.rivals[0].car, ar }; };
  const N = { steer: 0, brake: false, nitro: false }, run = (w: ReturnType<typeof mk>, n: number, f: (i: number) => Input = () => N) => { const e: string[] = []; for (let i = 0; i < n; i++) { w.me.step(1 / 60, N); w.a.step(1 / 60, f(i)); w.ar.step(1 / 60); e.push(...w.a.events.splice(0)); } return e; };
  let w = mk(); w.ar.give(w.me, 'bomb'); assert.equal(w.ar.lock(w.me), w.a); w.ar.fire(w.me); assert.ok(run(w, 70).includes('trap')); assert.ok(w.a.bub > 0 || w.a.inv > 0); const free = (f: (i: number) => Input) => { const c = new Car(); c.trap(); let n = 0; while (c.bub > 0) c.step(1 / 60, f(n++)); return n; }; assert.ok(free(i => ({ ...N, steer: i / 8 % 2 < 1 ? 1 : -1 })) < free(() => N) * .6);
  w = mk(); w.a.shield = 9; w.ar.give(w.me, 'bomb'); w.ar.fire(w.me); assert.ok(run(w, 70).includes('block'));
  w = mk(); w.ar.give(w.a, 'banana'); w.ar.fire(w.a); let slipped = false; w.me.x = w.a.x; w.me.z = w.a.z + 40; w.me.p = main.project(w.me.x, w.me.z); for (let i = 0; i < 80; i++) { run(w, 1); if (w.me.skid > 0) slipped = true; } assert.ok(slipped);
  w = mk(); w.ar.give(w.me, 'magnet'); w.ar.fire(w.me); const g0 = w.a.p.s - w.me.p.s; run(w, 110); assert.ok(w.a.p.s - w.me.p.s < g0 - 15);
  w = mk(); w.a.prog = 500; w.ar.give(w.me, 'ufo'); w.ar.fire(w.me); assert.ok(w.a.ufo > 0); run(w, 90); assert.ok(w.a.v < 48);
  w = mk(); w.ar.give(w.me, 'gun'); w.ar.give(w.me, 'shield'); w.ar.swap(w.me); assert.equal(w.ar.fire(w.me), 'shield');
});

test('vào cua: drift không khóa ngược, ghì được tốc, đổi bên trong chữ S, thoát cua có lực vọt', () => {
  setMap('hv'); const at = (s: number, v: number) => { const c = new Car(), a = main.at(s); Object.assign(c, { path: main, p: main.project(a.x, a.z), x: a.x, y: a.y, z: a.z, v, course: Math.atan2(a.tx, -a.tz), inv: 99 }); return c; };
  // cua tay áo: đang trả lái ngược mà bấm drift vẫn vào đúng phía cua
  const h = main.project(206, -397).s, sg = Math.sign(main.at(h).curv), a = at(h - 34, 58); for (let i = 0; i < 12; i++) a.step(1 / 120, { steer: -sg, brake: false, nitro: false }); a.step(1 / 120, { steer: -sg * .5, brake: true, nitro: false }); assert.equal(a.drift, sg);
  // drift ghì tốc về mức qua được cua, không đâm tường, rồi vọt ra
  const b = at(h - 75, 68), ev: string[] = []; let lo = 99, back = 0; for (let i = 0; i < 120 * 5; i++) { b.step(1 / 120, { steer: pilot(b, 0), brake: wantDrift(b), nitro: false }); lo = Math.min(lo, b.v); back ||= +b.events.includes('exit'); ev.push(...b.events.splice(0)); } assert.ok(lo > 38 && lo < 52, `tốc thấp nhất ${lo}`); assert.ok(!ev.includes('wall') && ev.includes('exit'), ev.join());
  // giữ phanh và bẻ sang bên kia ở đoạn hết cua: đuôi xe lật sang
  setMap('dn'); const c = at(150, 60); c.step(1 / 120, { steer: 1, brake: true, nitro: false }); assert.equal(c.drift, 1); for (let i = 0; i < 100 && c.drift > 0; i++) c.step(1 / 120, { steer: -1, brake: true, nitro: false }); assert.equal(c.drift, -1);
});
test('5 màn tự dựng nhiều cua kỹ thuật, ít đoạn thẳng', () => { for (const id of Object.keys(MAPS) as MapId[]) { if (MAPS[id].real) continue; setMap(id); let hard = 0, n = 0, on = false; for (const k of main.curv) { hard += +(Math.abs(k) > 1 / 47); const o = Math.abs(k) > 1 / 60; if (o && !on) n++; on = o; } assert.ok(hard / main.n > .2, id); assert.ok(n / main.length * 1000 > 7, id); } });
