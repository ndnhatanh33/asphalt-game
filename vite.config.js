import { defineConfig } from 'vite';
// GLTFLoader nhúng một ảnh AVIF tí hon để dò trình duyệt. claude.ai không duyệt được AVIF nên cả trang bị chặn share. Game không dùng AVIF: bỏ ảnh đó, phép dò trả về "không hỗ trợ".
export default defineConfig({
  base: './', build: { chunkSizeWarningLimit: 900 },
  plugins: [{ name: 'no-avif', enforce: 'pre', transform(code, id) { if (!id.includes('GLTFLoader')) return; const out = code.replace(/data:image\/avif;base64,[A-Za-z0-9+/=]+/g, 'data:,'); if (out === code) this.error('không thấy ảnh AVIF trong GLTFLoader'); return { code: out, map: null }; } }],
});
