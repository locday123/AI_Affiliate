# ai-affiliate-ai-worker (API AI Độc Lập)

Service Cloudflare Worker riêng biệt chuyên xử lý các tác vụ AI (tách rời hoàn toàn khỏi `d1-manager-api`):
- `GET /` hoặc `GET /api/health`: Kiểm tra trạng thái service AI & cấu hình key.
- `POST /api/ai/generate-script`: Sinh kịch bản video ngắn (`title_caption`, `hook_text`, `script_body`, `cta_text`, `hashtags_used`) bằng Gemini API (hoặc fallback thông minh nếu chưa cấu hình `GEMINI_API_KEY`).
- `POST /api/ai/generate-voice`: Chuyển lời thoại thành âm thanh MP3 qua **ElevenLabs Text-to-Speech API** (`data:audio/mpeg;base64,...` hoặc binary audio).

## Cài đặt & Deploy
```bash
cd ai-affiliate-ai-worker
npm install
npx wrangler secret put GEMINI_API_KEY
npx wrangler secret put ELEVENLABS_API_KEY
npx wrangler deploy
```
Sau khi deploy, cập nhật `AI_API_BASE_URL` trong `ai-affiliate-mui-admin/src/services/config.js` theo URL Worker vừa tạo.
