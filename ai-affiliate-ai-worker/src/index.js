const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
};

function jsonOk(data, status = 200) {
  return new Response(JSON.stringify({ success: true, data }), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      ...CORS_HEADERS,
    },
  });
}

function jsonError(message, status = 400) {
  return new Response(JSON.stringify({ success: false, error: message }), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      ...CORS_HEADERS,
    },
  });
}

function arrayBufferToBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = "";
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

function buildFallbackScript(product, hashtagsUsed) {
  const title = String(product?.title || "Sản phẩm nổi bật").trim();
  const priceNum = Number(product?.price || 0);
  const priceText = priceNum > 0 ? `${priceNum.toLocaleString("vi-VN")}đ` : "giá ưu đãi";
  const desc = String(product?.description || "").trim();
  const tags = String(hashtagsUsed || "#xuhuong #review #affiliatetiktok").trim();

  return {
    title_caption: `${title} (${priceText}) — Có đáng mua như lời đồn?`,
    hook_text: `Dừng lại 3 giây nếu bạn đang tìm ${title} vừa gọn vừa tiết kiệm!`,
    script_body: desc
      ? `${title} nổi bật nhờ ${desc}. Mức giá tham khảo chỉ ${priceText}, dùng thực tế rất tiện và dễ chốt đơn.`
      : `Trải nghiệm thực tế ${title}: thiết kế tiện dụng, dễ dùng hằng ngày mà mức giá chỉ khoảng ${priceText}.`,
    cta_text: "Bấm ngay giỏ hàng góc trái để xem ưu đãi hôm nay nhé!",
    hashtags_used: tags,
    provider: "local-template-fallback",
  };
}

async function handleGenerateScript(env, body) {
  const product = body?.product || body || {};
  const title = String(product?.title || "").trim();
  if (!title) {
    return jsonError("Thiếu tên sản phẩm (title) để sinh kịch bản", 400);
  }

  const hashtagsUsed = String(body?.hashtags_used || product?.hashtags_used || "").trim();
  const apiKey = env?.GEMINI_API_KEY;
  const model = env?.GEMINI_MODEL || "gemini-2.5-flash";

  if (!apiKey) {
    return jsonOk({
      ...buildFallbackScript(product, hashtagsUsed),
      note: "Chưa cấu hình GEMINI_API_KEY trên ai-affiliate-ai-worker nên đang dùng mẫu dự phòng.",
    });
  }

  const priceText = Number(product?.price || 0) > 0
    ? `${Number(product.price).toLocaleString("vi-VN")} VND`
    : "Chưa rõ giá";

  const promptText = `Bạn là chuyên gia viết kịch bản video ngắn TikTok / Shopee Video chuyển đổi cao (tiếng Việt tự nhiên, súc tích 25-35 giây).
Thông tin sản phẩm:
- Tên sản phẩm: ${title}
- Ngành hàng: ${product?.category || "Chung"}
- Giá bán: ${priceText}
- Mô tả / điểm nổi bật: ${product?.description || "Sản phẩm bán chạy, đánh giá tốt"}
- Hashtags gợi ý: ${hashtagsUsed || "#xuhuong #review"}

Hãy trả về DUY NHẤT một JSON hợp lệ (không bọc markdown) gồm đúng 5 trường:
{
  "title_caption": "Caption đăng video ngắn gọn thu hút",
  "hook_text": "Câu mở đầu 3 giây giữ chân người xem",
  "script_body": "Nội dung chính nêu trải nghiệm & lợi ích rõ ràng",
  "cta_text": "Lời kêu gọi bấm giỏ hàng tự nhiên",
  "hashtags_used": "Chuỗi hashtags cách nhau bởi dấu cách"
}`;

  const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const res = await fetch(geminiUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [{ parts: [{ text: promptText }] }],
      generationConfig: {
        temperature: 0.7,
        responseMimeType: "application/json",
      },
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    return jsonError(`Lỗi Gemini API (${res.status}): ${errText.slice(0, 300)}`, 502);
  }

  const data = await res.json();
  const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || "";
  let parsed = null;
  try {
    const cleaned = rawText.replace(/^```json\s*/i, "").replace(/```$/i, "").trim();
    parsed = JSON.parse(cleaned);
  } catch {
    return jsonOk({
      ...buildFallbackScript(product, hashtagsUsed),
      raw_ai_text: rawText,
    });
  }

  return jsonOk({
    title_caption: parsed.title_caption || `${title} — Review nhanh`,
    hook_text: parsed.hook_text || "",
    script_body: parsed.script_body || "",
    cta_text: parsed.cta_text || "",
    hashtags_used: parsed.hashtags_used || hashtagsUsed || "#xuhuong #review",
    provider: `gemini:${model}`,
  });
}

async function handleGenerateVoice(env, body) {
  const apiKey = env?.ELEVENLABS_API_KEY;
  if (!apiKey) {
    return jsonError(
      "Chưa cấu hình ELEVENLABS_API_KEY trên ai-affiliate-ai-worker (chạy: npx wrangler secret put ELEVENLABS_API_KEY)",
      400
    );
  }

  const combinedText = [
    body?.text,
    body?.hook_text,
    body?.script_body,
    body?.cta_text,
  ]
    .map((part) => String(part || "").trim())
    .filter(Boolean)
    .join(". ");

  if (!combinedText) {
    return jsonError("Thiếu nội dung lời thoại để chuyển thành giọng nói", 400);
  }

  const voiceId = String(
    body?.voice_id || env?.ELEVENLABS_VOICE_ID || "EXAVITQu4vr4xnSDxMaL"
  ).trim();
  const modelId = String(
    body?.model_id || env?.ELEVENLABS_MODEL_ID || "eleven_multilingual_v2"
  ).trim();

  const ttsUrl = `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}`;
  const ttsRes = await fetch(ttsUrl, {
    method: "POST",
    headers: {
      "xi-api-key": apiKey,
      "Content-Type": "application/json",
      Accept: "audio/mpeg",
    },
    body: JSON.stringify({
      text: combinedText,
      model_id: modelId,
      voice_settings: {
        stability: Number(body?.stability ?? 0.45),
        similarity_boost: Number(body?.similarity_boost ?? 0.78),
      },
    }),
  });

  if (!ttsRes.ok) {
    const errText = await ttsRes.text();
    return jsonError(`Lỗi ElevenLabs API (${ttsRes.status}): ${errText.slice(0, 300)}`, 502);
  }

  const audioBuffer = await ttsRes.arrayBuffer();
  const base64Audio = arrayBufferToBase64(audioBuffer);

  return jsonOk({
    voice_id: voiceId,
    model_id: modelId,
    character_count: combinedText.length,
    mime_type: "audio/mpeg",
    audio_data_url: `data:audio/mpeg;base64,${base64Audio}`,
  });
}

export default {
  async fetch(request, env) {
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, "") || "/";

    try {
      if (path === "/" || path === "/api/health") {
        return jsonOk({
          service: "ai-affiliate-ai-worker",
          mode: "standalone-ai-api",
          version: "v14",
          has_gemini_key: Boolean(env?.GEMINI_API_KEY),
          has_elevenlabs_key: Boolean(env?.ELEVENLABS_API_KEY),
          default_voice_id: env?.ELEVENLABS_VOICE_ID || "EXAVITQu4vr4xnSDxMaL",
        });
      }

      if (path === "/api/ai/generate-script" && request.method === "POST") {
        const body = await request.json();
        return handleGenerateScript(env, body);
      }

      if (path === "/api/ai/generate-voice" && request.method === "POST") {
        const body = await request.json();
        return handleGenerateVoice(env, body);
      }

      return jsonError(`Không tìm thấy AI endpoint: ${request.method} ${path}`, 404);
    } catch (err) {
      return jsonError(err?.message || "Lỗi xử lý AI Worker", 500);
    }
  },
};
