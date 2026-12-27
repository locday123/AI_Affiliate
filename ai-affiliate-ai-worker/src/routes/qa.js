import { jsonError, jsonOk } from "../lib/response.js";

const BANNED_PATTERNS = [
  { label: "Cam kết tuyệt đối / 100%", regex: /\b(cam kết|đảm bảo)\s*100\s*%|tuyệt đối\s*100\s*%/i },
  { label: "Từ ngữ y tế bị cấm (chữa khỏi / trị dứt điểm)", regex: /\b(chữa khỏi|trị dứt điểm|đặc trị|thần dược)\b/i },
  { label: "So sánh nhất không kiểm chứng (rẻ nhất thị trường / số 1)", regex: /\b(rẻ nhất thị trường|tốt nhất thế giới|số 1 việt nam)\b/i },
];

export async function handleQaVideo(_env, body = {}) {
  const video = body?.video && typeof body.video === "object" ? body.video : body;
  const product = body?.product && typeof body.product === "object" ? body.product : {};

  const hook = String(video?.hook_text || "").trim();
  const script = String(video?.script_body || "").trim();
  const cta = String(video?.cta_text || "").trim();
  const caption = String(video?.title_caption || "").trim();
  const fullText = [caption, hook, script, cta].filter(Boolean).join("\n");

  if (!fullText) {
    return jsonError("Thiếu nội dung video (hook_text / script_body / cta_text) để chấm QA", 400);
  }

  let score = 100;
  const issues = [];

  if (!hook) {
    score -= 25;
    issues.push({ severity: "high", code: "missing_hook", message: "Thiếu câu mở đầu (hook_text)." });
  } else if (hook.length > 140) {
    score -= 8;
    issues.push({ severity: "medium", code: "long_hook", message: "Hook hơi dài (>140 ký tự), nên rút gọn cho 3 giây đầu." });
  }

  if (!script) {
    score -= 30;
    issues.push({ severity: "high", code: "missing_script", message: "Thiếu nội dung chính (script_body)." });
  } else if (script.length < 40) {
    score -= 10;
    issues.push({ severity: "medium", code: "short_script", message: "Kịch bản hơi ngắn (<40 ký tự)." });
  }

  if (!cta) {
    score -= 15;
    issues.push({ severity: "medium", code: "missing_cta", message: "Thiếu lời kêu gọi hành động (cta_text)." });
  }

  for (const rule of BANNED_PATTERNS) {
    if (rule.regex.test(fullText)) {
      score -= 20;
      issues.push({ severity: "high", code: "banned_phrase", message: `Phát hiện cụm từ rủi ro: ${rule.label}.` });
    }
  }

  const productTitle = String(product?.title || "").trim();
  if (productTitle && !fullText.toLowerCase().includes(productTitle.toLowerCase().slice(0, Math.min(10, productTitle.length)))) {
    score -= 5;
    issues.push({ severity: "low", code: "weak_title_match", message: "Nội dung ít nhắc trực tiếp tới tên sản phẩm." });
  }

  score = Math.max(0, Math.min(100, Math.round(score)));
  const decision = score >= 85 ? "approve" : score >= 60 ? "revise" : "needs_human";
  const summary =
    decision === "approve"
      ? `Đạt chuẩn QA (${score}/100) — sẵn sàng duyệt hoặc tự động đăng.`
      : decision === "revise"
      ? `Cần chỉnh sửa (${score}/100): ${issues.map((i) => i.message).join(" ")}`
      : `Cần người duyệt (${score}/100): ${issues.map((i) => i.message).join(" ")}`;

  return jsonOk({
    score,
    decision,
    issues,
    summary,
  });
}
