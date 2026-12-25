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
- `src/arms.ts` luật chế độ vũ khí (toán thuần, có test), `src/armsview.ts` phần hiển thị.
- `src/world.ts` dựng cảnh, `src/landmarks.ts` công trình riêng từng nơi, `src/mood.ts` ánh sáng sáng/hoàng hôn/tối, `src/light.ts` vật liệu nhẹ cho GPU điện thoại.
- `src/bake.ts` gộp cảnh tĩnh vào một vật liệu và một texture array: 70-90 lệnh vẽ mỗi khung thay vì khoảng 200. Vật thể tĩnh mới cứ thêm vào `root` là tự được gộp.
- `src/main.ts`: vòng lặp, camera, điều khiển, menu, garage. `src/post.ts` hậu kỳ, `src/fx.ts` hiệu ứng, `src/audio.ts` âm thanh.
- `tools/blender/`, `tools/art/`, `tools/sound/`: script tạo xe, cây, mặt tiền nhà, bầu trời, âm thanh. Nguồn và giấy phép: `CREDITS.md`.

## Đường thật và mẫu xe
- `src/geo.ts` (tự sinh, đừng sửa tay) + `src/real.ts`: 5 tuyến dựng theo OpenStreetMap: Đà Nẵng, TP. Hồ Chí Minh, Cần Thơ, Đà Lạt, đèo Hải Vân. Cần Thơ là vòng kín chui dưới gầm cầu Cần Thơ; cây cầu (`view` trong track.ts) chỉ để ngắm, không chạy lên được, nhịp chính đặt gần bờ hơn ngoài đời khoảng 700 m cho dễ thấy.
- `src/town.ts`: phố xá. Mỗi căn nhà ống có bề rộng, số tầng, màu, ban công, biển hiệu riêng theo thành phố (bảng `LOOK`); vỉa hè, cột và dây điện, xe máy, bàn ghế nhựa. Ảnh mặt tiền vẽ bằng `tools/art/street.py`, biển hiệu vẽ ngay trên máy lúc tải màn.
- Thật: tuyến đường, tên đường, sông hồ, mặt bằng nhà có trên bản đồ, độ cao. Không thật: mặt tiền nhà, nhà chèn vào chỗ bản đồ thiếu, và đoạn nối về của đèo Hải Vân (trong game ghi "Đoạn nối tự dựng").
- Sinh lại: trong `tools/geo` chạy `get.py`, `route.py`, `build.py <dn|hv|hcm|ct|dl>`, `ts.py` (cần pyarrow, shapely, numpy, scipy, pillow).
- `src/cars.ts`: 5 mẫu xe dựng bằng công thức, mẫu 0 là `car.glb`. Mẫu xe chỉ khác hình dáng, không khác sức mạnh.

## FPS
Game vẽ theo mọi nhịp màn hình, không giới hạn. Trước khi đua, game đo số ms thật của một khung hình rồi chọn bậc đồ họa dưới 13 ms, chỉ hạ khi nhanh hơn ít nhất 12%. Trong lúc đua, dưới 57 FPS thì hạ dần tới bậc nhẹ nhất; hạ hết cỡ mà không nhanh hơn thì mới kết luận máy hoặc trình duyệt khóa nhịp và trả lại bậc cũ. Cài đặt > Đo máy: in GPU, nhịp màn hình, FPS và ms từng bậc để gửi kèm khi báo lỗi.

## Tiến độ
- [x] Bước 1: đường đua (4 màn, 3 kiểu ánh sáng)
- [x] Bước 2: lái, drift, nitro, bay, lộn vòng, xoay 360°
- [x] Bước 3: 5 đối thủ, va chạm, hư hỏng, hạ gục, về đích
- [x] Bước 4: menu, garage, nâng cấp, âm thanh
- [x] Cua tay áo, ngã ba chữ Y, chế độ vũ khí, nhạc theo từng thành phố
- [x] Bước 5: chơi 2 người online, chọn số đối thủ máy

## Chơi 2 người
Hai máy nói chuyện qua tính năng `room` của trang artifact trên claude.ai (`src/net.ts`): mỗi máy tính xe của mình và gửi trạng thái khoảng 20 lần mỗi giây, chủ phòng tính thêm xe máy. Máy nào im quá 1 giây thì máy kia lái thay, quay lại thì trả xe. Muốn thử trên một máy: `npm run dev`, mở hai tab với `#debug`.

## Đường đua và vũ khí

- `waves` trong `src/maps.ts` tạo đoạn gập ghềnh; đừng đặt ngay trước ngã ba vì xe có thể đang bay khi cần rẽ.
- `edge()` trong `src/car.ts` coi mép dốc là vật cứng theo cả bề ngang xe.
- `PACE` trong `src/main.ts` là tốc độ chung của cuộc đua (0,8).
- Chế độ Biến hình: `src/wild.ts` tuyến sông và tuyến bay của từng màn, `src/chaos.ts` luật (đường biến đổi, sóng xung kích, vệt lửa; toán thuần, có test ở `test/chaos.test.ts`), `src/chaosview.ts` phần hình.
- `src/arms.ts` là luật vũ khí, `src/armsview.ts` là phần hình.

## Mất kết nối card đồ họa

- `applyQ(true)` là hạ bậc giữa cuộc đua: chỉ đổi độ phân giải và tầm vẽ. Đừng đổi bóng, hậu kỳ hay `LITE` lúc đang chạy, vì mọi shader sẽ phải biên dịch lại.
- Khi có `webglcontextlost`, cuộc đua không dừng: mô phỏng chạy tiếp và `auto()` lái hộ. Khi `webglcontextrestored`, cảnh vẫn còn trong RAM nên chỉ nạp lại lên card (`drop`, `refill`, `envMap`), khoảng nửa giây.
- `dn-safe` trong localStorage giữ bậc khởi đầu an toàn sau khi bị ngắt. Chọn Đồ họa: đẹp nhất để xóa.

## Bản GitHub Pages (có mật khẩu)

- `.github/workflows/pages.yml` chạy khi nhánh `main` thay đổi: kiểm thử, dựng, rồi đưa lên Pages.
- Mật khẩu lấy từ Actions secret `GAME_PASSWORD` (ít nhất 10 ký tự), không ghi trong repo. Mã game trên trang nằm trong `game.bin`, mã hóa AES-GCM bằng khóa sinh từ mật khẩu (PBKDF2). Hình, mô hình 3D và âm thanh không mã hóa.
- Đổi mật khẩu: sửa secret rồi chạy lại workflow (Actions > Đưa game lên GitHub Pages > Run workflow). Mọi máy phải nhập lại.
- Mật khẩu chỉ bảo vệ trang web. Repo đang công khai nên ai cũng đọc được mã nguồn trong repo.
- Chơi 2 người (`src/p2p.ts`): hai máy tìm nhau qua máy chủ MQTT công cộng, rồi nối thẳng bằng WebRTC; không nối thẳng được thì đi tiếp qua MQTT. Tin nhắn qua MQTT mã hóa bằng khóa sinh từ mật khẩu.
- Dựng thử tại máy: `GAME_PASSWORD='...' node tools/pages.mjs`, kết quả ở `site/`.
