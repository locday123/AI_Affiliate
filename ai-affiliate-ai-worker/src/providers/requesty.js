import {
  DEFAULT_REQUESTY_BASE_URL,
  DEFAULT_REQUESTY_MODEL,
  DEFAULT_IMAGE_ENHANCE_MODEL,
} from "../config.js";

function buildRequestyHeaders(env, apiKeyOverride = "") {
  const apiKey = String(apiKeyOverride || env?.REQUESTY_API_KEY || "").trim();
  const headers = {
    Authorization: `Bearer ${apiKey}`,
    "Content-Type": "application/json",
    "X-Title": env?.REQUESTY_APP_NAME || "AI Affiliate Studio",
  };
  if (env?.REQUESTY_SITE_URL) {
    headers["HTTP-Referer"] = String(env.REQUESTY_SITE_URL).trim();
  }
  return headers;
}

export async function callRequestyChat(env, {
  apiKey = "",
  baseUrl = null,
  model,
  messages,
  maxTokens = 2048,
  temperature = 0.85,
  reasoningEffort = null,
  jsonMode = false,
  timeoutMs = 40000,
}) {
  const resolvedApiKey = String(apiKey || env?.REQUESTY_API_KEY || "").trim();
  if (!resolvedApiKey) {
    return {
      ok: false,
      status: 400,
      reason: "missing_requesty_key",
      detail: "Chưa cấu hình REQUESTY_API_KEY trên ai-affiliate-ai-worker",
    };
  }

  const resolvedBaseUrl = String(baseUrl || env?.REQUESTY_BASE_URL || DEFAULT_REQUESTY_BASE_URL)
    .trim()
    .replace(/\/+$/, "");
  const chosenModel = String(model || DEFAULT_REQUESTY_MODEL).trim();

  const bodyPayload = {
    model: chosenModel,
    messages,
    max_tokens: maxTokens,
  };
  if (jsonMode) {
    bodyPayload.response_format = { type: "json_object" };
  }
  if (reasoningEffort) {
    bodyPayload.reasoning_effort = reasoningEffort;
  } else if (!/^google\/gemini-4/i.test(chosenModel)) {
    bodyPayload.temperature = temperature;
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
  let res;
  try {
    res = await fetch(`${resolvedBaseUrl}/chat/completions`, {
      method: "POST",
      headers: buildRequestyHeaders(env, resolvedApiKey),
      body: JSON.stringify(bodyPayload),
      signal: controller.signal,
    });
  } catch (err) {
    const isAbort = err?.name === "AbortError";
    return {
      ok: false,
      status: isAbort ? 504 : 502,
      reason: isAbort ? "requesty_timeout" : "requesty_network_error",
      detail: isAbort
        ? `Requesty quá ${Math.round(timeoutMs / 1000)}s chưa phản hồi (timeout)`
        : `Lỗi kết nối Requesty: ${String(err?.message || err).slice(0, 200)}`,
    };
  } finally {
    clearTimeout(timeoutId);
  }

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    return {
      ok: false,
      status: res.status,
      reason: "requesty_http_error",
      detail: `Lỗi Requesty API (${res.status}): ${errText.slice(0, 320)}`,
    };
  }

  const data = await res.json();
  const content = data?.choices?.[0]?.message?.content;
  const rawText = Array.isArray(content)
    ? content.map((part) => part?.text || "").join("")
    : String(content || "");

  return {
    ok: true,
    rawText,
    model: chosenModel,
    usage: data?.usage || null,
  };
}

export async function callRequestyScript(env, builtPrompt, parseFn, { apiKey = "", model = "", baseUrl = "" } = {}) {
  const chosenModel = String(model || DEFAULT_REQUESTY_MODEL).trim();
  const res = await callRequestyChat(env, {
    apiKey,
    baseUrl,
    model: chosenModel,
    messages: [
      { role: "system", content: builtPrompt.systemPrompt },
      { role: "user", content: builtPrompt.userPrompt },
    ],
    maxTokens: builtPrompt.wantsLongScript ? 4096 : 2048,
    reasoningEffort: /^google\/gemini-4/i.test(chosenModel) ? "low" : null,
    jsonMode: true,
    timeoutMs: 40000,
  });

  if (!res.ok) return res;

  const parsed = parseFn(res.rawText, `requesty:${res.model}`);
  if (parsed && builtPrompt.usedPromptNames.length > 0) {
    parsed.used_prompts = builtPrompt.usedPromptNames;
  }
  if (!parsed) {
    return {
      ok: false,
      status: 502,
      reason: "requesty_parse_error",
      detail: "Không phân tích được JSON từ phản hồi Requesty",
      raw_ai_text: res.rawText,
    };
  }
  return { ok: true, data: parsed };
}

export async function enhancePromptWithRequesty(env, { rawPrompt, product, imageDataUrl, aspectRatio, apiKey = "", model = "", baseUrl = "" }) {
  const chosenModel = String(model || DEFAULT_IMAGE_ENHANCE_MODEL).trim();
  const userParts = [
    {
      type: "text",
      text: [
        `Product title: ${String(product?.title || "product")}`,
        product?.category ? `Category: ${String(product.category)}` : "",
        `Target aspect ratio: ${aspectRatio}`,
        `Raw prompt / Vietnamese notes:
${String(rawPrompt || "").slice(0, 3000)}`,
        "Write ONE cohesive, natural English product photography prompt (max 1500 characters) for FLUX. Output plain text only — no quotes, no markdown, no bullet points, no preamble. If an image is attached, faithfully describe its exact color, finish, shape, camera layout/details, and proportions so the generated photo matches the real product closely. Keep lighting realistic and candid (not CGI/plastic render).",
      ]
        .filter(Boolean)
        .join("\n"),
    },
  ];
  if (imageDataUrl) {
    userParts.push({
      type: "image_url",
      image_url: { url: imageDataUrl },
    });
  }

  return callRequestyChat(env, {
    apiKey,
    baseUrl,
    model: chosenModel,
    messages: [
      {
        role: "system",
        content:
          "You are a commercial product photography prompt engineer for FLUX. Convert Vietnamese notes and optional reference product images into a single concise, vivid English photography prompt strictly under 1500 characters. Return ONLY the prompt text.",
      },
      { role: "user", content: userParts },
    ],
    maxTokens: 550,
    reasoningEffort: "low",
    jsonMode: false,
    timeoutMs: 16000,
  });
}
