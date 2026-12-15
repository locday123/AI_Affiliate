# ai-affiliate-ai-worker (API AI Độc Lập — v19)

Service Cloudflare Worker riêng biệt chỉ sử dụng **OpenRouter** cho tác vụ sinh kịch bản tiếng Việt (định tuyến model Gemini qua OpenRouter BYOK) và **ElevenLabs** cho chuyển thoại MP3:
- `GET /` hoặc `GET /api/health`: Kiểm tra trạng thái service AI & cấu hình key.
- `POST /api/ai/generate-script`: Sinh kịch bản video ngắn tiếng Việt qua OpenRouter (`OPENROUTER_API_KEY`), fallback về mẫu cục bộ nếu OpenRouter lỗi tạm thời.
- `POST /api/ai/generate-voice`: Chuyển lời thoại thành âm thanh MP3 qua **ElevenLabs Text-to-Speech API** (`data:audio/mpeg;base64,...`).

## Cài đặt & Deploy
```bash
cd ai-affiliate-ai-worker
npm install
npx wrangler secret put OPENROUTER_API_KEY
npx wrangler secret put ELEVENLABS_API_KEY
npx wrangler deploy
```
