const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
};

const DEFAULT_WORKERS_AI_MODEL = "@cf/meta/llama-3.3-70b-instruct-fp8-fast";
const FALLBACK_WORKERS_AI_MODELS = [
  "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
  "@cf/meta/llama-3.1-8b-instruct-fp8",
  "@cf/mistral/mistral-7b-instruct-v0.1",
];
const DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite";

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
    title_caption: `${title} (${priceText}) — Có đáng mua như lời đồn?`,
    hook_text: `Dừng lại 3 giây nếu bạn đang tìm ${title} vừa gọn vừa tiết kiệm!`,
    script_body: desc
      ? `${title} nổi bật nhờ ${desc}. Mức giá tham khảo chỉ ${priceText}, dùng thực tế rất tiện và dễ chốt đơn.`
      : `Trải nghiệm thực tế ${title}: thiết kế tiện dụng, dễ dùng hằng ngày mà mức giá chỉ khoảng ${priceText}.`,
    cta_text: "Bấm ngay giỏ hàng góc trái để xem ưu đãi hôm nay nhé!",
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

  return `Bạn là chuyên gia viết kịch bản video ngắn TikTok / Shopee Video chuyển đổi cao (tiếng Việt tự nhiên, súc tích 25-35 giây).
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

async function callGeminiScript(env, product, hashtagsUsed) {
  const apiKey = env?.GEMINI_API_KEY;
  if (!apiKey) {
    return { ok: false, reason: "missing_gemini_key", detail: "Chưa cấu hình GEMINI_API_KEY" };
  }

  const model = env?.GEMINI_MODEL || DEFAULT_GEMINI_MODEL;
  const promptText = buildScriptPrompt(product, hashtagsUsed);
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
    return {
      ok: false,
      status: res.status,
      reason: "gemini_http_error",
      detail: `Lỗi Gemini API (${res.status}): ${errText.slice(0, 300)}`,
    };
  }

  const data = await res.json();
  const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || "";
  const parsed = parseScriptJson(rawText, product, hashtagsUsed, `gemini:${model}`);
  if (!parsed) {
    return {
      ok: false,
      reason: "gemini_parse_error",
      detail: "Không phân tích được JSON từ phản hồi Gemini",
      raw_ai_text: rawText,
    };
  }

  return { ok: true, data: parsed };
}

async function callWorkersAiScript(env, product, hashtagsUsed) {
  if (!env?.AI || typeof env.AI.run !== "function") {
    return {
      ok: false,
      reason: "missing_workers_ai_binding",
      detail: "Chưa gắn binding [ai] trong wrangler.toml",
    };
  }

  const configuredModel = String(env?.WORKERS_AI_MODEL || "").trim();
  const modelCandidates = [
    ...(configuredModel ? [configuredModel] : []),
    ...FALLBACK_WORKERS_AI_MODELS,
  ].filter((m, idx, arr) => m && m !== "@cf/meta/infire-llama-3.1-8b-instruct" && arr.indexOf(m) === idx);

  const promptText = buildScriptPrompt(product, hashtagsUsed);
  let lastError = "Lỗi gọi Cloudflare Workers AI";

  for (const model of modelCandidates) {
    try {
      const aiResult = await env.AI.run(model, {
        messages: [
          {
            role: "system",
            content:
              "Bạn là trợ lý viết kịch bản video ngắn tiếng Việt. Luôn trả về đúng định dạng JSON hợp lệ.",
          },
          {
            role: "user",
            content: promptText,
          },
        ],
        temperature: 0.7,
        max_tokens: 600,
      });

      const rawText =
        typeof aiResult === "string"
          ? aiResult
          : aiResult?.response || aiResult?.result?.response || JSON.stringify(aiResult || "");

      const parsed = parseScriptJson(rawText, product, hashtagsUsed, `workers-ai:${model}`);
      if (parsed) {
        return { ok: true, data: parsed };
      }

      const fallback = buildFallbackScript(product, hashtagsUsed, {
        provider: `workers-ai:${model}`,
        raw_ai_text: rawText,
      });
      return { ok: true, data: fallback };
    } catch (err) {
      lastError = err?.message || lastError;
      // Nếu model bị deprecated hoặc không khả dụng thì tự thử model kế tiếp trong danh sách
      continue;
    }
  }

  return {
    ok: false,
    reason: "workers_ai_error",
    detail: lastError,
  };
}

async function handleGenerateScript(env, body) {
  const product = body?.product || body || {};
  const title = String(product?.title || "").trim();
  if (!title) {
    return jsonError("Thiếu tên sản phẩm (title) để sinh kịch bản", 400);
  }

  const hashtagsUsed = String(body?.hashtags_used || product?.hashtags_used || "").trim();
  const requestedProvider = String(body?.provider || env?.AI_PROVIDER || "auto")
    .trim()
    .toLowerCase();

  // Chế độ ép gọi riêng Workers AI
  if (requestedProvider === "workers-ai" || requestedProvider === "cf") {
    const cfRes = await callWorkersAiScript(env, product, hashtagsUsed);
    if (cfRes.ok) return jsonOk(cfRes.data);
    const geminiFallback = await callGeminiScript(env, product, hashtagsUsed);
    if (geminiFallback.ok) {
      return jsonOk({
        ...geminiFallback.data,
        note: `Workers AI chưa khả dụng (${cfRes.detail}) nên đã tự chuyển sang Gemini.`,
      });
    }
    return jsonOk(
      buildFallbackScript(product, hashtagsUsed, {
        note: `Workers AI & Gemini đều chưa khả dụng (${cfRes.detail}; ${geminiFallback.detail}) nên đang dùng mẫu dự phòng.`,
      })
    );
  }

  // Chế độ ép gọi riêng Gemini
  if (requestedProvider === "gemini") {
    const gemRes = await callGeminiScript(env, product, hashtagsUsed);
    if (gemRes.ok) return jsonOk(gemRes.data);
    return jsonError(gemRes.detail || "Lỗi gọi Gemini API", gemRes.status === 400 ? 400 : 502);
  }

  // Chế độ mặc định ("auto"): thử Gemini trước, nếu gặp lỗi (như lỗi vị trí 400 / thiếu key) thì tự thử Workers AI rồi mới tới mẫu dự phòng
  const gemRes = await callGeminiScript(env, product, hashtagsUsed);
  if (gemRes.ok) {
    return jsonOk(gemRes.data);
  }

  const cfRes = await callWorkersAiScript(env, product, hashtagsUsed);
  if (cfRes.ok) {
    return jsonOk({
      ...cfRes.data,
      note: `Gemini tạm thời không khả dụng (${gemRes.detail}) — đã tự động dùng Cloudflare Workers AI.`,
    });
  }

  return jsonOk(
    buildFallbackScript(product, hashtagsUsed, {
      note: `Gemini (${gemRes.detail}) và Workers AI (${cfRes.detail}) đều chưa dùng được nên đang dùng mẫu dự phòng.`,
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
          version: "v18",
          ai_provider_mode: env?.AI_PROVIDER || "auto",
          has_workers_ai_binding: Boolean(env?.AI && typeof env.AI.run === "function"),
          workers_ai_model: env?.WORKERS_AI_MODEL || DEFAULT_WORKERS_AI_MODEL,
          has_gemini_key: Boolean(env?.GEMINI_API_KEY),
          gemini_model: env?.GEMINI_MODEL || DEFAULT_GEMINI_MODEL,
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
