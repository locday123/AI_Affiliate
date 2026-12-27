import { DEFAULT_OPENROUTER_BASE_URL, DEFAULT_OPENROUTER_MODEL } from "../config.js";

export async function callOpenRouterScript(env, product, hashtagsUsed, promptConfig = null, promptsList = [], buildScriptPromptFn, parseScriptJsonFn, options = {}) {
  const apiKey = String(options?.apiKeyOverride || env?.OPENROUTER_API_KEY || "").trim();
  if (!apiKey) {
    return {
      ok: false,
      status: 400,
      reason: "missing_openrouter_key",
      detail: "Chưa cấu hình OPENROUTER_API_KEY trên ai-affiliate-ai-worker",
    };
  }

  const baseUrl = String(options?.baseUrlOverride || env?.OPENROUTER_BASE_URL || DEFAULT_OPENROUTER_BASE_URL)
    .trim()
    .replace(/\/+$/, "");
  const model = String(
    options?.modelOverride || promptConfig?.model_name || env?.OPENROUTER_MODEL || DEFAULT_OPENROUTER_MODEL
  ).trim();
  const builtPrompt = buildScriptPromptFn(product, hashtagsUsed, promptConfig, promptsList);

  const headers = {
    Authorization: `Bearer ${apiKey}`,
    "Content-Type": "application/json",
    "X-Title": env?.OPENROUTER_APP_NAME || "AI Affiliate Studio",
  };
  if (env?.OPENROUTER_SITE_URL) {
    headers["HTTP-Referer"] = String(env.OPENROUTER_SITE_URL).trim();
  }
  if (String(baseUrl || "").includes("gateway.ai.cloudflare.com") && env?.CF_AIG_TOKEN) {
    headers["cf-aig-authorization"] = `Bearer ${String(env.CF_AIG_TOKEN).trim()}`;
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

  const parsed = parseScriptJsonFn(rawText, product, hashtagsUsed, `openrouter:${model}`);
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

