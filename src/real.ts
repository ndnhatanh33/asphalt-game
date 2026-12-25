// 5 màn "đường thật": đọc dữ liệu bản đồ trong geo.ts thành MapDef. Toán thuần, chạy được trong node.
import { GEO, type Geo } from './geo.ts';
import type { Pt } from './track.ts';
import type { MapDef, MapId, Zone } from './maps.ts';

export interface House { x: number; z: number; w: number; d: number; a: number; h: number }
export interface Real { box: number[]; cell: number; /** khoảng cách tới bờ, > 0 là dưới nước */ water: (x: number, z: number) => number; /** mật độ nhà 0..1 */ urban: (x: number, z: number) => number; houses: House[]; /** đường nhánh: nửa bề rộng và các điểm */ streets: { w: number; p: [number, number][] }[]; streetsAt: [number, string][]; places: Record<string, number[]>; lead: Pt[] | null; leadBridge: number[]; zones: [number, Zone][] }
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v)), smooth = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const bytes = (s: string) => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; };
const rle = (s: string, n: number) => { const b = bytes(s), o = new Uint8Array(n); let k = 0; for (let i = 0; i < b.length; i += 2) { o.fill(b[i + 1], k, k + b[i]); k += b[i]; } return o; };
/** Nội suy song tuyến trên lưới; ra ngoài thì giữ giá trị ở mép. */
const grid = (a: Uint8Array, nx: number, nz: number, x0: number, z0: number, c: number) => (x: number, z: number) => { const u = clamp((x - x0) / c, 0, nx - 1.001), v = clamp((z - z0) / c, 0, nz - 1.001), i = u | 0, j = v | 0, f = u - i, g = v - j, k = j * nx + i; return (a[k] * (1 - f) + a[k + 1] * f) * (1 - g) + (a[k + nx] * (1 - f) + a[k + nx + 1] * f) * g; };

interface Style { base: MapId; name: string; desc: string; banner: string; tunnel: string; start: number; hw: number; land: number; tree: number; grass: string; wood: string; kinds: number[]; far: MapDef['far']; sea: boolean }
const S: Record<string, Style> = {
  rdn: { base: 'dn', name: 'Đà Nẵng', desc: 'Cầu Rồng, biển Mỹ Khê, Sơn Trà, Ngô Quyền, cầu Sông Hàn, Bạch Đằng', banner: 'ĐÀ NẴNG', tunnel: '', start: 180, hw: 9.6, land: 5, tree: .5, grass: '#7f9a4a', wood: '#48702f', kinds: [0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 5], far: 'núi', sea: true },
  rhv: { base: 'hv', name: 'Đèo Hải Vân', desc: 'Quốc lộ đèo Hải Vân, Hải Vân Quan, bãi biển Làng Vân', banner: 'HẢI VÂN', tunnel: '', start: 240, hw: 8.6, land: 5, tree: 1, grass: '#6f9a42', wood: '#4f7f36', kinds: [0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 5], far: 'núi', sea: true },
  rhcm: { base: 'hcm', name: 'TP. Hồ Chí Minh', desc: 'Bến Thành, Lê Lợi, Nhà hát, Tôn Đức Thắng, cầu Ba Son, Thủ Thiêm, hầm sông Sài Gòn', banner: 'SÀI GÒN', tunnel: 'HẦM SÔNG SÀI GÒN', start: 240, hw: 9.6, land: 5, tree: .34, grass: '#7d9a4a', wood: '#55793a', kinds: [0, 1, 0, 0, 1, 0, 0, 1, 0, 5], far: 'phố', sea: false },
  rct: { base: 'ct', name: 'Cần Thơ', desc: 'Ninh Kiều, Quang Trung, ven sông Hậu ngắm cầu Cần Thơ, quốc lộ 1, chợ nổi Cái Răng, 3 Tháng 2', banner: 'CẦN THƠ', tunnel: '', start: 40, hw: 9.2, land: 4.6, tree: .62, grass: '#86ad3c', wood: '#4f8033', kinds: [0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 5], far: 'cây', sea: false },
  rdl: { base: 'dl', name: 'Đà Lạt', desc: 'Hồ Xuân Hương, đồi Cù, Trần Nhân Tông, Yersin, ga Đà Lạt, Trần Hưng Đạo', banner: 'ĐÀ LẠT', tunnel: '', start: 420, hw: 8.8, land: 5, tree: .9, grass: '#789650', wood: '#48662f', kinds: [2, 3, 2, 3, 2, 4], far: 'núi', sea: false },
};
export const REAL_IDS = Object.keys(S) as MapId[];

function open(g: Geo): Real & { ctrl: Pt[]; natural: (x: number, z: number, land: number) => number } {
  const [x0, z0, nx, nz] = g.box, G = 20, i16 = (s: string) => new Int16Array(bytes(s).buffer), W = grid(rle(g.w, nx * nz), nx, nz, x0, z0, G), un = g.uw, uh = Math.ceil(nz / 2), U = grid(rle(g.u, un * uh), un, uh, x0, z0, 40);
  const [mx, mz] = g.mid, pts = (s: string): Pt[] => { const a = i16(s), o: Pt[] = []; for (let i = 0; i < a.length; i += 3) o.push([a[i] / 6 + mx, a[i + 1] / 6, a[i + 2] / 6 + mz]); return o; };
  const hb = bytes(g.b), dv = new DataView(hb.buffer), houses: House[] = []; for (let i = 0; i + 8 <= hb.length; i += 8) houses.push({ x: dv.getInt16(i, true) / 4 + mx, z: dv.getInt16(i + 2, true) / 4 + mz, w: hb[i + 4] / 2, d: hb[i + 5] / 2, a: hb[i + 6] / 255 * Math.PI, h: hb[i + 7] * 2 });
  const streets: Real['streets'] = [], r = i16(g.r); for (let i = 0; i < r.length;) { const w = r[i++] / 2, n = r[i++], p: [number, number][] = []; for (let k = 0; k < n; k++, i += 2) p.push([r[i] / 4 + mx, r[i + 1] / 4 + mz]); streets.push({ w, p }); }
  const water = (x: number, z: number) => (W(x, z) - 128) / 1.5, H = g.h && ((h: NonNullable<Geo['h']>) => { const f = grid(rle(h[3], h[0] * h[1]), h[0], h[1], x0, z0, 40); return (x: number, z: number) => f(x, z) * h[2]; })(g.h);
  return { box: [x0, z0, x0 + (nx - 1) * G, z0 + (nz - 1) * G], cell: G, water, urban: (x, z) => U(x, z) / 255, houses, streets, streetsAt: g.s, places: g.p, lead: g.l ? pts(g.l) : null, leadBridge: g.lb ?? [], zones: g.z as [number, Zone][], ctrl: pts(g.c), natural: (x, z, land) => { const w = smooth(-14, 12, water(x, z)), y = H ? H(x, z) : land; return Math.max(y, 1.5) * (1 - w) - 7 * w; } };
}

/** Dữ liệu chỉ được giải nén khi màn được dùng tới. */
export function realMap(id: string): MapDef {
  const s = S[id], geo = GEO[s.base]; let R: ReturnType<typeof open> | null = null; const r = () => R ??= open(geo), river = s.base === 'dn';
  return {
    id: id as MapId, base: s.base, name: s.name, desc: s.desc, banner: s.banner, tunnel: s.tunnel, start: [0, 0], startS: s.start, marks: [], cuts: [], cutNames: [], wide: [], ramps: [], bottles: [], grass: s.grass, wood: s.wood, kinds: s.kinds, far: s.far, sea: s.sea,
    get ctrl() { return r().ctrl; }, get real() { return r(); },
    tunnels: geo.tn.map(([a, b]) => ({ a: a as [number, number], b: b as [number, number] })), bridges: geo.br.filter(b => b[2] > 120).map(([a, b]) => ({ a: a as [number, number], b: b as [number, number] })),
    width: (x, z) => s.hw - (river && Math.abs(x) < 12 ? 2.1 * smooth(-300, -250, z) * (1 - smooth(200, 250, z)) : 0),
    natural: (x, z) => r().natural(x, z, s.land),
    cover: (x, z, y) => { const u = r().urban(x, z), w = r().water(x, z), hill = y > 14 ? .75 : 0; return [clamp(hill + (s.base === 'dl' ? .35 : 0) - u, 0, 1), clamp(u * 1.5, 0, s.base === 'dl' ? .45 : .92), s.sea && w > -62 ? clamp(1.2 - smooth(3.6, 7, y) - (s.base === 'dn' && z > -1300 ? 1 : 0), 0, 1) * smooth(-62, -34, w) : 0]; },
    block: () => [0, 0], trees: (x, z) => s.tree * (1 - .8 * clamp(r().urban(x, z) * 1.3, 0, 1)),
  };
}
