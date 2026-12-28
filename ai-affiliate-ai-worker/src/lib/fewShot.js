import { d1Fetch } from "../routes/orchestrator/helpers.js";

let _fewShotCache = { at: 0, items: [] };

export async function loadFewShotExamples(env, { category = "", limit = 3 } = {}) {
  try {
    const now = Date.now();
    let items = _fewShotCache.items;
    if (!items.length || now - _fewShotCache.at > 60_000) {
      const res = await d1Fetch(env, "/api/ai_few_shot_examples?limit=50");
      const json = await res.json().catch(() => null);
      if (json?.success && Array.isArray(json.data)) {
        items = json.data.filter((x) => Number(x?.is_active ?? 1) === 1);
        _fewShotCache = { at: now, items };
      } else {
        return [];
      }
    }

    const normCat = String(category || "").trim().toLowerCase();
    const scored = items
      .map((item) => {
        const itemCat = String(item?.category || "general").trim().toLowerCase();
        let score = Number(item?.rating || 0);
        if (normCat && itemCat === normCat) score += 10;
        else if (normCat && (itemCat.includes(normCat) || normCat.includes(itemCat))) score += 5;
        else if (itemCat === "general") score += 1;
        return { item, score };
      })
      .sort((a, b) => b.score - a.score);

    return scored.slice(0, Math.max(1, Number(limit) || 3)).map((s) => s.item);
  } catch {
    return [];
  }
}

export function formatFewShotBlock(examples = []) {
  if (!Array.isArray(examples) || !examples.length) return "";
  const lines = examples.map((ex, idx) => {
    const cat = ex.category || "general";
    const note = ex.performance_note ? ` | Ghi chú: ${ex.performance_note}` : "";
    return [
      `Ví dụ ${idx + 1} [${cat}] — ${ex.title || "Mẫu chuẩn"}${note}`,
      `- Hook: ${ex.hook_text || ""}`,
      `- Body: ${String(ex.script_body || "").slice(0, 400)}`,
      ex.cta_text ? `- CTA: ${ex.cta_text}` : "",
    ]
      .filter(Boolean)
      .join("\n");
  });
  return "\nVÍ DỤ KỊCH BẢN VÀNG (học nhịp điệu, giọng văn tự nhiên, KHÔNG chép nguyên văn):\n" + lines.join("\n\n");
}
