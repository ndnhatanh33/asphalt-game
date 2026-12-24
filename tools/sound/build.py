"""Cắt bản thu CC0/CC-BY thành vòng lặp cho game. Chạy: python build.py <thư mục nguồn> <thư mục ra>. Nguồn ghi trong CREDITS.md."""
import sys, subprocess, json, numpy as np
from scipy.signal import stft, butter, sosfilt
SRC, OUT = sys.argv[1], sys.argv[2]; SR = 44100
def load(p, a=0, d=None):
    c = ['ffmpeg', '-v', 'error', '-ss', str(a), '-i', f'{SRC}/{p}'] + (['-t', str(d)] if d else []) + ['-ac', '1', '-ar', str(SR), '-f', 'f32le', '-']
    return np.frombuffer(subprocess.run(c, capture_output=True, check=True).stdout, '<f4').astype(float)
def save(n, x, br='96k', peak=.9):
    x = x / abs(x).max() * peak
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-map_metadata', '-1', '-b:a', br, f'{OUT}/{n}.mp3'], input=x.astype('<f4').tobytes(), check=True)
def track(x, lo=18, hi=75):
    f, t, S = stft(x, SR, nperseg=8192, noverlap=8192 - 512); M = np.log1p(abs(S) * 300); c = np.geomspace(lo, hi, 260); H = np.arange(1, 21)
    E = np.array([[np.interp(H * q, f, M[:, i]).sum() - .95 * np.interp((H - .5) * q, f, M[:, i]).sum() for q in c] for i in range(M.shape[1])])
    D = np.zeros_like(E); B = np.zeros(E.shape, int); D[0] = E[0]; J = np.arange(len(c)); P = .35 * abs(J[:, None] - J[None])
    for i in range(1, len(E)): Q = D[i - 1][None] - P; B[i] = Q.argmax(1); D[i] = E[i] + Q.max(1)
    k = [D[-1].argmax()]
    for i in range(len(E) - 1, 0, -1): k.append(B[i][k[-1]])
    return t, c[np.array(k[::-1])]
def flat(x, t, f0, a, b):
    """Kéo giãn đoạn a..b để cao độ thành hằng số."""
    m = (t >= a) & (t <= b); F = np.median(f0[m]); n = np.arange(int(a * SR), int(b * SR)); r = np.interp(n / SR, t, np.convolve(np.pad(f0, 6, 'edge'), np.ones(13) / 13, 'valid')) / F; ph = np.cumsum(r); g = np.arange(ph[0], ph[-1]); y = np.interp(np.interp(g, ph, n), np.arange(len(x)), x)
    env = np.sqrt(np.convolve(y * y, np.ones(4410) / 4410, 'same')) + 1e-4; return y / env, F
def loop(y, F, fade=.18):
    n = int(fade * SR); best = (-9, 0)
    for L in range(len(y) - n - int(2.5 * SR / F), len(y) - n): c = np.corrcoef(y[:n], y[L:L + n])[0, 1]; best = max(best, (c, L))
    c, L = best; w = np.sin(np.linspace(0, np.pi / 2, n)) ** 2; z = y[:L].copy(); z[:n] = y[:n] * w + y[L:L + n] * (1 - w); return z, c
info = {}
x = load('drag_racing_uncut_sfx_2.mp3', 52, 9.2); t, f0 = track(x); print('f0', [round(float(np.interp(q, t, f0)), 1) for q in np.arange(.9, 8.6, .4)])
for n, a, b in [('eng1', 1.5, 2.9), ('eng2', 5.2, 7.6), ('eng3', 3.3, 4.6)]:
    y, F = flat(x, t, f0, a, b); z, c = loop(y, F); info[n] = [round(float(F), 1), round(len(z) / SR, 5)]; print(n, info[n], 'khớp %.2f' % c); save(n, np.concatenate([z, z[:SR // 4]]))      # thêm đuôi để bù trễ mã hóa mp3
s = load('tires_squal_loop.wav'); z, c = loop(s, 50, .3); info['tire'] = [0, round(len(z) / SR, 5)]; save('tire', np.concatenate([z, z[:SR // 4]]), '80k')
w = load('wave_01_cc0-18363__jasinski__alkaibeach.flac'); z, c = loop(w, 50, min(1.5, len(w) / SR / 4)); info['sea'] = [0, round(len(z) / SR, 5)]; save('sea', np.concatenate([z, z[:SR // 4]]), '64k')
save('crash', load('qubodup-crash.ogg'), '96k')
# Nhạc: cân cùng mức -14 LUFS rồi nén. Tên file gốc trên OpenGameArt xem CREDITS.md
for src, name in [('sky_blue_street_bpm165_0.ogg', 'm_dn'), ('sky_blue_street_climax_bpm180_0.ogg', 'm_dn2'), ('neon_sign_circuit_bpm145_0.ogg', 'm_hcm'), ('neon_sign_circuit_climax_bpm160_0.ogg', 'm_hcm2'), ('hot_roadway_bpm160_0.ogg', 'm_ct'), ('hot_roadway_climax_bpm175_0.ogg', 'm_ct2'), ('a_flawless_getaway_0.mp3', 'm_dl'), ('midnight_cruiser.mp3', 'm_menu'), ('cyber_runner.ogg', 'm_arms')]:
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', f'{SRC}/{src}', '-map_metadata', '-1', '-vn', '-af', 'loudnorm=I=-14:TP=-1.5:LRA=7', '-ar', '44100', '-b:a', '96k', f'{OUT}/{name}.mp3'], check=True)
print(json.dumps(info))
