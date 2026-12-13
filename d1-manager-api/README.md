# AI Affiliate D1 Manager API (`ai_affiliate`)

Server Cloudflare Worker quản lý cơ sở dữ liệu Cloudflare D1 (`ai_affiliate`), trả về dữ liệu định dạng JSON và tổ chức theo kiến trúc tách module.

## Cấu trúc thư mục
- `schema.sql`: Tạo 5 bảng (`products`, `hashtags`, `prompts`, `videos`, `publish_logs`) và các index.
- `seed.sql`: Dữ liệu prompt mẫu ban đầu (`script_hook_cta`).
- `wrangler.toml`: Cấu hình Worker đã điền sẵn `database_name = "ai_affiliate"` và `database_id = "ed424e0c-6595-4f74-bc50-5c0b27c37f36"`.
- `src/index.js`: Điều phối route chính, CORS và bắt lỗi chung.
- `src/lib/response.js`: Hàm đóng gói phản hồi JSON và lọc dữ liệu đầu vào.
- `src/lib/crud.js`: Các hàm đọc/thêm/sửa/xóa (CRUD) dùng chung cho các bảng.
- `src/routes/prompts.js`: Route xử lý riêng cho bảng `prompts` và endpoint `/api/prompts/active`.

## Các bước chạy nhanh
1. Tạo bảng và nạp prompt mẫu vào D1:
   - Chạy lên Cloudflare (remote):
     `npx wrangler d1 execute ai_affiliate --remote --file=./schema.sql`
     `npx wrangler d1 execute ai_affiliate --remote --file=./seed.sql`
   - Chạy thử local:
     `npx wrangler d1 execute ai_affiliate --local --file=./schema.sql`
     `npx wrangler d1 execute ai_affiliate --local --file=./seed.sql`
2. Chạy thử server ở máy cá nhân:
   `npx wrangler dev`
3. Deploy lên Cloudflare Workers:
   `npx wrangler deploy`
