# AI Affiliate Desktop UI (`v0.1.0`)

Giao diện **Web-OS Desktop độc lập** cho **AI Affiliate Studio** — tách hoàn toàn khỏi `ai-affiliate-mui-admin` (`UI v57`) để bạn chuyển đổi dần từng chức năng mà không ảnh hưởng bản đang chạy.

## Cấu trúc
```text
ai-affiliate-desktop-ui/
├── wrangler.toml
├── README.md
└── public/
    ├── index.html
    ├── css/
    │   └── desktop.css
    └── js/
        ├── config.js       # Endpoint chung với API v29 & AI v48/v49 (có thể override)
        ├── api.js          # Fetch client cho D1 Manager API & AI Worker
        ├── os-shell.js     # Web-OS window manager, taskbar, Alt+Q switcher, theme, scale
        └── apps.js         # Các app đầu tiên nối dữ liệu thật (Tổng quan, Sản phẩm, Video, AI Studio, Cấu hình)
```

## Chạy thử local
```bash
cd ai-affiliate-desktop-ui
npx wrangler dev
```
Hoặc mở bằng bất kỳ static server nào:
```bash
npx serve public
```

## Deploy độc lập (không đụng `UI v57`)
```bash
cd ai-affiliate-desktop-ui
npx wrangler deploy
```

## Đã tích hợp sẵn (Phase 1)
- **Web-OS Shell**: cửa sổ kéo thả/resize, double-click tiêu đề phóng to, nút Ghim kích thước, chuột phải trên Taskbar để đóng/thu nhỏ/đóng tất cả, kéo đổi thứ tự nút Taskbar (lưu `localStorage`), chuyển cửa sổ trực quan **`Alt + Q`** (hoặc `Alt + ~` / nút `⇄`), tỉ lệ UI **`90% / 100% / 110%`**, chế độ **Dark / Light** (sửa sẵn tương phản), chọn style **`macOS / Win 11 / CPS`**, tuỳ chọn **Tắt blur (Mượt)** giảm tải GPU.
- **Tổng quan**: kiểm tra trạng thái live của `d1-manager-api` & `ai-affiliate-ai-worker`, đếm nhanh Sản phẩm / Kịch bản / Audio.
- **Sản phẩm**: tải danh sách thật từ `/api/products`, tìm nhanh không dấu, thêm/xoá nhanh sản phẩm.
- **Kịch bản / Video**: xem danh sách từ `/api/videos`, lọc theo từ khoá, copy kịch bản 1 click, xem trạng thái ảnh/audio.
- **AI Studio**: gọi thử `/api/ai/generate-script` trực tiếp từ cửa sổ Desktop.
- **Cài đặt**: xem quota AI Worker (`/api/ai/cf-usage`, `/api/ai/elevenlabs-usage`) & tuỳ chỉnh URL API nếu muốn trỏ sang staging.

## Lộ trình chuyển đổi dần (gợi ý)
1. **Phase 1 (xong)**: Shell Web-OS + Tổng quan + Sản phẩm + Kịch bản + AI Studio cơ bản + Cài đặt.
2. **Phase 2**: Gallery ảnh storyboard, upload Cloudinary, tạo ảnh AI & tạo voice TTS ngay trong cửa sổ.
3. **Phase 3**: Quản lý Hashtag, Lịch tự động 24h, Logs sử dụng AI & đa tài khoản D1.
4. **Phase 4**: Ngừng dùng `ai-affiliate-mui-admin` khi toàn bộ thao tác hằng ngày đã chuyển xong.
