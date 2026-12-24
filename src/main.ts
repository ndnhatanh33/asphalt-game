import * as T from 'three';
import './style.css';
import { main, cuts, cutNames, clamp, zoneAt } from './track.ts';
import { Street, dim } from './street.ts';
import { OUT } from './light.ts';
import { Car, PERFECT, START, type Ev } from './car.ts';
import { load, buildWorld, streetView, makeEnv, cull, sunDir } from './world.ts';

import { Post } from './post.ts';
import { Trail, Skids, glossy } from './fx.ts';
import { Audio, loadSamples } from './audio.ts';

const $ = (i: string) => document.getElementById(i)!;
const fmt = (t: number) => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`;
const store = { get: (k: string) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* bỏ qua */ } } };

async function boot() {
  const A = await load(f => { ($('bar').firstElementChild as HTMLElement).style.width = f * 100 + '%'; });
  await Promise.race([document.fonts.load('italic 800 96px Saira', 'ĐÀ NẴNG'), new Promise(r => setTimeout(r, 1500))]).catch(() => {});
  const R = new T.WebGLRenderer({ canvas: $('c') as HTMLCanvasElement, antialias: true, powerPreference: 'high-performance' });
  R.toneMapping = T.CustomToneMapping; R.toneMappingExposure = .98; R.shadowMap.enabled = true; R.shadowMap.type = T.PCFShadowMap;
  const S = new T.Scene(), cam = new T.PerspectiveCamera(62, 2, .3, 2400);
  S.environment = makeEnv(R, A); S.environmentIntensity = .85; S.fog = new T.Fog('#d8ab95', 160, 1250);
  const sun = new T.DirectionalLight('#ffc592', 3.4), fill = new T.HemisphereLight('#cfd9ff', '#b08a66', 1.7); S.add(sun, sun.target, fill);
  sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); Object.assign(sun.shadow.camera, { left: -62, right: 62, top: 62, bottom: -62, near: 10, far: 420 }); sun.shadow.autoUpdate = false; sun.shadow.bias = -.0012; sun.shadow.normalBias = .06;
  const W = buildWorld(S, A), post = new Post(R), street = new Street(), drawStreet = streetView(S, A, street);

  /* ---------- Xe ---------- */
  const glow = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d')!, g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, '#fff'); g.addColorStop(.3, '#ffffff70'); g.addColorStop(1, '#fff0'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new T.CanvasTexture(c); })();
  const sprite = (c: string, w: number, h: number, o: number) => { const m = new T.Sprite(new T.SpriteMaterial({ map: glow, color: c, blending: T.AdditiveBlending, transparent: true, opacity: o, depthWrite: false, fog: false })); m.scale.set(w, h, 1); return m; };
  const me = new T.Group(), body = new T.Group(), model = A.car, wheels: T.Object3D[] = []; body.position.y = .55; model.position.y = -.55; model.updateMatrixWorld(true); body.add(model); me.add(body); me.rotation.order = 'YXZ'; S.add(me);
  let paint!: T.MeshPhysicalMaterial, gloss!: ReturnType<typeof glossy>;
  model.traverse(o => {
    if (o.parent === model && /^wheel/.test(o.name)) { o.rotation.order = 'YXZ'; wheels.push(o); }
    if (!(o instanceof T.Mesh)) return; const m = o.material as T.MeshStandardMaterial;
    if (m.name === 'paint') { paint = new T.MeshPhysicalMaterial({ color: '#c20d12', metalness: .45, roughness: .3, clearcoat: 1, clearcoatRoughness: .015, envMapIntensity: 1.25 }); gloss = glossy(paint); o.material = paint; }
    if (m.name === 'glass') { m.envMapIntensity = 1.6; m.roughness = .02; } if (m.name === 'tail') { m.emissive.set('#ff0a08'); m.emissiveIntensity = 1.7; } if (m.name === 'head') m.emissiveIntensity = 6; if (m.name === 'rim') { m.color.set('#9aa0a8'); m.roughness = .18; }
  });
  const belly = new T.Mesh(new T.BoxGeometry(1.62, .05, 3.9), new T.MeshStandardMaterial({ color: '#14161a', roughness: .7 })); belly.position.set(0, .13, .05); model.add(belly);
  const tails = [-.6, .6].map(x => { const s = sprite('#ff2a14', 1.1, .55, .5); s.position.set(x, .2, 2.05); body.add(s); return s; });
  const blob = new T.Mesh(new T.PlaneGeometry(6, 8), new T.MeshBasicMaterial({ map: A.tex.shadow, transparent: true, depthWrite: false, color: 0, polygonOffset: true, polygonOffsetFactor: -4 })); blob.rotation.order = 'YXZ'; blob.rotation.x = -Math.PI / 2; const blobG = new T.Group(); blobG.add(blob); S.add(blobG);
  const flame = new T.Group(), fm: T.MeshBasicMaterial[] = [];
  for (const x of [-.2, .2]) { for (const [r, l] of [[.13, 1.9], [.06, 1.1]]) { const m = new T.MeshBasicMaterial({ transparent: true, opacity: .8, blending: T.AdditiveBlending, depthWrite: false, fog: false }), c = new T.Mesh(new T.ConeGeometry(r, l, 12, 1, true), m); c.rotation.x = Math.PI / 2; c.position.set(x, -.03, l / 2); fm.push(m); flame.add(c); } const s = sprite('#fff', 1.3, 1.3, .8); s.position.set(x, -.03, .15); flame.add(s); fm.push(s.material as any); }
  flame.position.set(0, -.09, 1.98); body.add(flame);
  const FC = [[1, 1, 1], [3.6, 1.7, .35], [4.4, 1.2, .2], [.5, 1.7, 5], [2.4, .8, 4.8]].map(c => new T.Color(...(c as [number, number, number])));
  // ánh đèn hắt xuống mặt đường
  const pool = new T.Mesh(new T.PlaneGeometry(4.6, 6.5), new T.MeshBasicMaterial({ map: glow, blending: T.AdditiveBlending, transparent: true, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -6 })); pool.rotation.x = -Math.PI / 2; pool.position.set(0, .01, 4); blobG.add(pool);
  const trails = [new Trail(.09), new Trail(.09)], skids = new Skids(); trails.forEach(t => S.add(t.mesh)); S.add(skids.mesh);
  const ring = new T.Mesh(new T.RingGeometry(.82, 1, 48), new T.MeshBasicMaterial({ transparent: true, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, fog: false })); ring.visible = false; S.add(ring); let ringT = 0; const ringC = new T.Color();
  const flare = sprite('#ffcf96', 420, 420, .28); S.add(flare);

  /* ---------- Hạt: khói lốp, tia lửa, bụi ---------- */
  const NP = 260, pp = new Float32Array(NP * 3), pc = new Float32Array(NP * 4), ps = new Float32Array(NP), P = Array.from({ length: NP }, () => ({ t: 0, T: 1, v: new T.Vector3(), s: 1, g: 0, grow: 0, a: 1 })); let pi = 0;
  const pg = new T.BufferGeometry(); pg.setAttribute('position', new T.BufferAttribute(pp, 3)); pg.setAttribute('col', new T.BufferAttribute(pc, 4)); pg.setAttribute('size', new T.BufferAttribute(ps, 1));
  const pm = new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { map: { value: glow }, H: { value: 400 } }, vertexShader: 'attribute vec4 col;attribute float size;uniform float H;varying vec4 c;void main(){c=col;vec4 p=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;gl_PointSize=min(size*H/-p.z,H*.4);}', fragmentShader: 'uniform sampler2D map;varying vec4 c;void main(){gl_FragColor=vec4(c.rgb,c.a*texture2D(map,gl_PointCoord).a);' + OUT + '}' });
  const parts = new T.Points(pg, pm); parts.frustumCulled = false; S.add(parts); const cc = new T.Color();
  const emit = (x: number, y: number, z: number, v: [number, number, number], col: string, s: number, life: number, g: number, grow: number, a: number) => { const i = pi++ % NP, p = P[i]; p.t = p.T = life; p.v.set(...v); p.s = s; p.g = g; p.grow = grow; p.a = a; pp.set([x, y, z], i * 3); cc.set(col); pc.set([cc.r, cc.g, cc.b, a], i * 4); };
  const tickParts = (dt: number) => { P.forEach((p, i) => { if (p.t <= 0) { ps[i] = 0; pc[i * 4 + 3] = 0; return; } p.t -= dt; p.v.y -= p.g * dt; pp[i * 3] += p.v.x * dt; pp[i * 3 + 1] += p.v.y * dt; pp[i * 3 + 2] += p.v.z * dt; p.s += p.grow * dt; ps[i] = p.s; pc[i * 4 + 3] = Math.max(0, p.t / p.T) * p.a; }); for (const k of ['position', 'col', 'size']) pg.attributes[k].needsUpdate = true; };
  /* vệt gió */
  const NL = 54, lp = new Float32Array(NL * 9), lg = new T.BufferGeometry(); lg.setAttribute('position', new T.BufferAttribute(lp, 3)); const L0 = Array.from({ length: NL }, () => ({ a: Math.random() * Math.PI * 2, r: 2.6 + Math.random() * 5, z: -Math.random() * 60 })), lm = new T.MeshBasicMaterial({ color: '#fff', transparent: true, opacity: 0, fog: false, depthWrite: false, side: T.DoubleSide }), lines = new T.Mesh(lg, lm); lines.frustumCulled = false; cam.add(lines); S.add(cam);

  /* ---------- Điều khiển ---------- */
  const car = new Car(); car.best = +(store.get('dn-best') ?? 0) || 0; const K = { l: 0, r: 0, b: 0, n: 0 }, tapped = { b: false, n: false };   // tapped: giữ lại cú chạm ngắn hơn 1 khung hình
  // Cả nửa trái màn hình là vùng lái. 'nút': bên trái/phải tâm cụm nút. 'kéo': ngón tay lệch bao nhiêu xe bẻ bấy nhiêu.
  const Z = $('zone'), LR = $('LR'), touch = new Map<number, { v: number; x0: number }>(); let drag = store.get('dn-ctl') === '1', an = 0; const buzz = (ms: number) => { try { navigator.vibrate?.(ms); } catch { /* bỏ qua */ } };
  const lrUp = () => { const t = [...touch.values()].pop(); an = t ? t.v : 0; $('L').classList.toggle('on', an < -.15); $('R').classList.toggle('on', an > .15); };
  const lrMove = (e: PointerEvent) => { const t = touch.get(e.pointerId)!; if (drag) { const d = e.clientX - t.x0, M = 46; if (Math.abs(d) > M) t.x0 = e.clientX - Math.sign(d) * M; const q = clamp(d / M, -1, 1); t.v = Math.abs(q) < .08 ? 0 : q; } else { const b = LR.getBoundingClientRect(); t.v = e.clientX < b.left + b.width / 2 ? -1 : 1; } lrUp(); };
  Z.onpointerdown = e => { Z.setPointerCapture(e.pointerId); touch.set(e.pointerId, { v: 0, x0: e.clientX }); lrMove(e); }; Z.onpointermove = e => { if (touch.has(e.pointerId)) lrMove(e); }; Z.onpointerup = Z.onpointercancel = e => { touch.delete(e.pointerId); lrUp(); };
  const ctl = () => $('ctl').textContent = 'Lái: ' + (drag ? 'kéo ngón tay' : 'nút bấm'); $('ctl').onclick = () => { drag = !drag; store.set('dn-ctl', drag ? '1' : '0'); ctl(); }; ctl();
  for (const [id, k] of [['B', 'b'], ['N', 'n']] as const) { const b = $(id); b.onpointerdown = e => { b.setPointerCapture(e.pointerId); K[k] = 1; tapped[k] = true; b.classList.add('on'); }; b.onpointerup = b.onpointercancel = () => { K[k] = 0; b.classList.remove('on'); }; }
  document.addEventListener('contextmenu', e => e.preventDefault()); document.addEventListener('gesturestart', e => e.preventDefault());
  const KM: Record<string, keyof typeof K> = { ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r', Space: 'b', ArrowDown: 'b', KeyS: 'b', ShiftLeft: 'n', ShiftRight: 'n', ArrowUp: 'n', KeyW: 'n' };
  addEventListener('keydown', e => { if (e.code === 'Escape') { if (run) stop(); return; } const k = KM[e.code]; if (k && run) { K[k] = 1; e.preventDefault(); } }); addEventListener('keyup', e => { const k = KM[e.code]; if (k) K[k] = 0; }); const clear = () => { K.l = K.r = K.b = K.n = 0; touch.clear(); lrUp(); }; addEventListener('blur', clear);

  /* ---------- Menu ---------- */
  let run = false, count = 0, started = false, au: Audio | null = null, ac_: AudioContext | null = null;
  const samples = loadSamples();
  const on = { mus: store.get('dn-mus') !== '0', sfx: store.get('dn-sfx') !== '0' };
  const vol = () => { $('mus').textContent = 'Nhạc: ' + (on.mus ? 'bật' : 'tắt'); $('sfx').textContent = 'Âm thanh: ' + (on.sfx ? 'bật' : 'tắt'); if (au) { au.mus.gain.value = on.mus ? 1.5 : 0; au.sfx.gain.value = on.sfx ? 1 : 0; } };
  for (const k of ['mus', 'sfx'] as const) $(k).onclick = () => { on[k] = !on[k]; store.set('dn-' + k, on[k] ? '1' : '0'); vol(); }; vol();
  const sound = () => { try { if (!ac_) { const n = navigator as any; if (n.audioSession) n.audioSession.type = 'playback'; ac_ = new AudioContext({ latencyHint: 'interactive' }); au = new Audio(ac_); vol(); samples.then(s => au!.use(s)); } ac_.resume().catch(() => {}); } catch (e) { console.warn('Không bật được âm thanh', e); } };
  const COL = [['#c20d12', 'Đỏ'], ['#f2a900', 'Vàng'], ['#e9edf0', 'Trắng'], ['#0c5fd0', 'Xanh dương'], ['#17181c', 'Đen']];
  const setCol = (i: number) => { paint.color.set(COL[i][0]); store.set('dn-col', '' + i); [...$('cols').children].forEach((b, j) => b.setAttribute('aria-pressed', '' + (i === j))); };
  COL.forEach(([c, n], i) => { const b = document.createElement('button'); b.id = 'col' + i; b.style.background = c; b.setAttribute('aria-label', 'Xe màu ' + n); b.onclick = () => setCol(i); $('cols').append(b); }); setCol(clamp(+(store.get('dn-col') ?? 0) || 0, 0, 4));
  const stop = () => { run = false; ac_?.suspend().catch(() => {}); clear(); $('mt').textContent = 'Tạm dừng'; $('go').textContent = 'Chạy tiếp'; $('again').hidden = false; $('menu').hidden = false; };
  const go = () => {
    $('menu').hidden = true; run = true; sound(); last = performance.now(); if (!started) { started = true; count = 3.2; }
    if (matchMedia('(pointer:coarse)').matches && document.fullscreenEnabled && !document.fullscreenElement) $('stage').requestFullscreen().then(() => (screen.orientation as any)?.lock?.('landscape')).catch(() => {});
  };
  $('pause').onclick = stop; $('go').onclick = go; $('again').onclick = () => { const b = car.best; car.reset(); street.reset(); car.best = b; started = false; snap = true; go(); };
  document.addEventListener('visibilitychange', () => { if (document.hidden && run) stop(); });
  const popup = (t: string) => { const p = $('pop'); p.textContent = t; p.style.opacity = '1'; clearTimeout(popT); popT = window.setTimeout(() => p.style.opacity = '0', 1100); }; let popT = 0;

  /* ---------- Chất lượng ---------- */
  // fx: hậu kỳ HDR đầy đủ (bloom, nhòe tốc độ). Không fx: vẽ thẳng ra màn hình, nhẹ hơn nhiều cho GPU tầm trung.
  const TIER = [{ dpr: 2, sh: true, aa: 4, fx: true }, { dpr: 1.6, sh: true, aa: 4, fx: true }, { dpr: 1.7, sh: true, aa: 0, fx: false }, { dpr: 1.45, sh: true, aa: 0, fx: false }, { dpr: 1.25, sh: true, aa: 0, fx: false }, { dpr: 1.1, sh: false, aa: 0, fx: false }, { dpr: .9, sh: false, aa: 0, fx: false }, { dpr: .75, sh: false, aa: 0, fx: false }], QN = ['tự động', 'đẹp nhất', 'mượt nhất'];
  const android = /Android/i.test(navigator.userAgent), AUTO = android ? 3 : 1; let tier = 0, mode = clamp(+(store.get('dn-q') ?? 0) || 0, 0, 2);
  const applyQ = () => { const t = TIER[tier]; R.setPixelRatio(Math.min(devicePixelRatio, t.dpr)); sun.castShadow = t.sh; shKey = ''; resize(); };
  const setMode = () => { tier = mode === 2 ? 5 : mode === 1 ? 0 : AUTO; $('q').textContent = 'Đồ họa: ' + QN[mode]; applyQ(); }; $('q').onclick = () => { mode = (mode + 1) % 3; store.set('dn-q', '' + mode); setMode(); draw(0); }; let shKey = '';
  let VW = 1, VH = 1; const resize = () => { VW = $('stage').clientWidth || 1; VH = $('stage').clientHeight || 1; R.setSize(VW, VH, false); const t = TIER[tier], k = R.getPixelRatio(); if (t.fx) post.resize(VW * k, VH * k, t.aa, true); else post.resize(2, 2, 0, false); { const a = $('map').getBoundingClientRect(), b = $('stage').getBoundingClientRect(); mapBox = { x: a.left - b.left, y: a.top - b.top, k: a.width / 180 }; } cam.aspect = VW / VH; pm.uniforms.H.value = VH * R.getPixelRatio(); };

  /* ---------- Bản đồ nhỏ ---------- */
  const mc = ($('map') as HTMLCanvasElement).getContext('2d')!, mm = (() => { const c = document.createElement('canvas'); c.width = c.height = 180; const x = c.getContext('2d')!; const line = (p: typeof main, col: string, w: number) => { x.strokeStyle = col; x.lineWidth = w; x.lineJoin = 'round'; x.beginPath(); for (let i = 0; i < p.n; i += 4) x.lineTo(...mp(p.x[i], p.z[i])); if (p.closed) x.closePath(); x.stroke(); }; line(main, '#0009', 11); cuts.forEach(c => line(c, '#ffca7a', 3)); line(main, '#fff', 5); const a = main.at(START); x.fillStyle = '#ff5a1f'; const q = mp(a.x, a.z); x.fillRect(q[0] - 7, q[1] - 2, 14, 4); return c; })();
  function mp(x: number, z: number): [number, number] { return [90 + (x - 270) * .115, 90 + (z + 100) * .115]; }

  mc.drawImage(mm, 0, 0); let mapBox = { x: 0, y: 0, k: 1 };
  // chỉ ghi vào HUD khi chữ thật sự đổi để trình duyệt khỏi dàn trang lại mỗi khung hình
  const shown: Record<string, string> = {}, put = (id: string, t: string) => { if (shown[id] !== t) { shown[id] = t; $(id).textContent = t; } }; let hud = 0;

  /* ---------- Vòng lặp ---------- */
  const say: Partial<Record<Ev, string>> = { roll: 'Lộn vòng!', spin: 'Xoay 360°', perfect: 'Nitro hoàn hảo!', shock: 'Nitro sốc!', bottle: '+ Nitro', near: 'Suýt chạm! + Nitro' };
  let combo = 0, comboT = 0, ts = 1, slow = 0, kick = 0, dist_ = 0, blurV = 0, side = 0, last = 0, snap = true, cy = 0, fov = 66, shake = 0, squash = 0, roll = 0, tm = 0, camY = 0; const sunV = new T.Vector3(); let stats = { calls: 0, triangles: 0 }; const cp = new T.Vector3(), look = new T.Vector3();
  function draw(dt: number) {
    tm += dt; const real = dt;
    // quay chậm rất ngắn khi vừa rời dốc (chơi mạng sẽ tắt phần này)
    slow = Math.max(0, slow - real); ts += ((slow > 0 ? .45 : 1) - ts) * Math.min(1, real * (slow > 0 ? 14 : 6)); dt *= ts; let left = dt;
    if (count > 0) { const a = Math.ceil(count - .2); count -= dt; const b = Math.ceil(count - .2); if (a !== b || a === 3 && count > 3) { popup(b > 0 ? '' + b : 'Chạy!'); au?.play(b > 0 ? 'count' : 'start'); } if (b > 0) left = 0; }
    const inp = { steer: clamp(K.r - K.l + an, -1, 1), brake: !!K.b || tapped.b, nitro: !!K.n || tapped.n }; tapped.b = tapped.n = false; const n = Math.max(1, Math.ceil(left * 120)); if (left > 0) for (let i = 0; i < n; i++) { car.step(left / n, inp); street.step(left / n, car); }
    for (const e of car.events.splice(0)) {
      if (say[e]) popup(say[e]!); au?.play(e); if (e === 'cut') popup(cutNames[cuts.indexOf(car.path)] ?? 'Đường tắt!');
      if (e === 'takedown') { combo++; popup(combo > 1 ? `Hạ gục x${combo}!` : 'Hạ gục!'); comboT = 5; shake = .8; slow = Math.max(slow, .16); kick = Math.max(kick, .5); buzz(45); } if (e === 'crash') { popup('Va chạm!'); shake = 1.1; buzz(80); } if (e === 'wall') buzz(30); if (e === 'land') buzz(20); if (e === 'smash') shake = Math.max(shake, .22);
      if (e === 'land') { squash = 1; shake = .7; for (let i = 0; i < 26; i++) { const a = Math.random() * 6.3; emit(car.x + Math.cos(a) * 1.2, car.y + .15, car.z + Math.sin(a) * 1.8, [Math.cos(a) * 5 + car.p.tx * car.v * .45, .6 + Math.random() * 1.6, Math.sin(a) * 5 + car.p.tz * car.v * .45], '#d9cbbf', 1, .7, 0, 4.5, .3); if (i < 14) emit(car.x + (Math.random() - .5) * 1.6, car.y + .1, car.z, [car.p.tx * car.v * .6 + (Math.random() - .5) * 12, 1 + Math.random() * 5, car.p.tz * car.v * .6 + (Math.random() - .5) * 12], '#ffb040', .2, .55, 14, 0, 1); } }
      if (e === 'jump' || e === 'roll') { slow = e === 'roll' ? .55 : .28; side = e === 'roll' ? (Math.sign(car.rolls) || 1) : 0; }
      if (e === 'nitro') { kick = .5; post.u.flash.value.setRGB(.25, .12, .03); } if (e === 'perfect') { kick = .8; ringT = 1; ringC.setRGB(.6, 2.4, 6); post.u.flash.value.setRGB(.05, .16, .4); } if (e === 'shock') { kick = 1.3; shake = .9; ringT = 1; ringC.setRGB(3.2, 1.2, 7); post.u.wob.value = 1; post.u.flash.value.setRGB(.3, .12, .6); }
      if (e === 'bottle') post.u.flash.value.setRGB(.02, .12, .22);
      if (e === 'wall') { shake = .7; const sd = Math.sign(car.p.d); for (let i = 0; i < 18; i++) emit(car.x - car.p.tz * sd, car.y + .4 + Math.random() * .4, car.z + car.p.tx * sd, [car.p.tx * car.v * .7 + (Math.random() - .5) * 9, Math.random() * 6, car.p.tz * car.v * .7 + (Math.random() - .5) * 9], '#ffc04a', .16, .5, 14, 0, 1); }
      if (e === 'lap') { popup(`Vòng ${car.lap - 1}: ${fmt(car.last)}`); store.set('dn-best', '' + car.best); }
    }
    // mảnh vỡ
    for (const q of street.hits.splice(0)) { const big = q.k === 'sedan' || q.k === 'van' || q.k === 'bus', C: Record<string, string[]> = { crate: ['#b07a42', '#7c5228'], stall: ['#ff8a2a', '#d02a20', '#ffc12e'], cone: ['#ff6a1a'], barrel: ['#ff6a1a', '#f4f1ea'], umb: ['#d02a20', '#f4f1ea'], barrier: ['#d02a20', '#f4f1ea'] }, c = C[q.k] ?? ['#ffb040', '#ffd98a', '#8a8f98']; for (let i = 0; i < (big ? 34 : 9); i++) emit(q.x, q.y, q.z, [car.p.tx * car.v * .7 + (Math.random() - .5) * 14, Math.random() * 8, car.p.tz * car.v * .7 + (Math.random() - .5) * 14], c[i % c.length], big ? .3 : .24, .7, 16, 0, 1); if (big) for (let i = 0; i < 8; i++) emit(q.x, q.y, q.z, [car.p.tx * car.v * .5 + (Math.random() - .5) * 6, 2, car.p.tz * car.v * .5 + (Math.random() - .5) * 6], '#6a6460', 1.4, .9, 0, 5, .35); }
    comboT -= dt; if (comboT < 0) combo = 0;
    const h = car.heading, fx = Math.sin(h), fz = -Math.cos(h);
    squash = Math.max(0, squash - dt * 4); shake = Math.max(0, shake - dt * 2); roll += ((car.drift ? -car.drift * .06 : car.steer * .035) - roll) * Math.min(1, dt * 7);
    me.position.set(car.x, car.y - Math.sin(squash * Math.PI) * .07, car.z); me.rotation.set(car.pitch, -h, 0); body.rotation.z = roll - car.roll; body.position.y = .55 + (car.rolls ? Math.sin(car.air / car.airT * Math.PI) * .5 : 0);
    for (const w of wheels) { w.rotation.x -= car.v * dt / .384; if (w.name.startsWith('wheelF')) w.rotation.y = car.drift ? car.drift * .35 : -car.steer * .3; }
    blobG.position.set(car.x, car.p.y + .035, car.z); blobG.rotation.y = -h; (blob.material as T.MeshBasicMaterial).opacity = clamp(1 - (car.y - car.p.y) / 7, .15, 1) * (sun.castShadow ? .75 : 1);
    tails.forEach(t => (t.material as T.SpriteMaterial).opacity = K.b ? 1 : .45);
    flame.visible = car.boost > 0; if (car.boost) { fm.forEach((m, i) => { if (i % 3 !== 1) m.color.copy(FC[car.boost]); }); const l = [0, .95, 1.2, 1.55, 2.3][car.boost]; flame.scale.set(1, 1, l * (1 + Math.sin(tm * 70) * .1)); }
    gloss.uS.value += car.v * dt; gloss.uF.value.set(fx, 0, fz);
    { const m = pool.material as T.MeshBasicMaterial, d = clamp(1 - (car.y - car.p.y) / 5, 0, 1); if (car.boost) m.color.copy(FC[car.boost]).multiplyScalar(.07 * d * (.85 + .15 * Math.sin(tm * 60))); else m.color.setRGB(.09 * d * (K.b ? 2 : 1), .01 * d, .006 * d); }
    if (dt > 0) { const a = car.boost ? 1 : 0, rx = -fz, rz = fx, o = new T.Vector3(); trails.forEach((t, i) => { o.set(i ? .82 : -.82, .2, 1.98); body.updateWorldMatrix(true, false); body.localToWorld(o); t.mat.uniforms.c.value.copy(car.boost > 2 ? FC[car.boost] : FC[2]).multiplyScalar(car.boost ? .3 : .16); t.push(o.x, o.y, o.z, rx, rz, a); }); skids.add(car, car.ground && !car.onDirt && (!!car.drift || car.spin > 0), h); }
    ringT = Math.max(0, ringT - dt * 1.7); ring.visible = ringT > 0; if (ringT > 0) { const k = 1 - ringT; ring.position.set(car.x - fx * (2.5 - k * 3), car.y + .7, car.z - fz * (2.5 - k * 3)); ring.rotation.y = -h; ring.scale.setScalar(.6 + k * 9); (ring.material as T.MeshBasicMaterial).color.copy(ringC).multiplyScalar(ringT * ringT); }
    // hạt
    if (dt > 0 && left > 0) {
      const rear = (sd: number) => [car.x - fx * 1.4 + -fz * sd * .85, car.y + .15, car.z - fz * 1.4 + fx * sd * .85] as const;
      if (car.ground && (car.drift || car.spin > 0)) for (const sd of [-1, 1]) emit(...rear(sd), [car.p.tx * car.v * .25 + (Math.random() - .5) * 2, 1 + Math.random(), car.p.tz * car.v * .25 + (Math.random() - .5) * 2], '#efe4dc', .9, .7, 0, 3.4, .3);
      if (car.boost && Math.random() < .8) { const c = FC[car.boost], q = Math.max(c.r, c.g, c.b); emit(car.x - fx * 2.4, car.y + .5, car.z - fz * 2.4, [car.p.tx * car.v * .55 + (Math.random() - .5) * 7, (Math.random() - .3) * 5, car.p.tz * car.v * .55 + (Math.random() - .5) * 7], '#' + new T.Color(c.r / q, c.g / q, c.b / q).getHexString(), .22, .45, 5, 0, 1); }
      if (car.ground && car.onDirt) emit(...rear(Math.random() < .5 ? -1 : 1), [(Math.random() - .5) * 3, 1.5, (Math.random() - .5) * 3], '#a98660', 1, .8, 0, 3.5, .34);
    }
    tickParts(dt);
    W.cans.forEach((c, i) => { c.visible = car.taken[i] <= 0; c.rotation.y = tm * 2.5; c.position.y = bottlesY[i] + Math.sin(tm * 3 + i) * .12; });
    W.sea.value = tm;
    // camera
    const target = car.course + car.slip * .25; if (snap) { cy = target; camY = car.y; } cy += Math.atan2(Math.sin(target - cy), Math.cos(target - cy)) * Math.min(1, dt * 6); camY += (car.y - camY) * Math.min(1, dt * (car.ground ? 16 : 7)); snap = false;
    const port = cam.aspect < 1, bo = [0, 9, 13, 17, 26][car.boost]; kick = Math.max(0, kick - real * 1.6); dist_ += (((port ? 7.4 : 5.9) + (car.ground ? 0 : 1.9) + bo * .035 + kick * 1.1) - dist_) * Math.min(1, real * 5 || 1); const dist = dist_, high = (port ? 2.7 : 1.85) + (car.ground ? 0 : .25); fov += ((62 + bo + clamp(car.v - 35, 0, 60) * .22 + kick * 7) - fov) * Math.min(1, real * 4 || 1); side += (0 - side) * Math.min(1, real * (car.ground ? 3 : .7)); cam.fov = fov + (port ? 8 : 0); cam.updateProjectionMatrix();
    const j = shake * .13 + (car.ground ? clamp((car.v - 55) / 60, 0, 1) * .018 : 0) + (car.boost ? .006 * car.boost * car.boost * .5 : 0), orb = car.ground ? side * .25 : side * .55; cy += orb; cp.set(car.x - Math.sin(cy) * dist + (Math.random() - .5) * j, camY + high + (Math.random() - .5) * j, car.z + Math.cos(cy) * dist); cam.position.copy(cp); cy -= orb; look.set(car.x + Math.sin(cy) * 8, camY + .85 + car.pitch * 3, car.z - Math.cos(cy) * 8); cam.lookAt(look); cam.rotateZ(roll * .35);
    lm.opacity += ((car.boost ? .12 + car.boost * .1 : clamp((car.v - 58) / 80, 0, .12)) - lm.opacity) * Math.min(1, dt * 5); lines.visible = lm.opacity > .01; if (lines.visible) { L0.forEach((l, i) => { l.z += car.v * 1.4 * dt; if (l.z > 0) l.z -= 60; const c = Math.cos(l.a), q = Math.sin(l.a), x = c * l.r, y = q * l.r * .7, w = .014, ln = 2 + car.v * .05; lp.set([x - q * w, y + c * w, l.z, x + q * w, y - c * w, l.z, x, y, l.z - ln], i * 9); }); lg.attributes.position.needsUpdate = true; }
    W.dome.position.copy(cam.position); flare.position.copy(cam.position).add(new T.Vector3(Math.sin(38 * Math.PI / 180), .16, -Math.cos(38 * Math.PI / 180)).multiplyScalar(1500));
    // bóng đổ đi theo xe, khóa theo lưới texel để khỏi rung
    const tx = Math.round((car.x + Math.sin(cy) * 34) / 14) * 14, tz = Math.round((car.z - Math.cos(cy) * 34) / 14) * 14; if (shKey !== tx + ',' + tz) { shKey = tx + ',' + tz; sun.target.position.set(tx, Math.round(car.p.y), tz); sun.position.copy(sun.target.position).addScaledVector(sunDir, 200); sun.shadow.needsUpdate = true; }
    cull(car.x, car.z); drawStreet(car.x, car.z, Math.sin(cy), -Math.cos(cy)); const dk = car.path === main ? dim(car.p.s) : 0; paint.envMapIntensity = 1.25 - .95 * dk; gloss.uA.value = 1 + 2.4 * dk; fill.intensity = 1.7 - .7 * dk; flare.visible = dk < .5;
    const U = post.u; U.time.value = tm % 10; blurV += ((car.boost ? .07 + car.boost * .035 : clamp((car.v - 50) / 400, 0, .05)) + kick * .06 - blurV) * Math.min(1, real * 5 || 1); U.blur.value = blurV; U.ca.value = (car.boost > 2 ? .005 : car.boost ? .0025 : 0) + kick * .004; U.flash.value.multiplyScalar(Math.exp(-real * 5)); U.wob.value = Math.max(0, U.wob.value - real * 1.6);
    const sv = sunV.set(Math.sin(38 * Math.PI / 180), .16, -Math.cos(38 * Math.PI / 180)).multiplyScalar(1500).add(cam.position).project(cam); U.sun.value.set(sv.x * .5 + .5, sv.y * .5 + .5, sv.z < 1 && Math.abs(sv.x) < 1.5 && Math.abs(sv.y) < 1.5 ? clamp(1.5 - Math.max(Math.abs(sv.x), Math.abs(sv.y)), 0, 1) : 0);
    if (TIER[tier].fx) stats = post.render(S, cam); else { R.setRenderTarget(null); R.render(S, cam); stats = { calls: R.info.render.calls, triangles: R.info.render.triangles }; }
    const zn = car.path === main ? zoneAt(car.p.s) : car.path === cuts[1] ? 'biển' : 'rừng'; if (au && real > 0) au.update({ v: count > .2 ? 0 : car.v, boost: car.boost, drift: !!car.drift, spin: car.spin > 0, ground: car.ground, brake: !!K.b, dirt: car.onDirt, sea: zn === 'biển' || zn === 'cầu Rồng' ? 1 : zn === 'Cầu Vàng' ? .5 : 0, city: zn === 'phố' || zn === 'đèn lồng' ? 1 : 0, forest: zn === 'rừng' || zn === 'núi đá' || zn === 'ven biển' ? 1 : 0 }, real);
    // HUD
    hud -= real; if (hud <= 0) { hud = .08; put('kmh', '' + Math.round(car.v * 3.9)); put('lapn', 'Vòng ' + car.lap); put('lapt', fmt(car.lapT)); put('best', car.best ? 'Tốt nhất ' + fmt(car.best) : ''); }
    const nb = $('nbar'); if (nb.className !== 'b' + car.boost) nb.className = 'b' + car.boost; (nb.firstElementChild as HTMLElement).style.transform = `scaleX(${car.nitro})`; $('N').classList.toggle('low', !car.boost && car.nitro < .08); $('N').classList.toggle('now', car.boost === 1 && car.boostT > PERFECT[0] - .03 && car.boostT < PERFECT[1]);
const q = mp(car.x, car.z), bx = mapBox; $('dot').style.transform = `translate(${(bx.x + q[0] * bx.k).toFixed(1)}px,${(bx.y + q[1] * bx.k).toFixed(1)}px)`;
  }
  const bottlesY = W.cans.map(c => c.position.y);
  new ResizeObserver(() => { resize(); draw(0); }).observe($('stage')); setMode(); draw(0); $('msg').remove(); $('menu').hidden = false;
  // màn 120/144 Hz chỉ cần vẽ 60 lần: bỏ bớt khung hình cho máy mát và nhịp đều
  let fr = 0, ac = 0, bad = 0, pt = 0, hz = 60, skip = 0; const iv: number[] = [];
  const loop = (t: number) => {
    requestAnimationFrame(loop); if (iv.length < 40) { iv.push(t - pt); if (iv.length === 40) { const m = iv.slice(5).sort((a, b) => a - b)[8]; hz = m > 2 ? 1000 / m : 60; } } pt = t;
    if (!run) return; const n = Math.max(1, Math.floor((hz + 6) / 60)); if (++skip % n) return; const dt = (t - last) / 1000; last = t; if (dt <= 0) return; draw(Math.min(.05, dt)); fr++; ac += dt;
    if (ac > 1) { const f = fr / ac; put('fps', Math.round(f) + ' FPS'); bad = f < 42 ? bad + 2 : f < 56 ? bad + 1 : 0; if (mode === 0 && bad >= 2 && tier < TIER.length - 1) { tier += f < 34 && tier < TIER.length - 2 ? 2 : 1; bad = -1; applyQ(); } fr = ac = 0; }
  }; requestAnimationFrame(loop);
  if (import.meta.env.DEV || location.hash === '#debug') (window as any).__g = { car, draw, R, cam, main, cuts, street, K, tier: (t: number) => { mode = 1; tier = t; applyQ(); }, loadSamples, setSnap: () => { snap = true; trails.forEach(t => t.clear()); }, stats: () => stats, post, au: () => au, Audio, S, FXC: FC, scene: S };
}
boot().catch(e => { console.error(e); const m = $('txt'); if (m) m.textContent = 'Không tải được game. Hãy tải lại trang.'; });
