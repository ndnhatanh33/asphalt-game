// Dựng bản GitHub Pages: gói game + giao diện vào site/game.bin, mã hóa bằng mật khẩu trong biến môi trường GAME_PASSWORD (không lưu ở đâu trong repo).
import { readFileSync, writeFileSync, rmSync, readdirSync, copyFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
const pw = (process.env.GAME_PASSWORD ?? '').normalize('NFC').trim(); if (pw.length < 10) { console.error('::error::' + (pw ? 'Mật khẩu ngắn hơn 10 ký tự.' : 'Chưa có mật khẩu.') + ' Vào Settings > Secrets and variables > Actions, đặt secret tên GAME_PASSWORD dài ít nhất 10 ký tự.'); process.exit(1); }
const O = 'site/', enc = new TextEncoder(), S = crypto.subtle, SALT = enc.encode('dua-xe-viet-nam'), env = { ...process.env }; delete env.GAME_PASSWORD;
execFileSync('npx', ['vite', 'build', '--mode', 'pages', '--outDir', 'site', '--emptyOutDir'], { stdio: 'inherit', env });
const page = readFileSync(O + 'index.html', 'utf8'), js = readdirSync(O + 'assets').filter(f => f.endsWith('.js')); if (js.length !== 1) throw new Error('phải còn đúng 1 file js: ' + js);
const code = readFileSync(O + 'assets/' + js[0], 'utf8'), html = page.match(/<body>([\s\S]*)<\/body>/)[1], css = page.match(/<link rel="stylesheet"[^>]*>/g).join('\n'); if (/<script/.test(html)) throw new Error('còn script trong thân trang');
const m = await S.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: SALT, iterations: 600000 }, await S.importKey('raw', enc.encode(pw), 'PBKDF2', false, ['deriveBits']), 256);
const raw = await S.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: SALT, info: enc.encode('game') }, await S.importKey('raw', m, 'HKDF', false, ['deriveBits']), 256), iv = crypto.getRandomValues(new Uint8Array(12));
const ct = new Uint8Array(await S.encrypt({ name: 'AES-GCM', iv }, await S.importKey('raw', raw, 'AES-GCM', false, ['encrypt']), enc.encode(JSON.stringify({ html, js: code })))); writeFileSync(O + 'game.bin', Buffer.concat([iv, ct]));
rmSync(O + 'assets/' + js[0]); for (const f of readdirSync('tools/site')) copyFileSync('tools/site/' + f, O + f);
writeFileSync(O + 'index.html', readFileSync('tools/gate.html', 'utf8').replace('<!--HEAD-->', () => css).replace('__V__', Buffer.from(iv).toString('hex'))); console.log('Xong: site/, game.bin', (ct.length / 1024).toFixed(0), 'KB');
