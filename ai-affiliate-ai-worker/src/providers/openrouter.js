import { fetchChatCompletion } from "../lib/llmClient.js";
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

  const llmRes = await fetchChatCompletion({
    baseUrl,
    apiKey,
    env,
    timeoutMs: Number(env?.LLM_TIMEOUT_MS || 45000),
    maxRetries: 2,
    body: {
      model,
      messages: [
        { role: "system", content: builtPrompt.systemPrompt },
        { role: "user", content: builtPrompt.userPrompt },
      ],
      temperature: 0.85,
      max_tokens: builtPrompt.wantsLongScript ? 4096 : 2048,
      response_format: { type: "json_object" },
    },
  });

  if (!llmRes.ok) {
    return {
      ok: false,
      status: llmRes.status,
      reason: llmRes.reason === "llm_timeout" ? "openrouter_timeout" : "openrouter_http_error",
      detail: llmRes.detail,
    };
  }

  const data = llmRes.data;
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

