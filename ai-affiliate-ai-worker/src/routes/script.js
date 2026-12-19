import { jsonOk, jsonError } from "../lib/response.js";
import { DEFAULT_REQUESTY_BASE_URL, DEFAULT_OPENROUTER_BASE_URL , DEFAULT_FREEMODEL_BASE_URL } from "../config.js";
import { loadAiConfig } from "../lib/aiConfig.js";
import { loadManagedLlmAccounts } from "../lib/llmAccounts.js";
import { callRequestyScript } from "../providers/requesty.js";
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
  const promptConfig = body?.prompt && typeof body.prompt === "object" ? body.prompt : null;
  const promptsList = Array.isArray(body?.prompts) ? body.prompts : [];
  const builtPrompt = buildScriptPrompt(product, hashtagsUsed, promptConfig, promptsList);

  // Đọc cấu hình chung & danh sách tài khoản LLM đa TK từ D1
  const [aiConfig, { accounts: llmPool }] = await Promise.all([
    loadAiConfig(env),
    loadManagedLlmAccounts(env),
  ]);

  const requestedModel = String(body?.model_name || promptConfig?.model_name || aiConfig.default_model || "").trim();
  const preferredProvider = String(aiConfig.provider || "requesty").trim().toLowerCase();

  // Xây danh sách candidate theo thứ tự ưu tiên:
  // 1) Toàn bộ tài khoản đang bật trong bảng llm_accounts (sắp theo priority ASC)
  const candidates = llmPool.map((acc) => ({
    label: acc.label,
    provider: String(acc.provider || "requesty").toLowerCase(),
    baseUrl:
      acc.base_url ||
      (acc.provider === "openrouter"
        ? DEFAULT_OPENROUTER_BASE_URL
        : acc.provider === "freemodel"
        ? DEFAULT_FREEMODEL_BASE_URL
        : DEFAULT_REQUESTY_BASE_URL),
    apiKey: acc.api_key,
    model: String(acc.default_model || requestedModel || "").trim(),
  }));

  // 2) Fallback về key đơn trong ai_config hoặc env secret nếu llm_accounts chưa có TK nào
  if (candidates.length === 0) {
    const rqKey = String(aiConfig.requesty_api_key || env?.REQUESTY_API_KEY || "").trim();
    const orKey = String(aiConfig.openrouter_api_key || env?.OPENROUTER_API_KEY || "").trim();
    const rqBase = String(aiConfig.base_url || "").includes("requesty.ai") ? aiConfig.base_url : DEFAULT_REQUESTY_BASE_URL;
    const orBase = String(aiConfig.base_url || "").includes("openrouter.ai") ? aiConfig.base_url : DEFAULT_OPENROUTER_BASE_URL;

    if (preferredProvider === "openrouter") {
      if (orKey) candidates.push({ label: "OpenRouter (ai_config)", provider: "openrouter", baseUrl: orBase, apiKey: orKey, model: requestedModel });
      if (rqKey) candidates.push({ label: "Requesty (dự phòng)", provider: "requesty", baseUrl: rqBase, apiKey: rqKey, model: requestedModel });
    } else {
      if (rqKey) candidates.push({ label: "Requesty (ai_config)", provider: "requesty", baseUrl: rqBase, apiKey: rqKey, model: requestedModel });
      if (orKey) candidates.push({ label: "OpenRouter (dự phòng)", provider: "openrouter", baseUrl: orBase, apiKey: orKey, model: requestedModel });
    }
  }

  if (candidates.length === 0) {
    return jsonError(
      "Chưa có tài khoản LLM nào trong D1. Mở Cấu hình AI → tab LLM (Đa TK) để thêm Requesty / OpenRouter API Key.",
      400
    );
  }

  const errors = [];
  for (let i = 0; i < candidates.length; i++) {
    const acc = candidates[i];
    let aiRes;
    if (acc.provider === "openrouter") {
      aiRes = await callOpenRouterScript(
        env,
        product,
        hashtagsUsed,
        promptConfig,
        promptsList,
        buildScriptPrompt,
        parseScriptJson,
        { apiKeyOverride: acc.apiKey, modelOverride: acc.model, baseUrlOverride: acc.baseUrl }
      );
    } else {
      aiRes = await callRequestyScript(
        env,
        builtPrompt,
        (rawText, label) => parseScriptJson(rawText, product, hashtagsUsed, label),
        { apiKey: acc.apiKey, model: acc.model, baseUrl: acc.baseUrl }
      );
    }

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
