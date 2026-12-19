import { DEFAULT_OPENROUTER_MODEL } from "../config.js";
import { resolveCfGatewayCredentials } from "../lib/cfAccounts.js";

export async function callCloudflareAiGatewayScript(env, product, hashtagsUsed, promptConfig = null, promptsList = [], accountMode = "", buildScriptPromptFn, parseScriptJsonFn) {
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
  const builtPrompt = buildScriptPromptFn(product, hashtagsUsed, promptConfig, promptsList);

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
  const parsed = parseScriptJsonFn(rawText, product, hashtagsUsed, providerTag);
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

