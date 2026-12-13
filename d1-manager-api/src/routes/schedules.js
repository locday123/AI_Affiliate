import { ensureSchema } from "../lib/ensureSchema.js";
import { jsonError, jsonOk } from "../lib/response.js";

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

function buildDemoScriptAndVideo(videoRow, product, promptRow, prodTags) {
  const tagText =
    videoRow.hashtags_used ||
    (Array.isArray(prodTags) && prodTags.length > 0
      ? prodTags.map((h) => (h.tag.startsWith("#") ? h.tag : `#${h.tag}`)).join(" ")
      : "#xuhuong #demoaffiliate");

  const highlights =
    product?.description || "Bản demo kịch bản & video mẫu phục vụ luồng kiểm thử tự động.";
  const priceText = `${Number(product?.price || 0).toLocaleString("vi-VN")} VND`;
  const titleText =
    product?.title || videoRow.title_caption || `Sản phẩm #${videoRow.product_id}`;

  return {
    title_caption:
      videoRow.title_caption || `[DEMO] ${titleText} (${priceText}) — Kịch bản tự động`,
    hook_text:
      videoRow.hook_text || `[Hook 3s] Xem nhanh ${titleText} trước khi chốt đơn!`,
    script_body:
      videoRow.script_body ||
      `[Body] ${highlights} Giá tham khảo: ${priceText}.${
        promptRow?.name ? ` (Áp dụng mẫu: ${promptRow.name})` : ""
      }`,
    cta_text:
      videoRow.cta_text ||
      "[CTA] Bấm xem chi tiết sản phẩm và kiểm tra trạng thái duyệt.",
    hashtags_used: tagText,
    video_url:
      videoRow.video_url ||
      `demo-video://local/video-${videoRow.id}-product-${videoRow.product_id}.mp4`,
    thumbnail_url: videoRow.thumbnail_url || product?.thumbnail_url || null,
    affiliate_link: videoRow.affiliate_link || product?.source_url || null,
  };
}

export async function runScheduledAiScripts(env, options = {}) {
  await ensureSchema(env);
  const ignoreScheduleTime = Boolean(options?.ignoreScheduleTime);
  const targetStatus = options?.targetStatus || "pending_approval";
  const batchSize = Math.min(200, Math.max(1, Number(options?.batchSize || 100)));
  const nowMs = Date.now();

  const { results: candidates } = await env.DB.prepare(
    `SELECT v.*, p.title AS product_title, p.price, p.description, p.hot_score,
            p.thumbnail_url AS product_thumbnail_url, p.source_url AS product_source_url,
            p.source AS product_source, p.category AS product_category
     FROM videos v
     LEFT JOIN products p ON p.id = v.product_id
     WHERE v.status IN ('draft', 'generating', 'scheduled')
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

  let updatedCount = 0;
  const processedIds = [];

  for (const vid of dueVideos) {
    await env.DB.prepare(
      `UPDATE videos SET status = 'generating', updated_at = datetime('now') WHERE id = ?`
    )
      .bind(Number(vid.id))
      .run();

    const promptRow = vid?.prompt_id
      ? await env.DB.prepare("SELECT * FROM prompts WHERE id = ? LIMIT 1")
          .bind(Number(vid.prompt_id))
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

    const built = buildDemoScriptAndVideo(vid, productInfo, promptRow, prodTags || []);

    await env.DB.prepare(
      `UPDATE videos SET
        prompt_id = COALESCE(prompt_id, ?),
        title_caption = ?,
        hook_text = ?,
        script_body = ?,
        cta_text = ?,
        hashtags_used = ?,
        video_url = ?,
        thumbnail_url = ?,
        affiliate_link = ?,
        status = ?,
        updated_at = datetime('now')
       WHERE id = ?`
    )
      .bind(
        promptRow?.id ? Number(promptRow.id) : null,
        built.title_caption,
        built.hook_text,
        built.script_body,
        built.cta_text,
        built.hashtags_used,
        built.video_url,
        built.thumbnail_url,
        built.affiliate_link,
        targetStatus,
        Number(vid.id)
      )
      .run();

    updatedCount += 1;
    processedIds.push(Number(vid.id));
  }

  return {
    mode: "direct_video_schedule_no_ai_schedules",
    due_videos_found: dueVideos.length,
    total_videos_updated: updatedCount,
    updated_video_ids: processedIds,
    summary:
      updatedCount > 0
        ? `Đã tự động chạy ${updatedCount} kịch bản/video tới giờ -> '${targetStatus}'`
        : "Chưa có kịch bản/video nào tới ngày & giờ chạy",
  };
}

export async function handleRunSchedulesNow(env, body = {}) {
  const result = await runScheduledAiScripts(env, {
    ignoreScheduleTime: Boolean(body?.force),
    targetStatus: body?.target_status || "pending_approval",
    batchSize: body?.batch_size || 100,
  });
  return jsonOk(result);
}

export async function handleSchedulesList() {
  return jsonOk([]);
}

export async function handleCreateSchedule() {
  return jsonOk({ disabled: true, message: "Không cần bảng lịch riêng; dùng scheduled_at trực tiếp ở Kịch bản & Video." });
}

export async function handleUpdateSchedule() {
  return jsonOk({ disabled: true });
}

export async function handleDeleteSchedule() {
  return jsonOk({ deleted: true });
}
