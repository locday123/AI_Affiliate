import { jsonError, jsonOk } from "../lib/response.js";
import { recordDecisionLog } from "./decisionLogs.js";

const VN_OFFSET_MS = 7 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

export const AUTO_24H_DEFAULTS = {
  enabled: true,
  dailyVideoLimit: 6,
  slots: ["08:30", "11:30", "14:30", "17:30", "20:00", "21:30"],
  minGapMinutes: 90,
};

function parseScheduledTimeMs(raw) {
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

function getVnDateString(ms) {
  const vnDate = new Date(ms + VN_OFFSET_MS);
  const y = vnDate.getUTCFullYear();
  const m = String(vnDate.getUTCMonth() + 1).padStart(2, "0");
  const d = String(vnDate.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function getVnDayStartMs(ms) {
  const dateStr = getVnDateString(ms);
  return Date.parse(`${dateStr}T00:00:00+07:00`);
}

function formatVnIsoLocal(ms) {
  const vnDate = new Date(ms + VN_OFFSET_MS);
  const y = vnDate.getUTCFullYear();
  const m = String(vnDate.getUTCMonth() + 1).padStart(2, "0");
  const d = String(vnDate.getUTCDate()).padStart(2, "0");
  const hh = String(vnDate.getUTCHours()).padStart(2, "0");
  const mm = String(vnDate.getUTCMinutes()).padStart(2, "0");
  return `${y}-${m}-${d}T${hh}:${mm}:00+07:00`;
}

function parseSlots(rawSlots) {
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

function normalizeConfigRow(row, env, overrides = {}) {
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

function buildSlotCandidateTimes(dayStartMs, slots, minGapMs, nowMs) {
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

function buildQueuedSchedulePayload(product, prodTags, slotMs, slotStr, dayStr) {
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

export async function planDailySchedulesForEnabledProducts(env, options = {}) {
  const config = await getAuto24hConfigFromDb(env, options);
  const nowMs = Number(options?.nowMs || Date.now());

  if (!config.enabled) {
    return {
      enabled: false,
      created_count: 0,
      created_videos: [],
      config,
      summary: "Tự động lên lịch 24h đang tắt",
    };
  }

  const dayStr = getVnDateString(nowMs);
  const dayStartMs = getVnDayStartMs(nowMs);
  const dayEndMs = dayStartMs + DAY_MS;

  const { results: enabledProducts } = await env.DB.prepare(
    `SELECT * FROM products
     WHERE COALESCE(ai_enabled, 0) = 1 AND COALESCE(locked_by_user, 0) = 0
     ORDER BY COALESCE(hot_score, 0) DESC, id ASC`
  ).all();

  if (!enabledProducts || enabledProducts.length === 0) {
    return {
      enabled: true,
      date: dayStr,
      created_count: 0,
      created_videos: [],
      config,
      summary: `Không có sản phẩm nào bật công tắc tự động (ai_enabled = 1) cho ngày ${dayStr}`,
    };
  }

  const { results: existingVideos } = await env.DB.prepare(
    `SELECT id, product_id, scheduled_at, status FROM videos`
  ).all();

  const todayScheduledTimes = [];
  const productHasActiveToday = new Set();

  for (const vid of existingVideos || []) {
    if (vid.status === "failed") continue;
    const schedMs = parseScheduledTimeMs(vid.scheduled_at);
    if (schedMs !== null && schedMs >= dayStartMs && schedMs < dayEndMs) {
      todayScheduledTimes.push(schedMs);
      if (vid.product_id != null) {
        productHasActiveToday.add(Number(vid.product_id));
      }
    }
  }

  const remainingQuota = Math.max(0, config.dailyVideoLimit - todayScheduledTimes.length);
  if (remainingQuota <= 0) {
    return {
      enabled: true,
      date: dayStr,
      created_count: 0,
      created_videos: [],
      config,
      summary: `Ngày ${dayStr} đã đủ giới hạn ${config.dailyVideoLimit} lịch tự động`,
    };
  }

  const minGapMs = config.minGapMinutes * 60 * 1000;
  const rawSlots = buildSlotCandidateTimes(dayStartMs, config.slots, minGapMs, nowMs);
  const availableSlots = rawSlots.filter(
    (slotObj) =>
      !todayScheduledTimes.some((existingMs) => Math.abs(existingMs - slotObj.ms) < minGapMs)
  );

  if (availableSlots.length === 0) {
    return {
      enabled: true,
      date: dayStr,
      created_count: 0,
      created_videos: [],
      config,
      summary: `Không còn khung giờ trống phù hợp trong ngày ${dayStr}`,
    };
  }

  const freshProducts = enabledProducts.filter(
    (p) => !productHasActiveToday.has(Number(p.id))
  );
  const orderedPool =
    freshProducts.length > 0 ? [...freshProducts, ...enabledProducts] : [...enabledProducts];

  const targetCount = Math.min(remainingQuota, availableSlots.length);
  const createdVideos = [];

  const defaultPromptRow = config?.prompt_id
    ? await env.DB.prepare("SELECT * FROM prompts WHERE id = ? LIMIT 1")
        .bind(Number(config.prompt_id))
        .first()
    : await env.DB.prepare(
        `SELECT * FROM prompts
         WHERE prompt_key = 'script_hook_cta' AND is_active = 1
         ORDER BY version DESC, id DESC LIMIT 1`
      ).first();

  const promptForAi = config?.model_name
    ? { ...(defaultPromptRow || {}), model_name: config.model_name }
    : defaultPromptRow;

  for (let i = 0; i < targetCount; i += 1) {
    const prod = orderedPool[i % orderedPool.length];
    const slotObj = availableSlots[i];

    const { results: prodTags } = await env.DB.prepare(
      `SELECT h.tag FROM product_hashtags ph
       INNER JOIN hashtags h ON h.id = ph.hashtag_id
       WHERE ph.product_id = ?
       ORDER BY ph.is_default DESC, h.id DESC`
    )
      .bind(Number(prod.id))
      .all();

    const payload = buildQueuedSchedulePayload(prod, prodTags || [], slotObj.ms, slotObj.slot, dayStr);
    const aiData = await generateAiScriptFromWorker(env, prod, promptForAi, payload.hashtags_used);

    const insertRes = await env.DB.prepare(
      `INSERT INTO videos (
        product_id, prompt_id, title_caption, hook_text, script_body, script_notes, cta_text,
        hashtags_used, thumbnail_url, affiliate_link, scheduled_at, status,
        created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'), datetime('now'))`
    )
      .bind(
        payload.product_id,
        defaultPromptRow?.id ? Number(defaultPromptRow.id) : null,
        aiData?.title_caption || payload.title_caption,
        aiData?.hook_text || payload.hook_text,
        aiData?.script_body || payload.script_body,
        aiData?.script_notes || payload.script_notes || null,
        aiData?.cta_text || payload.cta_text,
        aiData?.hashtags_used || payload.hashtags_used,
        payload.thumbnail_url,
        payload.affiliate_link,
        payload.scheduled_at,
        payload.status
      )
      .run();

    createdVideos.push({
      id: insertRes?.meta?.last_row_id ?? null,
      product_id: payload.product_id,
      scheduled_at: payload.scheduled_at,
      slot: slotObj.slot,
    });
    todayScheduledTimes.push(slotObj.ms);
  }

  return {
    enabled: true,
    date: dayStr,
    created_count: createdVideos.length,
    created_videos: createdVideos,
    config,
    summary:
      createdVideos.length > 0
        ? `Đã tự động lên ${createdVideos.length} lịch cho ngày ${dayStr} (tối đa ${config.dailyVideoLimit}/ngày)`
        : `Không tạo thêm lịch mới cho ngày ${dayStr}`,
  };
}

const DEFAULT_AI_WORKER_URL = "https://ai-affiliate-ai-worker.xuanloc060393phu.workers.dev";

async function generateAiScriptFromWorker(env, productInfo, promptRow, tagText) {
  const baseUrl = String(env?.AI_WORKER_URL || DEFAULT_AI_WORKER_URL)
    .trim()
    .replace(/\/+$/, "");
  if (!baseUrl) return null;

  try {
    const useBinding = Boolean(env?.AI_WORKER && typeof env.AI_WORKER.fetch === "function");
    const targetUrl = useBinding
      ? "https://ai-worker/api/ai/generate-script"
      : `${baseUrl}/api/ai/generate-script`;
    const res = await (useBinding ? env.AI_WORKER : globalThis).fetch(targetUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        product: productInfo,
        hashtags_used: tagText || "",
        prompt: promptRow || null,
        prompts: promptRow ? [promptRow] : [],
      }),
    });
    if (!res.ok) return null;
    const json = await res.json();
    if (!json?.success || !json?.data) return null;
    return json.data;
  } catch {
    return null;
  }
}

function buildScheduledExecutionOutput(videoRow, product, promptRow, prodTags, aiData = null) {
  const tagText =
    aiData?.hashtags_used ||
    videoRow.hashtags_used ||
    (Array.isArray(prodTags) && prodTags.length > 0
      ? prodTags.map((h) => (h.tag.startsWith("#") ? h.tag : `#${h.tag}`)).join(" ")
      : "#xuhuong #banhang");

  const highlights =
    product?.description || "Bản chuẩn bị chạy tự động theo lịch sản phẩm.";
  const priceText = `${Number(product?.price || 0).toLocaleString("vi-VN")} VND`;
  const titleText =
    product?.title || videoRow.title_caption || `Sản phẩm #${videoRow.product_id}`;

  return {
    title_caption:
      aiData?.title_caption ||
      videoRow.title_caption ||
      `${titleText} (${priceText}) — Đã tới giờ chạy`,
    hook_text:
      aiData?.hook_text ||
      videoRow.hook_text ||
      `Xem nhanh ${titleText} trước khi chốt đơn!`,
    script_body:
      aiData?.script_body ||
      videoRow.script_body ||
      `${highlights} Giá tham khảo: ${priceText}.${
        promptRow?.name ? ` (Mẫu: ${promptRow.name})` : ""
      }`,
    script_notes: aiData?.script_notes || videoRow.script_notes || null,
    cta_text:
      aiData?.cta_text ||
      videoRow.cta_text ||
      "Kiểm tra thông tin sản phẩm và duyệt trạng thái đăng.",
    hashtags_used: tagText,
    video_url: videoRow.video_url || null,
    thumbnail_url: videoRow.thumbnail_url || product?.thumbnail_url || null,
    affiliate_link: videoRow.affiliate_link || product?.source_url || null,
  };
}

async function getAutopilotMode(env) {
  try {
    const row = await env.DB.prepare("SELECT autopilot_mode FROM ai_config WHERE id = 1").first();
    const mode = String(row?.autopilot_mode || "hybrid").trim().toLowerCase();
    return ["full_auto", "hybrid", "manual_only"].includes(mode) ? mode : "hybrid";
  } catch {
    return "hybrid";
  }
}

export async function runScheduledAiScripts(env, options = {}) {
  const autopilotMode = await getAutopilotMode(env);
  if (autopilotMode === "manual_only" && !options?.ignoreScheduleTime) {
    return {
      skipped: true,
      autopilot_mode: autopilotMode,
      reason: "manual_only",
      total_videos_updated: 0,
      summary: "Đang ở chế độ Manual — tạm dừng chạy cron tự động.",
    };
  }
  const nowMs = Number(options?.nowMs || Date.now());
  const autoPlan =
    options?.skipAutoPlan === true
      ? { enabled: false, created_count: 0, created_videos: [], summary: "Bỏ qua auto-plan" }
      : await planDailySchedulesForEnabledProducts(env, { ...options, nowMs });

  const ignoreScheduleTime = Boolean(options?.ignoreScheduleTime);
  const targetStatus = options?.targetStatus || "pending_approval";
  const batchSize = Math.min(200, Math.max(1, Number(options?.batchSize || 100)));

  const { results: candidates } = await env.DB.prepare(
    `SELECT v.*, p.title AS product_title, p.price, p.description, p.hot_score,
            p.thumbnail_url AS product_thumbnail_url, p.source_url AS product_source_url,
            p.source AS product_source, p.category AS product_category
     FROM videos v
     LEFT JOIN products p ON p.id = v.product_id
     WHERE v.status IN ('draft', 'generating', 'scheduled') AND COALESCE(v.manual_override, 0) = 0
     ORDER BY
       CASE WHEN v.scheduled_at IS NOT NULL AND v.scheduled_at != '' THEN 0 ELSE 1 END,
       v.scheduled_at ASC,
       v.id ASC`
  ).all();

  const dueVideos = (candidates || [])
    .filter((vid) => {
      if (ignoreScheduleTime) return true;
      const schedMs = parseScheduledTimeMs(vid.scheduled_at);
      return schedMs !== null && schedMs <= nowMs;
    })
    .slice(0, batchSize);

  const autoConfig = await getAuto24hConfigFromDb(env);
  let updatedCount = 0;
  const processedIds = [];

  for (const vid of dueVideos) {
    await env.DB.prepare(
      `UPDATE videos SET status = 'generating', updated_at = datetime('now') WHERE id = ?`
    )
      .bind(Number(vid.id))
      .run();

    const targetPromptId = vid?.prompt_id || autoConfig?.prompt_id || null;
    const promptRow = targetPromptId
      ? await env.DB.prepare("SELECT * FROM prompts WHERE id = ? LIMIT 1")
          .bind(Number(targetPromptId))
          .first()
      : await env.DB.prepare(
          `SELECT * FROM prompts
           WHERE prompt_key = 'script_hook_cta' AND is_active = 1
           ORDER BY version DESC, id DESC LIMIT 1`
        ).first();

    const { results: prodTags } = await env.DB.prepare(
      `SELECT h.tag FROM product_hashtags ph
       INNER JOIN hashtags h ON h.id = ph.hashtag_id
       WHERE ph.product_id = ?
       ORDER BY ph.is_default DESC, h.id DESC`
    )
      .bind(Number(vid.product_id || 0))
      .all();

    const productInfo = {
      id: vid.product_id,
      title: vid.product_title,
      price: vid.price,
      description: vid.description,
      hot_score: vid.hot_score,
      thumbnail_url: vid.product_thumbnail_url,
      source_url: vid.product_source_url,
      source: vid.product_source,
      category: vid.product_category,
    };

    const tagText =
      vid.hashtags_used ||
      (Array.isArray(prodTags) && prodTags.length > 0
        ? prodTags.map((h) => (h.tag.startsWith("#") ? h.tag : `#${h.tag}`)).join(" ")
        : "#xuhuong #banhang");

    const promptForAi = autoConfig?.model_name
      ? { ...(promptRow || {}), model_name: autoConfig.model_name }
      : promptRow;

    const aiData = await generateAiScriptFromWorker(env, productInfo, promptForAi, tagText);
    const built = buildScheduledExecutionOutput(vid, productInfo, promptRow, prodTags || [], aiData);

    await env.DB.prepare(
      `UPDATE videos SET
        prompt_id = COALESCE(prompt_id, ?),
        title_caption = ?,
        hook_text = ?,
        script_body = ?,
        script_notes = ?,
        cta_text = ?,
        hashtags_used = ?,
        video_url = ?,
        thumbnail_url = ?,
        affiliate_link = ?,
        status = ?,
        script_status = ?,
        lock_owner = 'ai',
        attempt_count = COALESCE(attempt_count, 0) + 1,
        last_error = ?,
        updated_at = datetime('now')
       WHERE id = ?`
    )
      .bind(
        promptRow?.id ? Number(promptRow.id) : null,
        built.title_caption,
        built.hook_text,
        built.script_body,
        built.script_notes,
        built.cta_text,
        built.hashtags_used,
        built.video_url,
        built.thumbnail_url,
        built.affiliate_link,
        targetStatus,
        aiData ? "done" : "failed",
        aiData ? null : "AI Worker không trả kịch bản, đang dùng fallback cục bộ",
        Number(vid.id)
      )
      .run();

    await recordDecisionLog(env, {
      actor: "ai",
      action: "cron_generate_script",
      target_type: "video",
      target_id: Number(vid.id),
      reason: aiData
        ? `Chạy lịch tự động (${autopilotMode}) tạo kịch bản cho SP #${vid.product_id}`
        : `AI Worker không phản hồi, đã lưu bản nháp fallback cho SP #${vid.product_id}`,
      meta: { autopilot_mode: autopilotMode, target_status: targetStatus, has_ai_data: Boolean(aiData) },
    });

    updatedCount += 1;
    processedIds.push(Number(vid.id));
  }

  const parts = [];
  if (autoPlan.created_count > 0) parts.push(autoPlan.summary);
  if (updatedCount > 0) {
    parts.push(`Đã xử lý ${updatedCount} mục tới giờ -> '${targetStatus}'`);
  } else if (autoPlan.created_count === 0) {
    parts.push("Chưa có mục nào tới ngày & giờ chạy");
  }

  return {
    mode: "auto_24h_enabled_products_plus_due_runner",
    auto_plan: autoPlan,
    due_videos_found: dueVideos.length,
    total_videos_updated: updatedCount,
    updated_video_ids: processedIds,
    summary: parts.join(" | "),
  };
}

export async function handleRunSchedulesNow(env, body = {}) {
  const result = await runScheduledAiScripts(env, {
    ignoreScheduleTime: Boolean(body?.force),
    targetStatus: body?.target_status || "pending_approval",
    batchSize: body?.batch_size || 100,
    daily_video_limit: body?.daily_video_limit,
    schedule_slots: body?.schedule_slots,
    min_gap_minutes: body?.min_gap_minutes,
    auto_24h_enabled: body?.auto_24h_enabled,
  });
  return jsonOk(result);
}

export async function handleGetAuto24hConfig(env) {
  const config = await getAuto24hConfigFromDb(env);
  return jsonOk(config);
}

export async function handleUpdateAuto24hConfig(env, body = {}) {
  const saved = await saveAuto24hConfigToDb(env, body);
  return jsonOk(saved);
}

export async function handleSchedulesList(env) {
  const config = await getAuto24hConfigFromDb(env);
  return jsonOk([{ id: 1, ...config }]);
}

export async function handleCreateSchedule(env, body = {}) {
  const config = await getAuto24hConfigFromDb(env, body);
  const result = await planDailySchedulesForEnabledProducts(env, body);
  return jsonOk({ config, plan: result });
}

export async function handleUpdateSchedule() {
  return jsonOk({ ok: true });
}

export async function handleDeleteSchedule() {
  return jsonOk({ deleted: true });
}
