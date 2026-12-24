// Ba kiểu ánh sáng. Mọi màu của trời, sương, nắng, đèn đều nằm ở đây.
import * as T from 'three';
export type MoodId = 'day' | 'dusk' | 'night';
export const MOOD_NAMES: Record<MoodId, string> = { day: 'Sáng', dusk: 'Hoàng hôn', night: 'Tối' };
type C3 = [number, number, number];
export interface Mood {
  id: MoodId; /** hướng nắng (đổ bóng), độ cao mặt trời nhìn thấy */ sun: T.Vector3; low: T.Vector3; sunCol: string; sunI: number; skyCol: string; gndCol: string; hemI: number; envI: number; exp: number; fog: string; near: number; far: number;
  /** màu trời mà đường và nước phản chiếu */ H: C3; Z: C3; G: C3; spec: number; water: string; /** cửa sổ và biển hiệu sáng */ win: number; lamp: number; tree: number; flare: number; shadow: boolean; sky: string[]; road: string;
}
const AZ = 38 * Math.PI / 180, dir = (y: number) => new T.Vector3(Math.sin(AZ), y, -Math.cos(AZ)).normalize();
export const mood = (id: MoodId, dn: boolean): Mood => ({
  day: { id, sun: dir(1.05), low: dir(1.1), sunCol: '#fff1d8', sunI: 3.3, skyCol: '#cfe4ff', gndCol: '#a89c80', hemI: 2.1, envI: .95, exp: .92, fog: '#b9cde0', near: 220, far: 1500, H: [.72, .84, .96], Z: [.16, .36, .72], G: [.5, .46, .36], spec: .55, water: '#0f5a68', win: 0, lamp: 0, tree: .16, flare: .1, shadow: true, sky: ['day.jpg'], road: '#cfcfd4' },
  dusk: { id, sun: new T.Vector3(Math.sin(AZ) * .92, .42, -Math.cos(AZ) * .92).normalize(), low: dir(.16), sunCol: '#ffc592', sunI: 3.4, skyCol: '#cfd9ff', gndCol: '#b08a66', hemI: 1.7, envI: .85, exp: .98, fog: dn ? '#d8ab95' : '#d9a58c', near: 160, far: 1250, H: [.95, .62, .5], Z: [.16, .27, .55], G: [2.6, 1.35, .6], spec: 1, water: '#0d4552', win: .75, lamp: .25, tree: .2, flare: .28, shadow: true, sky: dn ? ['b360.jpg', 'skyL.jpg', 'skyR.jpg'] : ['dusk.jpg'], road: '#c4c2c8' },
  night: { id, sun: dir(.7), low: dir(.25), sunCol: '#9db8ff', sunI: .9, skyCol: '#5f7fc8', gndCol: '#3a3148', hemI: 1.5, envI: 1.7, exp: 1.12, fog: '#141d38', near: 60, far: 900, H: [.13, .15, .3], Z: [.012, .025, .075], G: [.16, .2, .34], spec: .14, water: '#04121f', win: .85, lamp: 1, tree: .1, flare: 0, shadow: false, sky: ['night.jpg'], road: '#8f929e' },
} as Record<MoodId, Mood>)[id];
