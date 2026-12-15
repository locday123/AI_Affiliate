# AI Affiliate Fullstack + Standalone AI Worker (v19)

Hệ thống gồm 3 phần tách biệt rõ ràng:
1. **`d1-manager-api/`**: Backend CRUD, lịch 24h & cron quản lý database D1 (`ai_affiliate`).
2. **`ai-affiliate-ai-worker/`**: API AI độc lập chuyên sinh kịch bản tiếng Việt (ưu tiên Gemini qua OpenRouter BYOK, fallback Workers AI) và tạo thoại (ElevenLabs).
3. **`ai-affiliate-mui-admin/`**: Giao diện quản trị React + MUI.

## 1. Deploy Backend D1 (`d1-manager-api`)
```bash
cd d1-manager-api
npx wrangler d1 execute ai_affiliate --remote --file=./schema.sql
npx wrangler d1 execute ai_affiliate --remote --file=./seed.sql
npx wrangler deploy
```

## 2. Cấu hình OpenRouter BYOK & Deploy AI Worker (`ai-affiliate-ai-worker`)
- Trên OpenRouter: dán `GEMINI_API_KEY` của bạn vào **Settings → Integrations (BYOK)** và tạo `OPENROUTER_API_KEY` tại **Settings → Keys**.
- Deploy Worker:
```bash
cd ai-affiliate-ai-worker
npm install
npx wrangler secret put OPENROUTER_API_KEY
npx wrangler secret put ELEVENLABS_API_KEY
npx wrangler deploy
```

## 3. Chạy & Deploy Frontend Admin (`ai-affiliate-mui-admin`)
```bash
cd ai-affiliate-mui-admin
npm install
npm run dev
```
