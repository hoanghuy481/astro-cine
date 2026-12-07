# Cine

Web xem phim kiểu Stremio, đơn giản: cài add-on, phát phim (torrent hoặc link trực tiếp), lưu lịch sử xem.

## Chạy

    npm install
    npm run dev          # web: http://localhost:5173, server: :3002

Chế độ phát triển dùng cổng torrent ngẫu nhiên để có thể chạy song song với Docker.
Nếu cổng 3002 đã được sử dụng, dừng ứng dụng đang chiếm cổng trước khi chạy.

Chạy production: `npm run build && npm start` (server phục vụ luôn cả web ở http://localhost:3001).
Yêu cầu Node >= 22.

## Cách hoạt động

- Add-on theo giao thức Stremio (`manifest.json`, `catalog`, `meta`, `stream`), gọi thẳng từ trình duyệt.
- Stream `url`: phát trực tiếp. Stream `infoHash`: server (`server/index.js`) tải torrent bằng WebTorrent và phát lại qua HTTP Range tại `/api/stream`.
- Add-on và lịch sử (kèm vị trí đang xem) lưu trong localStorage.
- Phím tắt: Space, ←/→ (±10 giây), M (tắt tiếng), F (toàn màn hình).
- Nút CC trên thanh điều khiển cho phép chọn hoặc tắt phụ đề, ưu tiên tiếng Việt; nút bên cạnh chỉnh chữ và nền. Ký hiệu `\n` hoặc `\N` trong nội dung phụ đề được hiển thị thành xuống dòng. Phụ đề cần add-on hỗ trợ và URL cho phép trình duyệt tải.

## Docker

    docker compose up -d --build     # http://localhost:3001

Phim tải vào `DOWNLOAD_DIR` (mặc định thư mục tạm của hệ điều hành, trong Docker là volume `/data`). Đây là bộ nhớ đệm: khi chọn nguồn mới, cache torrent cũ không còn được xem sẽ được xóa; torrent không có ai xem trong `IDLE_MINUTES` phút (mặc định 30) cũng được dọn. Dữ liệu không còn bị xóa tự động khi server khởi động lại.
Trang Lịch sử có nút **Xóa cache phim**: sau khi xác nhận, nút xóa cache không được xem, bao gồm cả các mục cũ trong `DOWNLOAD_DIR`. Những mục cũ không xác định được nguồn sẽ được bỏ qua nếu có torrent đang xem. Nút không xóa lịch sử hoặc add-on. Trên nhiều tab, phim đang mở được bảo vệ bằng tín hiệu định kỳ; nếu mất kết nối, bảo vệ hết hạn sau 5 phút.
Torrent được đọc theo từng khối nhỏ thay vì chọn tải toàn bộ phim ngay từ đầu. Dữ liệu đã tải vẫn lưu cho đến khi torrent được dọn; chưa có cache cuộn theo số phút hoặc giới hạn dung lượng.
Cổng 6881 (TCP/UDP) giúp nhận kết nối torrent từ bên ngoài, mở thêm trên firewall/router nếu muốn tốc độ tốt hơn.

## Giới hạn

Nguồn torrent MKV, nguồn có âm thanh AC-3/E-AC-3/DTS/TrueHD/MLP và chế độ “Khắc phục âm thanh” được FFmpeg chuyển sang H.264 tối đa 1080p và AAC, phát bằng HLS để có thể tua theo thời lượng gốc. Chuyển mã cần CPU đủ mạnh và có thể chờ khi tải dữ liệu torrent. Các torrent khác phát trực tiếp và phụ thuộc vào codec của trình duyệt. Link trực tiếp phụ thuộc vào định dạng và codec của nguồn.
# astro-cine
