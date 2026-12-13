# AI Affiliate Admin (React + Material-UI)

Trang quản trị sử dụng **React + Material-UI (MUI)**, kết nối trực tiếp tới Cloudflare Worker API (`https://ai-affiliate-server.xuanloc060393phu.workers.dev`) quản lý database `ai_affiliate`.

## Tính năng
- **Bắt buộc đăng nhập mỗi lần mở / tải lại trang:** Trạng thái đăng nhập giữ trong state RAM của `App.jsx`.
- **Giao diện Material-UI:** `AppBar`, `Drawer`, `Card`, `Table`, `TextField`, `Chip`, `Snackbar` và theme tối.
- **Tách module rõ ràng:** Chia theo `services/`, `components/` và `features/` (`products`, `hashtags`, `prompts`, `videos`, `logs`).

## Cách chạy
```bash
npm install
npm run dev
```
Tài khoản mặc định: `admin` / `123456` (có thể đổi trong `src/services/config.js`).
