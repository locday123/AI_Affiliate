import { DEFAULT_GEMINI_GROUNDING_MODEL } from "../config.js";
import { jsonOk, jsonError } from "../lib/response.js";

function extractJsonObject(rawText) {
  const txt = String(rawText || "").trim();
  if (!txt) return null;
  try {
    return JSON.parse(txt);
  } catch {}
  const fenced = txt.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced && fenced[1]) {
    try {
      return JSON.parse(fenced[1].trim());
    } catch {}
  }
  const start = txt.indexOf("{");
  const end = txt.lastIndexOf("}");
  if (start !== -1 && end > start) {
    try {
      return JSON.parse(txt.slice(start, end + 1));
    } catch {}
  }
  return null;
}

export async function handleLookupReleaseDate(env, body = {}) {
  const productInput = String(body?.product || body?.title || body?.query || "").trim();
  if (!productInput) {
    return jsonError("Thiếu tên sản phẩm (product).", 400);
  }

  const apiKey = String(env?.GEMINI_API_KEY || "").trim();
  if (!apiKey) {
    return jsonError(
      "Chưa cấu hình Secret GEMINI_API_KEY trên ai-affiliate-ai-worker (cần Paid Tier để bật Google Search Grounding).",
      400
    );
  }

  const model = String(env?.GEMINI_MODEL || DEFAULT_GEMINI_GROUNDING_MODEL).trim();
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;

  const promptText = [
    `Hãy dùng Google Search để tra cứu chính xác ngày ra mắt/mở bán chính thức của sản phẩm công nghệ: "${productInput}".`,
    `Ưu tiên thông tin mở bán tại Việt Nam (nếu có) và ngày công bố quốc tế.`,
    `Chỉ trả về duy nhất 1 JSON object hợp lệ (không thêm văn bản ngoài JSON) với đúng 5 trường:`,
    `{`,
    `  "product": "Tên dòng sản phẩm chuẩn (bỏ dung lượng/màu/trạng thái cũ)",`,
    `  "release_date": "DD/MM/YYYY hoặc MM/YYYY hoặc Chưa rõ",`,
    `  "announced_date": "Ngày công bố nếu khác ngày mở bán, hoặc chuỗi rỗng",`,
    `  "note": "Ghi chú ngắn gọn 1 câu bằng tiếng Việt (thị trường VN / quốc tế / nguồn)",`,
    `  "confidence": "high | medium | low"`,
    `}`,
  ].join("\n");

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20000);

  let res;
  try {
    // Lưu ý: gemini-3.5-flash-lite không hỗ trợ frequency_penalty / presence_penalty
    res = await fetch(url, {
      method: "POST",
      signal: controller.signal,
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      },
      body: JSON.stringify({
        contents: [{ parts: [{ text: promptText }] }],
        tools: [{ google_search: {} }],
      }),
    });
  } catch (err) {
    clearTimeout(timer);
    const msg = err?.name === "AbortError"
      ? "Gemini API quá 20s chưa phản hồi (timeout)."
      : `Lỗi kết nối Gemini API: ${String(err?.message || err).slice(0, 200)}`;
    return jsonError(msg, 502);
  } finally {
    clearTimeout(timer);
  }

  const payload = await res.json().catch(() => ({}));
  if (!res.ok) {
    const errMsg = payload?.error?.message || `HTTP ${res.status}`;
    return jsonError(`Lỗi Gemini API (${res.status}): ${errMsg}`, res.status >= 400 ? res.status : 502);
  }

  const candidate = payload?.candidates?.[0];
  const rawText = (candidate?.content?.parts || [])
    .map((p) => (typeof p?.text === "string" ? p.text : ""))
    .join("\n")
    .trim();

  const parsed = extractJsonObject(rawText) || {};
  const rawChunks = candidate?.groundingMetadata?.groundingChunks || [];
  const sources = [];
  const seen = new Set();
  for (const ch of rawChunks) {
    const uri = String(ch?.web?.uri || "").trim();
    const title = String(ch?.web?.title || "").trim();
    if (!uri || !/^https?:\/\//i.test(uri) || seen.has(uri)) continue;
    seen.add(uri);
    sources.push({ title: title || uri, url: uri });
    if (sources.length >= 4) break;
  }

  const confRaw = String(parsed.confidence || "").trim().toLowerCase();
  const confidence = confRaw === "high" || confRaw === "low" ? confRaw : "medium";

  return jsonOk({
    product: String(parsed.product || productInput).trim(),
    release_date: String(parsed.release_date || "Chưa rõ").trim(),
    announced_date: String(parsed.announced_date || "").trim(),
    note: String(parsed.note || (rawText && !Object.keys(parsed).length ? rawText.slice(0, 180) : "")).trim(),
    confidence,
    model,
    provider: "gemini-google-search",
    grounded: sources.length > 0,
    sources,
  });
}
