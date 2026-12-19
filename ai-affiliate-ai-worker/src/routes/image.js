import { DEFAULT_CF_IMAGE_MODEL } from "../config.js";
import { jsonOk, jsonError, jsonErrorWithMeta, arrayBufferToBase64 } from "../lib/response.js";
import { aspectRatioToDimensions, fetchImageAsBlob, fetchImageAsDataUrl } from "../lib/media.js";
import { loadAiConfig } from "../lib/aiConfig.js";
import { loadManagedCfAccounts, resolveCfGatewayCredentials } from "../lib/cfAccounts.js";
import { enhancePromptWithRequesty } from "../providers/requesty.js";
import { isFlux2Model, runCfWorkersAiRest, estimateCfNeurons, isCfQuotaError } from "../providers/workersAi.js";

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


async function enhanceImagePromptWithGemini(env, rawPrompt, product, referenceImageUrl, aspectRatio, accountMode = "", aiConfig = null) {
  const safeFallback = (note = null) => ({
    prompt: String(rawPrompt || "").trim().slice(0, 1950),
    enhanced: false,
    note,
  });

  const imageDataUrl = await fetchImageAsDataUrl(referenceImageUrl);

  // Ưu tiên Requesty khi provider là requesty (không gửi nhầm key Requesty sang OpenRouter URL)
  const isRequestySelected = !aiConfig?.provider || aiConfig.provider === "requesty";
  const requestyKey = String(aiConfig?.requesty_api_key || env?.REQUESTY_API_KEY || "").trim();
  if (isRequestySelected && requestyKey) {
    const safeRequestyUrl = String(aiConfig?.base_url || "").includes("requesty.ai")
      ? aiConfig.base_url
      : "";
    const rqRes = await enhancePromptWithRequesty(env, {
      rawPrompt,
      product,
      imageDataUrl,
      aspectRatio,
      apiKey: requestyKey,
      model: aiConfig?.image_enhance_model || "",
      baseUrl: safeRequestyUrl,
    });
    if (rqRes.ok) {
      const text = String(rqRes.rawText || "").replace(/^["'`]+|["'`]+$/g, "").trim();
      if (text) {
        return { prompt: text.slice(0, 1950), enhanced: true, note: null };
      }
      return safeFallback("Requesty Gemini 3.1 không trả nội dung prompt.");
    }
    return safeFallback(rqRes.detail);
  }

  // Fallback sang Cloudflare AI Gateway nếu chưa đặt REQUESTY_API_KEY
  const creds = await resolveCfGatewayCredentials(env, accountMode);
  if (!creds?.apiKey || !creds?.accountId) {
    return safeFallback(creds?.error || "Chưa cấu hình REQUESTY_API_KEY hoặc Cloudflare AI Gateway để tối ưu prompt.");
  }

  const gatewayId = String(env?.CF_AI_GATEWAY_ID || "").trim();
  const headers = {
    Authorization: `Bearer ${creds.apiKey}`,
    "Content-Type": "application/json",
    "cf-aig-request-timeout": "15000",
    "cf-aig-max-attempts": "1",
  };
  if (gatewayId) headers["cf-aig-gateway-id"] = gatewayId;

  const userParts = [
    {
      type: "text",
      text: [
        `Product title: ${String(product?.title || "product")}`,
        product?.category ? `Category: ${String(product.category)}` : "",
        `Target aspect ratio: ${aspectRatio}`,
        `Raw prompt / Vietnamese notes:\n${String(rawPrompt || "").slice(0, 3000)}`,
        "Write ONE cohesive, natural English product photography prompt (max 1500 characters) for FLUX. Output plain text only — no quotes, no markdown, no bullet points, no preamble. If an image is attached, faithfully describe its exact color, finish, shape, camera layout/details, and proportions so the generated photo matches the real product closely. Keep lighting realistic and candid (not CGI/plastic render).",
      ].filter(Boolean).join("\n"),
    },
  ];
  if (imageDataUrl) {
    userParts.push({ type: "image_url", image_url: { url: imageDataUrl } });
  }

  const endpoint = `https://api.cloudflare.com/client/v4/accounts/${creds.accountId}/ai/v1/chat/completions`;
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 16000);
  try {
    const res = await fetch(endpoint, {
      method: "POST",
      headers,
      body: JSON.stringify({
        model: aiConfig?.image_enhance_model || "google/gemini-3.1-flash-lite",
        messages: [
          {
            role: "system",
            content: "You are a commercial product photography prompt engineer for FLUX. Convert Vietnamese notes and optional reference product images into a single concise, vivid English photography prompt strictly under 1500 characters. Return ONLY the prompt text.",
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
    if (!text) return safeFallback("Gemini 3.1 không trả nội dung prompt.");
    return { prompt: text.slice(0, 1950), enhanced: true, note: null };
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

export async function handleGenerateImage(env, body) {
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
  const aiConfig = await loadAiConfig(env);
  const enhancedInfo = shouldEnhancePrompt
    ? await enhanceImagePromptWithGemini(env, rawImagePrompt, product, referenceImageUrl, aspectRatio, rawModeForEnhance, aiConfig)
    : { prompt: rawImagePrompt.slice(0, 1950), enhanced: false, note: null };
  const finalPrompt = enhancedInfo.prompt;

  // Chỉ nhận slug Cloudflare Workers AI (@cf/...), mặc định flux-1-schnell (172.8 Neurons/ảnh ở steps=4)
  const rawPromptModel = String(body?.model || promptConfig?.model_name || aiConfig?.image_model || "").trim();
  const modelId = rawPromptModel.startsWith("@cf/")
    ? rawPromptModel
    : String(aiConfig?.image_model || env?.CF_IMAGE_MODEL || DEFAULT_CF_IMAGE_MODEL).trim();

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

