// Phòng chơi cho bản đặt ngoài claude.ai (GitHub Pages), không cần máy chủ riêng.
// 1. Hai máy tìm nhau qua vài máy chủ MQTT công cộng miễn phí. Mọi gói tin đều mã hóa bằng khóa sinh từ mật khẩu.
// 2. Tìm thấy rồi thì nối thẳng với nhau bằng WebRTC. Mạng nào không cho nối thẳng (hay gặp ở 4G) thì trạng thái đi tiếp qua MQTT.
import type { PeerLike, RoomLike } from './net.ts';

const BROKERS: string[] = (import.meta.env.VITE_BROKERS as string | undefined)?.split(',') ?? ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt', 'wss://test.mosquitto.org:8081/mqtt'];
const ICE = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }];
const te = new TextEncoder(), td = new TextDecoder(), join = (...a: Uint8Array[]) => { const o = new Uint8Array(a.reduce((n, b) => n + b.length, 0)); let i = 0; for (const b of a) { o.set(b, i); i += b.length; } return o; };

/* ---------- MQTT 3.1.1 tối giản: nối, nghe một chủ đề, gửi QoS 0 ---------- */
const str = (s: string) => { const b = te.encode(s); return join(new Uint8Array([b.length >> 8, b.length & 255]), b); };
export const frame = (type: number, ...body: Uint8Array[]) => { const b = join(...body), len: number[] = []; let n = b.length; do { let d = n % 128; n = Math.floor(n / 128); if (n) d |= 128; len.push(d); } while (n); return join(new Uint8Array([type, ...len]), b); };
/** Tách các gói trọn vẹn khỏi luồng byte, trả lại phần còn dở. */
export function unframe(buf: Uint8Array, on: (type: number, body: Uint8Array) => void) {
  for (;;) { let n = 0, k = 1, i = 1; for (; ; i++) { if (i >= buf.length || i > 4) return i > 4 ? new Uint8Array() : buf; n += (buf[i] & 127) * k; k *= 128; if (!(buf[i] & 128)) break; } const end = i + 1 + n; if (buf.length < end) return buf; on(buf[0], buf.subarray(i + 1, end)); buf = buf.slice(end); }
}
class Broker {
  ok = false; private ws: WebSocket | null = null; private buf = new Uint8Array(); private wait = 1000; private ping = 0; private url: string; private topic: string; private on: (p: Uint8Array) => void; private up: () => void;
  constructor(url: string, topic: string, on: (p: Uint8Array) => void, up: () => void) { this.url = url; this.topic = topic; this.on = on; this.up = up; this.open(); }
  private open() {
    let ws: WebSocket; try { ws = this.ws = new WebSocket(this.url, 'mqtt'); } catch { return; } ws.binaryType = 'arraybuffer'; this.buf = new Uint8Array(); let heard = Date.now(); const late = setTimeout(() => { if (!this.ok) ws.close(); }, 9000);
    ws.onopen = () => ws.send(frame(0x10, str('MQTT'), new Uint8Array([4, 2, 0, 40]), str('dx' + Math.random().toString(36).slice(2, 14))));
    ws.onmessage = e => { heard = Date.now(); this.buf = unframe(join(this.buf, new Uint8Array(e.data as ArrayBuffer)), (t, b) => {
      if (t >> 4 === 2) { if (b[1]) return ws.close(); ws.send(frame(0x82, new Uint8Array([0, 1]), str(this.topic), new Uint8Array([0]))); } else if (t >> 4 === 9) { this.ok = true; this.wait = 1000; this.up(); }
      else if (t >> 4 === 3) { const n = b[0] << 8 | b[1]; this.on(b.slice(2 + n + (t & 6 ? 2 : 0))); } }) as Uint8Array<ArrayBuffer>; };
    this.ping = window.setInterval(() => { if (Date.now() - heard > 45000) ws.close(); else if (ws.readyState === 1) ws.send(new Uint8Array([0xc0, 0])); }, 15000);
    ws.onclose = () => { clearTimeout(late); clearInterval(this.ping); this.ok = false; if (this.ws !== ws) return; setTimeout(() => this.open(), this.wait); this.wait = Math.min(30000, this.wait * 2); };
  }
  send(p: Uint8Array) { if (this.ok && this.ws!.readyState === 1 && this.ws!.bufferedAmount < 60000) this.ws!.send(frame(0x30, str(this.topic), p)); }
}

/* ---------- Phòng ---------- */
interface Msg { f: string; n: number; p?: Record<string, unknown>; to?: string; sdp?: RTCSessionDescriptionInit; sid?: string; bye?: 1 }
interface Other { peer: PeerLike; n: number; at: number; via: number; pc: RTCPeerConnection | null; dc: RTCDataChannel | null; sid: string; dcAt: number; try: number; fails: number; sig: string }
const GONE = 12000;
export async function p2pRoom(secret: { topic: string; key: Uint8Array }): Promise<RoomLike> {
  const id = [...crypto.getRandomValues(new Uint8Array(8))].map(v => v.toString(16).padStart(2, '0')).join(''), key = await crypto.subtle.importKey('raw', secret.key as BufferSource, 'AES-GCM', false, ['encrypt', 'decrypt']), all = new Map<string, Other>(), dead = new Set<string>(); let mine: Record<string, unknown> = {}, n = 0, dirty = false, lastAll = 0;
  const seal = async (m: Msg) => { const iv = crypto.getRandomValues(new Uint8Array(12)); return join(iv, new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, te.encode(JSON.stringify(m))))); };
  const open = async (b: Uint8Array): Promise<Msg | null> => { try { return JSON.parse(td.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.slice(0, 12) }, key, b.slice(12)))); } catch { return null; } };   // sai mật khẩu hoặc rác: bỏ
  const live = (o: Other) => o.dc?.readyState === 'open';
  const got = (m: Msg, via: number) => {
    if (typeof m?.f !== 'string' || m.f === id || typeof m.n !== 'number' || dead.has(m.f)) return; let o = all.get(m.f); if (m.bye) { if (o) { shut(o); all.delete(m.f); } dead.add(m.f); return; }
    if (!o) { if (all.size > 12) return; o = { peer: { peer: m.f, sameTab: false, presence: {} }, n: 0, at: 0, via: 0, pc: null, dc: null, sid: '', dcAt: 0, try: 0, fails: 0, sig: '' }; all.set(m.f, o); dirty = true; lastAll = 0; }
    o.at = Date.now(); if (via < 0) o.dcAt = o.at; if (m.p && typeof m.p === 'object' && m.n > o.n) { o.n = m.n; if (via >= 0) o.via = via; o.peer = { peer: m.f, sameTab: false, presence: m.p }; } if (m.to === id && m.sdp && m.sid) void signal(o, m);
  };
  const bs = BROKERS.map((u, i) => new Broker(u, 'dxvn/' + secret.topic, async p => { const m = await open(p); if (m) got(m, i); }, () => { dirty = true; lastAll = 0; }));
  const cast = async (m: Msg, only = -1) => { const p = await seal(m); if (only >= 0 && bs[only].ok) bs[only].send(p); else for (const b of bs) b.send(p); };

  /* WebRTC: máy có id nhỏ hơn mời, máy kia trả lời; gom sẵn địa chỉ rồi mới gửi nên chỉ cần 2 tin */
  const shut = (o: Other) => { const { pc, dc } = o; o.pc = o.dc = null; try { dc?.close(); pc?.close(); } catch { /* đã đóng */ } };
  const make = (o: Other) => { shut(o); const pc = o.pc = new RTCPeerConnection({ iceServers: ICE }); pc.onconnectionstatechange = () => { if (o.pc === pc && /failed|closed/.test(pc.connectionState)) shut(o); }; return pc; };
  const chan = (o: Other, dc: RTCDataChannel) => { dc.onopen = () => { o.dc = dc; o.dcAt = Date.now(); o.fails = 0; }; dc.onclose = () => { if (o.dc === dc) shut(o); }; dc.onmessage = e => { if (typeof e.data === 'string' && e.data.length < 20000) try { const m = JSON.parse(e.data); got({ f: o.peer.peer, n: m.n, p: m.p }, -1); } catch { /* rác */ } }; };
  const ready = (pc: RTCPeerConnection) => new Promise<void>(r => { if (pc.iceGatheringState === 'complete') return r(); pc.onicegatheringstatechange = () => { if (pc.iceGatheringState === 'complete') r(); }; setTimeout(r, 1800); });
  const invite = async (o: Other) => { o.try = Date.now(); o.fails++; try { const pc = make(o), sid = o.sid = Math.random().toString(36).slice(2); chan(o, pc.createDataChannel('s', { ordered: false, maxRetransmits: 0 })); await pc.setLocalDescription(await pc.createOffer()); await ready(pc); if (o.pc === pc) await cast({ f: id, n: ++n, to: o.peer.peer, sid, sdp: { type: 'offer', sdp: pc.localDescription!.sdp } }); } catch (e) { console.warn('WebRTC', e); shut(o); } };
  const RTC = typeof RTCPeerConnection !== 'undefined';
  const signal = async (o: Other, m: Msg) => { const tag = m.sid + m.sdp!.type; if (!RTC || o.sig === tag) return; o.sig = tag; try {   // cùng một tin đến qua nhiều máy chủ: chỉ xử lý bản đầu
    if (m.sdp!.type === 'offer') { if (id < o.peer.peer || o.sid === m.sid) return; o.sid = m.sid!; const pc = make(o); pc.ondatachannel = e => chan(o, e.channel); await pc.setRemoteDescription(m.sdp!); await pc.setLocalDescription(await pc.createAnswer()); await ready(pc); if (o.pc === pc) await cast({ f: id, n: ++n, to: o.peer.peer, sid: m.sid, sdp: { type: 'answer', sdp: pc.localDescription!.sdp } }); }
    else if (o.pc?.signalingState === 'have-local-offer' && o.sid === m.sid) await o.pc.setRemoteDescription(m.sdp!);
  } catch (e) { console.warn('WebRTC', e); } };

  const direct = () => { const s = JSON.stringify({ n: ++n, p: mine }); for (const o of all.values()) if (live(o) && o.dc!.bufferedAmount < 30000) try { o.dc!.send(s); } catch { /* vừa đóng */ } };
  setInterval(() => {
    const now = Date.now(); for (const [k, o] of all) { if (now - o.at > GONE) { shut(o); all.delete(k); continue; } if (live(o) && now - o.dcAt > 8000) shut(o); if (RTC && id < k && !live(o) && now - o.try > Math.min(40000, 7000 + o.fails * 4000)) void invite(o); }
    // qua MQTT: báo có mặt 3 giây một lần trên mọi máy chủ; ai chưa nối thẳng được thì gửi trạng thái đều hơn, chỉ trên máy chủ đang nghe rõ nhất
    if (now - lastAll > 3000) { lastAll = now; dirty = false; void cast({ f: id, n: ++n, p: mine }); direct(); } else if (dirty) { dirty = false; const rest = [...all.values()].filter(o => !live(o)); if (rest.length) void cast({ f: id, n: ++n, p: mine }, rest.length === 1 && now - rest[0].at < 1500 ? rest[0].via : -1); }
  }, 80);
  addEventListener('pagehide', e => { if (!e.persisted) void cast({ f: id, n: ++n, bye: 1 }); });
  return {
    connected: () => bs.some(b => b.ok) || [...all.values()].some(live), peers: () => [...all.values()].map(o => o.peer),
    via: () => [...all.values()].some(live) ? 'nối thẳng' : 'qua máy chủ trung gian',
    presence: async p => { mine = { ...mine, ...p }; dirty = true; direct(); },
  };
}
