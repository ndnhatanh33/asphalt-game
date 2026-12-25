// Đường truyền giả để thử chơi 2 người bằng hai tab trên cùng một máy: mở trang với #debug ở cả hai tab.
import type { PeerLike, RoomLike } from './net.ts';
export function bcRoom(lag = 60): RoomLike {
  const id = Math.random().toString(36).slice(2), ch = new BroadcastChannel('dua-xe'), seen = new Map<string, { t: number; peer: PeerLike }>();
  ch.onmessage = e => { const { from, p, bye } = e.data; if (bye) seen.delete(from); else setTimeout(() => seen.set(from, { t: Date.now(), peer: { peer: from, sameTab: false, presence: p } }), lag + Math.random() * lag * .5); };
  let mine = {}; addEventListener('pagehide', () => ch.postMessage({ from: id, bye: true })); setInterval(() => ch.postMessage({ from: id, p: mine }), 1000);
  return { connected: () => true, peers: () => [...seen.values()].filter(s => Date.now() - s.t < 4000).map(s => s.peer), presence: async p => { mine = { ...mine, ...p }; ch.postMessage({ from: id, p: mine }); } };
}
