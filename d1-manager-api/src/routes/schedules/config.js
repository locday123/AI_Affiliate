import { jsonError, jsonOk } from "../../lib/response.js";


const VN_OFFSET_MS = 7 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

export const AUTO_24H_DEFAULTS = {
  enabled: true,
  dailyVideoLimit: 6,
  slots: ["08:30", "11:30", "14:30", "17:30", "20:00", "21:30"],
  minGapMinutes: 90,
};

export function parseScheduledTimeMs(raw) {
  if (!raw || typeof raw !== "string") return null;
  const s = raw.trim();
  if (!s) return null;

  if (/[zZ]|[+-]\d{2}:?\d{2}$/.test(s)) {
    const ms = Date.parse(s);
    return Number.isNaN(ms) ? null : ms;
  }

  const normalized = s.replace(" ", "T");
  const withSeconds = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(normalized)
    ? `${normalized}:00`
    : normalized;
  const msVn = Date.parse(`${withSeconds}+07:00`);
  if (!Number.isNaN(msVn)) return msVn;

  const fallback = Date.parse(s);
  return Number.isNaN(fallback) ? null : fallback;
}

export function getVnDateString(ms) {
  const vnDate = new Date(ms + VN_OFFSET_MS);
  const y = vnDate.getUTCFullYear();
  const m = String(vnDate.getUTCMonth() + 1).padStart(2, "0");
  const d = String(vnDate.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function getVnDayStartMs(ms) {
  const dateStr = getVnDateString(ms);
  return Date.parse(`${dateStr}T00:00:00+07:00`);
}

export function formatVnIsoLocal(ms) {
  const vnDate = new Date(ms + VN_OFFSET_MS);
  const y = vnDate.getUTCFullYear();
  const m = String(vnDate.getUTCMonth() + 1).padStart(2, "0");
  const d = String(vnDate.getUTCDate()).padStart(2, "0");
  const hh = String(vnDate.getUTCHours()).padStart(2, "0");
  const mm = String(vnDate.getUTCMinutes()).padStart(2, "0");
  return `${y}-${m}-${d}T${hh}:${mm}:00+07:00`;
}

export function parseSlots(rawSlots) {
  const sourceList = Array.isArray(rawSlots)
    ? rawSlots
    : typeof rawSlots === "string"
    ? rawSlots.split(/[\n,;|]+/)
    : AUTO_24H_DEFAULTS.slots;

  const valid = [];
  for (const item of sourceList) {
    const cleaned = String(item || "").trim();
    const match = cleaned.match(/^(\d{1,2}):(\d{2})$/);
    if (!match) continue;
    const hour = Number(match[1]);
    const minute = Number(match[2]);
    if (hour >= 0 && hour <= 23 && minute >= 0 && minute <= 59) {
      valid.push(`${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`);
    }
  }
  return valid.length > 0 ? valid : [...AUTO_24H_DEFAULTS.slots];
}

export function normalizeConfigRow(row, env, overrides = {}) {
  const enabledRaw =
    overrides.auto_24h_enabled ??
    overrides.enabled ??
    (row ? Number(row.enabled ?? 1) === 1 : undefined) ??
    env?.AUTO_24H_ENABLED ??
    "true";
  const enabled =
    typeof enabledRaw === "boolean"
      ? enabledRaw
      : !["0", "false", "off", "no"].includes(String(enabledRaw).trim().toLowerCase());

  const limitRaw = Number(
    overrides.daily_video_limit ??
      overrides.dailyVideoLimit ??
      row?.daily_video_limit ??
      env?.AUTO_24H_DAILY_LIMIT ??
      AUTO_24H_DEFAULTS.dailyVideoLimit
  );
  const dailyVideoLimit = Number.isFinite(limitRaw)
    ? Math.min(50, Math.max(1, Math.floor(limitRaw)))
    : AUTO_24H_DEFAULTS.dailyVideoLimit;

  const gapRaw = Number(
    overrides.min_gap_minutes ??
      overrides.minGapMinutes ??
      row?.min_gap_minutes ??
      env?.AUTO_24H_MIN_GAP_MINUTES ??
      AUTO_24H_DEFAULTS.minGapMinutes
  );
  const minGapMinutes = Number.isFinite(gapRaw)
    ? Math.min(720, Math.max(15, Math.floor(gapRaw)))
    : AUTO_24H_DEFAULTS.minGapMinutes;

  const slots = parseSlots(
    overrides.schedule_slots ??
      overrides.slots ??
      overrides.slots_text ??
      row?.slots_text ??
      env?.AUTO_24H_SLOTS
  );

  const promptIdRaw =
    overrides.prompt_id !== undefined ? overrides.prompt_id : row?.prompt_id;
  const promptIdNum = Number(promptIdRaw);
  const promptId =
    promptIdRaw !== null &&
    promptIdRaw !== undefined &&
    String(promptIdRaw).trim() !== "" &&
    Number.isFinite(promptIdNum) &&
    promptIdNum > 0
      ? Math.floor(promptIdNum)
      : null;

  const modelNameRaw =
    overrides.model_name !== undefined ? overrides.model_name : row?.model_name;
  const modelName =
    modelNameRaw !== null &&
    modelNameRaw !== undefined &&
    String(modelNameRaw).trim() !== ""
      ? String(modelNameRaw).trim()
      : "";

  return {
    id: row?.id ?? 1,
    enabled,
    dailyVideoLimit,
    daily_video_limit: dailyVideoLimit,
    slots,
    slots_text: slots.join(","),
    minGapMinutes,
    min_gap_minutes: minGapMinutes,
    prompt_id: promptId,
    model_name: modelName,
    updated_at: row?.updated_at || null,
  };
}

export async function getAuto24hConfigFromDb(env, overrides = {}) {
  let row = null;
  if (env?.DB) {
    row = await env.DB.prepare("SELECT * FROM auto_24h_config WHERE id = 1").first();
  }
  return normalizeConfigRow(row, env, overrides);
}

export async function saveAuto24hConfigToDb(env, body = {}) {
  const current = await getAuto24hConfigFromDb(env);
  const next = normalizeConfigRow(null, env, {
    enabled: body.enabled ?? body.auto_24h_enabled ?? current.enabled,
    daily_video_limit:
      body.daily_video_limit ?? body.dailyVideoLimit ?? current.dailyVideoLimit,
    slots_text:
      body.slots_text ?? body.schedule_slots ?? body.slots ?? current.slots_text,
    min_gap_minutes:
      body.min_gap_minutes ?? body.minGapMinutes ?? current.minGapMinutes,
    prompt_id: body.prompt_id !== undefined ? body.prompt_id : current.prompt_id,
    model_name: body.model_name !== undefined ? body.model_name : current.model_name,
  });

  await env.DB.prepare(
    `INSERT INTO auto_24h_config (id, enabled, daily_video_limit, slots_text, min_gap_minutes, prompt_id, model_name, updated_at)
     VALUES (1, ?, ?, ?, ?, ?, ?, datetime('now'))
     ON CONFLICT(id) DO UPDATE SET
       enabled = excluded.enabled,
       daily_video_limit = excluded.daily_video_limit,
       slots_text = excluded.slots_text,
       min_gap_minutes = excluded.min_gap_minutes,
       prompt_id = excluded.prompt_id,
       model_name = excluded.model_name,
       updated_at = datetime('now')`
  )
    .bind(
      next.enabled ? 1 : 0,
      next.dailyVideoLimit,
      next.slots_text,
      next.minGapMinutes,
      next.prompt_id,
      next.model_name || null
    )
    .run();

  return getAuto24hConfigFromDb(env);
}

export function buildSlotCandidateTimes(dayStartMs, slots, minGapMs, nowMs) {
  const candidates = [];
  let lastAcceptedMs = null;

  for (const slotStr of slots) {
    const [hh, mm] = slotStr.split(":").map(Number);
    const slotMs = dayStartMs + (hh * 60 + mm) * 60 * 1000;
    if (slotMs < nowMs - 60 * 1000) continue;
    if (lastAcceptedMs !== null && slotMs - lastAcceptedMs < minGapMs) continue;
    candidates.push({ slot: slotStr, ms: slotMs });
    lastAcceptedMs = slotMs;
  }

  return candidates;
}

export function buildQueuedSchedulePayload(product, prodTags, slotMs, slotStr, dayStr) {
  const tagText =
    Array.isArray(prodTags) && prodTags.length > 0
      ? prodTags.map((h) => (h.tag.startsWith("#") ? h.tag : `#${h.tag}`)).join(" ")
      : "#xuhuong #banhang";

  const priceText = `${Number(product?.price || 0).toLocaleString("vi-VN")} VND`;
  const titleText = product?.title || `Sản phẩm #${product.id}`;

  return {
    product_id: Number(product.id),
    title_caption: `[Auto 24h · ${dayStr} ${slotStr}] ${titleText} (${priceText})`,
    hook_text: `Khung ${slotStr}: Góc nhìn nhanh về ${titleText}`,
    script_body:
      product?.description ||
      `Lịch bán hàng tự động trong ngày cho ${titleText} (giá tham khảo: ${priceText}).`,
    script_notes: "",
    cta_text: "Xem chi tiết sản phẩm và chốt đơn theo khung giờ.",
    hashtags_used: tagText,
    scheduled_at: formatVnIsoLocal(slotMs),
    thumbnail_url: product?.thumbnail_url || null,
    affiliate_link: product?.source_url || null,
    status: "scheduled",
  };
}

export async function getAutopilotMode(env) {
  try {
    const row = await env.DB.prepare("SELECT autopilot_mode FROM ai_config WHERE id = 1").first();
    const mode = String(row?.autopilot_mode || "hybrid").trim().toLowerCase();
    return ["full_auto", "hybrid", "manual_only"].includes(mode) ? mode : "hybrid";
  } catch {
    return "hybrid";
  }
}
