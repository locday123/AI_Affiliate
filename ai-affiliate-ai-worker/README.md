# ai-affiliate-ai-worker (API AI Độc Lập — v19)

Service Cloudflare Worker riêng biệt chuyên xử lý các tác vụ AI (tách rời hoàn toàn khỏi `d1-manager-api`):
- `GET /` hoặc `GET /api/health`: Kiểm tra trạng thái service AI & cấu hình key.
- `POST /api/ai/generate-script`: Sinh kịch bản video ngắn tiếng Việt (`title_caption`, `hook_text`, `script_body`, `cta_text`, `hashtags_used`).
  - **Ưu tiên 1 (`OPENROUTER_API_KEY`)**: Gọi Gemini qua OpenRouter BYOK (Bring Your Own Key) để dùng chính Gemini API Key của bạn mà không bị lỗi vị trí IP của Cloudflare Workers, chạy hoàn toàn trên cloud kể cả khi tắt máy.
  - **Ưu tiên 2 (`GEMINI_API_KEY`)**: Gọi trực tiếp Gemini API (nếu có cấu hình).
  - **Dự phòng (`[ai]` binding)**: Tự động fallback sang Cloudflare Workers AI và mẫu cục bộ.
- `POST /api/ai/generate-voice`: Chuyển lời thoại thành âm thanh MP3 qua **ElevenLabs Text-to-Speech API** (`data:audio/mpeg;base64,...`).

## Cài đặt & Deploy
1. Trên OpenRouter: vào **Settings → Integrations (BYOK)**, dán **Google AI Studio / Gemini API Key** của bạn; sau đó vào **Settings → Keys** tạo `OPENROUTER_API_KEY`.
2. Cấu hình secret & deploy Worker:
```bash
cd ai-affiliate-ai-worker
npm install
npx wrangler secret put OPENROUTER_API_KEY
npx wrangler secret put ELEVENLABS_API_KEY
npx wrangler deploy
```
