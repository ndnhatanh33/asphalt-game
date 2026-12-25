// Động cơ, lốp, sóng biển, va chạm và nhạc dùng bản thu thật (xem CREDITS.md); nitro, gió và tín hiệu được tổng hợp. Chưa tải xong bản thu thì tạm dùng tiếng tổng hợp.
import { VMAX } from './car.ts';

export interface Sound { v: number; boost: number; drift: boolean; spin: boolean; ground: boolean; brake: boolean; dirt: boolean; sea: number; city: number; forest: number }
const lerp = (a: number, b: number, t: number) => a + (b - a) * t, cl = (v: number) => Math.min(1, Math.max(0, v));

export type Samples = Record<string, AudioBuffer>;
/** Tên file -> [tần số chu kỳ máy, độ dài vòng lặp] (in ra từ tools/sound/build.py). */
const LOOP: Record<string, [number, number]> = { eng1: [22.9, 1.26687], eng2: [32.8, 2.16372], eng3: [37, 1.07925], tire: [0, 2.68299], sea: [0, 2.97088] };
export async function loadSamples(): Promise<Samples> {
  const c = new OfflineAudioContext(1, 1, 44100), out: Samples = {}; await Promise.all([...Object.keys(LOOP), 'crash'].map(async n => { try { out[n] = await c.decodeAudioData(await (await fetch(`./assets/snd/${n}.mp3`)).arrayBuffer()); } catch (e) { console.warn('Thiếu âm thanh', n, e); } })); return out;
}
export class Audio {
  private sm: Samples | null = null; private rec: Record<string, { s: AudioBufferSourceNode; g: GainNode }> = {};
  /** Thay tiếng tổng hợp bằng bản thu. */
  use(sm: Samples) {
    this.sm = sm; const go = (n: string, to: AudioNode, a: number, b: number) => { if (!sm[n]) return; const s = this.c.createBufferSource(), g = this.gain(0, to); s.buffer = sm[n]; s.loop = true; s.loopStart = a; s.loopEnd = b; s.connect(g); s.start(0, a); this.rec[n] = { s, g }; };
    for (const n in LOOP) go(n, n.startsWith('eng') ? this.engLP : this.sfx, .06, .06 + LOOP[n][1]);
  }
  private cur: { n: string; s: AudioBufferSourceNode; g: GainNode } | null = null; private want = '';
  /** Đổi bài nhạc: tải, chuyển dần sang bài mới rồi bỏ bài cũ khỏi bộ nhớ. */
  async track(n: string) {
    if (this.want === n) return; this.want = n; let b: AudioBuffer; try { b = await new OfflineAudioContext(2, 1, 32000).decodeAudioData(await (await fetch(`./assets/snd/${n}.mp3`)).arrayBuffer()); } catch (e) { console.warn('Thiếu nhạc', n, e); if (this.want === n) this.want = this.cur?.n ?? ''; return; }
    if (this.want !== n) return; const old = this.cur, g = this.gain(0, this.musLP), s = this.c.createBufferSource(); s.buffer = b; s.loop = true; s.connect(g); s.start(); this.to(g.gain, n === "m_menu" ? .55 : .7, old ? .35 : .6); this.cur = { n, s, g }; if (n === 'm_menu') this.to(this.musLP.frequency, 12000, .3);
    if (old) { this.to(old.g.gain, 0, .3); old.s.stop(this.c.currentTime + 1.6); }
  }
  readonly master: GainNode; readonly sfx: GainNode; readonly mus: GainNode; private musLP: BiquadFilterNode; private noise: AudioBuffer;
  private eng: { s: AudioBufferSourceNode; g: GainNode; base: number }[] = []; private engLP: BiquadFilterNode; private engG: GainNode;
  private loops: Record<string, { g: GainNode; f: BiquadFilterNode }> = {}; private screech: { o: OscillatorNode[]; g: GainNode }; private whine: { o: OscillatorNode; g: GainNode };
  private gear = 0; private jit = 0; private rpm = .2; private shiftT = 0; private nextStep = 0; private step = 0; private I = 0; private delay: GainNode; private lastBird = 0; private lastPost = 0;
  constructor(private c: BaseAudioContext, dest: AudioNode = c.destination) {
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 5; comp.attack.value = .004; comp.release.value = .18; const clip = c.createWaveShaper(), cv = new Float32Array(1025); for (let i = 0; i < 1025; i++) { const x = (i - 512) / 512 * 2; cv[i] = Math.tanh(x * 1.1) * .9; } clip.curve = cv; const pre = this.gain(.5, clip); clip.connect(dest); comp.connect(pre);   // chặn mềm, không rè loa
    this.master = this.gain(.8, comp); this.sfx = this.gain(1, this.master); this.mus = this.gain(1, this.master); this.musLP = this.filt('lowpass', 900, .6, this.mus);
    const n = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; this.noise = n;
    // động cơ: 3 lớp vòng tua, chồng hài theo thứ tự nổ của máy V10
    this.engG = this.gain(0, this.sfx); this.engLP = this.filt('lowpass', 900, .8, this.engG);
    for (const [base, bright, drive] of [[70, .25, 1.6], [150, .55, 2.4], [290, 1, 3.2]]) { const s = c.createBufferSource(), g = this.gain(0, this.engLP); s.buffer = this.engine(base, bright, drive); s.loop = true; s.connect(g); s.start(); this.eng.push({ s, g, base }); }
    this.loop('wind', 'bandpass', 700, .5); this.loop('tyre', 'lowpass', 420, .7); this.loop('nitro', 'bandpass', 900, .7); this.loop('nitroLow', 'lowpass', 180, 1.2); this.loop('sea', 'lowpass', 520, .4); this.loop('city', 'bandpass', 260, .6); this.loop('smoke', 'bandpass', 2300, 1.2);
    const sg = this.gain(0, this.sfx), sf = this.filt('bandpass', 1500, 2.2, sg); this.screech = { g: sg, o: [861, 1093, 1327].map(f => { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.connect(sf); o.start(); return o; }) };
    const wg = this.gain(0, this.sfx), wo = c.createOscillator(); wo.type = 'triangle'; wo.connect(wg); wo.start(); this.whine = { o: wo, g: wg };
    // tiếng vọng cho nhạc
    const dl = c.createDelay(1); dl.delayTime.value = 60 / BPM * .75; const fb = this.gain(.34, dl), out = this.gain(.35, this.musLP); dl.connect(fb); dl.connect(out); this.delay = this.gain(1, dl);
  }
  private gain(v: number, to: AudioNode) { const g = this.c.createGain(); g.gain.value = v; g.connect(to); return g; }
  private filt(t: BiquadFilterType, f: number, q: number, to: AudioNode) { const b = this.c.createBiquadFilter(); b.type = t; b.frequency.value = f; b.Q.value = q; b.connect(to); return b; }
  private loop(k: string, t: BiquadFilterType, f: number, q: number) { const g = this.gain(0, this.sfx), b = this.filt(t, f, q, g), s = this.c.createBufferSource(); s.buffer = this.noise; s.loop = true; s.playbackRate.value = .8 + Math.random() * .3; s.connect(b); s.start(0, Math.random()); this.loops[k] = { g, f: b }; }
  private engine(f0: number, bright: number, drive: number) {
    const sr = this.c.sampleRate, N = sr * 2, b = this.c.createBuffer(1, N, sr), d = b.getChannelData(0), H: [number, number, number][] = [];
    for (let k = 1; k <= 44; k++) { const ord = k / 2, f = Math.round(ord * f0 * 2) / 2; if (f > 7000) break; const main = k % 2 === 0, form = Math.exp(-(((f - 240) / 260) ** 2)) + .8 * bright * Math.exp(-(((f - 950) / 600) ** 2)) + .35 * bright * Math.exp(-(((f - 2400) / 1100) ** 2)) + .1; H.push([f, form * (main ? 1 : .42) / Math.pow(ord, .55), k * k * .7]); }
    for (let i = 0; i < N; i++) { let v = 0; const t = i / sr; for (const [f, a, p] of H) v += a * Math.sin(2 * Math.PI * f * t + p); d[i] = v; }
    let pk = 0; for (let i = 0; i < N; i++) { const wob = 1 + .12 * Math.sin(2 * Math.PI * 7 * i / sr) * (1 - bright); d[i] = Math.tanh(d[i] * drive * .55 * wob); pk = Math.max(pk, Math.abs(d[i])); } for (let i = 0; i < N; i++) d[i] *= .8 / pk; return b;
  }
  private to(p: AudioParam, v: number, tc = .05) { p.setTargetAtTime(v, this.c.currentTime, tc); }

  update(s: Sound, dt: number) {
    const now = this.c.currentTime, k = s.v / VMAX;
    // hộp số 6 cấp
    const top = [.2, .36, .53, .7, .87, 1.7], g = top.findIndex(t => k < t), G = g < 0 ? 5 : g; this.shiftT -= dt;
    if (G !== this.gear && this.shiftT <= 0) { if (G > this.gear && s.v > 8) { this.shiftT = .16; this.burst(.09, 'bandpass', 420, .28, 1.5); } this.gear = G; }
    const lo = this.gear ? top[this.gear - 1] : 0, hi = this.gear === 5 ? 1.05 : top[this.gear]; let r = .32 + .62 * cl((k - lo * .72) / (hi - lo * .72)); if (!this.gear) r = .16 + .78 * cl(k / hi); if (!s.ground) r = Math.min(1.15, r + .2); if (s.boost) r += .06 + s.boost * .025; if (this.shiftT > 0) r *= .82;
    this.rpm += (r - this.rpm) * Math.min(1, dt * 11); this.jit += (Math.random() - .5 - this.jit * .3) * Math.min(1, dt * 25); const f = lerp(52, 330, this.rpm) * (1 + this.jit * .012 + .004 * Math.sin(now * 31)), x = this.rpm * 2;
    const real = !!this.rec.eng1 && !!this.rec.eng2 && !!this.rec.eng3, cyc = lerp(24, 74, this.rpm) * (1 + this.jit * .01), w = [cl(1.15 - this.rpm * 3), 0, cl((this.rpm - .5) * 2.6)]; w[1] = cl(1 - w[0] - w[2] * .75);
    if (real) ['eng1', 'eng2', 'eng3'].forEach((n, i) => { this.to(this.rec[n].s.playbackRate, cyc / LOOP[n][0], .025); this.to(this.rec[n].g.gain, Math.sqrt(w[i]) * 1.5, .04); });
    this.eng.forEach((e, i) => { this.to(e.s.playbackRate, (real ? cyc * 4 : f) / e.base, .025); this.to(e.g.gain, Math.max(0, 1 - Math.abs(x - i) * .95) * [.9, .8, .62][i] * (real ? .2 : 1), .04); });
    this.to(this.engLP.frequency, s.brake && !s.drift ? 700 : 1100 + 5200 * this.rpm * (s.boost ? 1.25 : 1)); this.to(this.engG.gain, (s.brake && !s.drift ? .16 : .3) + .05 * +!!s.boost);
    this.to(this.whine.o.frequency, 900 + 3300 * this.rpm); this.to(this.whine.g.gain, .012 * cl(k));
    const L = (n: string, v: number, fr?: number, tc = .08) => { this.to(this.loops[n].g.gain, v, tc); if (fr) this.to(this.loops[n].f.frequency, fr, tc); };
    L('wind', .3 * cl(k - .25) * (s.ground ? 1 : 1.9), 500 + 1100 * k); L('tyre', s.ground ? (s.dirt ? .55 : .2) * cl(k) : 0, s.dirt ? 700 : 300 + 260 * k);
    L('nitro', s.boost ? .3 + .1 * s.boost : 0, 700 + 500 * s.boost, s.boost ? .05 : .22); L('nitroLow', s.boost ? .7 + .18 * s.boost : 0, 130 + 30 * s.boost, s.boost ? .04 : .25);
    const se = this.rec.sea; if (se) this.to(se.g.gain, s.sea * .4, .3); L('sea', (se ? .3 : 1) * s.sea * (.16 + .08 * Math.sin(now * .7) + .05 * Math.sin(now * 1.63)), 480, .3); L('city', s.city * .13, 260, .4);
    const dr = s.ground && (s.drift || s.spin || (s.brake && s.v > 16)); const tr = this.rec.tire; if (tr) { this.to(tr.g.gain, dr ? .34 : 0, dr ? .04 : .08); this.to(tr.s.playbackRate, .82 + .3 * k + .05 * Math.sin(now * 9), .05); } else this.to(this.screech.g.gain, dr ? .07 : 0, dr ? .05 : .09); L('smoke', dr ? .14 : 0, 2300); this.screech.o.forEach((o, i) => this.to(o.frequency, [861, 1093, 1327][i] * (.8 + .25 * k) + 26 * Math.sin(now * (17 + i * 5)), .02));
    if (s.forest > .4 && now - this.lastBird > .5 + Math.random() * 1.6) { this.lastBird = now; const b = 2600 + Math.random() * 1500; for (let i = 0; i < 3; i++) this.tone('sine', b * (1 + Math.random() * .2), b * .8, .07, .018, now + i * .1, this.sfx); }
    this.lastPost += s.v * dt; if (this.lastPost > 42) { this.lastPost -= 42; if (k > .5) this.burst(.17, 'bandpass', 600 + 900 * k, .13 * k, 1.1, .5); }
    // nhạc: càng nhanh càng dày và sáng
    const I = cl(k * .72 + (s.boost ? .22 + s.boost * .04 : 0) + (s.drift ? .08 : 0)); this.I += (I - this.I) * Math.min(1, dt * 1.6); this.to(this.musLP.frequency, s.ground ? 3200 + 11000 * this.I : 900, s.ground ? .15 : .1); if (this.cur) this.to(this.cur.g.gain, .66 + .16 * this.I, .3); else if (!this.want) this.music();
  }
  private tone(t: OscillatorType, f0: number, f1: number, dur: number, vol: number, at: number, to: AudioNode, atk = .005) { const o = this.c.createOscillator(), g = this.c.createGain(); o.type = t; o.frequency.setValueAtTime(f0, at); o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), at + dur); g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(vol, at + atk); g.gain.exponentialRampToValueAtTime(.0008, at + dur); o.connect(g); g.connect(to); o.start(at); o.stop(at + dur + .03); }
  private burst(dur: number, t: BiquadFilterType, f: number, vol: number, q = 1, sweep = 1, at = this.c.currentTime, to: AudioNode = this.sfx, atk = .004) { const s = this.c.createBufferSource(), b = this.c.createBiquadFilter(), g = this.c.createGain(); s.buffer = this.noise; b.type = t; b.Q.value = q; b.frequency.setValueAtTime(f, at); b.frequency.exponentialRampToValueAtTime(Math.max(20, f * sweep), at + dur); g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(vol, at + atk); g.gain.exponentialRampToValueAtTime(.0008, at + dur); s.connect(b); b.connect(g); g.connect(to); s.start(at, Math.random()); s.stop(at + dur + .03); }
  play(e: string, vol = 1) {
    const t = this.c.currentTime, S = vol < 1 ? this.gain(vol, this.sfx) : this.sfx; if (vol < 1) setTimeout(() => S.disconnect(), 3000);
    const hit = (v: number, rate: number) => { if (!this.sm?.crash) return; const s = this.c.createBufferSource(), g = this.gain(v, S); s.buffer = this.sm.crash; s.playbackRate.value = rate; s.connect(g); s.start(); };
    if (e === 'pick') [659, 988].forEach((f, i) => this.tone('square', f, f, .12, .07, t + i * .07, S));
    if (e === 'gun') { this.burst(.07, 'bandpass', 1500 + Math.random() * 500, .75, .8, .4, t, S); this.tone('square', 210, 70, .06, .16, t, S); }
    if (e === 'launch' || e === 'rocket') { const n = e === 'rocket' ? 3 : 1; for (let i = 0; i < n; i++) this.burst(.9, 'bandpass', 500, .7 / Math.sqrt(n), .7, 5, t + i * .07, S, .03); this.tone('sawtooth', 130, 52, .5, .22, t, S); }
    if (e === 'throw') { this.tone('sine', 300, 900, .3, .22, t, S); this.burst(.25, 'bandpass', 900, .3, 1.2, 2, t, S, .02); }
    if (e === 'splash' || e === 'trap') { this.burst(.5, 'lowpass', 1700, .9, .7, .25, t, S); for (let i = 0; i < 4; i++) this.tone('sine', 420 + i * 130, 760 + i * 170, .1, .13, t + .06 + i * .06, S); }
    if (e === 'wave') { this.tone('sine', 210, 30, .7, .9, t, S); this.burst(.6, 'bandpass', 420, .8, .7, 9, t, S); this.tone('sawtooth', 900, 90, .35, .1, t, S); }
    if (e === 'glide') { this.burst(1.2, 'bandpass', 420, .8, .8, 5, t, S, .15); [523, 784, 1047].forEach((f, i) => this.tone('triangle', f, f * 1.02, .4, .13, t + i * .08, S)); }
    if (e === 'burn') { this.burst(.7, 'bandpass', 700, .7, .8, .4, t, S, .02); }
    if (e === 'fell') { this.tone('sine', 700, 60, .8, .3, t, S); hit(.6, .7); }
    if (e === 'slip') { this.tone('sine', 1150, 260, .75, .2, t, S); this.tone('triangle', 900, 210, .75, .1, t, S); }
    if (e === 'ufo') for (let i = 0; i < 6; i++) this.tone('sine', i % 2 ? 940 : 620, i % 2 ? 620 : 940, .16, .15, t + i * .15, S);
    if (e === 'magnet') { this.tone('sawtooth', 90, 340, .9, .12, t, S, .1); this.tone('square', 180, 700, .9, .05, t, S, .1); }
    if (e === 'pad') { this.burst(.45, 'bandpass', 500, .7, .9, 7, t, S); this.tone('sawtooth', 240, 980, .3, .08, t, S); }
    if (e === 'roll1') this.tone('square', 1400, 1400, .025, .045, t, S); if (e === 'got') [784, 1175].forEach((f, i) => this.tone('square', f, f, .1, .08, t + i * .06, S));
    if (e === 'banana') { this.tone('square', 330, 220, .09, .12, t, S); this.tone('square', 220, 165, .1, .12, t + .1, S); }
    if (e === 'shield' || e === 'block') { this.tone('sine', 330, 990, .4, .22, t, S, .05); this.tone('triangle', 660, 1320, .45, .1, t + .05, S, .05); if (e === 'block') hit(.4, 1.8); }
    if (e === 'warn') for (let i = 0; i < 4; i++) this.tone('square', i % 2 ? 1180 : 880, i % 2 ? 1180 : 880, .11, .13, t + i * .13, S);
    if (e === 'boom' || e === 'blast') { hit(1, .45 + Math.random() * .15); this.tone('sine', 88, 22, .8, 1, t, S); this.burst(.9, 'lowpass', 2600, 1, .6, .12, t, S); }
    if (e === 'smash') { hit(.4, 1.3 + Math.random() * .6); this.burst(.12, 'bandpass', 900 + Math.random() * 900, .4, 1.2, .5); }
    if (e === 'bump') { hit(.6, 1.1 + Math.random() * .3); this.burst(.15, 'bandpass', 1400, .4, 1, .4); }
    if (e === 'wreck') { hit(1.4, .5); this.tone('sine', 70, 22, .9, 1, t, S); this.burst(.9, 'lowpass', 1800, .8, .6, .2); }
    if (e === 'crash' || e === 'takedown') { hit(1.1, .7 + Math.random() * .2); this.tone('sine', 95, 30, .45, .9, t, S); this.burst(.5, 'bandpass', 2600, .5, .7, .3); }
    if (e === 'takedown') [523, 784, 1047].forEach((f, i) => this.tone('triangle', f, f, .22, .14, t + .08 + i * .06, S));
    if (e === 'near') { this.burst(.4, 'bandpass', 1500, .6, 1.4, .35, t, S, .08); this.tone('sine', 1175, 1175, .16, .1, t, S); }
    if (e === 'nitro') { this.burst(.5, 'bandpass', 300, .8, .8, 9); this.tone('sine', 120, 42, .4, .5, t, S); }
    if (e === 'perfect') { this.burst(.6, 'bandpass', 500, .8, .8, 8); [659, 988, 1319].forEach((f, i) => this.tone('triangle', f, f, .35, .13, t + i * .05, S)); this.tone('sine', 140, 40, .5, .6, t, S); }
    if (e === 'shock') { this.tone('sine', 170, 26, 1.1, 1, t, S); this.burst(1.1, 'lowpass', 5200, .9, .7, .03); this.burst(.9, 'bandpass', 300, .7, .8, 12); this.tone('sawtooth', 220, 1760, .5, .08, t, S); }
    if (e === 'jump' || e === 'roll') { this.burst(.7, 'bandpass', 380, .5, .9, 4, t, S, .12); }
    if (e === 'roll' || e === 'spin') { this.burst(.45, 'bandpass', 1400, .35, 1.5, .35, t + .1, S, .12); this.burst(.45, 'bandpass', 1400, .3, 1.5, .35, t + .5, S, .12); }
    if (e === 'land') { this.tone('sine', 110, 34, .34, .9, t, S); this.burst(.22, 'lowpass', 900, .8, .7, .3); this.burst(.3, 'bandpass', 1900, .22, 2, .7, t + .03); }
    if (e === 'wall') { hit(.7, .95); this.burst(.4, 'bandpass', 1700, .9, .8, .3); this.tone('square', 190, 60, .2, .3, t, S); [2310, 3170, 4230].forEach(f => this.tone('sine', f, f * .98, .4, .035, t, S)); }
    if (e === 'exit') this.burst(.35, 'bandpass', 900, .9, .3, 3);
    if (e === 'bottle') [784, 1175, 1568].forEach((f, i) => this.tone('sine', f, f, .22, .16, t + i * .055, S));
    if (e === 'cut') [523, 784].forEach((f, i) => this.tone('triangle', f, f, .25, .14, t + i * .09, S));
    if (e === 'lap') [523, 659, 784, 1047].forEach((f, i) => this.tone('triangle', f, f, .4, .17, t + i * .1, S));
    if (e === 'count') this.tone('square', 440, 440, .16, .13, t, S); if (e === 'start') { this.tone('square', 880, 880, .5, .15, t, S); this.tone('triangle', 1760, 1760, .5, .1, t, S); }
  }
  /** Synthwave: Am F C G. Đệm luôn có, bass/trống/arp vào dần theo tốc độ. */
  private music() {
    const t = this.c.currentTime, sp = 60 / BPM / 4; if (this.nextStep < t - .3) { this.nextStep = t + .05; }
    while (this.nextStep < t + .22) {
      const at = this.nextStep, n = this.step, q = n % 16, bar = (n >> 4) % 4, I = this.I, root = [45, 41, 48, 43][bar], ch = [[57, 60, 64, 69], [57, 60, 65, 69], [55, 60, 64, 67], [55, 59, 62, 67]][bar], hz = (m: number) => 440 * 2 ** ((m - 69) / 12), M = this.musLP;
      if (!q) for (const m of ch.slice(0, 3)) for (const d of [-5, 6]) { const o = this.c.createOscillator(), g = this.c.createGain(); o.type = 'sawtooth'; o.frequency.value = hz(m); o.detune.value = d; g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(.021, at + .35); g.gain.setValueAtTime(.021, at + sp * 13); g.gain.linearRampToValueAtTime(0, at + sp * 17.5); o.connect(g); g.connect(M); o.start(at); o.stop(at + sp * 18); }
      if (I > .12 && q % 2 === 0) { const f = hz(root - 12 + (q === 14 ? 12 : 0)); this.tone('sawtooth', f, f, sp * 1.7, .085, at, M); this.tone('sine', f, f, sp * 1.8, .14, at, this.mus); }
      if (I > .4 && q % 4 === 0) { this.tone('sine', 150, 42, .22, .42, at, this.mus); this.burst(.012, 'highpass', 3000, .08, 1, 1, at, this.mus); }
      if (I > .5 && q % 8 === 4) { this.burst(.17, 'bandpass', 1900, .2, .7, .8, at, this.mus); this.tone('triangle', 220, 160, .1, .11, at, this.mus); }
      if (I > .3 && (q % 4 === 2 || I > .72)) this.burst(q % 4 === 2 ? .07 : .03, 'highpass', 7800, q % 4 === 2 ? .06 : .032, .8, 1, at, this.mus);
      if (I > .22) { const m = ch[[0, 2, 1, 3, 2, 1, 3, 2][n % 8]] + (I > .85 && q % 4 === 3 ? 24 : 12), f = hz(m), g = this.gain(1, M); g.connect(this.delay); this.tone('square', f, f, .13, .018 + .02 * I, at, g); }
      if (I > .86) { const l = [[0, 76], [6, 72], [8, 74], [12, 71]][[0, 6, 8, 12].indexOf(q)]; if (l) { const f = hz(l[1] + (bar === 1 ? 1 : 0) * 0); const g = this.gain(1, M); g.connect(this.delay); this.tone('sawtooth', f, f, sp * 3.4, .04, at, g, .03); } }
      this.nextStep += sp; this.step++;
    }
  }
}
const BPM = 120;
