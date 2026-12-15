# AI Affiliate Fullstack + Standalone AI Worker (v14)

Hệ thống gồm 3 phần tách biệt rõ ràng:
1. **`d1-manager-api/`**: Backend CRUD, lịch 24h & cron quản lý database D1 (`ai_affiliate`).
2. **`ai-affiliate-ai-worker/`**: API AI độc lập (tách khỏi backend database) chuyên sinh kịch bản (Gemini) và tạo thoại (ElevenLabs).
3. **`ai-affiliate-mui-admin/`**: Giao diện quản trị React + MUI.

## 1. Deploy Backend D1 (`d1-manager-api`)
```bash
cd d1-manager-api
npx wrangler d1 execute ai_affiliate --remote --file=./schema.sql
npx wrangler d1 execute ai_affiliate --remote --file=./seed.sql
npx wrangler deploy
```

## 2. Deploy AI Worker Độc Lập (`ai-affiliate-ai-worker`)
```bash
cd ai-affiliate-ai-worker
npm install
npx wrangler secret put GEMINI_API_KEY
npx wrangler secret put ELEVENLABS_API_KEY
npx wrangler deploy
```

## 3. Chạy & Deploy Frontend Admin (`ai-affiliate-mui-admin`)
```bash
cd ai-affiliate-mui-admin
npm install
npm run dev
```
> Bạn có thể nhập trực tiếp URL của `ai-affiliate-ai-worker` ngay trên tab **Kịch bản & Video** và bấm **Lưu & Kiểm tra AI API**.
