// Hiển thị chế độ vũ khí: hộp vật phẩm, đạn, mìn, khiên, tia đạn, quầng nổ. Mỗi loại một InstancedMesh nên chỉ thêm vài lệnh vẽ.
import * as T from 'three';
import { drawn } from './tex.ts';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { OUT } from './light.ts';
import type { Arms } from './arms.ts';

export function armsView(S: T.Object3D) {
  const G = new T.Group(); S.add(G);
  const inst = (g: T.BufferGeometry, m: T.Material, n: number) => { const q = new T.InstancedMesh(g, m, n); q.frustumCulled = false; q.count = 0; G.add(q); return q; };
  const tx = drawn(128, 128, c => { c.fillStyle = '#d8d8d8'; c.fillRect(0, 0, 128, 128); c.strokeStyle = '#ffffff'; c.lineWidth = 12; c.strokeRect(6, 6, 116, 116); c.fillStyle = '#fff'; c.font = 'italic 800 96px Saira,sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('?', 62, 70); }, true);
  const add = (c: T.Color, o = 1) => new T.MeshBasicMaterial({ color: c, transparent: true, opacity: o, blending: T.AdditiveBlending, depthWrite: false, fog: false });
  const box = inst(new T.BoxGeometry(1.7, 1.7, 1.7), new T.MeshBasicMaterial({ map: tx }), 90), BC = ['#ff5a2a', '#ffc21e', '#28c76a', '#2aa8ff', '#b05aff'].map(c => new T.Color(c).multiplyScalar(1.25)); for (let i = 0; i < 90; i++) box.setColorAt(i, BC[i % 5]);
  // vỏ quả cầu có viền sáng: khiên, bong bóng, bom nước
  const rim = (n: number, seg: number) => inst(new T.SphereGeometry(1, seg, seg * .6 | 0), new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, vertexShader: 'varying vec3 vN,vV,vC;void main(){vC=instanceColor;vec4 p=modelViewMatrix*instanceMatrix*vec4(position,1.);vN=normalize(normalMatrix*mat3(instanceMatrix)*normal);vV=normalize(-p.xyz);gl_Position=projectionMatrix*p;}', fragmentShader: 'varying vec3 vN,vV,vC;void main(){float r=1.-abs(dot(normalize(vN),normalize(vV)));gl_FragColor=vec4(vC*(.045+r*r*r*.75+smoothstep(.95,1.,dot(normalize(vN),normalize(vec3(-.4,.7,.6))))*.9),1.);' + OUT + '}' }), n);
  const tint = (g: T.BufferGeometry, c: number[]) => { const n = g.attributes.position.count, k = new Float32Array(n * 3); for (let i = 0; i < n; i++) k.set(c, i * 3); g.setAttribute('color', new T.BufferAttribute(k, 3)); return g; };
  const shell = new T.CylinderGeometry(.2, .24, 1.7, 8).rotateX(Math.PI / 2), nose = new T.ConeGeometry(.2, .6, 8).rotateX(-Math.PI / 2).translate(0, 0, -1.15);
  const bodyM = inst(shell, new T.MeshLambertMaterial({ color: '#e9ecef', emissive: '#555' }), 24), noseM = inst(nose, new T.MeshLambertMaterial({ color: '#d02a20', emissive: '#d02a20', emissiveIntensity: .5 }), 24), jet = inst(new T.ConeGeometry(.3, 2.4, 8, 1, true).rotateX(Math.PI / 2).translate(0, 0, 2), add(new T.Color(4, 1.6, .4)), 24);
  const peel = mergeGeometries([0, 1, 2, 3].map(i => new T.TorusGeometry(.62, .17, 5, 7, 1.75).translate(.62, 0, 0).rotateZ(-.05).rotateX(0).applyMatrix4(new T.Matrix4().makeRotationY(i * Math.PI / 2 + .4)).translate(0, .12, 0)))!, mine = inst(peel, new T.MeshLambertMaterial({ color: '#ffd21e', emissive: '#c89000', emissiveIntensity: .55 }), 26);
  const ufo = inst(mergeGeometries([tint(new T.SphereGeometry(1, 20, 8).scale(3.4, .62, 3.4), [.36, .4, .46]), tint(new T.SphereGeometry(1.3, 14, 8).translate(0, .55, 0), [.3, 1.5, 1.9]), tint(new T.TorusGeometry(3.1, .16, 5, 24).rotateX(Math.PI / 2), [2.6, .9, 2.8])])!, new T.MeshBasicMaterial({ vertexColors: true }), 6), beam = inst(new T.CylinderGeometry(1.1, 2.7, 6.4, 18, 1, true).translate(0, -3.2, 0), new T.MeshBasicMaterial({ color: new T.Color(.35, 1, .5), transparent: true, opacity: .32, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, fog: false }), 6);
  const bolt = inst(new T.BoxGeometry(.16, .16, 1), add(new T.Color(2.6, .5, 3.4), .8), 30);
  const shield = rim(24, 30), tracer = inst(new T.BoxGeometry(.07, .07, 1), add(new T.Color(4, 2.8, .9)), 24), ball = inst(new T.IcosahedronGeometry(1, 2), add(new T.Color(1, 1, 1)), 12);
  for (let i = 0; i < 12; i++) ball.setColorAt(i, new T.Color(1, 1, 1));
  const M = new T.Matrix4(), Q = new T.Quaternion(), P = new T.Vector3(), U = new T.Vector3(1, 1, 1), Y = new T.Vector3(0, 1, 0), D = new T.Vector3(), F = new T.Vector3(0, 0, 1), C = new T.Color();
  const rays: { a: T.Vector3; b: T.Vector3; t: number }[] = [], balls: { x: number; y: number; z: number; t: number; r: number; w: boolean }[] = [], SH = new T.Color(.25, .7, 1.5), BU = new T.Color(.5, 1.05, 1.25);
  return {
    ray(ax: number, ay: number, az: number, bx: number, by: number, bz: number) { rays.push({ a: new T.Vector3(ax, ay, az), b: new T.Vector3(bx, by, bz), t: .07 }); if (rays.length > 24) rays.shift(); },
    burst(x: number, y: number, z: number, r: number, w = false) { balls.push({ x, y, z, r, t: 0, w }); if (balls.length > 12) balls.shift(); },
    draw(ar: Arms | null, tm: number, dt: number, x: number, z: number) {
      G.visible = !!ar; if (!ar) return; let n = 0; const near = (o: { x: number; z: number }, r: number) => (o.x - x) ** 2 + (o.z - z) ** 2 < r * r, done = (...m: T.InstancedMesh[]) => m.forEach(q => { q.count = n; q.visible = n > 0; q.instanceMatrix.needsUpdate = true; });
      Q.setFromAxisAngle(Y, tm * 1.6); for (const b of ar.boxes) if (b.off <= 0 && n < 90 && near(b, 330)) box.setMatrixAt(n++, M.compose(P.set(b.x, b.y + .35 + Math.sin(tm * 2.4 + b.x) * .14, b.z), Q, U)); done(box);
      n = 0; for (const s of ar.shots) if (n < 24) { Q.setFromAxisAngle(Y, -s.h); M.compose(P.set(s.x, s.y, s.z), Q, U); bodyM.setMatrixAt(n, M); noseM.setMatrixAt(n, M); jet.setMatrixAt(n++, M); } done(bodyM, noseM, jet);
      n = 0; Q.identity(); for (const m of ar.mines) if (n < 26 && near(m, 260)) mine.setMatrixAt(n++, M.compose(P.set(m.x, m.y + .1, m.z), Q, D.setScalar(1.25 * Math.min(1, .3 + m.t * 4)))); done(mine);
      n = 0; for (const c of ar.cars) if (c.shield > 0 && (c.shield > 1.5 || Math.sin(tm * 22) > 0)) { shield.setColorAt(n, SH); shield.setMatrixAt(n++, M.compose(P.set(c.x, c.y + .6, c.z), Q, D.setScalar(2.6 + Math.sin(tm * 6) * .07))); }
      for (const c of ar.cars) if (c.bub > 0) { const w = Math.sin(tm * 9) * .09; shield.setColorAt(n, BU); shield.setMatrixAt(n++, M.compose(P.set(c.x, c.y + c.hover + .55, c.z), Q, D.set(2.75 + w, 2.55 - w, 2.75 + w))); }
      for (const b of ar.bombs) if (n < 24) { const w = Math.sin(b.t * 24) * .12; shield.setColorAt(n, BU); shield.setMatrixAt(n++, M.compose(P.set(b.x, b.y, b.z), Q, D.set(.95 + w, .95 - w, .95 + w))); } done(shield); if (shield.instanceColor) shield.instanceColor.needsUpdate = true;
      n = 0; for (const c of ar.cars) if (c.ufo > 0) { const k = Math.min(1, (3.6 - c.ufo) * 3, c.ufo * 3); Q.setFromAxisAngle(Y, tm * 3); M.compose(P.set(c.x, c.y + 6.2 + (1 - k) * 14, c.z), Q, U); ufo.setMatrixAt(n, M); beam.setMatrixAt(n++, M.compose(P, Q, D.set(k, k, k))); } done(ufo, beam);
      n = 0; for (const c of ar.cars) { const o = ar.pulling(c); if (!o) continue; let px = c.x, py = c.y + .7, pz = c.z; for (let i = 1; i <= 5; i++) { const u = i / 5, j = i < 5 ? .7 : 0, qx = c.x + (o.x - c.x) * u + (Math.random() - .5) * j, qy = c.y + .7 + (o.y - c.y) * u + (Math.random() - .3) * j, qz = c.z + (o.z - c.z) * u + (Math.random() - .5) * j; D.set(qx - px, qy - py, qz - pz); const l = D.length(); Q.setFromUnitVectors(F, D.normalize()); if (n < 30) bolt.setMatrixAt(n++, M.compose(P.set((px + qx) / 2, (py + qy) / 2, (pz + qz) / 2), Q, D.set(1, 1, l))); px = qx; py = qy; pz = qz; } } done(bolt);
      for (let i = rays.length; i--;) if ((rays[i].t -= dt) <= 0) rays.splice(i, 1); n = 0; for (const r of rays) { D.copy(r.b).sub(r.a); const l = D.length(); Q.setFromUnitVectors(F, D.normalize()); tracer.setMatrixAt(n++, M.compose(P.copy(r.a).lerp(r.b, .5), Q, D.set(1, 1, l))); } done(tracer);
      for (let i = balls.length; i--;) if ((balls[i].t += dt * 2.6) >= 1) balls.splice(i, 1); n = 0; Q.identity(); for (const b of balls) { const k = 1 - b.t; ball.setColorAt(n, b.w ? C.setRGB(.15 * k * k, .7 * k * k, 1.2 * k * k) : C.setRGB(2.4 * k * k, 1.05 * k * k * k, .25 * k ** 4)); ball.setMatrixAt(n++, M.compose(P.set(b.x, b.y, b.z), Q, D.setScalar(b.r * (.25 + .75 * (1 - k * k * k))))); } done(ball); if (ball.instanceColor) ball.instanceColor.needsUpdate = true;
    },
  };
}
