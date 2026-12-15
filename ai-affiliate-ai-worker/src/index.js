const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
};

const DEFAULT_OPENROUTER_MODEL = "google/gemini-2.5-flash";
const DEFAULT_OPENROUTER_BASE_URL = "https://openrouter.ai/api/v1";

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

function buildFallbackScript(product, hashtagsUsed, extra = {}) {
  const title = String(product?.title || "Sản phẩm nổi bật").trim();
  const priceNum = Number(product?.price || 0);
  const priceText = priceNum > 0 ? `${priceNum.toLocaleString("vi-VN")}đ` : "giá ưu đãi";
  const desc = String(product?.description || "").trim();
  const tags = String(hashtagsUsed || "#xuhuong #review #affiliatetiktok").trim();

  return {
    title_caption: `${title} (${priceText}) — Có đáng tiền để chốt ngay?`,
    hook_text: `Nếu bạn đang tìm ${title} vừa gọn vừa tiết kiệm thì xem hết 30 giây này nhé!`,
    script_body: desc
      ? `${title} ghi điểm nhờ ${desc}. Mức giá tham khảo chỉ ${priceText}, dùng hằng ngày rất tiện.`
      : `Mình mới thử ${title} thấy khá gọn và dễ dùng mỗi ngày, mức giá tham khảo chỉ khoảng ${priceText}.`,
    cta_text: "Bấm ngay giỏ hàng góc trái để săn ưu đãi hôm nay nhé!",
    hashtags_used: tags,
    provider: "local-template-fallback",
    ...extra,
  };
}

function buildScriptPrompt(product, hashtagsUsed) {
  const title = String(product?.title || "").trim();
  const priceText =
    Number(product?.price || 0) > 0
      ? `${Number(product.price).toLocaleString("vi-VN")} VND`
      : "Chưa rõ giá";

  return `Bạn là người sáng tạo nội dung TikTok / Shopee Video tại Việt Nam, chuyên viết kịch bản review ngắn 25-35 giây có tỷ lệ chuyển đổi cao.
Yêu cầu văn phong:
- Viết tiếng Việt tự nhiên như người thật đang nói chuyện đời thường, câu ngắn gọn, dễ đọc thành lời thoại (voice-over).
- Tránh văn dịch thuật cứng nhắc và tránh lặp các cụm từ sáo rỗng (như "đáng mua như lời đồn", "trải nghiệm thực tế").
- Hook 3 giây đầu đánh trúng vấn đề hoặc sự tò mò của người xem; thân bài nêu rõ 1-2 lợi ích sát nhu cầu và mức giá; CTA tự nhiên, nhẹ nhàng.

Thông tin sản phẩm:
- Tên sản phẩm: ${title}
- Ngành hàng: ${product?.category || "Chung"}
- Giá bán: ${priceText}
- Mô tả / điểm nổi bật: ${product?.description || "Sản phẩm tiện dụng, bán chạy"}
- Hashtags gợi ý: ${hashtagsUsed || "#xuhuong #review"}

Hãy trả về DUY NHẤT một JSON hợp lệ (không bọc markdown) gồm đúng 5 trường:
{
  "title_caption": "Caption đăng video ngắn gọn thu hút",
  "hook_text": "Câu mở đầu 3 giây giữ chân người xem",
  "script_body": "Nội dung chính nêu điểm đáng tiền & lợi ích rõ ràng",
  "cta_text": "Lời kêu gọi bấm giỏ hàng tự nhiên",
  "hashtags_used": "Chuỗi hashtags cách nhau bởi dấu cách"
}`;
}

function parseScriptJson(rawText, product, hashtagsUsed, providerLabel) {
  const text = String(rawText || "").trim();
  if (!text) return null;

  try {
    const cleaned = text
      .replace(/^```json\s*/i, "")
      .replace(/^```\s*/i, "")
      .replace(/```$/i, "")
      .trim();
    const jsonMatch = cleaned.match(/\{[\s\S]*\}/);
    const parsed = JSON.parse(jsonMatch ? jsonMatch[0] : cleaned);

    return {
      title_caption: parsed.title_caption || `${product.title} — Review nhanh`,
      hook_text: parsed.hook_text || "",
      script_body: parsed.script_body || "",
      cta_text: parsed.cta_text || "",
      hashtags_used: parsed.hashtags_used || hashtagsUsed || "#xuhuong #review",
      provider: providerLabel,
    };
  } catch {
    return null;
  }
}

async function callOpenRouterScript(env, product, hashtagsUsed) {
  const apiKey = env?.OPENROUTER_API_KEY;
  if (!apiKey) {
    return {
      ok: false,
      status: 400,
      reason: "missing_openrouter_key",
      detail: "Chưa cấu hình OPENROUTER_API_KEY trên ai-affiliate-ai-worker",
    };
  }

  const baseUrl = String(env?.OPENROUTER_BASE_URL || DEFAULT_OPENROUTER_BASE_URL)
    .trim()
    .replace(/\/+$/, "");
  const model = String(env?.OPENROUTER_MODEL || DEFAULT_OPENROUTER_MODEL).trim();
  const promptText = buildScriptPrompt(product, hashtagsUsed);

  const headers = {
    Authorization: `Bearer ${apiKey}`,
    "Content-Type": "application/json",
    "X-Title": env?.OPENROUTER_APP_NAME || "AI Affiliate Studio",
  };
  if (env?.OPENROUTER_SITE_URL) {
    headers["HTTP-Referer"] = String(env.OPENROUTER_SITE_URL).trim();
  }

  const res = await fetch(`${baseUrl}/chat/completions`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      model,
      messages: [
        {
          role: "system",
          content:
            "Bạn là chuyên gia viết kịch bản video ngắn tiếng Việt tự nhiên, đời thường. Luôn trả về duy nhất JSON hợp lệ.",
        },
        {
          role: "user",
          content: promptText,
        },
      ],
      temperature: 0.8,
      response_format: { type: "json_object" },
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    return {
      ok: false,
      status: res.status,
      reason: "openrouter_http_error",
      detail: `Lỗi OpenRouter API (${res.status}): ${errText.slice(0, 300)}`,
    };
  }

  const data = await res.json();
  const messageContent = data?.choices?.[0]?.message?.content;
  const rawText = Array.isArray(messageContent)
    ? messageContent.map((part) => part?.text || "").join("")
    : String(messageContent || "");

  const parsed = parseScriptJson(rawText, product, hashtagsUsed, `openrouter:${model}`);
  if (!parsed) {
    return {
      ok: false,
      status: 502,
      reason: "openrouter_parse_error",
      detail: "Không phân tích được JSON từ phản hồi OpenRouter",
      raw_ai_text: rawText,
    };
  }

  return { ok: true, data: parsed };
}

async function handleGenerateScript(env, body) {
  const product = body?.product || body || {};
  const title = String(product?.title || "").trim();
  if (!title) {
    return jsonError("Thiếu tên sản phẩm (title) để sinh kịch bản", 400);
  }

  const hashtagsUsed = String(body?.hashtags_used || product?.hashtags_used || "").trim();
  const orRes = await callOpenRouterScript(env, product, hashtagsUsed);
  if (orRes.ok) {
    return jsonOk(orRes.data);
  }

  if (orRes.reason === "missing_openrouter_key") {
    return jsonError(orRes.detail, 400);
  }

  return jsonOk(
    buildFallbackScript(product, hashtagsUsed, {
      note: `${orRes.detail} — đang dùng mẫu dự phòng.`,
    })
  );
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
          version: "v19",
          ai_provider: "openrouter",
          has_openrouter_key: Boolean(env?.OPENROUTER_API_KEY),
          openrouter_model: env?.OPENROUTER_MODEL || DEFAULT_OPENROUTER_MODEL,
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
