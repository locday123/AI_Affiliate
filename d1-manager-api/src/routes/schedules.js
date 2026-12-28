import { jsonError, jsonOk } from "../lib/response.js";
import { recordDecisionLog } from "./decisionLogs.js";
import {
  buildQueuedSchedulePayload,
  buildSlotCandidateTimes,
  formatVnIsoLocal,
  getAuto24hConfigFromDb,
  getAutopilotMode,
  getVnDateString,
  getVnDayStartMs,
  parseScheduledTimeMs,
  saveAuto24hConfigToDb,
} from "./schedules/config.js";

export { getAuto24hConfigFromDb, saveAuto24hConfigToDb };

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

  const maxDailyFailures = Math.max(1, Number(env?.AUTO_24H_MAX_FAILURES_PER_PRODUCT || 2));
  const { results: existingVideos } = await env.DB.prepare(
    `SELECT id, product_id, scheduled_at, created_at, status
     FROM videos
     WHERE (
         scheduled_at IS NULL
         OR datetime(scheduled_at) >= datetime('now', '-2 days')
         OR created_at >= datetime('now', '-2 days')
       )
     ORDER BY id DESC
     LIMIT 500`
  ).all();

  const todayScheduledTimes = [];
  const productHasActiveToday = new Set();
  const failedCountTodayByProduct = new Map();

  for (const vid of existingVideos || []) {
    const pid = vid.product_id != null ? Number(vid.product_id) : null;
    if (vid.status === "failed") {
      const refMs = parseScheduledTimeMs(vid.scheduled_at || vid.created_at);
      if (pid !== null && refMs !== null && refMs >= dayStartMs && refMs < dayEndMs) {
        failedCountTodayByProduct.set(pid, (failedCountTodayByProduct.get(pid) || 0) + 1);
      }
      continue;
    }
    const schedMs = parseScheduledTimeMs(vid.scheduled_at);
    if (schedMs !== null && schedMs >= dayStartMs && schedMs < dayEndMs) {
      todayScheduledTimes.push(schedMs);
      if (pid !== null) {
        productHasActiveToday.add(pid);
      }
    }
  }
  for (const [pid, count] of failedCountTodayByProduct.entries()) {
    if (count >= maxDailyFailures) {
      productHasActiveToday.add(pid);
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
