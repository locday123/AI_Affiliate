import { jsonOk, jsonError } from "../lib/response.js";
import { DEFAULT_OPENROUTER_BASE_URL, DEFAULT_FREEMODEL_BASE_URL } from "../config.js";
import { loadAiConfig } from "../lib/aiConfig.js";
import { loadManagedLlmAccounts } from "../lib/llmAccounts.js";
import { formatLearningsBlock, loadActiveLearnings, loadActivePromptByKey } from "../lib/aiLearnings.js";
import { callOpenRouterScript } from "../providers/openrouter.js";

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

  // Mọi quyết định về độ dài, giọng văn, cấu trúc đều phụ thuộc 100% vào Prompt & Quy tắc tự học (D1).
  // Code KHÔNG tự ép viết dài hay viết ngắn.
  const defaultSystemPrompt = "Bạn là trợ lý viết kịch bản video ngắn tại Việt Nam. Tuân thủ chặt chẽ hướng dẫn trong Prompt và Quy tắc tự học (nếu có). Luôn trả về DUY NHẤT một JSON hợp lệ.";

  let systemInstruction = defaultSystemPrompt;
  const learningSystemParts = [];
  const customSections = [];

  activePrompts.forEach((p, idx) => {
    const label = p?.name ? `${p.name}${p?.prompt_key ? ` [${p.prompt_key}]` : ""}` : `Prompt #${idx + 1}`;
    const sysPart = String(p?.system_prompt || "").trim();
    const tplPart = renderPromptTemplate(p?.user_template, product, tags);

    if (p?.prompt_key === "ai_learnings" && sysPart) {
      learningSystemParts.push(sysPart);
      return;
    }

    if (idx === 0 && sysPart) {
      systemInstruction = sysPart;
    } else if (sysPart) {
      customSections.push(`### Chỉ dẫn từ "${label}":\n${sysPart}`);
    }

    if (tplPart) {
      customSections.push(`### Hướng dẫn nội dung từ "${label}":\n${tplPart}`);
    }
  });

  if (learningSystemParts.length > 0) {
    systemInstruction = `${systemInstruction}\n\n${learningSystemParts.join("\n\n")}\n\n(Lưu ý ưu tiên: Nếu có khác biệt về độ dài, cấu trúc hoặc định dạng giữa Prompt gốc và Quy tắc tự học (D1) ở trên, ưu tiên tuân thủ Quy tắc tự học (D1).)`;
  }

  systemInstruction = `${systemInstruction}\n\nQuy tắc kỹ thuật bắt buộc: Luôn trả về DUY NHẤT một JSON hợp lệ (không bọc markdown).`;

  const baseInfoBlock = `Thông tin sản phẩm:
- Tên sản phẩm: ${title}
- Ngành hàng: ${category}
- Giá bán: ${priceText}
- Mô tả / điểm nổi bật: ${highlights}
- Hashtags gợi ý: ${tags}`;

  const extraPromptBlock =
    customSections.length > 0
      ? `\n\nHướng dẫn bổ sung từ prompt người dùng chọn:\n${customSections.join("\n\n")}`
      : "";

  const userPrompt = `${baseInfoBlock}${extraPromptBlock}

Hãy trả về DUY NHẤT một JSON hợp lệ (không bọc markdown) gồm đúng 6 trường:
{
  "title_caption": "Caption đăng video theo đúng prompt",
  "hook_text": "Phần mở đầu (Hook) theo đúng prompt",
  "script_body": "Nội dung lời thoại chính theo đúng độ dài, cấu trúc và định dạng quy định trong prompt",
  "cta_text": "Lời kêu gọi hành động (CTA) theo đúng prompt",
  "script_notes": "Ghi chú cảnh quay / góc máy / chữ hiển thị (không gửi TTS)",
  "hashtags_used": "Chuỗi hashtags liên quan cách nhau bởi dấu cách"
}`;

  return {
    systemPrompt: systemInstruction,
    userPrompt,
    usedPromptNames: activePrompts.map((p, i) => p?.name || `Prompt #${i + 1}`),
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


function isLlmFailoverStatus(status) {
  return status === 401 || status === 402 || status === 403 || status === 429 || status === 502 || status === 503 || status === 504;
}

export async function handleGenerateScript(env, body) {
  const product = body?.product || body || {};
  const title = String(product?.title || "").trim();
  if (!title) {
    return jsonError("Thiếu tên sản phẩm (title) để sinh kịch bản", 400);
  }

  const hashtagsUsed = String(body?.hashtags_used || product?.hashtags_used || "").trim();
  let promptConfig = body?.prompt && typeof body.prompt === "object" ? body.prompt : null;
  const promptsList = Array.isArray(body?.prompts) ? body.prompts : [];
  // 1 Action = 1 Prompt: nếu client không truyền prompt cụ thể, tự lấy bản script_hook_cta đang active trong D1
  if (!promptConfig && promptsList.length === 0) {
    promptConfig = await loadActivePromptByKey(env, "script_hook_cta");
  }
  const builtPrompt = buildScriptPrompt(product, hashtagsUsed, promptConfig, promptsList);

  // Đọc cấu hình chung & danh sách tài khoản LLM đa TK từ D1
  const [aiConfig, { accounts: llmPool }] = await Promise.all([
    loadAiConfig(env),
    loadManagedLlmAccounts(env),
  ]);

  const routedScriptModel = String(aiConfig.script_model || "").trim();
  const requestedModel = String(body?.model_name || promptConfig?.model_name || routedScriptModel || aiConfig.default_model || "").trim();
  const preferredProvider = String(aiConfig.provider || "openrouter").trim().toLowerCase();

  // Xây danh sách candidate theo thứ tự ưu tiên (chỉ OpenRouter / FreeModel, đã gỡ Requesty):
  // 1) Toàn bộ tài khoản đang bật trong bảng llm_accounts (sắp theo priority ASC)
  const candidates = llmPool
    .filter((acc) => String(acc.provider || "openrouter").toLowerCase() !== "requesty")
    .map((acc) => ({
      label: acc.label,
      provider: String(acc.provider || "openrouter").toLowerCase(),
      baseUrl:
        acc.base_url ||
        (acc.provider === "freemodel"
          ? DEFAULT_FREEMODEL_BASE_URL
          : DEFAULT_OPENROUTER_BASE_URL),
      apiKey: acc.api_key,
      model: String(body?.model_name || routedScriptModel || acc.default_model || requestedModel || "").trim(),
    }));

  // 2) Fallback về key đơn OpenRouter trong ai_config hoặc env secret nếu llm_accounts chưa có TK nào
  if (candidates.length === 0) {
    const orKey = String(aiConfig.openrouter_api_key || env?.OPENROUTER_API_KEY || "").trim();
    const orBase = String(aiConfig.base_url || "").includes("openrouter.ai") ? aiConfig.base_url : DEFAULT_OPENROUTER_BASE_URL;
    if (orKey) candidates.push({ label: "OpenRouter (ai_config)", provider: "openrouter", baseUrl: orBase, apiKey: orKey, model: requestedModel });
  }

  if (candidates.length === 0) {
    return jsonError(
      "Chưa có tài khoản LLM nào trong D1. Mở Cấu hình AI → tab LLM (Đa TK) để thêm OpenRouter API Key.",
      400
    );
  }

  const activeScriptRules = await loadActiveLearnings(env, { scope: "script", productId: product?.id });
  const scriptRulesBlock = formatLearningsBlock(activeScriptRules);
  const promptsWithLearnings = scriptRulesBlock
    ? [
        ...(Array.isArray(promptsList) ? promptsList : []),
        { name: "Quy tắc tự học (D1)", prompt_key: "ai_learnings", system_prompt: scriptRulesBlock, user_template: "" },
      ]
    : promptsList;

  const errors = [];
  for (let i = 0; i < candidates.length; i++) {
    const acc = candidates[i];
    const aiRes = await callOpenRouterScript(
      env,
      product,
      hashtagsUsed,
      promptConfig,
      promptsWithLearnings,
      buildScriptPrompt,
      parseScriptJson,
      { apiKeyOverride: acc.apiKey, modelOverride: acc.model, baseUrlOverride: acc.baseUrl }
    );

    if (aiRes?.ok) {
      return jsonOk({ ...aiRes.data, account_label: acc.label });
    }

    errors.push(`[${acc.label}] ${aiRes?.detail || "Lỗi không xác định"}`);
    if (i < candidates.length - 1 && isLlmFailoverStatus(Number(aiRes?.status || 0))) {
      continue;
    }
    break;
  }

  return jsonOk(
    buildFallbackScript(product, hashtagsUsed, {
      note: `${errors.join(" | ")} — đang dùng mẫu dự phòng.`,
    })
  );
}
