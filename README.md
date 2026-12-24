# Đua xe Đà Nẵng

Game đua xe arcade 3D trên trình duyệt điện thoại (iOS, Android), làm bằng Three.js và Blender.

```
npm install
npm run dev      # chạy thử, mở được từ điện thoại cùng Wi-Fi
npm test         # bot tự lái kiểm tra đường đua và vật lý
npm run build    # xuất ra dist/
```

- `src/track.ts`: đường đua, dốc, đường tắt, bình nitro. `src/car.ts`: lái, drift, nitro, bay. Hai file này không phụ thuộc Three.js.
- `src/world.ts`: dựng cảnh. `src/main.ts`: vòng lặp, camera, điều khiển, giao diện.
- `tools/blender/`: script tạo xe, cầu Rồng, cây, nhà, phông trời. `prototype/`: bản xem thử hình ảnh đầu tiên.

## Tiến độ
- [x] Bước 1: đường đua Đà Nẵng
- [x] Bước 2: lái, drift, nitro, bay, lộn vòng, xoay 360°
- [ ] Bước 3: va chạm giữa các xe (Rapier), hạ đối thủ, xe máy, đích
- [ ] Bước 4: menu, garage (âm thanh `src/audio.ts`, hậu kỳ `src/post.ts`, hiệu ứng `src/fx.ts` đã có)
- [ ] Bước 5: chơi 2 người online
