import { jsonError, jsonOk } from "../lib/response.js";
import { fetchChatCompletion } from "../lib/llmClient.js";
import { resolveLlm } from "./orchestrator/helpers.js";

const BANNED_PATTERNS = [
  { label: "Cam kết tuyệt đối / 100%", regex: /\b(cam kết|đảm bảo)\s*100\s*%|tuyệt đối\s*100\s*%/i },
  { label: "Từ ngữ y tế bị cấm (chữa khỏi / trị dứt điểm)", regex: /\b(chữa khỏi|trị dứt điểm|đặc trị|thần dược)\b/i },
  { label: "So sánh nhất không kiểm chứng (rẻ nhất thị trường / số 1)", regex: /\b(rẻ nhất thị trường|tốt nhất thế giới|số 1 việt nam)\b/i },
];

/**
 * Trích xuất các con số giá tiền VNĐ (ví dụ "199k", "250.000đ", "1tr2") để đối chiếu chống bịa giá.
 */
export function extractNumericPrices(text = "") {
  const prices = [];
  const src = String(text || "").toLowerCase();

  for (const m of src.matchAll(/\b(\d{2,4})\s*k\b/g)) {
    const val = Number(m[1]) * 1000;
    if (val >= 10_000 && val <= 100_000_000) prices.push(val);
  }
  for (const m of src.matchAll(/\b(\d{1,3}(?:[.,]\d{3})+)\s*(?:đ|vnd|vnđ|d)?\b/g)) {
    const val = Number(m[1].replace(/[.,]/g, ""));
    if (val >= 10_000 && val <= 100_000_000) prices.push(val);
  }
  return Array.from(new Set(prices));
}

function checkFactConsistency(fullText, product = {}) {
  const found = extractNumericPrices(fullText);
  if (!found.length) return [];

  const known = [Number(product?.price), Number(product?.original_price)]
    .filter((n) => Number.isFinite(n) && n >= 10_000);
  if (!known.length) return [];

  const suspicious = [];
  for (const p of found) {
    const close = known.some((k) => Math.abs(p - k) / k <= 0.15);
    if (!close) {
      suspicious.push(p);
    }
  }
  if (!suspicious.length) return [];

  return [
    {
      severity: "high",
      code: "price_mismatch",
      message: `Kịch bản nhắc mức giá (${suspicious.map((n) => n.toLocaleString("vi-VN") + "đ").join(", ")}) lệch >15% so với giá gốc D1 (${known.map((n) => n.toLocaleString("vi-VN") + "đ").join(" / ")}).`,
    },
  ];
}

function extractJsonObject(raw = "") {
  const m = String(raw || "").match(/\{[\s\S]*\}/);
  if (!m) return null;
  try {
    return JSON.parse(m[0]);
  } catch {
    return null;
  }
}

export async function handleQaVideo(env, body = {}) {
  const video = body?.video && typeof body.video === "object" ? body.video : body;
  const product = body?.product && typeof body.product === "object" ? body.product : {};
  const useLlm = Boolean(body?.use_llm || body?.mode === "deep" || body?.auto_rewrite);
  const autoRewrite = Boolean(body?.auto_rewrite);

  const hook = String(video?.hook_text || "").trim();
  const script = String(video?.script_body || "").trim();
  const cta = String(video?.cta_text || "").trim();
  const caption = String(video?.title_caption || "").trim();
  const fullText = [caption, hook, script, cta].filter(Boolean).join("\n");

  if (!fullText) {
    return jsonError("Thiếu nội dung video (hook_text / script_body / cta_text) để chấm QA", 400);
  }

  let ruleScore = 100;
  const issues = [];

  if (!hook) {
    ruleScore -= 25;
    issues.push({ severity: "high", code: "missing_hook", message: "Thiếu câu mở đầu (hook_text)." });
  } else if (hook.length > 140) {
    ruleScore -= 8;
    issues.push({ severity: "medium", code: "long_hook", message: "Hook hơi dài (>140 ký tự), nên rút gọn cho 3 giây đầu." });
  }

  if (!script) {
    ruleScore -= 30;
    issues.push({ severity: "high", code: "missing_script", message: "Thiếu nội dung chính (script_body)." });
  } else if (script.length < 40) {
    ruleScore -= 10;
    issues.push({ severity: "medium", code: "short_script", message: "Kịch bản hơi ngắn (<40 ký tự)." });
  }

  if (!cta) {
    ruleScore -= 15;
    issues.push({ severity: "medium", code: "missing_cta", message: "Thiếu lời kêu gọi hành động (cta_text)." });
  }

  for (const rule of BANNED_PATTERNS) {
    if (rule.regex.test(fullText)) {
      ruleScore -= 20;
      issues.push({ severity: "high", code: "banned_phrase", message: `Phát hiện cụm từ rủi ro: ${rule.label}.` });
    }
  }

  const factIssues = checkFactConsistency(fullText, product);
  for (const fi of factIssues) {
    ruleScore -= 18;
    issues.push(fi);
  }

  const productTitle = String(product?.title || "").trim();
  if (productTitle && !fullText.toLowerCase().includes(productTitle.toLowerCase().slice(0, Math.min(10, productTitle.length)))) {
    ruleScore -= 5;
    issues.push({ severity: "low", code: "weak_title_match", message: "Nội dung ít nhắc trực tiếp tới tên sản phẩm." });
  }

  ruleScore = Math.max(0, Math.min(100, Math.round(ruleScore)));
  let finalScore = ruleScore;
  let llmCritique = null;
  let rewrittenVideo = null;
  let engine = "rules";

  if (useLlm) {
    const llmResolved = await resolveLlm(env);
    if (llmResolved?.ok && llmResolved.candidates?.length) {
      const candidate = llmResolved.candidates[0];
      const criticPrompt = `Bạn là biên tập viên QA video ngắn bán hàng affiliate (TikTok/Reels/Shorts).
Chấm điểm kịch bản dưới đây theo 4 tiêu chí (tổng 100):
- hook_strength (0-25): Hook 3 giây đầu có đánh trúng nỗi đau/tò mò không?
- fact_accuracy (0-25): Có khớp tên/giá/mô tả sản phẩm gốc không? Có bịa số liệu không?
- natural_tone (0-25): Giọng nói tự nhiên, đời thường, bớt văn mẫu AI không?
- cta_conversion (0-25): CTA có rõ ràng và thúc đẩy bấm giỏ hàng không?
${autoRewrite ? "Nếu tổng điểm < 80 hoặc có lỗi high, hãy trả kèm rewritten_video (đã sửa lỗi, giữ đúng sự thật sản phẩm)." : ""}

SẢN PHẨM GỐC:
- Tên: ${product?.title || "(không có)"}
- Giá: ${product?.price || "(không rõ)"} | Giá gốc: ${product?.original_price || "(không rõ)"}
- Mô tả: ${String(product?.description || "").slice(0, 600)}

LỖI VÒNG RULE-CHECK:
${issues.length ? issues.map((i) => `- [${i.severity}] ${i.message}`).join("\n") : "- Không có"}

KỊCH BẢN CẦN CHẤM:
- Hook: ${hook}
- Script: ${script}
- CTA: ${cta}
- Caption: ${caption}

CHỈ trả về JSON hợp lệ theo mẫu:
{
  "score": 0-100,
  "breakdown": { "hook_strength": 0-25, "fact_accuracy": 0-25, "natural_tone": 0-25, "cta_conversion": 0-25 },
  "issues": [{ "severity": "high|medium|low", "code": "string", "message": "tiếng Việt ngắn gọn" }],
  "strengths": ["điểm tốt"],
  "suggestions": ["gợi ý cải thiện"],
  "rewritten_video": null hoặc { "hook_text": "", "script_body": "", "cta_text": "", "title_caption": "" }
}`;

      const llmRes = await fetchChatCompletion({
        baseUrl: candidate.baseUrl,
        apiKey: candidate.apiKey,
        env,
        timeoutMs: Number(env?.LLM_TIMEOUT_MS || 35000),
        maxRetries: 1,
        body: {
          model: candidate.model,
          messages: [
            { role: "system", content: "Bạn là chuyên gia QA video Affiliate Việt Nam. Chỉ trả về JSON hợp lệ." },
            { role: "user", content: criticPrompt },
          ],
          max_tokens: autoRewrite ? 1800 : 900,
          response_format: { type: "json_object" },
        },
      });

      if (llmRes.ok) {
        const raw = String(llmRes.data?.choices?.[0]?.message?.content || "").trim();
        const parsed = extractJsonObject(raw);
        if (parsed && Number.isFinite(Number(parsed.score))) {
          engine = `hybrid:${candidate.model}`;
          const llmScore = Math.max(0, Math.min(100, Math.round(Number(parsed.score))));
          finalScore = Math.round(ruleScore * 0.4 + llmScore * 0.6);
          llmCritique = {
            score: llmScore,
            breakdown: parsed.breakdown || null,
            strengths: Array.isArray(parsed.strengths) ? parsed.strengths.slice(0, 5) : [],
            suggestions: Array.isArray(parsed.suggestions) ? parsed.suggestions.slice(0, 5) : [],
          };
          if (Array.isArray(parsed.issues)) {
            for (const it of parsed.issues.slice(0, 6)) {
              if (it?.message) {
                issues.push({
                  severity: ["high", "medium", "low"].includes(it.severity) ? it.severity : "medium",
                  code: String(it.code || "llm_critic"),
                  message: String(it.message),
                });
              }
            }
          }
          if (parsed.rewritten_video && typeof parsed.rewritten_video === "object") {
            rewrittenVideo = {
              hook_text: String(parsed.rewritten_video.hook_text || hook).trim(),
              script_body: String(parsed.rewritten_video.script_body || script).trim(),
              cta_text: String(parsed.rewritten_video.cta_text || cta).trim(),
              title_caption: String(parsed.rewritten_video.title_caption || caption).trim(),
            };
          }
        }
      }
    }
  }

  const decision = finalScore >= 85 ? "approve" : finalScore >= 60 ? "revise" : "needs_human";
  const summary =
    decision === "approve"
      ? `Đạt chuẩn QA (${finalScore}/100) — sẵn sàng duyệt hoặc tự động đăng.`
      : decision === "revise"
      ? `Cần chỉnh sửa (${finalScore}/100): ${issues.map((i) => i.message).join(" ")}`
      : `Cần người duyệt (${finalScore}/100): ${issues.map((i) => i.message).join(" ")}`;

  return jsonOk({
    score: finalScore,
    rule_score: ruleScore,
    decision,
    engine,
    issues,
    summary,
    ...(llmCritique ? { llm_critique: llmCritique } : {}),
    ...(rewrittenVideo ? { rewritten_video: rewrittenVideo } : {}),
  });
}
