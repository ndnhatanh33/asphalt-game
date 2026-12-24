# Bản xem thử đồ họa: Đà Nẵng

- `danang/`: trang web chạy được (Three.js 0.170). Cần chạy qua web server, ví dụ `python3 -m http.server` trong thư mục này.
- `blender/`: script dựng cảnh bằng Blender 5.3 (`pip install bpy scipy pillow`, Python 3.13).
  - `car.py` tạo `car.glb`; `bridge.py` render mặt đường `road_raw.png`; chạy `br2.py` SAU `bridge.py` để tạo `bridge.glb` có đầu rồng.
  - `pano.py hi` render phông nền; `p360.py x` render phông 360 độ; `post.py` xử lý ảnh (đường dẫn xuất đang là `../site2`).
