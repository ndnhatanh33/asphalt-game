import * as T from 'three';
import './style.css';
import { map, main, view, cuts, forks, live, setMap, clamp, zoneOn, streetAt, START, type MapId } from './track.ts';
import { Chaos, KIND } from './chaos.ts';
import { chaosView } from './chaosview.ts';
import { MAPS, ZI, city } from './maps.ts';
import { mood, MOOD_NAMES, type Mood, type MoodId } from './mood.ts';
import { Race, LEVELS } from './race.ts';
import { Street, dim } from './street.ts';
import { OUT, setLite, carMat } from './light.ts';
import { MODELS, carBody } from './cars.ts';
import { Arms, ITEM, ITEMS, type Item } from './arms.ts';
import { armsView } from './armsview.ts';
import { p2pRoom } from './p2p.ts';
import { Net, PACE, type Cfg, type NetEv, type RoomLike, type Saved } from './net.ts';
import { Car, STOCK, PERFECT, pilot, wantDrift, type Ev } from './car.ts';
import { CARMAT, load, loadMap, buildWorld, streetView, rivalView, merged, release, drop, refill, makeEnv, cull } from './world.ts';

import { drawn } from './tex.ts';
import { Post } from './post.ts';
import { Trail, Skids, glossy } from './fx.ts';
import { Audio, loadSamples } from './audio.ts';

const $ = (i: string) => document.getElementById(i)!;
/** Tốc độ chung của cuộc đua: 0,8 nghĩa là mọi thứ chạy bằng 80% bản đầu, vật lý và cân bằng giữ nguyên. Kỷ lục lưu theo giờ mô phỏng, khi hiện thì đổi ra giây thật. */
const fmt = (s: number, t = s / PACE) => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`;
const store = { get: (k: string) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* bỏ qua */ } } };

async function boot() {
  const progress = (f: number) => { ($('bar').firstElementChild as HTMLElement).style.width = f * 100 + '%'; };
  const A = await load(f => progress(f * .6));
  await Promise.race([document.fonts.load('italic 800 96px Saira', 'ĐÀ NẴNG'), new Promise(r => setTimeout(r, 1500))]).catch(() => {});
  const R = new T.WebGLRenderer({ canvas: $('c') as HTMLCanvasElement, antialias: true, powerPreference: 'high-performance' });
  R.toneMapping = T.CustomToneMapping; R.toneMappingExposure = .98; R.shadowMap.enabled = true; R.shadowMap.type = T.PCFShadowMap;
  const S = new T.Scene(), cam = new T.PerspectiveCamera(62, 2, .3, 2400);
  const sun = new T.DirectionalLight('#ffc592', 3.4), fill = new T.HemisphereLight('#cfd9ff', '#b08a66', 1.7), beam = new T.SpotLight('#fff0d2', 46, 110, .5, .75, 1); S.add(sun, sun.target, fill, beam, beam.target);
  sun.shadow.mapSize.set(1024, 1024); Object.assign(sun.shadow.camera, { left: -62, right: 62, top: 62, bottom: -62, near: 10, far: 420 }); sun.shadow.autoUpdate = false; sun.shadow.bias = -.0012; sun.shadow.normalBias = .06;
  const post = new Post(R);

  /* ---------- Xe ---------- */
  const glow = drawn(64, 64, x => { const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, '#fff'); g.addColorStop(.3, '#ffffff70'); g.addColorStop(1, '#fff0'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); });
  const sprite = (c: string, w: number, h: number, o: number) => { const m = new T.Sprite(new T.SpriteMaterial({ map: glow, color: c, blending: T.AdditiveBlending, transparent: true, opacity: o, depthWrite: false, fog: false })); m.scale.set(w, h, 1); return m; };
  const me = new T.Group(), body = new T.Group(), model = A.car, wheels: T.Object3D[] = []; body.position.y = .55; model.position.y = -.55; model.updateMatrixWorld(true); body.add(model); me.add(body); me.rotation.order = 'YXZ'; S.add(me);
  let paint!: T.MeshPhysicalMaterial, gloss!: ReturnType<typeof glossy>;
  model.traverse(o => {
    if (o.parent === model && /^wheel/.test(o.name)) { o.rotation.order = 'YXZ'; wheels.push(o); }
    if (!(o instanceof T.Mesh)) return; const m = o.material as T.MeshStandardMaterial;
    if (m.name === 'paint') { paint = new T.MeshPhysicalMaterial({ color: '#c20d12', metalness: .45, roughness: .3, clearcoat: 1, clearcoatRoughness: .015, envMapIntensity: 1.25 }); gloss = glossy(paint); o.material = paint; }
    if (m.name === 'glass') { m.envMapIntensity = 1.6; m.roughness = .02; } if (m.name === 'tail') { m.emissive.set('#ff0a08'); m.emissiveIntensity = 1.7; } if (m.name === 'head') m.emissiveIntensity = 6; if (m.name === 'rim') { m.color.set('#9aa0a8'); m.roughness = .18; }
  });
  // gộp phụ tùng: từ 21 lệnh vẽ còn 7
  { const pm = carMat(new T.MeshStandardMaterial({ roughness: .32, metalness: .3, side: T.DoubleSide })), rest = new T.Group(), one = (g: T.Object3D) => new T.Mesh(merged(g), pm); model.updateMatrixWorld(true);
    const belly = new T.Mesh(new T.BoxGeometry(1.62, .05, 3.9), new T.MeshStandardMaterial({ color: '#14161a' })); belly.position.set(0, .13, .05); rest.add(belly);
    const inv = model.matrixWorld.clone().invert(), take: T.Mesh[] = []; model.traverse(o => { if (o instanceof T.Mesh && !wheels.some(w => { for (let q: T.Object3D | null = o; q; q = q.parent) if (q === w) return true; return false; }) && !['paint', 'glass'].includes((o.material as T.Material).name) && o.material !== paint) take.push(o); });
    for (const o of take) { const c = new T.Mesh(o.geometry, o.material); c.matrixAutoUpdate = false; c.matrix.multiplyMatrices(inv, o.matrixWorld); rest.add(c); o.removeFromParent(); } model.add(one(rest));
    for (const w of wheels) { const h = new T.Group(); for (const c of [...w.children, ...(w instanceof T.Mesh ? [new T.Mesh(w.geometry, w.material)] : [])]) h.add(c); const m = one(h); if (w instanceof T.Mesh) { w.geometry = m.geometry; w.material = pm; } else w.add(m); } }
  // các mẫu khác: thân dựng bằng công thức khi được chọn lần đầu, bánh dùng chung; vẫn 3 lệnh vẽ cho thân
  const kits: T.Object3D[][] = [model.children.filter(o => !/^wheel/.test(o.name))], glassM = (() => { let g!: T.Material; model.traverse(o => { if (o instanceof T.Mesh && (o.material as T.Material).name === 'glass') g = o.material as T.Material; }); return g; })(), partM = (kits[0].at(-1) as T.Mesh).material as T.Material;
  const wheel0 = wheels.map(w => ({ p: w.position.clone(), s: w.scale.clone() })); let kind = 0;
  const setCar = (i: number) => {
    i = MODELS[i] ? i : 0; const m = MODELS[i]; if (!kits[i]) { const g = carBody(m, CARMAT, true), part: Record<string, T.Group> = {}; for (const o of [...g.children] as T.Mesh[]) { const n = (o.material as T.Material).name, k = n === 'paint' || n === 'glass' ? n : 'rest'; (part[k] ??= new T.Group()).add(o); } kits[i] = Object.entries(part).map(([k, q]) => { const b = new T.Mesh(merged(q), k === 'paint' ? paint : k === 'glass' ? glassM : partM); b.castShadow = true; model.add(b); return b; }); }
    kits.forEach((l, j) => l.forEach(o => { o.visible = i === j; })); kind = i; const [zf, zr, r, x] = m.axle;
    wheels.forEach((w, j) => { const o = wheel0[j]; w.scale.copy(o.s).multiplyScalar(r / .384); if (i) w.position.set(Math.sign(o.p.x) * x, r, w.name.startsWith('wheelF') ? zf : zr); else w.position.copy(o.p); });
    const end = i ? m.top.at(-1)! : [1.95, .85], ex = !i || m.extra === 'hyper' ? .2 : m.wide.at(-1)![1] * .55; tails.forEach((t, j) => t.position.set((j ? 1 : -1) * (i ? .7 : .6), end[1] - .1 - .55 + (i ? 0 : .0), end[0] + .1)); flame.children.forEach((c, j) => { c.position.x = j < 3 ? -ex : ex; }); flame.position.set(0, i ? m.sill.at(-1)![1] + .05 - .55 : -.09, i ? end[0] + .1 : 1.98);
  };
  const tails = [-.6, .6].map(x => { const s = sprite('#ff2a14', 1.1, .55, .5); s.position.set(x, .2, 2.05); body.add(s); return s; });
  const blob = new T.Mesh(new T.PlaneGeometry(6, 8), new T.MeshBasicMaterial({ map: A.tex.shadow, transparent: true, depthWrite: false, color: 0, polygonOffset: true, polygonOffsetFactor: -4 })); blob.rotation.order = 'YXZ'; blob.rotation.x = -Math.PI / 2; const blobG = new T.Group(); blobG.add(blob); S.add(blobG);
  const flame = new T.Group(), fm: T.MeshBasicMaterial[] = [];
  for (const x of [-.2, .2]) { for (const [r, l] of [[.13, 1.9], [.06, 1.1]]) { const m = new T.MeshBasicMaterial({ transparent: true, opacity: .8, blending: T.AdditiveBlending, depthWrite: false, fog: false }), c = new T.Mesh(new T.ConeGeometry(r, l, 12, 1, true), m); c.rotation.x = Math.PI / 2; c.position.set(x, -.03, l / 2); fm.push(m); flame.add(c); } const s = sprite('#fff', 1.3, 1.3, .8); s.position.set(x, -.03, .15); flame.add(s); fm.push(s.material as any); }
  flame.position.set(0, -.09, 1.98); body.add(flame);
  const FC = [[1, 1, 1], [3.6, 1.7, .35], [4.4, 1.2, .2], [.5, 1.7, 5], [2.4, .8, 4.8]].map(c => new T.Color(...(c as [number, number, number])));
  // ánh đèn hắt xuống mặt đường
  const pool = new T.Mesh(new T.PlaneGeometry(4.6, 6.5), new T.MeshBasicMaterial({ map: glow, blending: T.AdditiveBlending, transparent: true, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -6 })); pool.rotation.x = -Math.PI / 2; pool.position.set(0, .01, 4); blobG.add(pool);
  const trails = [new Trail(.09), new Trail(.09)], skids = new Skids(); trails.forEach(t => S.add(t.mesh)); S.add(skids.mesh);
  const ring = new T.Mesh(new T.RingGeometry(.82, 1, 48), new T.MeshBasicMaterial({ transparent: true, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, fog: false })); ring.visible = false; ring.frustumCulled = false; S.add(ring); let ringT = 0; const ringC = new T.Color();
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
  const car = new Car(), K = { l: 0, r: 0, b: 0, n: 0 }, tapped = { b: false, n: false };   // tapped: giữ lại cú chạm ngắn hơn 1 khung hình
  // Cả nửa trái màn hình là vùng lái. 'nút': bên trái/phải tâm cụm nút. 'kéo': ngón tay lệch bao nhiêu xe bẻ bấy nhiêu.
  const Z = $('zone'), LR = $('LR'), touch = new Map<number, { v: number; x0: number }>(); let lrC = 0, lrW = 1, drag = store.get('dn-ctl') === '1', an = 0; const buzz = (ms: number) => { try { navigator.vibrate?.(ms); } catch { /* bỏ qua */ } };
  const lrUp = () => { const t = [...touch.values()].pop(); an = t ? t.v : 0; $('L').classList.toggle('on', an < -.15); $('R').classList.toggle('on', an > .15); };
  let sx = 0, sv = 0; const smoothSteer = (to: number, dt: number) => { const w = Math.abs(to) > Math.abs(sx) || to * sx < 0 ? 17 : 21, a = w * w * (to - sx) - 2 * w * sv; sv += a * dt; sx = clamp(sx + sv * dt, -1, 1); if (!to && Math.abs(sx) < .004) sx = sv = 0; return sx; };
  // càng xa tâm cụm nút càng bẻ nhiều, nên trượt ngón qua lại không bị giật
  const lrMove = (e: PointerEvent) => { const t = touch.get(e.pointerId)!; if (drag) { const d = e.clientX - t.x0, M = 46; if (Math.abs(d) > M) t.x0 = e.clientX - Math.sign(d) * M; const q = clamp(d / M, -1, 1); t.v = Math.abs(q) < .08 ? 0 : q; } else { const q = (e.clientX - lrC) / lrW; t.v = Math.sign(q || 1) * Math.min(1, .35 + Math.abs(q) * 2.6); } lrUp(); };
  Z.onpointerdown = e => { const b = LR.getBoundingClientRect(); lrC = b.left + b.width / 2; lrW = b.width; Z.setPointerCapture(e.pointerId); touch.set(e.pointerId, { v: 0, x0: e.clientX }); lrMove(e); }; Z.onpointermove = e => { if (touch.has(e.pointerId)) lrMove(e); }; Z.onpointerup = Z.onpointercancel = e => { touch.delete(e.pointerId); lrUp(); };
  const ctl = () => $('ctl').textContent = 'Lái: ' + (drag ? 'kéo ngón tay' : 'nút bấm'); $('ctl').onclick = () => { drag = !drag; store.set('dn-ctl', drag ? '1' : '0'); ctl(); }; ctl();
  for (const [id, k] of [['B', 'b'], ['N', 'n']] as const) { const b = $(id); b.onpointerdown = e => { b.setPointerCapture(e.pointerId); K[k] = 1; tapped[k] = true; b.classList.add('on'); }; b.onpointerup = b.onpointercancel = () => { K[k] = 0; b.classList.remove('on'); }; }
  let shoot = false, flip = false; { const b = $('F'); b.onpointerdown = e => { b.setPointerCapture(e.pointerId); const r = b.getBoundingClientRect(); if (b.querySelector('.nx') && e.clientX < r.left + 28 && e.clientY < r.top + 32) flip = true; else shoot = true; b.classList.add('on'); }; b.onpointerup = b.onpointercancel = () => b.classList.remove('on'); }
  document.addEventListener('contextmenu', e => e.preventDefault()); document.addEventListener('gesturestart', e => e.preventDefault());
  const KM: Record<string, keyof typeof K> = { ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r', Space: 'b', ArrowDown: 'b', KeyS: 'b', KeyN: 'n', ShiftLeft: 'n', ShiftRight: 'n', ArrowUp: 'n', KeyW: 'n' };
  const KB: Record<string, string> = { b: 'B', n: 'N' };
  addEventListener('keydown', e => { if (e.ctrlKey || e.altKey || e.metaKey) return; if (e.code === 'Escape') { if (run) stop(); return; } if (run && !e.repeat && (e.code === 'KeyM' || e.code === 'KeyF' || e.code === 'KeyE' || e.code === 'Enter')) { shoot = true; $('F').classList.add('on'); setTimeout(() => $('F').classList.remove('on'), 120); e.preventDefault(); return; } if (run && !e.repeat && e.code === 'KeyQ') { flip = true; return; } const k = KM[e.code]; if (k && run) { K[k] = 1; if (!e.repeat && (k === 'b' || k === 'n')) tapped[k] = true; if (KB[k]) $(KB[k]).classList.add('on'); e.preventDefault(); } }); addEventListener('keyup', e => { const k = KM[e.code]; if (k) { K[k] = 0; if (KB[k]) $(KB[k]).classList.remove('on'); } }); const clear = () => { for (const i of ['B', 'N', 'F']) $(i).classList.remove('on'); K.l = K.r = K.b = K.n = 0; touch.clear(); lrUp(); }; addEventListener('blur', clear);

  /* ---------- Lưu trữ ---------- */
  const UP = [['Tốc độ tối đa', 'top'], ['Gia tốc', 'acc'], ['Độ bám khi vào cua', 'grip'], ['Bình nitro', 'tank']] as const, MAXUP = 5, price = (l: number) => [300, 500, 800, 1200, 1800][l];
  const save: { coins: number; up: number[]; best: Record<string, number>; rank: Record<string, number>; map: MapId; mood: MoodId; mode: number; level: number; laps: number; bots: number; nbots: number } = { coins: 300, up: [0, 0, 0, 0], best: {}, rank: {}, map: 'rdn', mood: 'dusk', mode: 3, level: 1, laps: 1, bots: 5, nbots: 3 };
  try { Object.assign(save, JSON.parse(store.get('vn-save') ?? '{}')); } catch { /* dữ liệu hỏng thì dùng mặc định */ } if (!Object.hasOwn(MAPS, save.map)) save.map = 'rdn'; if (!(save.mood in MOOD_NAMES)) save.mood = 'dusk'; if (store.get('vn-duong') !== '2') { for (const k of ['dn', 'hv', 'hcm', 'ct', 'dl', 'rct'] as MapId[]) delete save.best[k]; store.set('vn-duong', '2'); store.set('vn-save', JSON.stringify(save)); } save.bots = clamp(Math.round(+save.bots) || 5, 1, 5); save.nbots = clamp(Math.round(+save.nbots) || 0, 0, 4);
  /** Cài đặt của trận đang chạy: chơi một mình thì chính là save, chơi mạng thì do chủ phòng gửi. */
  let cur: { map: MapId; mood: MoodId; mode: number; level: number; laps: number; bots: number } = save;
  let net: Net | null = null, sim = 0, cd = 9; const online = () => !!net && net.live && race?.net === net;
  const keep = () => store.set('vn-save', JSON.stringify(save));
  const tune = () => { car.stats = net?.role! >= 0 ? { ...STOCK } : { top: save.up[0] * 1.1, acc: 1 + save.up[1] * .08, grip: 1 + save.up[2] * .035, tank: 1 + save.up[3] * .1 }; };

  /* ---------- Dựng màn đua ---------- */
  let envRT: T.WebGLRenderTarget | null = null, W: ReturnType<typeof buildWorld>, street: Street, race: Race, drawStreet: ReturnType<typeof streetView>, drawRivals: ReturnType<typeof rivalView>, md: Mood, holder: T.Group | null = null, built = '', arms: Arms | null = null; const guns = armsView(S), morph = chaosView(S); let chaos: Chaos | null = null;
  const RC = ['#f2a900', '#0c5fd0', '#e9edf0', '#1f9d55', '#7a2bd0'], wait = () => new Promise<void>(r => requestAnimationFrame(() => setTimeout(r)));
  const envMap = () => { const env = makeEnv(R, A, md); S.environment = env.texture; envRT?.dispose(); envRT = env; }; let building = false;
  async function build() {
    const wild = cur.mode === 3, key = cur.map + cur.mood + (wild ? '*' : ''); if (built === key) return; building = true; $('mt').textContent = MAPS[cur.map].name; $('txt').textContent = 'Đang dựng đường đua'; $('msg').hidden = false; progress(holder ? .05 : .6); await wait();
    md = mood(cur.mood, cur.map === 'dn'); await loadMap(A, MAPS[cur.map], md, f => progress(.6 + f * .3)); progress(.92); await wait();
    if (holder) { S.remove(holder); release(A, holder); }
    setMap(cur.map, wild); built = key; holder = new T.Group(); S.add(holder);
    envMap(); S.environmentIntensity = md.envI; S.fog = new T.Fog(md.fog, md.near, md.far); cam.far = view ? 3900 : 2400; cam.updateProjectionMatrix(); S.background = new T.Color(md.fog); R.toneMappingExposure = md.exp;
    sun.color.set(md.sunCol); sun.intensity = md.sunI; fill.color.set(md.skyCol); fill.groundColor.set(md.gndCol); beam.visible = md.lamp > .5; flare.material.opacity = md.flare; flare.visible = md.flare > 0;
    W = buildWorld(holder, A, md); street = new Street(); drawStreet = streetView(holder, A, street); drawRivals = rivalView(holder, A, 5); morph.place(wild, W.water); minimap(); applyQ(); progress(1); building = false;
  }
  function grid() {
    const n = net && net.role >= 0 && net.phase > 1 ? net : null; tune(); street.setFixed(!!n); street.reset(); race = new Race(car, n ? cur.bots + 1 : cur.mode === 1 ? 0 : cur.bots, cur.level, cur.mode === 1 ? 99 : cur.laps, street, n, n?.mateName); if (n) { n.attach(race); race.reset(); } sim = 0; cd = 9; dots[1]?.classList.toggle('mate', !!n);
    chaos = cur.mode === 3 && built.endsWith('*') ? new Chaos(race) : null; if (built) W.sink(null); if (chaos) { for (const s of chaos.sites) if (s.k === 'gap') W.find(s.a, s.b); if (n) { chaos.boss = () => n.drives(0); chaos.onEvent = (i, t0, c) => n.say(['c', i, Math.round(t0 * 100) / 100, c ? n.id(c) : -1]); chaos.onWave = (c, p) => n.say(['w', n.id(c), Math.round(p * 100) / 100, Math.round(c.x), Math.round(c.z)]); } }
    arms = cur.mode === 2 ? new Arms(race) : null; if (arms && n) arms.onFire = (c, k) => n.say(['f', n.id(c), k]); shoot = false; gunKey = '-'; final = false; car.best = 0; started = false; snap = true; ended = 0; combo = down = 0; trails.forEach(t => t.clear()); skids.clear(); }

  /* ---------- Menu ---------- */
  let hold = false, run = false, count = 0, started = false, ended = 0, down = 0, tab = 'race', au: Audio | null = null, ac_: AudioContext | null = null;
  const samples = loadSamples(), show = (id: string) => { if (id !== 'msg') hold = false; for (const q of ['menu', 'paused', 'over', 'msg']) $(q).hidden = q !== id; $('hudbox').hidden = id !== '' && id !== 'paused' && id !== 'over'; vol(); };
  const on = { mus: clamp(+(store.get('dn-mus') ?? 2) || 0, 0, 2), sfx: store.get('dn-sfx') !== '0' };
  const vol = () => { $('mus').textContent = 'Nhạc: ' + ['tắt', 'nhỏ', 'to'][on.mus]; $('sfx').textContent = 'Âm thanh: ' + (on.sfx ? 'bật' : 'tắt'); if (au) { au.mus.gain.value = [0, .5, 1][on.mus]; au.sfx.gain.value = on.sfx && !$('hudbox').hidden ? 1 : 0; } };
  $('mus').onclick = () => { on.mus = (on.mus + 2) % 3; store.set('dn-mus', '' + on.mus); vol(); }; $('sfx').onclick = () => { on.sfx = !on.sfx; store.set('dn-sfx', on.sfx ? '1' : '0'); vol(); }; vol();
  // nhạc menu bật ở lần chạm đầu tiên (trình duyệt chỉ cho phát tiếng sau khi chạm)
  $('menu').addEventListener('pointerup', () => { sound(); au?.track('m_menu'); }); let final = false; const song = () => city(cur.map) === 'hv' ? 'dn' : city(cur.map); const tune2 = () => au?.track(cur.mode > 1 ? 'm_arms' : 'm_' + song());
  const sound = () => { try { if (!ac_) { const n = navigator as any; if (n.audioSession) n.audioSession.type = 'playback'; ac_ = new AudioContext({ latencyHint: 'interactive' }); au = new Audio(ac_); vol(); samples.then(s => au!.use(s)); } ac_.resume().catch(() => {}); } catch (e) { console.warn('Không bật được âm thanh', e); } };
  const COL = [['#c20d12', 'Đỏ'], ['#f2a900', 'Vàng'], ['#e9edf0', 'Trắng'], ['#0c5fd0', 'Xanh dương'], ['#17181c', 'Đen'], ['#1f9d55', 'Xanh lá'], ['#7a2bd0', 'Tím']];
  const BOTS = [3, 2, 1, 4, 5];
  /** Mẫu và màu xe đối thủ: người kia dùng đúng xe của họ, xe máy mỗi chiếc một mẫu. */
  const looks = () => race.rivals.map((_, i): [number, string] => i === 0 && online() ? [net!.mateLook[0], (COL[net!.mateLook[1]] ?? COL[0])[0]] : [BOTS[i % 5], RC[i % 5]]);
  const mods = MODELS.map((m, i) => { const b = document.createElement('button'), s = document.createElement('small'); b.textContent = m.name; s.textContent = m.note; b.append(s); b.id = 'mod' + i; b.onclick = () => setMod(i); $('mods').append(b); return b; });
  const setMod = (i: number) => { setCar(i); store.set('dn-car', '' + kind); mods.forEach((b, j) => b.setAttribute('aria-pressed', '' + (j === kind))); if (net) net.look = myLook(); }, myLook = (): [number, number] => [kind, clamp(+(store.get('dn-col') ?? 0) || 0, 0, COL.length - 1)];
  const setCol = (i: number) => { paint.color.set(COL[i][0]); if (net) setTimeout(() => { net!.look = myLook(); }); store.set('dn-col', '' + i); [...$('cols').children].forEach((b, j) => b.setAttribute('aria-pressed', '' + (i === j))); };
  COL.forEach(([c, n], i) => { const b = document.createElement('button'); b.id = 'col' + i; b.style.background = c; b.setAttribute('aria-label', 'Xe màu ' + n); b.onclick = () => setCol(i); $('cols').append(b); }); setCol(clamp(+(store.get('dn-col') ?? 0) || 0, 0, COL.length - 1)); setMod(clamp(+(store.get('dn-car') ?? 0) || 0, 0, MODELS.length - 1));
  // chọn màn
  const cards = Object.values(MAPS).map(m => { const b = document.createElement('button'), n = document.createElement('b'), d = document.createElement('span'), t = document.createElement('small'); n.textContent = m.name; d.textContent = m.desc; b.append(n, d, t); b.id = 'm-' + m.id; b.onclick = () => { save.map = m.id; menu(); }; $('maps').append(b); return { b, t, m }; });
  const seg = (names: readonly string[], get: () => number, set: (i: number) => void, label: string) => { const g = document.createElement('div'); g.className = 'seg'; g.setAttribute('role', 'group'); g.setAttribute('aria-label', label); names.forEach((n, i) => { const b = document.createElement('button'); b.textContent = n; b.onclick = () => { set(i); menu(); }; g.append(b); }); $('opts').append(g); return () => [...g.children].forEach((b, i) => b.setAttribute('aria-pressed', '' + (i === get()))); };
  const MO = Object.keys(MOOD_NAMES) as MoodId[], segs = [seg(MO.map(m => MOOD_NAMES[m]), () => MO.indexOf(save.mood), i => { save.mood = MO[i]; }, 'Thời điểm'), seg(['Biến hình', 'Đua', 'Đua vũ khí', 'Chạy tự do'], () => [3, 0, 2, 1].indexOf(save.mode), i => { save.mode = [3, 0, 2, 1][i]; }, 'Chế độ'), seg(LEVELS, () => save.level, i => { save.level = i; }, 'Độ khó'), seg(['1 vòng', '2 vòng', '3 vòng'], () => save.laps - 1, i => { save.laps = i + 1; }, 'Số vòng')];
  // số đối thủ máy: một mình 1 tới 5, trong phòng 2 người 0 tới 4
  const hosting = () => net?.role === 0, botN = document.createElement('span'), botB = [-1, 1].map(d => { const b = document.createElement('button'); b.textContent = d < 0 ? '−' : '+'; b.setAttribute('aria-label', d < 0 ? 'Bớt đối thủ máy' : 'Thêm đối thủ máy'); b.onclick = () => { if (hosting()) save.nbots = clamp(save.nbots + d, 0, 4); else save.bots = clamp(save.bots + d, 1, 5); menu(); }; return b; }), botG = document.createElement('div'); botG.className = 'seg step'; botG.id = 'bots'; botG.setAttribute('role', 'group'); botG.setAttribute('aria-label', 'Số đối thủ máy'); botN.setAttribute('aria-live', 'polite'); botG.append(botB[0], botN, botB[1]); $('opts').append(botG);
  const cfgNow = (): Cfg => ({ map: save.map, mood: save.mood, mode: save.mode === 1 ? 0 : save.mode, level: save.level, laps: save.laps, bots: save.nbots });
  const menu = () => {
    keep(); segs.forEach(f => f()); $('opts').children[2].toggleAttribute('hidden', save.mode === 1); $('opts').children[3].toggleAttribute('hidden', save.mode === 1); const H = hosting(), G = net?.role === 1, nb = H ? save.nbots : save.bots; if (H) { if (save.mode === 1) save.mode = 0; segs[1](); net!.setCfg(cfgNow()); } $('opts').children[1].children[3].toggleAttribute('hidden', H); botG.hidden = !H && save.mode === 1; botN.textContent = nb ? nb + ' xe máy' : 'Không xe máy'; botB[0].disabled = nb <= (H ? 0 : 1); botB[1].disabled = nb >= (H ? 4 : 5);
    const g = $('go') as HTMLButtonElement; g.disabled = G || H && !net!.mate; g.textContent = G ? 'Chờ chủ phòng' : H ? net!.mate ? 'Đua với ' + net!.mateName : 'Chờ người thứ hai' : save.mode === 1 ? 'Chạy' : 'Đua'; lobby(true); $('coins').textContent = save.coins.toLocaleString('vi') + ' xu';
    const kind = +!MAPS[save.map].base; [...$('kind').children].forEach((b, i) => { b.setAttribute('aria-pressed', '' + (i === kind)); (b as HTMLElement).onclick = () => { if (i === kind) return; const c = city(save.map); save.map = i ? c : Object.values(MAPS).find(m => m.base === c)!.id; save.laps = i ? 2 : 1; menu(); }; });
    for (const { b, t, m } of cards) { b.hidden = +!m.base !== kind; if (b.hidden) continue; b.setAttribute('aria-pressed', '' + (m.id === save.map)); b.style.backgroundImage = `url(./assets/m_${m.id}_${save.mood === 'night' ? 'n' : 'd'}.jpg)`; const r = save.rank[m.id], l = save.best[m.id]; t.textContent = [r ? 'Hạng tốt nhất ' + r : '', l ? 'vòng nhanh nhất ' + fmt(l) : ''].filter(Boolean).join(', '); }
    for (const q of ['race', 'net', 'garage', 'set']) $('t-' + q).hidden = q !== tab; document.querySelectorAll<HTMLElement>('nav button').forEach(b => b.setAttribute('aria-pressed', '' + (b.dataset.tab === tab))); $('menu').classList.toggle('see', tab === 'garage');
    $('ups').replaceChildren(...UP.map(([n], i) => { const l = save.up[i], b = document.createElement('button'), s = document.createElement('span'), p = document.createElement('i'), c = document.createElement('em'); s.textContent = n; for (let k = 0; k < MAXUP; k++) { const u = document.createElement('u'); if (k < l) u.className = 'f'; p.append(u); } c.textContent = l < MAXUP ? price(l).toLocaleString('vi') + ' xu' : 'Tối đa'; b.append(s, p, c); b.id = 'up' + i; b.disabled = l >= MAXUP || save.coins < price(l); b.onclick = () => { save.coins -= price(l); save.up[i]++; tune(); menu(); }; return b; }));
  };
  document.querySelectorAll<HTMLElement>('nav button').forEach(b => { b.onclick = () => { tab = b.dataset.tab!; if (tab === 'garage') grid(); menu(); }; });
  /* ---------- Chơi 2 người ---------- */
  let nerr = false, sig = '', back: Saved | null = null, noteT = '', noteAt = 0;
  const cfgText = (c: Cfg) => [MAPS[c.map as MapId].name + (MAPS[c.map as MapId].base ? ' (đường thật)' : ''), MOOD_NAMES[c.mood as MoodId].toLowerCase(), c.mode === 3 ? 'biến hình' : c.mode === 2 ? 'đua vũ khí' : 'đua thường', c.laps + ' vòng', c.bots ? `${c.bots} xe máy (${LEVELS[c.level].toLowerCase()})` : 'không xe máy'].join(', ');
  const note = (t: string) => { noteT = t; noteAt = performance.now(); if (run) popup(t); lobby(true); };
  /** Vẽ lại phòng chờ, chỉ khi có gì đổi để không cướp mất cú chạm đang bấm. */
  const lobby = (force = false) => {
    if (tab !== 'net' || $('menu').hidden) return; const n = net, R0 = n && n.role < 0 ? n.rooms() : [], rj = !!n && n.role < 0 && !!back && n.canRejoin(back), nt = performance.now() - noteAt < 6000 ? noteT : '', ping = n?.mate && n.rtt ? Math.round(n.rtt / 20) * 20 : 0, k = JSON.stringify([!n, nerr, n?.role, n?.mate, n?.mateName, n?.cfg, n?.room.connected(), R0.map(r => [r.u, r.n, r.g, r.c]), rj, nt, ping, n?.room.via?.(), tm > 0 && busy, n?.people(), n?.quiet, nick()]); if (!force && k === sig) return; sig = k;
    const box = $('nbox'), E = (tag: string, text: string, cls = '') => { const e = document.createElement(tag); e.textContent = text; if (cls) e.className = cls; return e; }, B = (text: string, f: () => void, hot = false) => { const b = E('button', text, hot ? 'hot' : '') as HTMLButtonElement; b.onclick = f; b.disabled = busy; return b; }, row = (...c: HTMLElement[]) => { const d = document.createElement('div'); d.className = 'row'; d.append(...c); return d; }, out: HTMLElement[] = [];
    /** Một dòng người chơi: chấm màu, tên, trạng thái. */
    const who = (name: string, st: string, dot: string) => { const d = E('div', '', 'who ' + dot); d.append(E('i', ''), E('b', name), E('span', st)); return d; };
    if (nt) out.push(E('p', nt, 'nt'));
    if (!n) out.push(E('p', nerr ? PAGES ? 'Trình duyệt này không mở được phòng chơi. Hãy cập nhật trình duyệt rồi thử lại.' : 'Trang này chưa vào được phòng chơi. Cả hai người cần mở game trên claude.ai khi đã đăng nhập, và người thứ hai phải được mời vào trang bằng nút Share.' : 'Đang kết nối phòng chơi'));
    else if (n.role < 0) {
      if (!n.room.connected()) out.push(E('p', PAGES ? 'Đang nối phòng chơi' : 'Mất kết nối, đang nối lại'));
      if (rj) out.push(E('p', `Trận với ${back!.pn} vẫn đang chạy, máy đang lái thay bạn.`), row(B('Vào lại trận', rejoin, true)));
      for (const r of R0) { const d = document.createElement('div'); d.className = 'room'; const t = document.createElement('div'); t.append(E('b', 'Phòng của ' + r.n), E('span', cfgText(r.c!))); d.append(t, B('Vào', () => { sound(); full(); n.join(r); menu(); }, true)); out.push(d); }
      if (!R0.length) out.push(E('p', 'Chưa có phòng nào. Một người bấm Tạo phòng, phòng sẽ hiện ở máy kia sau vài giây.')); out.push(row(B('Tạo phòng', () => { sound(); n.host(cfgNow()); menu(); }, !R0.length && !rj)));
      if (n.room.connected()) { const l = n.people(); out.push(E('h3', 'Đang mở game'), who(nick() + ' (bạn)', 'đang ở menu', 'on')); for (const p of l) out.push(who(p.n, p.st, 'on')); if (!l.length) out.push(E('p', 'Chưa thấy máy nào khác. Máy kia mở game là tên hiện ở đây sau vài giây.')); }
    } else {
      out.push(E('h2', n.role ? 'Phòng của ' + n.mateName : n.mate ? n.mateName + ' đã vào phòng' : 'Đang chờ người thứ hai vào'));
      const lag = n.quiet, mst = lag ? 'chập chờn, đang nối lại' : 'đã vào phòng', me_ = who(nick() + ' (bạn)', n.role ? 'đã vào phòng' : 'chủ phòng', 'on'), him = n.mate ? who(n.mateName, (n.role ? 'chủ phòng, ' : '') + mst + (ping && !lag ? `, độ trễ ${ping} ms` + (n.room.via ? ' ' + n.room.via() : '') : ''), lag ? 'bad' : 'on') : who('Chỗ trống', 'chưa có ai vào', 'off'); out.push(...n.role ? [him, me_] : [me_, him]);
      if (!n.role && !n.mate) { const l = n.people(); out.push(E('p', l.length ? 'Đang mở game mà chưa vào phòng: ' + l.map(p => `${p.n} (${p.st})`).join(', ') : 'Chưa thấy máy nào khác mở game.')); } if (n.cfg) out.push(E('p', cfgText(n.role ? n.cfg : cfgNow()))); if (n.role) out.push(E('p', 'Chờ chủ phòng bấm Đua.'));
      const c: HTMLElement[] = []; if (!n.role && n.mate) c.push(B('Đua', launch, true)); if (!n.role) c.push(B('Đổi đường đua', () => { tab = 'race'; menu(); })); c.push(B(n.role ? 'Rời phòng' : 'Hủy phòng', () => { n.leave(); menu(); })); out.push(row(...c));
    }
    box.replaceChildren(...out);
  };
  const launch = () => { sound(); full(); if (busy || !net) return; net.setCfg(cfgNow()); if (!net.go()) note('Người kia chưa sẵn sàng'); };
  /** Tải đường đua của trận chơi mạng. */
  const prepare = async (c: Cfg) => { while (busy) await new Promise(r => setTimeout(r, 50)); busy = true; run = false; clear(); cur = c as typeof cur; try { await build(); grid(); guns.draw(arms, 0, 0, car.x, car.z); if (hard !== tier) applyQ(); await warm(); await calibrate(); while (lost) await wait(); draw(0); started = true; count = 0; $('best').textContent = ''; } finally { busy = false; } };
  const enter = () => { show(''); vol(); $('F').hidden = !arms && !chaos; $('F').classList.toggle('en', !!chaos); if (!arms) { $('lock').style.opacity = '0'; lockOn = false; put('warn', ''); $('feed').replaceChildren(); } if (final) au?.track(cur.mode > 1 ? 'm_arms' : 'm_' + song() + '2'); else tune2(); resize(); run = true; last = performance.now(); frames = acc = 0; };
  const quit = () => { net?.leave(); back = null; store.set('dn-race', ''); cur = save; $('mate').hidden = true; };
  const rejoin = async () => { const s = back; if (!s || !net || busy) return; sound(); full(); back = null; const r = net; r.role = s.h; r.mateName = s.pn; r.phase = 2; cur = s.c as typeof cur; await prepare(s.c); r.rejoin(s); r.attach(race); enter(); };
  /** Không ai lái hộ trong lúc vắng: máy tự lái bù cho kịp giờ đua. */
  const catchUp = (to: number) => { to = Math.min(to, sim + 150); const rv = race.rivals.map(r => r.car); while (sim < to) { const h = Math.min(1 / 60, to - sim); sim += h; car.step(h / 2, auto()); car.step(h / 2, auto()); race.step(h); street.sync(race.t); street.step(h, car, rv); arms?.step(h); chaos?.step(h); for (const c of [car, ...rv]) c.events.length = 0; } street.hits.length = 0; if (chaos) chaos.fx.length = 0; if (arms) arms.fx.length = 0; };
  const FX = ['hit', 'kill', 'trap', 'slip', 'ufo', 'blocked'];
  const onNet = (e: NetEv) => {
    if (!online()) return; const n = net!; if (e[0] === 'f') { const c = n.car(+e[1]); if (c?.ghost && ITEMS.includes(e[2] as Item)) arms?.remote(c, e[2] as Item); }
    else if (e[0] === 'r') { const c = n.car(+e[2]), by = n.car(+e[1]); if (c && !c.ghost && by) { c.crash(); if (c === car) popup((race.rivals.find(r => r.car === by)?.name ?? '') + ' hạ gục bạn!'); } }
    else if (e[0] === 'c' && chaos) { const c = +e[3] >= 0 ? n.car(+e[3]) : null, t0 = +e[2]; if (Number.isInteger(e[1]) && Number.isFinite(t0) && Math.abs(t0 - race.t) < 6) chaos.start(+e[1], t0, c, true); } else if (e[0] === 'w' && chaos) { const c = n.car(+e[1]), p = clamp(+e[2] || 0, 0, 1), x = +e[3], z = +e[4]; if (c?.ghost && Number.isFinite(x) && Number.isFinite(z) && Math.hypot(x - c.x, z - c.z) < 90) chaos.wave(c, p, x, z); }
    else if (e[0] === 'x' && FX.includes(e[1])) { const a = n.car(+e[2]), b = n.car(+e[3]); if (a && b?.ghost) arms?.fx.push({ e: e[1] as 'hit', x: b.x, y: b.y, z: b.z, car: a, to: b, k: ITEMS.includes(e[4] as Item) ? e[4] as Item : undefined }); }
  };
  const plug = (room: RoomLike) => {
    const n = net = new Net(room, [...crypto.getRandomValues(new Uint8Array(9))].map(v => (v % 36).toString(36)).join(''), Object.keys(MAPS), Object.keys(MOOD_NAMES)); n.nick = nick(); n.look = myLook(); n.onNote = note; n.onEvent = onNet;
    n.onLoad = async c => { hold = true; const k = n.round; await prepare(c); if (n.round !== k || n.phase !== 2) { if (n.phase < 2) { hold = false; cur = save; tab = 'net'; show('menu'); menu(); } return; } hold = true; $('mt').textContent = MAPS[c.map as MapId].name; $('txt').textContent = `Chờ ${n.mateName} tải xong`; $('msg').hidden = false; n.loaded(); };
    n.onStart = enter; n.onChange = () => { if (n.phase < 2 && hold && !busy) { hold = false; cur = save; tab = 'net'; show('menu'); } if (!$('menu').hidden) menu(); };
    n.onAdopt = (_g, ok) => { if (!online()) return; if (ok) { sim = race.t = n.raceT; popup('Bạn lái tiếp!'); } else if (sim === 0 && n.raceT > 12 && !n.simAt) { home(); tab = 'net'; menu(); note('Không vào lại được trận cũ'); return; } else catchUp(n.raceT); trails.forEach(t => t.clear()); snap = true; };
    try { const s = JSON.parse(store.get('dn-race') || 'null') as Saved | null; if (s && Date.now() - s.t < 6e5 && s.c && s.c.map in MAPS && s.c.mood in MOOD_NAMES) back = s; } catch { /* bỏ qua */ }
    let sv = 0, told = false; setInterval(() => { n.tick(); if (back && !told && !run && !busy && n.role < 0 && !$('menu').hidden && n.canRejoin(back)) { told = true; tab = 'net'; menu(); } if (++sv % 8 === 0) lobby(); if (sv % 20 === 0 && online() && !race.done && !n.adopting) store.set('dn-race', JSON.stringify(n.saved())); }, 50); if (!$('menu').hidden) menu();
  };
  // cài thành ứng dụng trên máy tính thì dùng logo của game (góc bo sẵn vì hệ điều hành không tự bo)
  setTimeout(async () => { try { const d = await (window as any).claude?.use?.('desktop'); if (!d?.app?.dock) return; const im = new Image(); im.src = './assets/logo.png'; await im.decode(); const c = document.createElement('canvas'), x = c.getContext('2d')!; c.width = c.height = 256; x.beginPath(); x.roundRect(8, 8, 240, 240, 54); x.clip(); x.drawImage(im, 8, 8, 240, 240); await d.app.dock.setIcon(c.toDataURL('image/png')); } catch (e) { console.warn('Không đặt được biểu tượng', e); } });
  const NI = $('nick') as HTMLInputElement, nick = () => NI.value.trim().slice(0, 14) || 'Người chơi'; NI.value = store.get('dn-nick') ?? ''; NI.oninput = () => { store.set('dn-nick', NI.value); if (net) net.nick = nick(); };
  // game chạy một mình bình thường; phòng chơi nối được lúc nào thì mục Chơi 2 người sáng lên lúc đó
  const PAGES = import.meta.env.MODE === 'pages', sec = (self as any).__room;
  if (PAGES) p2pRoom(sec).then(plug).catch(e => { console.warn(e); nerr = true; lobby(true); }); else setTimeout(async () => { try { const cl = (window as any).claude, r = cl?.use ? await cl.use('room') : null; if (r) plug(r); else if (location.hash === '#debug') plug((await import('./bc.ts')).bcRoom()); else nerr = true; } catch (e) { console.warn('Không vào được phòng chơi', e); nerr = true; } lobby(true); });
  let busy = false, lost = false;
  const full = () => { if (matchMedia('(pointer:coarse)').matches && document.fullscreenEnabled && !document.fullscreenElement) $('stage').requestFullscreen().then(() => (screen.orientation as any)?.lock?.('landscape')).catch(() => {}); };
  const stop = () => { const o = online(); $('pt').textContent = o ? 'Trận vẫn đang chạy' : 'Tạm dừng'; $('ps').hidden = !o; $('again').hidden = o; $('home').textContent = o ? 'Bỏ cuộc' : 'Về menu'; if (o) { if ($('over').hidden) { clear(); show('paused'); } return; } run = false; ac_?.suspend().catch(() => {}); clear(); show('paused'); };
  const home = () => { const o = !!net && net.role >= 0; if (o) quit(); cur = save; run = false; ac_?.resume().catch(() => {}); au?.track('m_menu'); clear(); tab = o ? 'net' : 'race'; show('menu'); menu(); };
  const go = async () => {
    sound(); full(); if (busy) return; if (!online()) cur = save; busy = true; try { if (!started) { await build(); grid(); guns.draw(arms, 0, 0, car.x, car.z); if (hard !== tier) applyQ(); await warm(); await calibrate(); while (lost) await wait(); draw(0); started = true; count = 3.2; $('best').textContent = ''; } } finally { busy = false; }
    enter();
  };
  $('pause').onclick = stop; $('go').onclick = () => { if (hosting()) return launch(); started = false; go(); }; $('cont').onclick = () => { if (online()) show(''); else go(); }; $('again').onclick = () => { started = false; go(); };
  $('re').onclick = () => { if (!online()) { started = false; go(); return; } const c = net!.cfg!; if (net!.role === 0 && !net!.go()) { home(); net!.host({ ...c }); menu(); } }; $('home').onclick = $('oh').onclick = home;
  document.addEventListener('visibilitychange', () => { if (online()) { if (document.hidden) ac_?.suspend().catch(() => {}); else ac_?.resume().catch(() => {}); return; } if (document.hidden) { if (run) stop(); else ac_?.suspend().catch(() => {}); } else if (!$('menu').hidden) ac_?.resume().catch(() => {}); });
  /** Về đích: bảng xếp hạng và tiền thưởng. */
  const finish = () => {
    const tb = race.table(), rk = tb.findIndex(r => r.me) + 1, k = [1, 1.4, 1.8][cur.level], win = Math.round([80, 110, 160, 250, 350, 500][tb.length - rk] * k * (.5 + cur.laps * .25) / 10) * 10, tk = down * 25; save.coins += win + tk; if (!online() && cur.bots >= 3) save.rank[cur.map] = Math.min(save.rank[cur.map] || 9, rk); keep();
    $('ot').textContent = rk === 1 ? 'Về nhất!' : `Về thứ ${rk}`; $('re').textContent = 'Đua lại'; board(tb); const o = online(); if (o) store.set('dn-race', ''); $('ow').textContent = `+${win} xu hạng ${rk}` + (tk ? `, +${tk} xu hạ gục` : ''); if (!o) run = false; clear(); show('over'); if (au) { au.sfx.gain.value = 0; au.track('m_menu'); }
  };
  /** Bảng kết quả. Chơi mạng thì cập nhật tiếp khi xe khác về đích. */
  const board = (tb = race.table()) => { $('ol').replaceChildren(...tb.map((r, i) => { const li = document.createElement('li'); if (r.me) li.className = 'me'; for (const t of ['' + (i + 1), r.name, r.time ? fmt(r.time) : 'đang chạy']) { const s = document.createElement('span'); s.textContent = t; li.append(s); } return li; })); const b = $('re') as HTMLButtonElement; b.disabled = false; if (online()) { const m = race.rivals[0].done || net!.stale; b.disabled = net!.role === 1 || !m; b.textContent = net!.role === 1 ? 'Chờ chủ phòng đua lại' : !m ? `Chờ ${net!.mateName} về đích` : net!.left ? 'Mở phòng mới' : 'Đua lại'; } };
  const popup = (t: string) => { const p = $('pop'); p.textContent = t; p.style.opacity = '1'; clearTimeout(popT); popT = window.setTimeout(() => p.style.opacity = '0', 1100); }; let popT = 0;

  /* ---------- Chất lượng ---------- */
  // fx: hậu kỳ HDR đầy đủ (bloom, nhòe tốc độ). Không fx: vẽ thẳng ra màn hình, nhẹ hơn nhiều cho GPU tầm trung.
  // lite: mặt đường rút gọn. far: tầm vẽ. Từ bậc 3 trở xuống không có bóng đổ động nên khỏi vẽ cảnh hai lần.
  const TIER = [{ dpr: 2, sh: true, aa: 4, fx: true, lite: false, far: 1 }, { dpr: 1.6, sh: true, aa: 4, fx: true, lite: false, far: 1 }, { dpr: 1.7, sh: true, aa: 0, fx: false, lite: false, far: 1 }, { dpr: 1.5, sh: false, aa: 0, fx: false, lite: false, far: 1 }, { dpr: 1.25, sh: false, aa: 0, fx: false, lite: false, far: .85 }, { dpr: 1.1, sh: false, aa: 0, fx: false, lite: true, far: .7 }, { dpr: .9, sh: false, aa: 0, fx: false, lite: true, far: .55 }, { dpr: .72, sh: false, aa: 0, fx: false, lite: true, far: .42 }], LAST = 7, QN = ['tự động', 'đẹp nhất', 'mượt nhất'];
  const android = /Android/i.test(navigator.userAgent), GPU = (() => { const g = R.getContext(), x = g.getExtension('WEBGL_debug_renderer_info'); return String(g.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : g.RENDERER)); })(), SOFT = /SwiftShader|Basic Render|llvmpipe|software/i.test(GPU);
  // máy tính có card rời hoặc máy Apple bắt đầu ở bậc 1; card tích hợp bắt đầu ở bậc 3; lần trước từng bị ngắt card thì bắt đầu thấp hơn nữa
  const strong = !android && /NVIDIA|GeForce|Quadro|Radeon (RX|Pro)|Arc|Apple/i.test(GPU); let AUTO = SOFT ? 5 : strong ? 1 : 3; $('soft').hidden = !SOFT; AUTO = Math.max(AUTO, clamp(+(store.get('dn-safe') ?? 0) || 0, 0, 5));
  const MP = [9, 4, 2.6, 1.7, 1.25, .95, .65, .45]; let hard = 0;   // trần số điểm ảnh (triệu) mỗi bậc, để màn hình lớn cũng nhẹ đi khi hạ bậc
  let farK = 1, tier = 0, mode = clamp(+(store.get('dn-q') ?? 0) || 0, 0, 2);
  /** soft: hạ giữa cuộc đua. Chỉ đổi độ phân giải và tầm vẽ, KHÔNG đổi bóng hay loại mặt đường, vì đổi là mọi shader phải biên dịch lại: khựng cả giây, có máy bị ngắt luôn card. */
  const applyQ = (soft = false) => { if (!soft) hard = tier; const t = { ...TIER[hard], far: TIER[tier].far }; sun.castShadow = t.sh && md.shadow; shKey = ''; setLite(t.lite); paint.clearcoat = t.lite ? 0 : 1; farK = t.far; (S.fog as T.Fog).far = md.far * (.35 + .65 * t.far); (S.fog as T.Fog).near = md.near * t.far; resize(); };
  const setModeText = () => $('q').textContent = 'Đồ họa: ' + QN[mode], setMode = () => { tier = mode === 2 ? 5 : mode === 1 ? 0 : AUTO; setModeText(); if (built) applyQ(); }; $('q').onclick = () => { mode = (mode + 1) % 3; store.set('dn-q', '' + mode); if (mode === 1) store.set('dn-safe', '0'); setMode(); }; let shKey = '', lock = false;
  /** Vẽ rồi ép GPU làm xong ngay, nên đo được đúng số ms một khung hình tốn mà không bị nhịp màn hình che mất. */
  const px = new Uint8Array(4), sync = () => { const g = R.getContext(); g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, px); }, cost = (n = 6) => { const a: number[] = []; draw(0); sync(); draw(0); sync(); const t0 = performance.now(); for (let i = 0; i < n && performance.now() - t0 < 400; i++) { const t = performance.now(); draw(0); sync(); a.push(performance.now() - t); } return a.sort((x, y) => x - y)[a.length >> 1]; };
  let costMs = 0, calKey = '';
  /** Biên dịch shader ngoài lúc vẽ, để tiến trình đồ họa không bị treo. */
  const warm = async () => { if (R.getContext().isContextLost()) return; sun.shadow.needsUpdate = true; R.setRenderTarget(TIER[hard].fx ? post.target : null); R.compile(S, cam); R.setRenderTarget(null); const g = R.getContext(), t0 = performance.now(); while (!g.isContextLost() && performance.now() - t0 < 12000 && R.info.programs!.some((p: any) => !p.isReady())) await new Promise(r => setTimeout(r, 8)); };
  /** Đo trước khi đua, chọn ngay bậc đủ nhanh cho 60 FPS thay vì đợi giật rồi mới hạ. */
  async function calibrate() {
    const key = built + VW; if (mode || lock || calKey === key) return; calKey = key; $('txt').textContent = 'Đang chỉnh đồ họa theo máy'; $('msg').hidden = false; await wait(); tier = AUTO; applyQ(); await warm(); if (lost) { calKey = ''; return; } costMs = cost(); let best = tier, ms = costMs;
    for (let t = AUTO + 1; ms > 13 && t <= LAST; t++) { tier = t; applyQ(); await warm(); await wait(); if (lost) { calKey = ''; return; } const c = cost(); if (c < costMs * .88) { best = t; costMs = c; } ms = Math.min(ms, c); }   // nhanh hơn dưới 12% thì giữ hình đẹp
    if (tier !== best) { tier = best; applyQ(); await warm(); }
  }
  let VW = 1, VH = 1; const resize = () => { VW = $('stage').clientWidth || 1; VH = $('stage').clientHeight || 1; R.setPixelRatio(Math.min(devicePixelRatio, TIER[tier].dpr, Math.sqrt(MP[tier] * 1e6 / (VW * VH)))); R.setSize(VW, VH, false); const t = TIER[hard], k = R.getPixelRatio(); if (t.fx) post.resize(VW * k, VH * k, tier > hard ? 0 : t.aa, true); else post.resize(2, 2, 0, false); { const a = $('map').getBoundingClientRect(), b = $('stage').getBoundingClientRect(); mapBox = { x: a.left - b.left, y: a.top - b.top, k: (a.width || 120) / 180 }; } cam.aspect = VW / VH; pm.uniforms.H.value = VH * R.getPixelRatio(); };

  /* ---------- Bản đồ nhỏ ---------- */
  const mc = ($('map') as HTMLCanvasElement).getContext('2d', { willReadFrequently: true })!; let mapBox = { x: 0, y: 0, k: 1 }, mk = 1, mx = 0, mz = 0; const mp = (x: number, z: number): [number, number] => [90 + (x - mx) * mk, 90 + (z - mz) * mk], dots = Array.from({ length: 6 }, () => { const i = document.createElement('i'); $('dots').append(i); return i; });
  function minimap() {
    const lo = (a: number[]) => Math.min(...a), hi = (a: number[]) => Math.max(...a); const X = [...main.x], Z = [...main.z]; mx = (lo(X) + hi(X)) / 2; mz = (lo(Z) + hi(Z)) / 2; mk = 162 / Math.max(hi(X) - lo(X), hi(Z) - lo(Z)); mc.clearRect(0, 0, 180, 180);
    const line = (p: typeof main, col: string, w: number) => { mc.strokeStyle = col; mc.lineWidth = w; mc.lineJoin = 'round'; mc.beginPath(); for (let i = 0; i < p.n; i += 4) mc.lineTo(...mp(p.x[i], p.z[i])); if (p.closed) mc.closePath(); mc.stroke(); }; line(main, '#0009', 11); if (view) line(view, '#8fd8ff', 3); cuts.forEach((c, i) => line(c, c.kind === 'water' ? '#4fc3ff' : c.kind === 'sky' ? '#c9a2ff' : '#ffca7a', c.kind === 'road' && forks[i].wide ? 5 : 3)); line(main, '#fff', 5); const a = main.at(START), q = mp(a.x, a.z); mc.fillStyle = '#ff5a1f'; mc.fillRect(q[0] - 7, q[1] - 2, 14, 4);
  }
  // chỉ ghi vào HUD khi chữ thật sự đổi để trình duyệt khỏi dàn trang lại mỗi khung hình
  const shown: Record<string, string> = {}, put = (id: string, t: string) => { if (shown[id] !== t) { shown[id] = t; $(id).textContent = t; } }; let hud = 0;

  /* ---------- Vòng lặp ---------- */
  const say: Partial<Record<Ev, string>> = { glide: 'Tàu lượn!', drop: 'Hạ cánh!', boat: 'Ca nô!', fell: 'Rơi xuống hố!', burn: 'Dính lửa!', roll: 'Lộn vòng!', spin: 'Xoay 360°', perfect: 'Nitro hoàn hảo!', shock: 'Nitro sốc!', bottle: '+ Nitro', near: 'Suýt chạm! + Nitro', wreck: 'Nát xe!', blast: 'Trúng đạn!', block: 'Khiên đỡ được!', trap: 'Dính bom nước! Lắc trái phải', slip: 'Trượt vỏ chuối!', ufo: 'Đĩa bay hút xe!', pad: 'Tăng tốc!' };
  const SVG: Record<Item, string> = { gun: '<path d="M4 18h26l3-4h11v7H31l-4 5h-7l-3 12H8l3-14H4z"/>', missile: '<path d="M40 6c-12 0-20 6-26 15L6 23l7 5-2 5 5 5 5-2 5 7 2-9c9-6 13-15 12-28zM10 35l-6 9 9-6z"/>', rocket: '<path d="M6 10h24l8 4-8 4H6l4-4zM6 21h24l8 4-8 4H6l4-4zM6 32h24l8 4-8 4H6l4-4z"/>', bomb: '<path d="M24 3c8 11 14 18 14 27a14 14 0 0 1-28 0C10 21 16 14 24 3zm-8 27a8 8 0 0 0 7 8v-4a4 4 0 0 1-3-4z"/>', banana: '<path d="M12 5l6-2 2 5c1 13 7 21 23 25l1 5c-6 5-14 6-21 3C12 37 8 24 14 9z"/>', magnet: '<path d="M6 6h11v19a7 7 0 0 0 14 0V6h11v19a18 18 0 0 1-36 0zM6 6h11v6H6zm25 0h11v6H31z" fill-rule="evenodd"/>', ufo: '<path d="M14 18a10 9 0 0 1 20 0c7 1 12 4 12 7 0 4-10 7-22 7S2 29 2 25c0-3 5-6 12-7zM15 35l-5 10h28l-5-10-9 1z"/>', nitro: '<path d="M27 2L9 27h12l-4 19 21-27H25z"/>', shield: '<path d="M24 3l18 6v14c0 11-8 18-18 22C14 41 6 34 6 23V9z"/>' }; let gunKey = '-';
  let rollT = 0, rollI = 0, rolled = false, lockOn = false; const aimV = new T.Vector3();
  /** Dòng tin: ai bắn trúng ai bằng gì. */
  const feed = (a: string, k: Item | undefined, b: string) => { const p = document.createElement('p'), s = (t: string) => { const e = document.createElement('span'); e.textContent = t; if (t === 'Bạn') e.className = 'me'; p.append(e); }; s(a); if (k) p.insertAdjacentHTML('beforeend', `<svg viewBox="0 0 48 48" aria-hidden="true">${SVG[k]}</svg>`); s(b); const F = $('feed'); F.append(p); while (F.children.length > 3) F.firstChild!.remove(); setTimeout(() => p.remove(), 3500); };
  /** Mọi thứ nhìn thấy, nghe thấy của vũ khí. */
  function armsFx(ar: Arms, dt: number) {
    for (const f of ar.fx.splice(0)) {
      const D = Math.hypot(f.x - car.x, f.z - car.z), mine = f.car === car, name = f.to === car ? 'Bạn' : race.rivals.find(r => r.car === f.to)?.name ?? '';
      if (f.to && (f.e === 'hit' || f.e === 'kill' || f.e === 'trap' || f.e === 'slip' || f.e === 'ufo' || f.e === 'blocked')) feed(mine ? 'Bạn' : race.rivals.find(r => r.car === f.car)?.name ?? '', f.e === 'blocked' ? 'shield' : f.k, name);
      if (f.e === 'pick') { if (mine) { au?.play('pick'); buzz(15); } } else if (f.e === 'trap' || f.e === 'slip' || f.e === 'ufo') { if (f.to !== car && D < 120) au?.play(f.e, clamp(1 - D / 120, .15, 1)); if (mine && f.to !== car) popup(name + { trap: ' dính bom nước!', slip: ' trượt vỏ chuối!', ufo: ' bị đĩa bay hút!' }[f.e]); }
      else if (f.e === 'splash') { if (D < 300) { guns.burst(f.x, f.y + .3, f.z, 5, true); for (let i = 0; i < 26; i++) emit(f.x, f.y + .4, f.z, [(Math.random() - .5) * 16, Math.random() * 11, (Math.random() - .5) * 16], i % 3 ? '#8fdcff' : '#ffffff', .34, .8, 17, 0, .9); } if (D < 130) au?.play('splash', clamp(1 - D / 130, .1, 1)); }
      else if (f.e === 'blocked') { if (mine && f.to !== car) popup(name + ' có khiên!'); } else if (f.e === 'gun') { guns.ray(f.x, f.y, f.z, f.tx!, f.ty!, f.tz!); if (D < 90) au?.play('gun', clamp(1 - D / 90, .15, 1)); if (mine) kick = Math.max(kick, .06); if (f.to && D < 140) for (let i = 0; i < 2; i++) emit(f.tx!, f.ty!, f.tz!, [(Math.random() - .5) * 9, Math.random() * 5, (Math.random() - .5) * 9], '#ffd98a', .18, .35, 14, 0, 1); }
      else if (f.e === 'warn') { if (f.to === car) { popup('Tên lửa đang tới!'); au?.play('warn'); buzz(120); } } else if (f.e === 'miss') { if (f.to === car) popup('Né được!'); }
      else if (f.e === 'boom') { if (D < 320) { guns.burst(f.x, f.y + .4, f.z, 5.5); for (let i = 0; i < 26; i++) emit(f.x, f.y + .5, f.z, [(Math.random() - .5) * 22, Math.random() * 13, (Math.random() - .5) * 22], ['#ffb040', '#ffd98a', '#ff6a1a'][i % 3], .32, .8, 16, 0, 1); for (let i = 0; i < 8; i++) emit(f.x, f.y + 1, f.z, [(Math.random() - .5) * 7, 2 + Math.random() * 3, (Math.random() - .5) * 7], '#2f2a28', 2, 1.4, 0, 5.5, .55); } if (D < 150) { au?.play('boom', clamp(1 - D / 150, .1, 1)); shake = Math.max(shake, clamp(1.4 - D / 40, 0, 1.2)); } }
      else if (f.e === 'hit' || f.e === 'kill') { if (mine && f.to !== car) { popup((f.e === 'kill' ? 'Hạ gục ' : 'Trúng ') + name + '!'); if (f.e === 'kill') { down++; au?.play('takedown'); } } } else if (D < 90) au?.play(f.e, clamp(1 - D / 90, .15, 1));
    }
    for (const q of ar.shots) if (Math.random() < dt * 60) emit(q.x - Math.sin(q.h) * 2, q.y, q.z + Math.cos(q.h) * 2, [(Math.random() - .5) * 2, .6, (Math.random() - .5) * 2], '#d8d4d0', .5, .7, 0, 3, .4);
    const rl = ar.rolling(car); if (rl) { rollT -= dt; if (rollT <= 0) { rollT = .06; rollI++; au?.play('roll1'); } } else if (rolled) { au?.play('got'); buzz(20); } rolled = rl;
    const it = rl ? [ITEMS[rollI * 4 % ITEMS.length]] : ar.items(car), k = (ar.firing(car) ? 'x' : '') + (rl ? 'r' : '') + it.join(); if (k !== gunKey) { gunKey = k; const b = $('F'); b.classList.toggle('low', !it.length); b.classList.toggle('roll', rl); b.innerHTML = it.length ? `<svg viewBox="0 0 48 48" aria-hidden="true">${SVG[it[0]]}</svg><small>${ITEM[it[0]]}</small>` + (it[1] ? `<svg class="nx" viewBox="0 0 48 48" aria-hidden="true">${SVG[it[1]]}</svg>` : '') : `<small>${ar.firing(car) ? 'Đang bắn' : 'Chưa có vũ khí'}</small>`; }
    const th = ar.threat(car), bm = ar.bombs.some(b => b.aim === car); put('warn', car.bub > 0 ? 'Lắc trái phải để thoát!' : bm ? 'Bom nước đang rơi! Bật khiên hoặc xoay 360°' : th < 400 ? `Tên lửa cách ${Math.round(th / 10) * 10} m` : car.ufo > 0 ? 'Đĩa bay đang hút xe' : '');
    // khung ngắm bám vào xe mục tiêu
    const lk = ended ? null : ar.lock(car), L = $('lock'); let on = false; if (lk) { aimV.set(lk.x, lk.y + .7, lk.z).project(cam); on = aimV.z < 1 && Math.abs(aimV.x) < 1 && Math.abs(aimV.y) < 1; if (on) { const D = Math.hypot(lk.x - car.x, lk.z - car.z), z = clamp(22 / D, .4, 1.15); L.style.transform = `translate(${((aimV.x * .5 + .5) * VW).toFixed(1)}px,${((.5 - aimV.y * .5) * VH).toFixed(1)}px) scale(${z.toFixed(2)})`; } } if (on !== lockOn) { lockOn = on; L.style.opacity = on ? '1' : '0'; }
  }
  /** Nhìn và nghe của chế độ Biến hình. */
  let enKey = -1; const burnV = { t: 0 };
  function chaosFx(ch: Chaos) {
    for (const f of ch.fx.splice(0)) {
      const D = Math.hypot(f.x - car.x, f.z - car.z), mine = f.car === car, name = f.to === car ? 'Bạn' : race.rivals.find(r => r.car === f.to)?.name ?? '', by = mine ? 'Bạn' : race.rivals.find(r => r.car === f.car)?.name ?? '', near = clamp(1 - D / 150, .1, 1);
      if (f.e === 'wave') { if (D > 260) continue; const p = f.p!; morph.wave(f.x, f.y, f.z, p); if (D < 150) au?.play('wave', near * (.5 + .5 * p)); if (mine) { kick = Math.max(kick, .3 + .5 * p); shake = Math.max(shake, .8 * p); buzz(20 + 50 * p); if (p > .7) popup('Sóng xung kích!'); } }
      else if (f.e === 'hit' || f.e === 'kill') { if (by && name && by !== name) feed(by, undefined, (f.e === 'kill' ? 'hạ gục ' : 'hất tung ') + name); if (mine && f.to !== car) { popup((f.e === 'kill' ? 'Hạ gục ' : 'Hất tung ') + name + '!'); if (f.e === 'kill') { down++; au?.play('takedown'); } } if (D < 200 && f.to !== car) boom(f.to!, 12); }
      else if (f.e === 'push' && mine) popup('Đẩy văng ' + name + '!');
      else if (f.e === 'warn') { au?.play('warn'); if (f.car && f.car !== car) popup(`${by} gọi ${KIND[f.ev!.site.k][0].toLowerCase()}!`); else popup(KIND[f.ev!.site.k][0] + (f.car ? '!' : ' phía trước!')); buzz(60); }
      else if (f.e === 'event') { if (D < 420) { au?.play(f.ev!.site.k === 'flood' ? 'splash' : 'boom', clamp(1 - D / 420, .15, 1)); shake = Math.max(shake, clamp(1.5 - D / 200, .1, 1.3)); } if (f.ev!.site.k !== 'flood' && D < 320) for (let i = 0; i < 30; i++) emit(f.x + (Math.random() - .5) * 16, f.y + .5, f.z + (Math.random() - .5) * 16, [(Math.random() - .5) * 9, 2 + Math.random() * 8, (Math.random() - .5) * 9], i % 3 ? '#a08a6c' : '#6a5a48', i % 3 ? 1.6 : .5, 1.3, i % 3 ? 2 : 16, 3, .5); }
      else if (f.e === 'rock') { if (D < 200) { au?.play('smash', near); for (let i = 0; i < 18; i++) emit(f.x, f.y + 1, f.z, [(Math.random() - .5) * 14, Math.random() * 10, (Math.random() - .5) * 14], i % 2 ? '#8a7c68' : '#5f5548', .4, .8, 17, 0, .9); } }
      else if (f.e === 'ring' && mine) { au?.play('bottle'); kick = Math.max(kick, .4); post.u.flash.value.setRGB(.02, .14, .2); } else if (f.e === 'full') { popup('Đủ năng lượng! Biến đường đi'); au?.play('got'); buzz(40); }
    }
    const k = Math.floor(car.en * 100); if (k !== enKey || gunKey !== 'en') { if (gunKey !== 'en') { gunKey = 'en'; const b = $('F'); b.classList.remove('roll'); b.innerHTML = '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M27 2L9 27h12l-4 19 21-27H25z"/></svg><small></small>'; } enKey = k; const b = $('F'); b.classList.toggle('low', k < 100); b.classList.toggle('now', k >= 100); b.style.setProperty('--e', k + '%'); b.lastElementChild!.textContent = k < 100 ? k + '%' : 'Biến đường'; }
    const up = ch.coming(car); put('warn', up ? `${KIND[up.ev.site.k][0]}${up.far > 12 ? ` cách ${Math.round(up.far / 10) * 10} m` : ''}: ${KIND[up.ev.site.k][1]}` : car.form === 2 && car.p.s < 160 ? 'Giữ DRIFT để bổ nhào, qua vòng sáng để vọt' : '');
    W.sink(live.pit); if (car.burn > 0 && (burnV.t -= 1) <= 0) { burnV.t = 1; emit(car.x + (Math.random() - .5) * 1.6, car.y + .4, car.z + (Math.random() - .5) * 2, [0, 3 + Math.random() * 2, 0], Math.random() < .5 ? '#ff8a20' : '#ffd060', .5, .4, 0, .5, .8); }
  }
  let boardT = 0, garage = false, combo = 0, comboT = 0, ts = 1, slow = 0, kick = 0, dist_ = 0, blurV = 0, side = 0, last = 0, snap = true, cy = 0, fov = 66, shake = 0, squash = 0, roll = 0, tm = 0, camY = 0; const sunV = new T.Vector3(); let stats = { calls: 0, triangles: 0 }; const cp = new T.Vector3(), look = new T.Vector3();
  const boom = (c: Car, k: number) => { for (let i = 0; i < k; i++) { emit(c.x, c.y + .6, c.z, [c.p.tx * c.v * .6 + (Math.random() - .5) * 13, Math.random() * 7, c.p.tz * c.v * .6 + (Math.random() - .5) * 13], ['#ffb040', '#ffd98a', '#8a8f98'][i % 3], .22, .7, 15, 0, 1); if (i % 4 === 0 && k > 5) emit(c.x, c.y + .7, c.z, [c.p.tx * c.v * .5 + (Math.random() - .5) * 5, 2, c.p.tz * c.v * .5 + (Math.random() - .5) * 5], '#3a3634', 1.5, 1.2, 0, 5, .5); } };
  /** Tự lái theo giữa đường khi đang mất hình, để cuộc đua (và người chơi kia) không phải chờ. */
  const auto = () => ({ steer: pilot(car, 0, .3), brake: wantDrift(car), nitro: false });
  function draw(dt: number) {
    tm += dt; const real = dt;
    // quay chậm rất ngắn khi vừa rời dốc (chơi mạng sẽ tắt phần này)
    const ol = online() && run; if (ol) slow = 0; slow = Math.max(0, slow - real); ts += ((slow > 0 ? .45 : 1) - ts) * Math.min(1, real * (slow > 0 ? 14 : 6)); dt *= ts; let left = dt * PACE; dt = left; if (count > 0) dt = real;
    if (ol) {   // chơi mạng: hai máy bám cùng một đồng hồ đua, lệch thì chỉnh dần cho êm
      const n = net!, w = n.wait, b = Math.ceil(w); ts = 1; if (w > -1 && b <= 3 && b !== cd) { cd = b; popup(b > 0 ? '' + b : 'Chạy!'); au?.play(b > 0 ? 'count' : 'start'); } count = Math.max(0, w); left = 0;
      if (w <= 0 && !n.adopting) { const want = n.raceT - sim, nom = real * PACE; if (want > .9) n.away(want); else { left = clamp(nom + clamp((want - nom) * .12, -.3 * nom, .3 * nom), 0, Math.max(0, want + .02)); sim += left; n.simAt = n.now; } } dt = w > 0 ? real : left;
    } else if (count > 0) { const a = Math.ceil(count - .2); count -= dt; const b = Math.ceil(count - .2); if (a !== b || a === 3 && count > 3) { popup(b > 0 ? '' + b : 'Chạy!'); au?.play(b > 0 ? 'count' : 'start'); } if (b > 0) left = 0; }
    const inp = { steer: clamp(K.r - K.l + an, -1, 1), brake: !!K.b || tapped.b, nitro: !!K.n || tapped.n }; tapped.b = tapped.n = false; if (lost || ol && (ended || !$('paused').hidden)) Object.assign(inp, auto()); const n = Math.max(1, Math.ceil(left * 120)); if (left > 0) { const raw = inp.steer; for (let i = 0; i < n; i++) { inp.steer = smoothSteer(raw, left / n / PACE); car.step(left / n, ended && !ol ? { steer: 0, brake: false, nitro: false } : inp); } const m = Math.ceil(left * 60 - .01) || 1, rv = race.rivals.map(r => r.car); for (let i = 0; i < m; i++) { race.step(left / m); street.sync(race.t); street.step(left / m, car, rv); arms?.step(left / m); chaos?.step(left / m); } if (chaos && !ended && shoot && !chaos.use(car)) popup(car.en < 1 ? 'Chưa đủ năng lượng, drift thêm!' : 'Chỗ này chưa biến đổi được'); if (arms && !ended) { if (flip) arms.swap(car); if (shoot) arms.fire(car); } shoot = flip = false; for (const c of rv) { if (c.events.includes('wreck')) boom(c, 10); c.events.length = 0; } }
    if (arms && ol) for (const f of arms.fx) if (f.to && !f.to.ghost && f.car && FX.includes(f.e)) net!.say(['x', f.e, net!.id(f.car), net!.id(f.to), f.k ?? '']);
    if (arms) armsFx(arms, dt); guns.draw(arms, tm, dt, car.x, car.z); if (chaos) chaosFx(chaos); morph.draw(chaos, tm, dt, car.x, car.z);
    if (!final && cur.mode !== 1 && race.t > 3 && car.prog > main.length * (cur.laps - (cur.laps > 1 ? 1 : .4))) { final = true; if (cur.laps > 1) popup('Vòng cuối!'); if (city(cur.map) !== 'dl' && cur.mode === 0) au?.track(`m_${song()}2`); }   // vòng cuối: nhạc dồn dập hơn
    for (const e of car.events.splice(0)) {
      if (say[e]) popup(say[e]!); au?.play(e); if (e === 'cut') { const f = forks[cuts.indexOf(car.path)]; if (f) popup(f.wide ? 'Rẽ ' + f.name : 'Đường tắt: ' + f.name); } if (e === 'glide') { slow = .3; kick = 1; shake = .5; } if (e === 'boat' || e === 'ashore') { if (e === 'boat') au?.play('splash', .8); for (let i = 0; i < 26; i++) emit(car.x + (Math.random() - .5) * 3, car.y + .3, car.z + (Math.random() - .5) * 3, [car.p.tx * car.v * .5 + (Math.random() - .5) * 13, 2 + Math.random() * 8, car.p.tz * car.v * .5 + (Math.random() - .5) * 13], i % 3 ? '#bfe6f5' : '#ffffff', .4, .8, 16, .4, .8); } if (e === 'fell') { snap = true; shake = 1.2; buzz(120); } if (e === 'burn') { buzz(40); shake = Math.max(shake, .4); } if (e === 'blast') { shake = 1.5; slow = Math.max(slow, .25); buzz(120); boom(car, 16); }
      if (e === 'takedown') { combo++; down++; popup(combo > 1 ? `Hạ gục x${combo}!` : 'Hạ gục!'); comboT = 5; shake = .8; slow = Math.max(slow, .16); kick = Math.max(kick, .5); buzz(45); } if (e === 'crash') { popup('Va chạm!'); shake = 1.3; slow = Math.max(slow, .22); buzz(80); } if (e === 'bump') { shake = Math.max(shake, .5); buzz(25); boom(car, 5); } if (e === 'wreck') { shake = 1.6; slow = .7; buzz(200); boom(car, 40); } if (e === 'respawn') snap = true; if (e === 'wall') buzz(30); if (e === 'land') buzz(20); if (e === 'smash') shake = Math.max(shake, .22);
      if (e === 'land') { squash = 1; shake = .7; for (let i = 0; i < 26; i++) { const a = Math.random() * 6.3; emit(car.x + Math.cos(a) * 1.2, car.y + .15, car.z + Math.sin(a) * 1.8, [Math.cos(a) * 5 + car.p.tx * car.v * .45, .6 + Math.random() * 1.6, Math.sin(a) * 5 + car.p.tz * car.v * .45], '#d9cbbf', 1, .7, 0, 4.5, .3); if (i < 14) emit(car.x + (Math.random() - .5) * 1.6, car.y + .1, car.z, [car.p.tx * car.v * .6 + (Math.random() - .5) * 12, 1 + Math.random() * 5, car.p.tz * car.v * .6 + (Math.random() - .5) * 12], '#ffb040', .2, .55, 14, 0, 1); } }
      if (e === 'jump' || e === 'roll') { slow = e === 'roll' ? .55 : .28; side = e === 'roll' ? (Math.sign(car.rolls) || 1) : 0; }
      if (e === 'nitro') { kick = .5; post.u.flash.value.setRGB(.25, .12, .03); } if (e === 'perfect') { kick = .8; ringT = 1; ringC.setRGB(.6, 2.4, 6); post.u.flash.value.setRGB(.05, .16, .4); } if (e === 'shock') { kick = 1.3; shake = .9; ringT = 1; ringC.setRGB(3.2, 1.2, 7); post.u.wob.value = 1; post.u.flash.value.setRGB(.3, .12, .6); }
      if (e === 'pad') { kick = Math.max(kick, .55); buzz(20); post.u.flash.value.setRGB(.03, .16, .24); } if (e === 'trap' || e === 'slip' || e === 'ufo') { shake = Math.max(shake, .6); buzz(90); } if (e === 'trap') for (let i = 0; i < 24; i++) emit(car.x, car.y + .6, car.z, [(Math.random() - .5) * 12, Math.random() * 8, (Math.random() - .5) * 12], '#9fe4ff', .3, .7, 15, 0, .9);
      if (e === 'exit') { kick = Math.max(kick, .3 + .3 * car.kick); buzz(15); for (let i = 0; i < 16; i++) emit(car.x - car.p.tx * 1.5 - car.p.tz * (i % 2 ? .85 : -.85), car.y + .2, car.z - car.p.tz * 1.5 + car.p.tx * (i % 2 ? .85 : -.85), [car.p.tx * car.v * .5 + (Math.random() - .5) * 6, .5 + Math.random() * 3, car.p.tz * car.v * .5 + (Math.random() - .5) * 6], '#5fc8ff', .2, .45, 10, 0, 1); }   // thoát cua: tia xanh ở bánh sau
      if (e === 'bottle') post.u.flash.value.setRGB(.02, .12, .22);
      if (e === 'wall') { shake = .7; const sd = Math.sign(car.p.d); for (let i = 0; i < 18; i++) emit(car.x - car.p.tz * sd, car.y + .4 + Math.random() * .4, car.z + car.p.tx * sd, [car.p.tx * car.v * .7 + (Math.random() - .5) * 9, Math.random() * 6, car.p.tz * car.v * .7 + (Math.random() - .5) * 9], '#ffc04a', .16, .5, 14, 0, 1); }
      if (e === 'lap') { if (!Number.isFinite(car.last)) continue; const b = save.best[cur.map], rec = !b || car.last < b; if (rec) { save.best[cur.map] = +car.last.toFixed(2); keep(); } if (!race.done) popup(`Vòng ${car.lap - 1}: ${fmt(car.last)}` + (rec && b ? ', kỷ lục mới!' : '')); }
    }
    if (race.done && !ended && real > 0) { ended = 2.6; popup(race.rank === 1 ? 'Về nhất!' : `Về đích hạng ${race.rank}`); au?.play('start'); } if (ended > 0) { ended -= real; if (ended <= 0) { ended = 1e-9; finish(); } }
    // mảnh vỡ
    for (const q of street.hits.splice(0)) { const big = q.k === 'sedan' || q.k === 'van' || q.k === 'bus', C: Record<string, string[]> = { crate: ['#b07a42', '#7c5228'], stall: ['#ff8a2a', '#d02a20', '#ffc12e'], cone: ['#ff6a1a'], barrel: ['#ff6a1a', '#f4f1ea'], umb: ['#d02a20', '#f4f1ea'], barrier: ['#d02a20', '#f4f1ea'] }, c = C[q.k] ?? ['#ffb040', '#ffd98a', '#8a8f98']; for (let i = 0; i < (big ? 34 : 9); i++) emit(q.x, q.y, q.z, [car.p.tx * car.v * .7 + (Math.random() - .5) * 14, Math.random() * 8, car.p.tz * car.v * .7 + (Math.random() - .5) * 14], c[i % c.length], big ? .3 : .24, .7, 16, 0, 1); if (big) for (let i = 0; i < 8; i++) emit(q.x, q.y, q.z, [car.p.tx * car.v * .5 + (Math.random() - .5) * 6, 2, car.p.tz * car.v * .5 + (Math.random() - .5) * 6], '#6a6460', 1.4, .9, 0, 5, .35); }
    comboT -= dt; if (comboT < 0) combo = 0;
    const h = car.heading, fx = Math.sin(h), fz = -Math.cos(h);
    squash = Math.max(0, squash - dt * 4); shake = Math.max(0, shake - dt * 2); roll += ((car.drift ? -car.drift * .05 : 0) - roll) * Math.min(1, dt * 7);
    me.position.set(car.x, car.y + car.hover - Math.sin(squash * Math.PI) * .07, car.z); me.rotation.set(car.pitch, -h, 0); body.rotation.x = car.bp; body.rotation.z = car.bank + roll + car.br - car.roll + car.jolt + (car.wreck > 0 ? Math.sin(car.wreck * 11) * .16 : 0); me.visible = !(car.inv > 0 && Math.sin(tm * 40) > .3); body.position.y = .55 + car.bh * .5 + (car.rolls ? Math.sin(car.air / car.airT * Math.PI) * .5 : 0);
    for (const w of wheels) { w.rotation.x -= car.v * dt / .384; if (w.name.startsWith('wheelF')) w.rotation.y = car.drift ? car.drift * .35 : -car.steer * .3; }
    blobG.position.set(car.x, car.p.y + .035, car.z); blobG.rotation.y = -h; (blob.material as T.MeshBasicMaterial).opacity = clamp(1 - (car.y - car.p.y) / 7, .15, 1) * (sun.castShadow ? .75 : md.shadow ? 1 : .7);
    tails.forEach(t => (t.material as T.SpriteMaterial).opacity = K.b ? 1 : .45);
    flame.visible = car.boost > 0; if (car.boost) { fm.forEach((m, i) => { if (i % 3 !== 1) m.color.copy(FC[car.boost]); }); const l = [0, .95, 1.2, 1.55, 2.3][car.boost]; flame.scale.set(1, 1, l * (1 + Math.sin(tm * 70) * .1)); }
    gloss.uS.value += car.v * dt; gloss.uF.value.set(fx, 0, fz);
    { const m = pool.material as T.MeshBasicMaterial, d = clamp(1 - (car.y - car.p.y) / 5, 0, 1); if (car.boost) m.color.copy(FC[car.boost]).multiplyScalar(.07 * d * (.85 + .15 * Math.sin(tm * 60))); else m.color.setRGB(.09 * d * (K.b ? 2 : 1), .01 * d, .006 * d); }
    if (dt > 0) { const a = car.boost ? 1 : 0, rx = -fz, rz = fx, o = new T.Vector3(); trails.forEach((t, i) => { o.set(i ? .82 : -.82, .2, 1.98); body.updateWorldMatrix(true, false); body.localToWorld(o); t.mat.uniforms.c.value.copy(car.boost > 2 ? FC[car.boost] : FC[2]).multiplyScalar(car.boost ? .3 : .16); t.push(o.x, o.y, o.z, rx, rz, a); }); skids.add(car, car.ground && !car.onDirt && car.form !== 1 && (!!car.drift || car.skid > 0 || car.spin > 0 || car.over > .35 || Math.abs(car.yaw) > .15), h); }
    ringT = Math.max(0, ringT - dt * 1.7); ring.visible = ringT > 0; if (ringT > 0) { const k = 1 - ringT; ring.position.set(car.x - fx * (2.5 - k * 3), car.y + .7, car.z - fz * (2.5 - k * 3)); ring.rotation.y = -h; ring.scale.setScalar(.6 + k * 9); (ring.material as T.MeshBasicMaterial).color.copy(ringC).multiplyScalar(ringT * ringT); }
    // hạt
    if (dt > 0 && left > 0) {
      if (car.form === 1) for (const sd of [-1, 1]) emit(car.x - fx * 2 - fz * sd * 1.2, car.y + .1, car.z - fz * 2 + fx * sd * 1.2, [-fz * sd * (3 + car.v * .06) + (Math.random() - .5) * 2, 1.5 + Math.random() * 3 + car.v * .03, fx * sd * (3 + car.v * .06) + (Math.random() - .5) * 2], Math.random() < .4 ? '#ffffff' : '#cdeaf4', .55, .6, 11, 1.6, .55);
      if (chaos && car.drift && car.pow > .1) { const c = car.pow > .7 ? '#d05cff' : car.pow > .45 ? '#4db4ff' : '#ffa030'; for (const sd of [-1, 1]) emit(car.x - fx * 1.5 - fz * sd * .9, car.y + .15, car.z - fz * 1.5 + fx * sd * .9, [car.p.tx * car.v * .4 + (Math.random() - .5) * 9, 1 + Math.random() * 5, car.p.tz * car.v * .4 + (Math.random() - .5) * 9], c, .2 + .14 * car.pow, .4, 12, 0, 1); }
      const rear = (sd: number) => [car.x - fx * 1.4 + -fz * sd * .85, car.y + .15, car.z - fz * 1.4 + fx * sd * .85] as const;
      if (car.ground && car.form !== 1 && (car.drift || car.skid > 0 || car.spin > 0 || car.over > .5 || Math.abs(car.yaw) > .25)) for (const sd of [-1, 1]) emit(...rear(sd), [car.p.tx * car.v * .25 + (Math.random() - .5) * 2, 1 + Math.random(), car.p.tz * car.v * .25 + (Math.random() - .5) * 2], '#efe4dc', .9, .7, 0, 3.4, .3);
      if (car.boost && Math.random() < .8) { const c = FC[car.boost], q = Math.max(c.r, c.g, c.b); emit(car.x - fx * 2.4, car.y + .5, car.z - fz * 2.4, [car.p.tx * car.v * .55 + (Math.random() - .5) * 7, (Math.random() - .3) * 5, car.p.tz * car.v * .55 + (Math.random() - .5) * 7], '#' + new T.Color(c.r / q, c.g / q, c.b / q).getHexString(), .22, .45, 5, 0, 1); }
      if (car.ground && car.onDirt) emit(...rear(Math.random() < .5 ? -1 : 1), [(Math.random() - .5) * 3, 1.5, (Math.random() - .5) * 3], '#a98660', 1, .8, 0, 3.5, .34);
    }
    if (dt > 0 && left > 0 && (car.wreck > 0 || car.dmg > .4) && Math.random() < (car.wreck > 0 ? .9 : (car.dmg - .3) * .9)) emit(car.x + fx * 1.2, car.y + .95, car.z + fz * 1.2, [car.p.tx * car.v * .55 + (Math.random() - .5) * 2, 2.4, car.p.tz * car.v * .55 + (Math.random() - .5) * 2], car.dmg > .75 ? '#2a2624' : '#7a746e', .8, 1, 0, 3.6, .34);
    tickParts(dt);
    W.cans(car.taken, tm, car.x, car.z);
    W.sea.value = tm; W.padT.offset.y = -tm * 2.2 % 1;
    // camera
    const target = car.course + car.slip * .25; if (snap) { cy = target; camY = car.y; } cy += Math.atan2(Math.sin(target - cy), Math.cos(target - cy)) * Math.min(1, dt * 6); camY += (car.y - camY) * Math.min(1, dt * (car.ground ? 16 : 7)); snap = false;
    const port = cam.aspect < 1, bo = Math.max([0, 9, 13, 17, 26][car.boost], car.pad > 0 || car.pull > 0 ? 11 : 0); kick = Math.max(0, kick - real * 1.6); dist_ += (((port ? 7.4 : 5.9) + (car.ground ? 0 : 1.9) + bo * .035 + kick * 1.1) - dist_) * Math.min(1, real * 5 || 1); const dist = dist_, high = (port ? 2.7 : 1.85) + (car.ground ? 0 : .25); fov += ((62 + bo + clamp(car.v - 35, 0, 60) * .22 + kick * 7) - fov) * Math.min(1, real * 4 || 1); side += (0 - side) * Math.min(1, real * (car.ground ? 3 : .7)); cam.fov = fov + (port ? 8 : 0); cam.updateProjectionMatrix();
    const j = shake * .13 + (car.ground ? clamp((car.v - 55) / 60, 0, 1) * .018 : 0) + (car.boost ? .006 * car.boost * car.boost * .5 : 0), orb = car.ground ? side * .25 : side * .55; cy += orb; cp.set(car.x - Math.sin(cy) * dist + (Math.random() - .5) * j, camY + high + (Math.random() - .5) * j, car.z + Math.cos(cy) * dist); cam.position.copy(cp); cy -= orb; if (garage) { const a = tm * .35 + .6, gd = port ? 11 : 6.6; cam.position.set(car.x + Math.sin(a) * gd, car.y + gd * .26, car.z + Math.cos(a) * gd); cam.fov = 40; cam.updateProjectionMatrix(); } look.set(car.x + Math.sin(cy) * 8, camY + .85 + car.pitch * 3, car.z - Math.cos(cy) * 8); if (garage) { look.set(car.x, car.y + .5, car.z); cam.lookAt(look); if (port) cam.rotateX(-.12); else cam.rotateY(.16); } else cam.lookAt(look); cam.rotateZ((roll + car.br * .7 + car.bank * .8) * .35);
    lm.opacity += ((car.boost ? .12 + car.boost * .1 : clamp((car.v - 58) / 80, 0, .12)) - lm.opacity) * Math.min(1, dt * 5); lines.visible = lm.opacity > .01; if (lines.visible) { L0.forEach((l, i) => { l.z += car.v * 1.4 * dt; if (l.z > 0) l.z -= 60; const c = Math.cos(l.a), q = Math.sin(l.a), x = c * l.r, y = q * l.r * .7, w = .014, ln = 2 + car.v * .05; lp.set([x - q * w, y + c * w, l.z, x + q * w, y - c * w, l.z, x, y, l.z - ln], i * 9); }); lg.attributes.position.needsUpdate = true; }
    W.dome.position.copy(cam.position); flare.position.copy(cam.position).addScaledVector(md.low, 1500);
    if (beam.visible) { beam.position.set(car.x + fx * 1.6, car.y + 1.3, car.z + fz * 1.6); beam.target.position.set(car.x + fx * 34, car.y - .6, car.z + fz * 34); beam.target.updateMatrixWorld(); }
    // bóng đổ đi theo xe, khóa theo lưới texel để khỏi rung
    const tx = Math.round((car.x + Math.sin(cy) * 34) / 14) * 14, tz = Math.round((car.z - Math.cos(cy) * 34) / 14) * 14; if (shKey !== tx + ',' + tz) { shKey = tx + ',' + tz; sun.target.position.set(tx, Math.round(car.p.y), tz); sun.position.copy(sun.target.position).addScaledVector(md.sun, 200); sun.shadow.needsUpdate = true; }
    cull(car.x, car.z, farK); drawRivals(garage ? [] : race.rivals.map(r => r.car), tm, looks()); drawStreet(car.x, car.z, Math.sin(cy), -Math.cos(cy)); const dk = car.path === main ? dim(car.p.s) : 0; paint.envMapIntensity = 1.25 - .95 * dk; gloss.uA.value = 1 + 2.4 * dk; fill.intensity = md.hemI * (1 - .4 * dk); flare.visible = md.flare > 0 && dk < .5;
    const U = post.u; U.time.value = tm % 10; blurV += ((car.boost ? .07 + car.boost * .035 : clamp((car.v - 50) / 400, 0, .05)) + kick * .06 - blurV) * Math.min(1, real * 5 || 1); U.blur.value = blurV; U.ca.value = (car.boost > 2 ? .005 : car.boost ? .0025 : 0) + kick * .004; U.flash.value.multiplyScalar(Math.exp(-real * 5)); U.wob.value = Math.max(0, U.wob.value - real * 1.6);
    const sv = sunV.copy(md.low).multiplyScalar(1500).add(cam.position).project(cam); U.sun.value.set(sv.x * .5 + .5, sv.y * .5 + .5, sv.z < 1 && Math.abs(sv.x) < 1.5 && Math.abs(sv.y) < 1.5 ? clamp(1.5 - Math.max(Math.abs(sv.x), Math.abs(sv.y)), 0, 1) * (md.id === 'dusk' ? 1 : md.id === 'day' ? .35 : 0) : 0);
    if (lost) { /* chưa có hình, chỉ chạy mô phỏng */ } else if (TIER[hard].fx) stats = post.render(S, cam); else { R.setRenderTarget(null); R.render(S, cam); stats = { calls: R.info.render.calls, triangles: R.info.render.triangles }; }
    const zi = ZI[car.path === main ? zoneOn(car.path, car.p.s) : map.id === 'dn' && car.path === cuts[1] ? 'biển' : 'rừng']; if (au && real > 0) au.update({ v: count > .2 ? 0 : car.v, boost: car.boost, drift: !!car.drift || car.over > .25 || Math.abs(car.yaw) > .2, spin: car.spin > 0 || car.wreck > 0 || car.skid > 0, ground: car.ground, brake: !!K.b, dirt: car.onDirt, sea: zi.water ?? 0, city: zi.city ? 1 : 0, forest: zi.green ? 1 : 0 }, real);
    // HUD
    if (ol) { const m = race.rivals[0].car, D = Math.hypot(m.x - car.x, m.z - car.z), e = $('mate'); aimV.set(m.x, m.y + 1.9, m.z).project(cam); const v = D > 5 && D < 400 && aimV.z < 1 && Math.abs(aimV.x) < 1 && Math.abs(aimV.y) < 1; if (e.hidden === v) e.hidden = !v; if (v) { put('mate', race.rivals[0].name); e.style.transform = `translate(${((aimV.x * .5 + .5) * VW).toFixed(1)}px,${((.5 - aimV.y * .5) * VH).toFixed(1)}px) translate(-50%,-100%)`; } }
    hud -= real; if (hud <= 0) { hud = .066; put('street', streetAt(car.path, car.p.s)); if (ol && !$('over').hidden && (boardT -= .066) <= 0) { boardT = .5; board(); } put('kmh', '' + Math.round(car.v * 3.9 * PACE)); put('rank', cur.mode === 1 ? '' : `${race.rank}/${race.rivals.length + 1}`); put('lapn', cur.mode === 1 ? 'Vòng ' + car.lap : `Vòng ${Math.min(car.lap, cur.laps)}/${cur.laps}`); put('lapt', fmt(cur.mode === 1 ? car.lapT : race.done || race.t)); put('best', cur.mode === 1 && save.best[cur.map] ? 'Tốt nhất ' + fmt(save.best[cur.map]) : ''); ($('dbar').firstElementChild as HTMLElement).style.transform = `scaleX(${car.dmg.toFixed(2)})`;
      const nb = $('nbar'); if (nb.className !== 'b' + car.boost) nb.className = 'b' + car.boost; (nb.firstElementChild as HTMLElement).style.transform = `scaleX(${car.nitro})`; $('N').classList.toggle('low', !car.boost && car.nitro < .08); $('N').classList.toggle('now', car.boost === 1 && car.boostT > PERFECT[0] - .03 && car.boostT < PERFECT[1]);
      dots.forEach((e, i) => { const c = i ? race.rivals[i - 1]?.car : car; if (!c) { e.style.transform = 'translate(-99px,0)'; return; } const q = mp(c.x, c.z); e.style.transform = `translate(${(mapBox.x + q[0] * mapBox.k).toFixed(1)}px,${(mapBox.y + q[1] * mapBox.k).toFixed(1)}px)`; });
    }
  }
  let frames = 0, acc = 0, bad = 0, pt = 0, from = -1, base = 0, capped = false;
  /* ---------- Mất kết nối card đồ họa ---------- */
  // Trình duyệt có thể ngắt WebGL bất cứ lúc nào: driver khởi động lại, hết bộ nhớ, máy vừa ngủ dậy.
  // Cuộc đua KHÔNG dừng: mô phỏng chạy tiếp, xe tự lái, có hình lại thì trả lái ngay. Cảnh giữ nguyên trong RAM nên chỉ phải nạp lại lên card.
  const cv = $('c'), LB = $('lostbox'); let lostT = 0, losses = 0, gave = false, wasRun = false;
  const giveUp = () => { gave = true; wasRun = run; run = false; ac_?.suspend().catch(() => {}); show('msg'); $('mt').textContent = 'Card đồ họa bị ngắt'; $('txt').textContent = 'Trình duyệt chưa nối lại được card đồ họa. Hãy tải lại trang; nếu vẫn bị, đóng hẳn trình duyệt rồi mở lại.'; $('reload').hidden = false; };
  $('reload').onclick = () => location.reload(); $('map').addEventListener('contextrestored', () => minimap());
  const wipe = () => { drop(A, S); envRT?.dispose(); envRT = null; S.environment = null; post.drop(); sun.shadow.map?.dispose(); (sun.shadow as any).map = null; };
  cv.addEventListener('webglcontextlost', e => {
    e.preventDefault(); clearTimeout(lostT); lostT = window.setTimeout(giveUp, 8000); if (!lost) { lost = true; losses++; store.set('dn-safe', '' + Math.min(5, Math.max(3, hard + 1))); } LB.hidden = false; cv.style.visibility = 'hidden'; if (!building) wipe();
  });
  cv.addEventListener('webglcontextrestored', async () => {
    const t0 = performance.now(); clearTimeout(lostT); while (building) await wait(); if (losses > 4) return giveUp(); const n = losses;
    try {
      if (mode === 1) { mode = 0; store.set('dn-q', '0'); setModeText(); } AUTO = Math.min(5, Math.max(3, hard + 1)); lock = false; calKey = ''; from = -1; bad = 0; tier = mode === 2 ? 5 : AUTO;
      refill(); envMap(); applyQ(); await warm(); if (n !== losses || R.getContext().isContextLost()) return;
      lost = false; trails.forEach(t => t.clear()); snap = true; car.inv = Math.max(car.inv, 1.5); LB.hidden = true; cv.style.visibility = ''; minimap(); $('reload').hidden = true;
      if (gave) { gave = false; if (wasRun) go(); else if (!busy) { show('menu'); menu(); } } else if (!run && !busy) draw(0); if (run) popup('Bạn lái tiếp!'); console.info('Nối lại card đồ họa sau', Math.round(performance.now() - t0), 'ms');
    } catch (x) { console.error(x); giveUp(); }
  });
  new ResizeObserver(() => { if (!built || lost) return; resize(); if (!run) draw(0); }).observe($('stage')); setMode(); busy = true; await build(); grid(); await warm(); busy = false; while (lost) await wait(); draw(0); show('menu'); menu();
  // Vẽ theo mọi nhịp màn hình, không giới hạn. Dưới 57 FPS thì hạ dần tới bậc nhẹ nhất; chỉ khi hạ hết cỡ mà không nhanh hơn chút nào mới kết luận máy hoặc trình duyệt khóa nhịp.
  const loop = (t: number) => {
    requestAnimationFrame(loop); const gap = t - pt; pt = t;
    if (!run) { if (lost) return; if (tab === 'garage' && !$('menu').hidden) { garage = true; draw(Math.min(.05, gap / 1000)); garage = false; } return; }
    const dt = (t - last) / 1000; last = t; if (dt <= 0) return; if (lost) { if (online()) draw(Math.min(.3, dt)); else for (let q = Math.min(dt, 8); q > .001 && run; q -= .05) draw(Math.min(.05, q)); frames = acc = 0; return; } draw(Math.min(online() ? .3 : .05, dt)); frames++; acc += dt;
    if (acc < 1) return; const f = frames / acc; put('fps', Math.round(f) + ' FPS, bậc ' + tier + (capped && f < 57 ? ` (máy khóa nhịp, 1 khung chỉ tốn ${costMs.toFixed(0)} ms)` : '')); frames = acc = 0; if (mode || lock) return;
    if (f >= 57) { bad = 0; from = -1; return; } bad += f < 42 ? 2 : 1; if (bad < 2) return; bad = -1; if (from < 0) { from = tier; base = f; }
    if (tier < LAST) { tier += f < 34 && tier < LAST - 1 ? 2 : 1; applyQ(true); } else { lock = true; if (f < base * 1.12 && costMs && costMs < 14) { capped = true; tier = from; applyQ(true); } }
  }; requestAnimationFrame(loop);
  /* ---------- Đo máy ---------- */
  $('bench').onclick = async () => {
    const o = $('benchout') as HTMLTextAreaElement, b = $('bench') as HTMLButtonElement, keepT = tier; b.disabled = true; o.hidden = false; const L: string[] = [], log = (t: string) => { L.push(t); o.value = L.join('\n'); };
    const spin = (ms: number, f?: () => void) => new Promise<number>(res => { let n = 0, t0 = 0; const k = (t: number) => { if (!t0) t0 = t; else n++; f?.(); if (t - t0 < ms) requestAnimationFrame(k); else res(n / (t - t0) * 1000); }; requestAnimationFrame(k); });
    const g = R.getContext(), x = g.getExtension('WEBGL_debug_renderer_info'); log('GPU: ' + (x ? g.getParameter(x.UNMASKED_RENDERER_WEBGL) : g.getParameter(g.RENDERER))); log(`Màn hình: ${VW}x${VH}, DPR ${devicePixelRatio}`); log(`Nhịp màn hình khi không vẽ gì: ${(await spin(1200)).toFixed(0)} Hz`);
    for (const t of [...new Set([1, AUTO, 5, LAST])].sort()) { tier = t; applyQ(); await wait(); const c = cost(); let js = 0, n = 0; const f = await spin(1300, () => { const a = performance.now(); draw(0); js += performance.now() - a; n++; }); log(`Bậc ${t}: ${f.toFixed(0)} FPS, 1 khung ${c.toFixed(1)} ms (CPU ${(js / n).toFixed(1)} ms), ${Math.round(stats.triangles / 1000)}k tam giác, ${stats.calls} lệnh`); }
    log(navigator.userAgent); tier = keepT; applyQ(); draw(0); b.disabled = false; o.focus(); o.select(); navigator.clipboard?.writeText(o.value).catch(() => {});
  };
  if (import.meta.env.DEV || location.hash === '#debug') (window as any).__g = { setMod, setCol, get net() { return net; }, get sim() { return sim; }, car, draw, R, cam, K, save, get main() { return main; }, get cuts() { return cuts; }, get view() { return view; }, get map() { return map; }, get street() { return street; }, get race() { return race; }, get arms() { return arms; }, get chaos() { return chaos; }, get world() { return W; }, cost, calibrate, get tierNow() { return [tier, costMs]; }, build: async (m: MapId, d: MoodId) => { save.map = m; save.mood = d; cur = save; await build(); grid(); started = true; count = 0; show(''); resize(); }, tier: (t: number) => { mode = 1; tier = t; applyQ(); }, soft: (t: number) => { tier = t; applyQ(true); }, warm, loadSamples, setSnap: () => { snap = true; trails.forEach(t => t.clear()); }, stats: () => stats, post, au: () => au, Audio, S, scene: S };
}
boot().catch(e => { console.error(e); const gpu = /WebGL/i.test(String(e?.message)); $('txt').textContent = gpu ? 'Trình duyệt không mở được card đồ họa. Hãy đóng hẳn trình duyệt rồi mở lại, và kiểm tra tăng tốc đồ họa đang bật trong cài đặt trình duyệt.' : 'Không tải được game. Hãy tải lại trang.'; const b = $('reload'); b.hidden = false; b.onclick = () => location.reload(); });
