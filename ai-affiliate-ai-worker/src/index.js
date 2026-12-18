const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Requested-With",
  "Access-Control-Max-Age": "86400",
};

function applyCorsHeaders(baseHeaders = {}) {
  const headers = new Headers(baseHeaders);
  headers.set("Access-Control-Allow-Origin", "*");
  headers.set("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS");
  headers.set("Access-Control-Allow-Headers", "Content-Type, Authorization, X-Requested-With");
  headers.set("Access-Control-Max-Age", "86400");
  return headers;
}

const DEFAULT_OPENROUTER_MODEL = "google/gemini-4-hydrogen";
const DEFAULT_CF_IMAGE_MODEL = "@cf/black-forest-labs/flux-1-schnell";
const DEFAULT_OPENROUTER_BASE_URL = "https://openrouter.ai/api/v1";

function jsonOk(data, status = 200) {
  return new Response(JSON.stringify({ success: true, data }), {
    status,
    headers: applyCorsHeaders({
      "Content-Type": "application/json; charset=utf-8",
    }),
  });
}

function jsonError(message, status = 400) {
  return new Response(JSON.stringify({ success: false, error: message }), {
    status,
    headers: applyCorsHeaders({
      "Content-Type": "application/json; charset=utf-8",
    }),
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
    script_notes: "0-3s: Quay cận cảnh sản phẩm mở hộp / trải nghiệm trực tiếp, nhịp nói dứt khoát. Giữa video: Chèn chữ nổi bật lợi ích chính. Cuối video: Chỉ tay về giỏ hàng góc trái.",
    hashtags_used: tags,
    provider: "local-template-fallback",
    ...extra,
  };
}

function renderPromptTemplate(template, product, hashtagsUsed) {
  const raw = String(template || "").trim();
  if (!raw) return "";
  const title = String(product?.title || "").trim();
  const priceNum = Number(product?.price || 0);
  const priceText =
    priceNum > 0
      ? `${priceNum.toLocaleString("vi-VN")} VND`
      : "Chưa rõ giá";
  const category = String(product?.category || "Chung").trim();
  const highlights = String(
    product?.description || product?.highlights || "Sản phẩm tiện dụng, bán chạy"
  ).trim();
  const tags = String(hashtagsUsed || "#xuhuong #review").trim();

  return raw
    .replace(/\{\{\s*title\s*\}\}/gi, title)
    .replace(/\{\{\s*product_title\s*\}\}/gi, title)
    .replace(/\{\{\s*name\s*\}\}/gi, title)
    .replace(/\{\{\s*category\s*\}\}/gi, category)
    .replace(/\{\{\s*price\s*\}\}/gi, priceText)
    .replace(/\{\{\s*description\s*\}\}/gi, highlights)
    .replace(/\{\{\s*highlights\s*\}\}/gi, highlights)
    .replace(/\{\{\s*hashtags\s*\}\}/gi, tags)
    .replace(/\{\{\s*hashtags_used\s*\}\}/gi, tags);
}

function normalizePromptsList(promptInput, promptsListInput) {
  const list = [];
  if (Array.isArray(promptsListInput)) {
    for (const item of promptsListInput) {
      if (item && typeof item === "object") list.push(item);
    }
  }
  if (promptInput && typeof promptInput === "object") {
    const exists = list.some(
      (p) =>
        (p.id != null && promptInput.id != null && Number(p.id) === Number(promptInput.id)) ||
        (p.name && promptInput.name && p.name === promptInput.name && p.system_prompt === promptInput.system_prompt)
    );
    if (!exists) list.unshift(promptInput);
  }
  return list;
}

function buildScriptPrompt(product, hashtagsUsed, promptConfig = null, promptsList = []) {
  const title = String(product?.title || "").trim();
  const priceText =
    Number(product?.price || 0) > 0
      ? `${Number(product.price).toLocaleString("vi-VN")} VND`
      : "Chưa rõ giá";
  const category = String(product?.category || "Chung").trim();
  const highlights = String(product?.description || "Sản phẩm tiện dụng, bán chạy").trim();
  const tags = String(hashtagsUsed || "#xuhuong #review").trim();

  const activePrompts = normalizePromptsList(promptConfig, promptsList);

  const combinedTextForLengthCheck = [
    promptConfig?.system_prompt,
    promptConfig?.user_template,
    ...activePrompts.flatMap((p) => [p?.system_prompt, p?.user_template]),
  ]
    .filter(Boolean)
    .join("\n");

  const wantsLongScript =
    /(3\s*[-–]?\s*4\s*phút|2\s*[-–]?\s*3\s*phút|3\s*phút|4\s*phút|180\s*giây|240\s*giây|[23456]\d{2}\s*từ|chi tiết|dài)/i.test(
      combinedTextForLengthCheck
    );

  const defaultSystemPrompt = wantsLongScript
    ? "Bạn là chuyên gia viết kịch bản video review bán hàng dài 3-4 phút trên TikTok / Shopee Video tại Việt Nam. Viết lời thoại tự nhiên như người thật nói chuyện đời thường, triển khai đầy đủ từng ý, ví dụ và tình huống thực tế. TUYỆT ĐỐI KHÔNG tóm tắt ngắn gọn hay viết 1-2 câu cụt ngủn. Luôn trả về DUY NHẤT một JSON hợp lệ."
    : "Bạn là chuyên gia viết kịch bản video review bán hàng TikTok / Shopee Video tại Việt Nam, giọng văn tự nhiên như người thật nói chuyện đời thường, cuốn hút và giàu thông tin thực tế. Không viết cụt ngủn hay sơ sài. Tránh văn dịch thuật cứng nhắc và tránh lặp cụm từ sáo rỗng. Luôn trả về DUY NHẤT một JSON hợp lệ.";

  let systemInstruction = defaultSystemPrompt;
  const customSections = [];

  activePrompts.forEach((p, idx) => {
    const label = p?.name ? `${p.name}${p?.prompt_key ? ` [${p.prompt_key}]` : ""}` : `Prompt #${idx + 1}`;
    const sysPart = String(p?.system_prompt || "").trim();
    const tplPart = renderPromptTemplate(p?.user_template, product, tags);

    if (idx === 0 && sysPart) {
      systemInstruction = `${sysPart}\n\nQuy tắc kỹ thuật bắt buộc: Luôn trả về DUY NHẤT một JSON hợp lệ (không bọc markdown).${
        wantsLongScript
          ? " Khi viết script_body, phải triển khai đủ ý dài tự nhiên theo yêu cầu thời lượng, không viết rút gọn thành vài câu ngắn."
          : ""
      }`;
    } else if (sysPart) {
      customSections.push(`### Chỉ dẫn bổ sung từ "${label}" (System):\n${sysPart}`);
    }

    if (tplPart) {
      customSections.push(`### Hướng dẫn nội dung từ "${label}":\n${tplPart}`);
    }
  });

  const baseInfoBlock = `Thông tin sản phẩm:
- Tên sản phẩm: ${title}
- Ngành hàng: ${category}
- Giá bán: ${priceText}
- Mô tả / điểm nổi bật: ${highlights}
- Hashtags gợi ý: ${tags}`;

  const extraPromptBlock =
    customSections.length > 0
      ? `\n\nCác quy tắc & mẫu prompt do người dùng chọn (bắt buộc tuân thủ và kết hợp hài hòa):\n${customSections.join("\n\n")}`
      : `\n\nYêu cầu văn phong:\n- Hook 3 giây đầu đánh trúng vấn đề hoặc sự tò mò; thân bài nêu rõ 1-2 lợi ích sát nhu cầu và mức giá; CTA tự nhiên, nhẹ nhàng.`;

  const scriptBodyInstruction = wantsLongScript
    ? "Lời thoại thân bài DÀI, ĐẦY ĐỦ và TỰ NHIÊN (khoảng 300-450 từ nếu prompt yêu cầu video 3-4 phút), chia thành nhiều đoạn/ý liền mạch: đặt vấn đề & đồng cảm -> giới thiệu & lợi ích thực tế -> trải nghiệm/tình huống sử dụng & giải đáp băn khoăn. Không tóm tắt ngắn gọn."
    : "Lời thoại chính đầy đủ, tự nhiên, phân tích trải nghiệm thực tế, lợi ích nổi bật và giải đáp băn khoăn người mua (viết mạch lạc, đủ ý, không viết quá ngắn/cụt ngủn)";

  const userPrompt = `${baseInfoBlock}${extraPromptBlock}

Hãy trả về DUY NHẤT một JSON hợp lệ (không bọc markdown) gồm đúng 6 trường:
{
  "title_caption": "Caption đăng video thu hút, có điểm nhấn",
  "hook_text": "Câu mở đầu 3 giây đầu gây tò mò hoặc đánh trúng nhu cầu/nỗi đau",
  "script_body": "${scriptBodyInstruction}",
  "cta_text": "Lời kêu gọi hành động rõ ràng, tự nhiên, khuyến khích xem/bấm giỏ hàng",
  "script_notes": "Gợi ý cảnh quay, góc máy, chữ hiển thị trên màn hình và nhịp đọc/nhấn giọng theo từng phân đoạn (không phải lời thoại đọc TTS)",
  "hashtags_used": "Chuỗi hashtags liên quan cách nhau bởi dấu cách"
}`;

  return {
    systemPrompt: systemInstruction,
    userPrompt,
    usedPromptNames: activePrompts.map((p, i) => p?.name || `Prompt #${i + 1}`),
    wantsLongScript,
  };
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
      script_notes: parsed.script_notes || "",
      hashtags_used: parsed.hashtags_used || hashtagsUsed || "#xuhuong #review",
      provider: providerLabel,
    };
  } catch {
    return null;
  }
}

async function resolveCfGatewayCredentials(env, accountMode = "") {
  const envApiKey = String(env?.CF_AI_GATEWAY_API_KEY || "").trim();
  const envAccountId = String(env?.CF_AI_GATEWAY_ACCOUNT_ID || "").trim();
  if (envApiKey && envAccountId) {
    return {
      apiKey: envApiKey,
      accountId: envAccountId,
      source: "env",
      label: "ENV",
      error: null,
    };
  }

  const { accounts, error } = await loadManagedCfAccounts(env);
  if (accounts.length === 0) {
    return {
      apiKey: "",
      accountId: "",
      source: "d1",
      label: null,
      error: error || "Chưa có tài khoản Cloudflare nào đang bật trong D1 (cf_accounts).",
    };
  }

  const mode = String(accountMode || "").trim();
  let chosen = null;
  if (mode.startsWith("d1_")) {
    const targetId = Number(mode.slice(3));
    chosen = accounts.find((a) => Number(a.id) === targetId) || null;
  }
  if (!chosen) {
    chosen = accounts[0];
  }

  return {
    apiKey: String(chosen.api_token || "").trim(),
    accountId: String(chosen.account_id || "").trim(),
    source: "d1",
    label: chosen.name || `D1 #${chosen.id}`,
    error: null,
  };
}

async function callCloudflareAiGatewayScript(env, product, hashtagsUsed, promptConfig = null, promptsList = [], accountMode = "") {
  const creds = await resolveCfGatewayCredentials(env, accountMode);
  const { apiKey, accountId } = creds;
  if (!apiKey || !accountId) {
    return {
      ok: false,
      status: 400,
      reason: "missing_cf_ai_gateway_config",
      detail: creds.error || "Chưa cấu hình tài khoản Cloudflare AI Gateway (ENV hoặc D1 cf_accounts).",
    };
  }

  const gatewayId = String(env?.CF_AI_GATEWAY_ID || "").trim();
  const model = String(
    promptConfig?.model_name || env?.CF_AI_GATEWAY_MODEL || env?.OPENROUTER_MODEL || DEFAULT_OPENROUTER_MODEL
  ).trim();
  const builtPrompt = buildScriptPrompt(product, hashtagsUsed, promptConfig, promptsList);

  const headers = {
    Authorization: `Bearer ${apiKey}`,
    "Content-Type": "application/json",
    "cf-aig-request-timeout": "35000",
    "cf-aig-max-attempts": "1",
  };
  if (gatewayId) {
    headers["cf-aig-gateway-id"] = gatewayId;
  }

  const bodyPayload = {
    model,
    messages: [
      { role: "system", content: builtPrompt.systemPrompt },
      { role: "user", content: builtPrompt.userPrompt },
    ],
    max_tokens: builtPrompt.wantsLongScript ? 4096 : 2048,
    response_format: { type: "json_object" },
  };
  // Gemini 4 trên CF AI Gateway: tắt temperature & đặt reasoning_effort=low để không bị nghĩ lâu / treo pending
  if (/^google\/gemini-4/i.test(model)) {
    bodyPayload.reasoning_effort = "low";
  } else {
    bodyPayload.temperature = 0.85;
  }

  const endpoint = `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/v1/chat/completions`;
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 40000);
  let res;
  try {
    res = await fetch(endpoint, {
      method: "POST",
      headers,
      body: JSON.stringify(bodyPayload),
      signal: controller.signal,
    });
  } catch (err) {
    const isAbort = err?.name === "AbortError";
    return {
      ok: false,
      status: isAbort ? 504 : 502,
      reason: isAbort ? "cf_ai_gateway_timeout" : "cf_ai_gateway_network_error",
      detail: isAbort
        ? "Cloudflare AI Gateway quá 40s chưa phản hồi (timeout)"
        : `Lỗi kết nối Cloudflare AI Gateway: ${String(err?.message || err).slice(0, 200)}`,
    };
  } finally {
    clearTimeout(timeoutId);
  }

  if (!res.ok) {
    const errText = await res.text();
    return {
      ok: false,
      status: res.status,
      reason: "cf_ai_gateway_http_error",
      detail: `Lỗi Cloudflare AI Gateway (${res.status}): ${errText.slice(0, 300)}`,
    };
  }

  const data = await res.json();
  const messageContent = data?.choices?.[0]?.message?.content;
  const rawText = Array.isArray(messageContent)
    ? messageContent.map((part) => part?.text || "").join("")
    : String(messageContent || "");

  const providerTag = creds.label ? `cf-ai-gateway(${creds.label}):${model}` : `cf-ai-gateway:${model}`;
  const parsed = parseScriptJson(rawText, product, hashtagsUsed, providerTag);
  if (parsed && builtPrompt.usedPromptNames.length > 0) {
    parsed.used_prompts = builtPrompt.usedPromptNames;
  }
  if (!parsed) {
    return {
      ok: false,
      status: 502,
      reason: "cf_ai_gateway_parse_error",
      detail: "Không phân tích được JSON từ phản hồi Cloudflare AI Gateway",
      raw_ai_text: rawText,
    };
  }

  return { ok: true, data: parsed };
}

async function callOpenRouterScript(env, product, hashtagsUsed, promptConfig = null, promptsList = []) {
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
  const model = String(
    promptConfig?.model_name || env?.OPENROUTER_MODEL || DEFAULT_OPENROUTER_MODEL
  ).trim();
  const builtPrompt = buildScriptPrompt(product, hashtagsUsed, promptConfig, promptsList);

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
          content: builtPrompt.systemPrompt,
        },
        {
          role: "user",
          content: builtPrompt.userPrompt,
        },
      ],
      temperature: 0.85,
      max_tokens: builtPrompt.wantsLongScript ? 4096 : 2048,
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
  if (parsed && builtPrompt.usedPromptNames.length > 0) {
    parsed.used_prompts = builtPrompt.usedPromptNames;
  }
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
  const promptConfig = body?.prompt && typeof body.prompt === "object" ? body.prompt : null;
  const promptsList = Array.isArray(body?.prompts) ? body.prompts : [];
  const accountMode = String(body?.account_mode || body?.cf_account_mode || "").trim();
  const hasEnvCfGateway = Boolean(env?.CF_AI_GATEWAY_API_KEY && env?.CF_AI_GATEWAY_ACCOUNT_ID);
  const canReuseD1 = Boolean(env?.CF_TOKEN_ENCRYPTION_KEY);
  const aiRes = hasEnvCfGateway || canReuseD1
    ? await callCloudflareAiGatewayScript(env, product, hashtagsUsed, promptConfig, promptsList, accountMode)
    : await callOpenRouterScript(env, product, hashtagsUsed, promptConfig, promptsList);

  if (aiRes.ok) {
    return jsonOk(aiRes.data);
  }

  if (
    aiRes.reason === "missing_openrouter_key" ||
    aiRes.reason === "missing_cf_ai_gateway_config"
  ) {
    return jsonError(aiRes.detail, 400);
  }

  return jsonOk(
    buildFallbackScript(product, hashtagsUsed, {
      note: `${aiRes.detail} — đang dùng mẫu dự phòng.`,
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


function renderImagePromptTemplate(template, product = {}, script = {}) {
  if (!template) return "";
  const replacements = {
    "{{title}}": String(product?.title || ""),
    "{{category}}": String(product?.category || ""),
    "{{price}}": String(product?.price ?? ""),
    "{{highlights}}": String(product?.description || product?.highlights || ""),
    "{{description}}": String(product?.description || ""),
    "{{hook_text}}": String(script?.hook_text || ""),
    "{{script_body}}": String(script?.script_body || ""),
    "{{cta_text}}": String(script?.cta_text || ""),
    "{{title_caption}}": String(script?.title_caption || ""),
  };
  let out = String(template);
  for (const [k, v] of Object.entries(replacements)) {
    out = out.split(k).join(v);
  }
  return out.trim();
}

function buildFinalImagePrompt(product, script, promptConfig, extraPrompt) {
  const parts = [];
  if (promptConfig && typeof promptConfig === "object") {
    const sys = renderImagePromptTemplate(promptConfig.system_prompt, product, script);
    const tpl = renderImagePromptTemplate(promptConfig.user_template, product, script);
    if (sys) parts.push(sys);
    if (tpl) parts.push(tpl);
  }
  if (extraPrompt && String(extraPrompt).trim()) {
    parts.push(String(extraPrompt).trim());
  }
  if (parts.length === 0) {
    const title = String(product?.title || "sản phẩm").trim();
    const hook = String(script?.hook_text || "").trim();
    parts.push(
      `Ảnh chụp quảng cáo sản phẩm chuyên nghiệp, ánh sáng studio đẹp, giữ nguyên hình dáng và chi tiết sản phẩm gốc "${title}".${hook ? ` Bối cảnh phù hợp với hook: ${hook}.` : ""} Phong cách sạch sẽ, bắt mắt cho video TikTok/Reels affiliate.`
    );
  }
  return parts.join("\n\n");
}

function extractHiggsfieldImageUrl(payload) {
  if (!payload || typeof payload !== "object") return null;
  if (typeof payload.image_url === "string" && payload.image_url) return payload.image_url;
  if (Array.isArray(payload.images) && payload.images[0]?.url) return payload.images[0].url;
  if (typeof payload.images?.[0] === "string") return payload.images[0];
  if (payload.output?.url) return payload.output.url;
  if (Array.isArray(payload.output) && payload.output[0]?.url) return payload.output[0].url;
  if (typeof payload.output?.[0] === "string") return payload.output[0];
  if (payload.results?.raw?.url) return payload.results.raw.url;
  if (Array.isArray(payload.jobs) && payload.jobs[0]) {
    const job = payload.jobs[0];
    if (job?.results?.raw?.url) return job.results.raw.url;
    if (job?.results?.min?.url) return job.results.min.url;
  }
  if (payload.data?.url) return payload.data.url;
  if (Array.isArray(payload.data) && payload.data[0]?.url) return payload.data[0].url;
  return null;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function aspectRatioToDimensions(aspectRatio) {
  switch (aspectRatio) {
    case "1:1":
      return { width: 1024, height: 1024 };
    case "4:5":
      return { width: 768, height: 960 };
    case "3:4":
      return { width: 768, height: 1024 };
    case "4:3":
      return { width: 1024, height: 768 };
    case "16:9":
      return { width: 1024, height: 576 };
    case "9:16":
    default:
      return { width: 576, height: 1024 };
  }
}

function isFlux2Model(modelId) {
  const m = String(modelId || "").toLowerCase();
  return (
    m.includes("flux-2-dev") ||
    m.includes("flux-2-klein-4b") ||
    m.includes("flux-2-klein-9b")
  );
}

function optimizeCloudinaryUrl(imageUrl) {
  const clean = String(imageUrl || "").trim();
  if (clean.includes("res.cloudinary.com/") && clean.includes("/image/upload/")) {
    if (!/\/image\/upload\/[^/]*(f_jpg|w_\d+)/.test(clean)) {
      return clean.replace("/image/upload/", "/image/upload/f_jpg,q_auto,w_1024/");
    }
  }
  return clean;
}

async function fetchImageAsBlob(imageUrl) {
  const clean = String(imageUrl || "").trim();
  if (!clean) return null;
  if (clean.startsWith("data:image/")) {
    const res = await fetch(clean);
    if (!res.ok) return null;
    const blob = await res.blob();
    return blob && blob.size > 0 ? blob : null;
  }
  if (!clean.startsWith("http://") && !clean.startsWith("https://")) return null;

  const targetUrl = optimizeCloudinaryUrl(clean);
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 12000);
  try {
    const res = await fetch(targetUrl, { signal: controller.signal });
    if (!res.ok) return null;
    const blob = await res.blob();
    if (!blob || blob.size === 0) return null;
    return blob;
  } catch {
    return null;
  } finally {
    clearTimeout(timeoutId);
  }
}

async function runCfWorkersAiRest(accountId, apiToken, modelId, payload, options = {}) {
  const endpoint = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(
    accountId
  )}/ai/run/${modelId}`;
  const isMultipart = options.isMultipart === true && payload instanceof FormData;
  const headers = {
    Authorization: `Bearer ${apiToken}`,
  };
  if (!isMultipart) {
    headers["Content-Type"] = "application/json";
  }

  const res = await fetch(endpoint, {
    method: "POST",
    headers,
    body: isMultipart ? payload : JSON.stringify(payload),
  });

  const contentType = String(res.headers.get("content-type") || "").toLowerCase();
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`HTTP ${res.status}: ${errText.slice(0, 350)}`);
  }

  if (contentType.includes("application/json")) {
    const json = await res.json();
    if (json?.success === false) {
      const msg = json?.errors?.[0]?.message || JSON.stringify(json?.errors || json);
      throw new Error(msg);
    }
    return json?.result || json;
  }

  // Trường hợp model trả raw bytes ảnh
  return await res.arrayBuffer();
}

function estimateCfNeurons(modelId, steps = 4) {
  const s = Math.min(Math.max(Math.round(Number(steps || 4)), 1), 8);
  const m = String(modelId || "").toLowerCase();
  if (m.includes("flux-2-klein-9b")) {
    return 1364; // ~$0.015/MP (~1,364 Neurons) trên Cloudflare Workers AI
  }
  if (m.includes("flux-2-klein-4b")) {
    return 500;
  }
  if (m.includes("flux-2-dev")) {
    return 2500;
  }
  return Math.round((19.2 + 4 * s * 9.6) * 10) / 10;
}

function isCfQuotaError(err) {
  const rawMsg = String(err?.message || err || "").toLowerCase();
  return (
    rawMsg.includes("4006") ||
    rawMsg.includes("10,000 neurons") ||
    rawMsg.includes("daily free allocation")
  );
}

function jsonErrorWithMeta(message, status = 400, extra = {}) {
  return new Response(JSON.stringify({ success: false, error: message, ...extra }), {
    status,
    headers: applyCorsHeaders({
      "Content-Type": "application/json; charset=utf-8",
    }),
  });
}

const DEFAULT_D1_API_BASE_URL = "https://ai-affiliate-server.xuanloc060393phu.workers.dev";

async function loadManagedCfAccounts(env) {
  const internalKey = String(env?.CF_TOKEN_ENCRYPTION_KEY || "").trim();
  if (!internalKey) {
    return { accounts: [], error: "Chưa đặt CF_TOKEN_ENCRYPTION_KEY trên ai-affiliate-ai-worker." };
  }
  const baseUrl = String(env?.D1_API_BASE_URL || DEFAULT_D1_API_BASE_URL).replace(/\/+$/, "");
  const headers = { "X-Internal-Key": internalKey };
  try {
    const res = env?.D1_API?.fetch
      ? await env.D1_API.fetch("https://d1-api.internal/api/cf-accounts/internal", {
          method: "GET",
          headers,
        })
      : await fetch(`${baseUrl}/api/cf-accounts/internal`, {
          method: "GET",
          headers,
        });

    if (!res.ok) {
      const txt = await res.text().catch(() => "");
      return {
        accounts: [],
        error:
          res.status === 401
            ? "HTTP 401: CF_TOKEN_ENCRYPTION_KEY trên ai-affiliate-ai-worker KHÔNG KHỚP với ai-affiliate-server."
            : `Lỗi gọi ai-affiliate-server (HTTP ${res.status}): ${txt.slice(0, 180)}`,
      };
    }
    const json = await res.json();
    if (!json?.success || !Array.isArray(json.data)) {
      return {
        accounts: [],
        error: json?.error || "ai-affiliate-server không trả danh sách tài khoản hợp lệ.",
      };
    }
    const accounts = json.data.filter((a) => a && a.account_id && a.api_token);
    return { accounts, error: null };
  } catch (err) {
    return {
      accounts: [],
      error: `Không kết nối được ai-affiliate-server: ${String(err?.message || err).slice(0, 180)}`,
    };
  }
}

async function fetchImageAsDataUrl(imageUrl) {
  const clean = String(imageUrl || "").trim();
  if (!clean) return "";
  if (clean.startsWith("data:image/")) return clean;
  if (!clean.startsWith("http://") && !clean.startsWith("https://")) return "";

  let targetUrl = clean;
  if (targetUrl.includes("res.cloudinary.com/") && targetUrl.includes("/image/upload/")) {
    if (!/\/image\/upload\/[^/]*(f_jpg|w_\d+)/.test(targetUrl)) {
      targetUrl = targetUrl.replace("/image/upload/", "/image/upload/f_jpg,q_auto,w_1024/");
    }
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 10000);
  try {
    const res = await fetch(targetUrl, { signal: controller.signal });
    if (!res.ok) return "";
    const contentType = (res.headers.get("content-type") || "image/jpeg")
      .split(";")[0]
      .trim()
      .toLowerCase();
    if (!contentType.startsWith("image/")) return "";
    const buf = await res.arrayBuffer();
    if (!buf || buf.byteLength === 0) return "";
    return `data:${contentType};base64,${arrayBufferToBase64(buf)}`;
  } catch {
    return "";
  } finally {
    clearTimeout(timeoutId);
  }
}

async function enhanceImagePromptWithGemini(env, rawPrompt, product, referenceImageUrl, aspectRatio, accountMode = "") {
  const safeFallback = (note = null) => ({
    prompt: String(rawPrompt || "").trim().slice(0, 1950),
    enhanced: false,
    note,
  });

  const creds = await resolveCfGatewayCredentials(env, accountMode);
  if (!creds?.apiKey || !creds?.accountId) {
    return safeFallback(creds?.error || "Chưa có tài khoản Cloudflare AI Gateway để tối ưu prompt.");
  }

  const gatewayId = String(env?.CF_AI_GATEWAY_ID || "").trim();
  const model = "google/gemini-3.1-flash-lite";
  const headers = {
    Authorization: `Bearer ${creds.apiKey}`,
    "Content-Type": "application/json",
    "cf-aig-request-timeout": "15000",
    "cf-aig-max-attempts": "1",
  };
  if (gatewayId) {
    headers["cf-aig-gateway-id"] = gatewayId;
  }

  const userParts = [
    {
      type: "text",
      text: [
        `Product title: ${String(product?.title || "product")}`,
        product?.category ? `Category: ${String(product.category)}` : "",
        `Target aspect ratio: ${aspectRatio}`,
        `Raw prompt / Vietnamese notes:
${String(rawPrompt || "").slice(0, 3000)}`,
        "Write ONE cohesive, natural English product photography prompt (max 1500 characters) for FLUX.1 Schnell. Output plain text only — no quotes, no markdown, no bullet points, no preamble. If an image is attached, faithfully describe its exact color, finish, shape, camera layout/details, and proportions so the generated photo matches the real product closely. Keep lighting realistic and candid (not CGI/plastic render).",
      ]
        .filter(Boolean)
        .join("\n"),
    },
  ];

  const imageDataUrl = await fetchImageAsDataUrl(referenceImageUrl);
  if (imageDataUrl) {
    userParts.push({
      type: "image_url",
      image_url: { url: imageDataUrl },
    });
  }

  const endpoint = `https://api.cloudflare.com/client/v4/accounts/${creds.accountId}/ai/v1/chat/completions`;
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 16000);
  try {
    const res = await fetch(endpoint, {
      method: "POST",
      headers,
      body: JSON.stringify({
        model,
        messages: [
          {
            role: "system",
            content:
              "You are a commercial product photography prompt engineer for FLUX.1 Schnell. Convert Vietnamese notes and optional reference product images into a single concise, vivid English photography prompt strictly under 1500 characters. Return ONLY the prompt text.",
          },
          { role: "user", content: userParts },
        ],
        max_tokens: 550,
        reasoning_effort: "low",
      }),
      signal: controller.signal,
    });
    if (!res.ok) {
      const errTxt = await res.text().catch(() => "");
      return safeFallback(`Gemini 3.1 enhancer lỗi HTTP ${res.status}: ${errTxt.slice(0, 140)}`);
    }
    const data = await res.json();
    const content = data?.choices?.[0]?.message?.content;
    const text = (Array.isArray(content) ? content.map((p) => p?.text || "").join("") : String(content || ""))
      .replace(/^["'`]+|["'`]+$/g, "")
      .trim();
    if (!text) {
      return safeFallback("Gemini 3.1 không trả nội dung prompt.");
    }
    return {
      prompt: text.slice(0, 1950),
      enhanced: true,
      note: null,
    };
  } catch (err) {
    return safeFallback(
      err?.name === "AbortError"
        ? "Gemini 3.1 enhancer timeout (16s), dùng prompt gốc."
        : `Gemini 3.1 enhancer lỗi: ${String(err?.message || err).slice(0, 120)}`
    );
  } finally {
    clearTimeout(timeoutId);
  }
}

async function handleGenerateImage(env, body) {
  const cfRestAccountId = String(env?.CF_AI_ACCOUNT_ID || "").trim();
  const cfRestToken = String(env?.CF_AI_API_TOKEN || "").trim();
  const useRestAccount = Boolean(cfRestAccountId && cfRestToken);

  if (!useRestAccount && !env?.AI && !env?.CF_TOKEN_ENCRYPTION_KEY) {
    return jsonError(
      'Chưa cấu hình binding [ai] = "AI" hoặc bộ secret CF_AI_ACCOUNT_ID / CF_AI_API_TOKEN trên ai-affiliate-ai-worker.',
      500
    );
  }

  const product = body?.product && typeof body.product === "object" ? body.product : {};
  const script = body?.script && typeof body.script === "object" ? body.script : {};
  const promptConfig = body?.prompt && typeof body.prompt === "object" ? body.prompt : null;
  const extraPrompt = String(body?.custom_prompt || "").trim();
  const referenceImageUrl = String(body?.reference_image_url || "").trim();
  const allowedRatios = new Set(["1:1", "4:5", "3:4", "4:3", "16:9", "9:16"]);
  const requestedRatio = String(body?.aspect_ratio || "9:16").trim();
  const aspectRatio = allowedRatios.has(requestedRatio) ? requestedRatio : "9:16";

  const rawImagePrompt = buildFinalImagePrompt(product, script, promptConfig, extraPrompt);
  const rawModeForEnhance = String(body?.account_mode || "auto").trim().toLowerCase();
  const shouldEnhancePrompt = body?.enhance_prompt !== false;
  const enhancedInfo = shouldEnhancePrompt
    ? await enhanceImagePromptWithGemini(env, rawImagePrompt, product, referenceImageUrl, aspectRatio, rawModeForEnhance)
    : { prompt: rawImagePrompt.slice(0, 1950), enhanced: false, note: null };
  const finalPrompt = enhancedInfo.prompt;

  // Chỉ nhận slug Cloudflare Workers AI (@cf/...), mặc định flux-1-schnell (172.8 Neurons/ảnh ở steps=4)
  const rawPromptModel = String(body?.model || promptConfig?.model_name || "").trim();
  const modelId = rawPromptModel.startsWith("@cf/")
    ? rawPromptModel
    : String(env?.CF_IMAGE_MODEL || DEFAULT_CF_IMAGE_MODEL).trim();

  const { accounts: managedAccounts, error: loadAccErr } = await loadManagedCfAccounts(env);
  const rawMode = String(body?.account_mode || "auto").trim().toLowerCase();
  const isSpecificD1 = rawMode.startsWith("d1_") || rawMode.startsWith("d1:");
  const targetD1Label = isSpecificD1 ? rawMode.replace(":", "_") : "";

  const candidates = [];
  if (isSpecificD1) {
    const found = managedAccounts.find((a) => a.account_label === targetD1Label);
    if (!found) {
      return jsonError(loadAccErr || `Không tìm thấy hoặc tài khoản ${targetD1Label} đang tắt.`, 400);
    }
    candidates.push({
      type: "d1_rest",
      account_label: found.account_label,
      display_name: found.label,
      account_id: found.account_id,
      api_token: found.api_token,
      source: `cloudflare-d1:${found.label}`,
    });
  } else {
    // Chỉ load trực tiếp từ bảng cf_accounts trong D1 (đã lọc is_active=1 và sắp theo priority)
    for (const acc of managedAccounts) {
      candidates.push({
        type: "d1_rest",
        account_label: acc.account_label,
        display_name: acc.label,
        account_id: acc.account_id,
        api_token: acc.api_token,
        source: `cloudflare-d1:${acc.label}`,
      });
    }
  }

  if (candidates.length === 0) {
    return jsonError(
      loadAccErr || "Chưa có tài khoản Cloudflare nào đang bật trong D1. Vào Videos → Tab 2 → bấm ⚙ để thêm tài khoản.",
      400
    );
  }

  const steps = Math.min(Math.max(Math.round(Number(body?.steps || 4)), 1), 8);
  let cfRes;
  let usedReference = false;
  let usedSource = candidates[0].source;
  let usedAccountLabel = candidates[0].account_label;
  let usedModel = modelId;
  const exhaustedAccounts = [];

  const runWithBinding = async () => {
    if (modelId === "@cf/black-forest-labs/flux-2-dev") {
      const dims = aspectRatioToDimensions(aspectRatio);
      const form = new FormData();
      form.append("prompt", finalPrompt);
      form.append("width", String(dims.width));
      form.append("height", String(dims.height));

      if (referenceImageUrl) {
        try {
          const refRes = await fetch(referenceImageUrl);
          if (refRes.ok) {
            const refBlob = await refRes.blob();
            form.append("input_image_0", refBlob, "reference.jpg");
            usedReference = true;
          }
        } catch (_) {}
      }

      const req = new Request("https://workers-ai.internal/flux-2", {
        method: "POST",
        body: form,
      });
      return env.AI.run(modelId, {
        multipart: {
          body: req.body,
          contentType: req.headers.get("content-type"),
        },
      });
    }

    return env.AI.run(modelId, {
      prompt: finalPrompt,
      steps,
    });
  };

  let lastErr = null;
  let allQuotaErrors = true;
  let succeeded = false;

  const useFlux2Multipart = isFlux2Model(modelId);
  const dims = aspectRatioToDimensions(aspectRatio);
  const referenceBlob = useFlux2Multipart && referenceImageUrl
    ? await fetchImageAsBlob(referenceImageUrl)
    : null;

  for (const cand of candidates) {
    try {
      if (cand.type === "binding") {
        usedModel = modelId;
        cfRes = await runWithBinding();
      } else if (useFlux2Multipart) {
        usedModel = modelId;
        const form = new FormData();
        form.append("prompt", finalPrompt);
        form.append("width", String(dims.width));
        form.append("height", String(dims.height));
        if (referenceBlob) {
          form.append("input_image_0", referenceBlob, "reference.jpg");
          usedReference = true;
        }
        cfRes = await runCfWorkersAiRest(cand.account_id, cand.api_token, modelId, form, {
          isMultipart: true,
        });
      } else {
        usedModel = modelId;
        cfRes = await runCfWorkersAiRest(cand.account_id, cand.api_token, modelId, {
          prompt: finalPrompt,
          steps,
        });
      }
      usedSource = cand.source;
      usedAccountLabel = cand.account_label;
      succeeded = true;
      break;
    } catch (err) {
      lastErr = err;
      if (isCfQuotaError(err)) {
        exhaustedAccounts.push(cand.account_label);
      } else {
        allQuotaErrors = false;
      }
    }
  }

  if (!succeeded) {
    const rawMsg = String(lastErr?.message || lastErr || "");
    if (allQuotaErrors && exhaustedAccounts.length > 0) {
      return jsonErrorWithMeta(
        exhaustedAccounts.length > 1
          ? `Tất cả ${exhaustedAccounts.length} tài khoản Cloudflare Workers AI đều đã chạm hạn mức 10.000 Neurons/ngày (mã 4006).`
          : "Tài khoản Cloudflare Workers AI đã chọn đang chạm hạn mức 10.000 Neurons/ngày (mã 4006).",
        429,
        {
          error_code: 4006,
          exhausted_accounts: Array.from(new Set(exhaustedAccounts)),
        }
      );
    }
    return jsonError(`Lỗi Cloudflare Workers AI (${modelId}): ${rawMsg.slice(0, 300)}`, 502);
  }

  let dataUrl = "";
  if (cfRes?.image && typeof cfRes.image === "string") {
    const raw = cfRes.image.trim();
    dataUrl = raw.startsWith("data:") ? raw : `data:image/jpeg;base64,${raw}`;
  } else if (cfRes instanceof Uint8Array) {
    dataUrl = `data:image/jpeg;base64,${arrayBufferToBase64(cfRes.buffer)}`;
  } else if (cfRes instanceof ReadableStream) {
    const buf = await new Response(cfRes).arrayBuffer();
    dataUrl = `data:image/png;base64,${arrayBufferToBase64(buf)}`;
  } else if (cfRes instanceof ArrayBuffer) {
    dataUrl = `data:image/jpeg;base64,${arrayBufferToBase64(cfRes)}`;
  }

  if (!dataUrl) {
    return jsonError(
      `Cloudflare Workers AI (${modelId}) không trả về dữ liệu ảnh.`,
      502
    );
  }

  const neuronsUsed = estimateCfNeurons(usedModel, steps);
  return jsonOk({
    provider: usedSource,
    account_label: usedAccountLabel,
    exhausted_accounts: Array.from(new Set(exhaustedAccounts)),
    model: usedModel,
    steps,
    neurons_used: neuronsUsed,
    used_reference_image: usedReference,
    prompt_used: finalPrompt,
    prompt_enhanced: enhancedInfo.enhanced,
    prompt_enhance_note: enhancedInfo.note,
    reference_image_url: referenceImageUrl || null,
    aspect_ratio: aspectRatio,
    url: dataUrl,
    image_url: dataUrl,
    image_data_url: dataUrl,
  });
}

const CF_DAILY_LIMIT_PER_ACCOUNT = 10000;

async function fetchCfAccountNeuronsToday(accountId, apiToken, dateUtc, displayName, accountLabel) {
  const cleanAccountId = String(accountId || "").trim();
  const cleanToken = String(apiToken || "").trim();

  if (!cleanAccountId || !cleanToken) {
    return {
      account_label: accountLabel,
      display_name: displayName,
      configured: false,
      ok: false,
      daily_limit: CF_DAILY_LIMIT_PER_ACCOUNT,
      used_neurons: 0,
      remaining_neurons: CF_DAILY_LIMIT_PER_ACCOUNT,
      requests_count: 0,
      models: [],
      error:
        accountLabel === "main_binding"
          ? "Chưa đặt secret CF_MAIN_ACCOUNT_ID / CF_MAIN_ANALYTICS_TOKEN"
          : "Chưa đặt secret CF_AI_ACCOUNT_ID / CF_AI_ANALYTICS_TOKEN",
    };
  }

  const query = `query ($accountTag: string!, $date: Date!) {
    viewer {
      accounts(filter: { accountTag: $accountTag }) {
        aiInferenceAdaptiveGroups(limit: 100, filter: { date: $date }) {
          count
          dimensions {
            modelId
          }
          sum {
            totalNeurons
          }
        }
      }
    }
  }`;

  try {
    const res = await fetch("https://api.cloudflare.com/client/v4/graphql", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${cleanToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        query,
        variables: {
          accountTag: cleanAccountId,
          date: dateUtc,
        },
      }),
    });

    const json = await res.json().catch(() => null);
    if (!res.ok || !json) {
      return {
        account_label: accountLabel,
        display_name: displayName,
        configured: true,
        ok: false,
        daily_limit: CF_DAILY_LIMIT_PER_ACCOUNT,
        used_neurons: 0,
        remaining_neurons: CF_DAILY_LIMIT_PER_ACCOUNT,
        requests_count: 0,
        models: [],
        error:
          res.status === 401 || res.status === 403
            ? "Token thiếu quyền Account Analytics: Read"
            : `Lỗi GraphQL HTTP ${res.status}`,
      };
    }

    if (Array.isArray(json.errors) && json.errors.length > 0) {
      const msg = String(json.errors[0]?.message || "GraphQL error");
      return {
        account_label: accountLabel,
        display_name: displayName,
        configured: true,
        ok: false,
        daily_limit: CF_DAILY_LIMIT_PER_ACCOUNT,
        used_neurons: 0,
        remaining_neurons: CF_DAILY_LIMIT_PER_ACCOUNT,
        requests_count: 0,
        models: [],
        error:
          msg.toLowerCase().includes("not authorized") || msg.toLowerCase().includes("permission")
            ? "Token thiếu quyền Account Analytics: Read"
            : msg.slice(0, 140),
      };
    }

    const groups = json?.data?.viewer?.accounts?.[0]?.aiInferenceAdaptiveGroups || [];
    let totalNeurons = 0;
    let totalCount = 0;
    const models = [];

    for (const g of groups) {
      const n = Number(g?.sum?.totalNeurons || 0);
      const c = Number(g?.count || 0);
      totalNeurons += n;
      totalCount += c;
      if (n > 0 || c > 0) {
        models.push({
          model_id: g?.dimensions?.modelId || "unknown",
          neurons: Math.round(n * 10) / 10,
          count: c,
        });
      }
    }

    models.sort((a, b) => b.neurons - a.neurons);
    const usedRounded = Math.round(totalNeurons * 10) / 10;
    const remainingRounded = Math.round(Math.max(CF_DAILY_LIMIT_PER_ACCOUNT - usedRounded, 0) * 10) / 10;

    return {
      account_label: accountLabel,
      display_name: displayName,
      configured: true,
      ok: true,
      daily_limit: CF_DAILY_LIMIT_PER_ACCOUNT,
      used_neurons: usedRounded,
      remaining_neurons: remainingRounded,
      requests_count: totalCount,
      models,
      exhausted: usedRounded >= CF_DAILY_LIMIT_PER_ACCOUNT,
      error: null,
    };
  } catch (err) {
    return {
      account_label: accountLabel,
      display_name: displayName,
      configured: true,
      ok: false,
      daily_limit: CF_DAILY_LIMIT_PER_ACCOUNT,
      used_neurons: 0,
      remaining_neurons: CF_DAILY_LIMIT_PER_ACCOUNT,
      requests_count: 0,
      models: [],
      error: String(err?.message || "Không kết nối được Cloudflare GraphQL").slice(0, 140),
    };
  }
}

async function handleGetCfUsage(env) {
  const now = new Date();
  const dateUtc = now.toISOString().slice(0, 10);
  const resetAtUtc = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1, 0, 0, 0)
  ).toISOString();

  const { accounts: managedAccounts, error: loadAccErr } = await loadManagedCfAccounts(env);
  const tasks = managedAccounts.map((acc) =>
    fetchCfAccountNeuronsToday(
      acc.account_id,
      acc.api_token,
      dateUtc,
      acc.label,
      acc.account_label
    )
  );

  const accountsList = await Promise.all(tasks);
  const accountsMap = {};
  for (const a of accountsList) {
    accountsMap[a.account_label] = a;
  }

  const liveAccounts = accountsList.filter((a) => a.ok);
  const totalLimit = liveAccounts.length > 0
    ? liveAccounts.reduce((acc, a) => acc + a.daily_limit, 0)
    : 0;
  const totalUsed = Math.round(
    liveAccounts.reduce((acc, a) => acc + a.used_neurons, 0) * 10
  ) / 10;
  const totalRemaining = Math.round(
    liveAccounts.reduce((acc, a) => acc + a.remaining_neurons, 0) * 10
  ) / 10;

  return jsonOk({
    source: "cloudflare-graphql",
    date_utc: dateUtc,
    reset_at_utc: resetAtUtc,
    any_ok: liveAccounts.length > 0,
    total_limit: totalLimit,
    total_used_neurons: totalUsed,
    total_remaining_neurons: totalRemaining,
    load_error: loadAccErr,
    accounts_list: accountsList,
    accounts: accountsMap,
  });
}

export default {
  async fetch(request, env) {
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: applyCorsHeaders() });
    }

    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, "") || "/";

    try {
      if (path === "/" || path === "/api/health") {
        return jsonOk({
          service: "ai-affiliate-ai-worker",
          mode: "standalone-ai-api",
          version: "v30",
          ai_provider: env?.CF_AI_GATEWAY_API_KEY && env?.CF_AI_GATEWAY_ACCOUNT_ID
            ? "cloudflare-ai-gateway"
            : env?.CF_TOKEN_ENCRYPTION_KEY
            ? "cloudflare-ai-gateway-d1"
            : env?.OPENROUTER_API_KEY
            ? "openrouter"
            : "unconfigured",
          has_cf_ai_gateway_key: Boolean(env?.CF_AI_GATEWAY_API_KEY),
          has_cf_ai_gateway_account_id: Boolean(env?.CF_AI_GATEWAY_ACCOUNT_ID),
          cf_ai_gateway_id: env?.CF_AI_GATEWAY_ID || null,
          cf_ai_gateway_model: env?.CF_AI_GATEWAY_MODEL || env?.OPENROUTER_MODEL || DEFAULT_OPENROUTER_MODEL,
          has_openrouter_key: Boolean(env?.OPENROUTER_API_KEY),
          openrouter_model: env?.OPENROUTER_MODEL || DEFAULT_OPENROUTER_MODEL,
          image_provider: "cloudflare-workers-ai",
          has_ai_binding: Boolean(env?.AI),
          has_cf_ai_rest_token: Boolean(env?.CF_AI_ACCOUNT_ID && env?.CF_AI_API_TOKEN),
          has_cf_main_analytics: Boolean(env?.CF_MAIN_ACCOUNT_ID && env?.CF_MAIN_ANALYTICS_TOKEN),
          has_cf_secondary_analytics: Boolean(env?.CF_AI_ACCOUNT_ID && (env?.CF_AI_ANALYTICS_TOKEN || env?.CF_AI_API_TOKEN)),
          has_cf_d1_encryption_key: Boolean(env?.CF_TOKEN_ENCRYPTION_KEY),
          has_d1_service_binding: Boolean(env?.D1_API),
          cf_image_model: env?.CF_IMAGE_MODEL || DEFAULT_CF_IMAGE_MODEL,
          has_elevenlabs_key: Boolean(env?.ELEVENLABS_API_KEY),
          default_voice_id: env?.ELEVENLABS_VOICE_ID || "EXAVITQu4vr4xnSDxMaL",
        });
      }

      if (path === "/api/ai/generate-script" && request.method === "POST") {
        const body = await request.json();
        return handleGenerateScript(env, body);
      }

      if (path === "/api/ai/generate-image" && request.method === "POST") {
        const body = await request.json();
        return handleGenerateImage(env, body);
      }

      if (path === "/api/ai/cf-usage" && request.method === "GET") {
        return handleGetCfUsage(env);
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
