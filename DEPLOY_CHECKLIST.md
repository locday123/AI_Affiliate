# Checklist Triển Khai & Bảo Mật (AI Affiliate Hybrid)

## 1. Cấu hình Secrets (chỉ chạy 1 lần mỗi môi trường)

### `d1-manager-api`
```bash
cd d1-manager-api
npx wrangler secret put CF_TOKEN_ENCRYPTION_KEY   # Khóa mã hóa AES-GCM (KHÔNG đổi khi đã có dữ liệu mã hóa)
npx wrangler secret put INTERNAL_SERVICE_KEY      # Khóa nội bộ riêng cho worker-to-worker
npx wrangler secret put ADMIN_API_KEY             # Bật bảo vệ toàn bộ endpoint admin
npx wrangler secret put CLOUDINARY_API_SECRET
```

### `ai-affiliate-ai-worker`
```bash
cd ai-affiliate-ai-worker
npx wrangler secret put CF_TOKEN_ENCRYPTION_KEY
npx wrangler secret put INTERNAL_SERVICE_KEY      # Giống d1-manager-api
npx wrangler secret put ADMIN_API_KEY             # Giống d1-manager-api
```

### `ai-affiliate-mui-admin`
Tạo `.env.local` dựa trên `.env.example`, sau đó deploy:
- Đặt `VITE_API_BASE_URL`, `VITE_AI_API_BASE_URL`.
- Nếu đã bật `ADMIN_API_KEY` trên workers, lưu khóa vào `localStorage.setItem("ai_affiliate_admin_key", "<KEY>")` (hoặc qua biến môi trường build nếu build nội bộ riêng).

## 2. Thứ tự Deploy

1. `d1-manager-api`: `npm test && npm run deploy`
2. `ai-affiliate-ai-worker`: `npm test && npm run deploy`
3. `ai-affiliate-mui-admin`: `npm run build && npm run deploy`

## 3. Siết CORS

Trong `wrangler.toml` của cả 2 worker, thêm vào `[vars]`:
```toml
ALLOWED_ORIGINS = "https://<domain-admin-cua-ban>,http://localhost:5173"
```

## 4. Bảo trì D1 định kỳ

Gọi endpoint (kèm `Authorization: Bearer <ADMIN_API_KEY>`):
```bash
curl -X POST https://<d1-api>/api/admin/cleanup-logs \
  -H "Content-Type: application/json" \
  -d '{"retention_days": 90, "dry_run": true}'
```
Sau khi kiểm tra số lượng bản ghi khớp (`matched`), đổi `"dry_run": false`.
