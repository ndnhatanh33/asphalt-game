// Hiển thị chế độ vũ khí: hộp vật phẩm, đạn, mìn, khiên, tia đạn, quầng nổ. Mỗi loại một InstancedMesh nên chỉ thêm vài lệnh vẽ.
import * as T from 'three';
import type { Arms } from './arms.ts';

export function armsView(S: T.Object3D) {
  const G = new T.Group(); S.add(G);
  const inst = (g: T.BufferGeometry, m: T.Material, n: number) => { const q = new T.InstancedMesh(g, m, n); q.frustumCulled = false; q.count = 0; G.add(q); return q; };
  const face = document.createElement('canvas'); face.width = face.height = 128; { const c = face.getContext('2d')!; c.fillStyle = '#ff7a1a'; c.fillRect(0, 0, 128, 128); c.strokeStyle = '#ffe2a0'; c.lineWidth = 12; c.strokeRect(6, 6, 116, 116); c.fillStyle = '#fff'; c.font = 'italic 800 96px Saira,sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('?', 62, 70); } const tx = new T.CanvasTexture(face); tx.colorSpace = T.SRGBColorSpace;
  const add = (c: T.Color, o = 1) => new T.MeshBasicMaterial({ color: c, transparent: true, opacity: o, blending: T.AdditiveBlending, depthWrite: false, fog: false });
  const box = inst(new T.BoxGeometry(1.5, 1.5, 1.5), new T.MeshBasicMaterial({ map: tx }), 90);
  const shell = new T.CylinderGeometry(.2, .24, 1.7, 8).rotateX(Math.PI / 2), nose = new T.ConeGeometry(.2, .6, 8).rotateX(-Math.PI / 2).translate(0, 0, -1.15);
  const bodyM = inst(shell, new T.MeshLambertMaterial({ color: '#e9ecef', emissive: '#555' }), 24), noseM = inst(nose, new T.MeshLambertMaterial({ color: '#d02a20', emissive: '#d02a20', emissiveIntensity: .5 }), 24), jet = inst(new T.ConeGeometry(.3, 2.4, 8, 1, true).rotateX(Math.PI / 2).translate(0, 0, 2), add(new T.Color(4, 1.6, .4)), 24);
  const mine = inst(new T.CylinderGeometry(.55, .75, .34, 10), new T.MeshLambertMaterial({ color: '#2b2f36' }), 26), lamp = inst(new T.SphereGeometry(.2, 8, 6), new T.MeshBasicMaterial({ color: new T.Color(5, .3, .2) }), 26);
  const shield = inst(new T.SphereGeometry(2.5, 16, 10), add(new T.Color(.1, .42, .9), .3), 6), tracer = inst(new T.BoxGeometry(.07, .07, 1), add(new T.Color(4, 2.8, .9)), 24), ball = inst(new T.IcosahedronGeometry(1, 2), add(new T.Color(1, 1, 1)), 12);
  for (let i = 0; i < 12; i++) ball.setColorAt(i, new T.Color(1, 1, 1));
  const M = new T.Matrix4(), Q = new T.Quaternion(), P = new T.Vector3(), U = new T.Vector3(1, 1, 1), Y = new T.Vector3(0, 1, 0), D = new T.Vector3(), F = new T.Vector3(0, 0, 1), C = new T.Color();
  const rays: { a: T.Vector3; b: T.Vector3; t: number }[] = [], balls: { x: number; y: number; z: number; t: number; r: number }[] = [];
  return {
    ray(ax: number, ay: number, az: number, bx: number, by: number, bz: number) { rays.push({ a: new T.Vector3(ax, ay, az), b: new T.Vector3(bx, by, bz), t: .07 }); if (rays.length > 24) rays.shift(); },
    burst(x: number, y: number, z: number, r: number) { balls.push({ x, y, z, r, t: 0 }); if (balls.length > 12) balls.shift(); },
    draw(ar: Arms | null, tm: number, dt: number, x: number, z: number) {
      G.visible = !!ar; if (!ar) return; let n = 0; const near = (o: { x: number; z: number }, r: number) => (o.x - x) ** 2 + (o.z - z) ** 2 < r * r, done = (...m: T.InstancedMesh[]) => m.forEach(q => { q.count = n; q.visible = n > 0; q.instanceMatrix.needsUpdate = true; });
      Q.setFromAxisAngle(Y, tm * 1.6); for (const b of ar.boxes) if (b.off <= 0 && n < 90 && near(b, 330)) box.setMatrixAt(n++, M.compose(P.set(b.x, b.y + .35 + Math.sin(tm * 2.4 + b.x) * .14, b.z), Q, U)); done(box);
      n = 0; for (const s of ar.shots) if (n < 24) { Q.setFromAxisAngle(Y, -s.h); M.compose(P.set(s.x, s.y, s.z), Q, U); bodyM.setMatrixAt(n, M); noseM.setMatrixAt(n, M); jet.setMatrixAt(n++, M); } done(bodyM, noseM, jet);
      n = 0; Q.identity(); for (const m of ar.mines) if (n < 26 && near(m, 260)) { mine.setMatrixAt(n, M.compose(P.set(m.x, m.y + .2, m.z), Q, U)); lamp.setMatrixAt(n++, M.compose(P.set(m.x, m.y + .46, m.z), Q, D.setScalar(Math.sin(tm * 14) > 0 ? 1.3 : .5))); } done(mine, lamp);
      n = 0; for (const c of ar.cars) if (c.shield > 0 && (c.shield > 1.5 || Math.sin(tm * 22) > 0)) shield.setMatrixAt(n++, M.compose(P.set(c.x, c.y + .6, c.z), Q, D.setScalar(1 + Math.sin(tm * 6) * .03))); done(shield);
      for (let i = rays.length; i--;) if ((rays[i].t -= dt) <= 0) rays.splice(i, 1); n = 0; for (const r of rays) { D.copy(r.b).sub(r.a); const l = D.length(); Q.setFromUnitVectors(F, D.normalize()); tracer.setMatrixAt(n++, M.compose(P.copy(r.a).lerp(r.b, .5), Q, D.set(1, 1, l))); } done(tracer);
      for (let i = balls.length; i--;) if ((balls[i].t += dt * 2.6) >= 1) balls.splice(i, 1); n = 0; Q.identity(); for (const b of balls) { const k = 1 - b.t; ball.setColorAt(n, C.setRGB(2.4 * k * k, 1.05 * k * k * k, .25 * k ** 4)); ball.setMatrixAt(n++, M.compose(P.set(b.x, b.y, b.z), Q, D.setScalar(b.r * (.25 + .75 * (1 - k * k * k))))); } done(ball); if (ball.instanceColor) ball.instanceColor.needsUpdate = true;
    },
  };
}
