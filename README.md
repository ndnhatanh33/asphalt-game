# Đua xe Việt Nam

Game đua xe arcade 3D trên trình duyệt điện thoại (iOS, Android), làm bằng Three.js và Blender.

```
npm install
npm run dev      # chạy thử, mở được từ điện thoại cùng Wi-Fi
npm test         # bot tự lái kiểm tra đường đua và vật lý
npm run build    # xuất ra dist/
```

- `src/maps.ts`: dữ liệu 4 màn (Đà Nẵng, TP. Hồ Chí Minh, Cần Thơ, Đà Lạt): đường, hầm, cầu, đường tắt, địa hình. Thêm màn mới thì thêm ở đây.
- `src/track.ts` (đường đua), `src/car.ts` (lái, drift, nitro, bay, hư hỏng), `src/street.ts` (xe cộ, đồ vật), `src/race.ts` (đối thủ, va chạm, xếp hạng): không phụ thuộc Three.js, có test.
- `src/world.ts` dựng cảnh, `src/landmarks.ts` công trình riêng từng nơi, `src/mood.ts` ánh sáng sáng/hoàng hôn/tối, `src/light.ts` vật liệu nhẹ cho GPU điện thoại.
- `src/main.ts`: vòng lặp, camera, điều khiển, menu, garage. `src/post.ts` hậu kỳ, `src/fx.ts` hiệu ứng, `src/audio.ts` âm thanh.
- `tools/blender/`, `tools/art/`, `tools/sound/`: script tạo xe, cây, mặt tiền nhà, bầu trời, âm thanh. Nguồn và giấy phép: `CREDITS.md`.

## FPS
Game vẽ theo mọi nhịp màn hình, không giới hạn. Dưới 57 FPS thì tự hạ bậc đồ họa; hạ hai lần mà không nhanh hơn thì trả lại bậc cũ. Nếu ngay ở menu trình duyệt chỉ cho 30 nhịp/giây thì game báo, vì đó là giới hạn của máy (thường do chế độ tiết kiệm pin).

## Tiến độ
- [x] Bước 1: đường đua (4 màn, 3 kiểu ánh sáng)
- [x] Bước 2: lái, drift, nitro, bay, lộn vòng, xoay 360°
- [x] Bước 3: 5 đối thủ, va chạm, hư hỏng, hạ gục, về đích
- [x] Bước 4: menu, garage, nâng cấp, âm thanh
- [ ] Bước 5: chơi 2 người online
