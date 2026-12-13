# AI Affiliate Fullstack (Backend D1 API + Frontend Admin v13)

## 1. Cập nhật Database & Deploy Backend (`d1-manager-api`)
```bash
cd d1-manager-api
npx wrangler d1 execute ai_affiliate --remote --file=./schema.sql
npx wrangler d1 execute ai_affiliate --remote --file=./seed.sql
npx wrangler deploy
```

## 2. Chạy Frontend Admin (`ai-affiliate-mui-admin`)
```bash
cd ai-affiliate-mui-admin
npm install
npm run dev
```

## CI/CD & Deploy Notes
- Thêm `[skip ci]` vào commit message nếu chỉ chỉnh tài liệu/ghi chú để tránh chạy lại build không cần thiết.
- Frontend `ai-affiliate-mui-admin` đã khai báo sẵn `wrangler` trong `devDependencies`, script `"deploy": "vite build && wrangler deploy"` và file `wrangler.jsonc`.
