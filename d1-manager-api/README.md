# d1-manager-api (Cloudflare Worker + D1 v13)

Backend REST API quản lý toàn bộ 7 bảng của hệ thống **ai_affiliate**:
- `products` & `product_snapshots` (hỗ trợ crawler `POST /api/crawler/products` tự động UPSERT, ghi snapshot lịch sử và chấm `hot_score` 0–100)
- `hashtags` & `product_hashtags` (`GET/PUT /api/products/:id/hashtags` để gắn bộ hashtag đi chung với từng sản phẩm)
- `prompts` (`GET /api/prompts/active/:prompt_key`)
- `videos` & `publish_logs`

## Cập nhật schema D1 - new build api
```bash
npx wrangler d1 execute ai_affiliate --remote --file=./schema.sql
npx wrangler d1 execute ai_affiliate --remote --file=./seed.sql
npx wrangler deploy
```
