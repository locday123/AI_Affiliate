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
    product?.description || "Bản demo kịch bản & video mẫu phục vụ luồng kiểm thử.";
  const priceText = `${Number(product?.price || 0).toLocaleString("vi-VN")} VND`;
  const titleText =
    product?.title || videoRow.title_caption || `Sản phẩm #${videoRow.product_id}`;

  return {
    title_caption:
      videoRow.title_caption || `[DEMO] ${titleText} (${priceText}) — Kịch bản mẫu`,
    hook_text:
      videoRow.hook_text || `[Hook Demo 3s] Xem nhanh ${titleText} trước khi chốt đơn!`,
    script_body:
      videoRow.script_body ||
      `[Demo Body] ${highlights} Giá tham khảo: ${priceText}.${
        promptRow?.name ? ` (Áp dụng mẫu prompt: ${promptRow.name})` : ""
      }`,
    cta_text:
      videoRow.cta_text ||
      "[CTA Demo] Bấm xem chi tiết sản phẩm và kiểm tra trạng thái duyệt.",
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
  const scheduleId = options?.scheduleId ? Number(options.scheduleId) : null;
  const ignoreScheduleTime = Boolean(options?.ignoreScheduleTime);
  const nowMs = Date.now();

  const { results: schedules } = scheduleId
    ? await env.DB.prepare("SELECT * FROM ai_schedules WHERE id = ?").bind(scheduleId).all()
    : await env.DB.prepare("SELECT * FROM ai_schedules WHERE is_active = 1 ORDER BY id ASC").all();

  const activeSchedules = schedules || [];
  const summaryList = [];
  let totalUpdated = 0;

  for (const sch of activeSchedules) {
    const batchSize = Math.min(100, Math.max(1, Number(sch.batch_size || 50)));
    const doneStatus = sch.target_status || "pending_approval";

    try {
      const { results: candidates } = await env.DB.prepare(
        `SELECT v.*, p.title AS product_title, p.price, p.description, p.hot_score,
                p.thumbnail_url AS product_thumbnail_url, p.source_url AS product_source_url,
                p.source AS product_source, p.category AS product_category
         FROM videos v
         LEFT JOIN products p ON p.id = v.product_id
         WHERE v.status IN ('draft', 'generating', 'scheduled')
           AND COALESCE(p.hot_score, 0) >= ?
         ORDER BY
           CASE WHEN v.scheduled_at IS NOT NULL AND v.scheduled_at != '' THEN 0 ELSE 1 END,
           v.scheduled_at ASC,
           v.id ASC`
      )
        .bind(Number(sch.min_hot_score || 0))
        .all();

      const dueVideos = (candidates || [])
        .filter((vid) => {
          if (ignoreScheduleTime) return true;
          const schedMs = parseScheduledTimeMs(vid.scheduled_at);
          return schedMs !== null && schedMs <= nowMs;
        })
        .slice(0, batchSize);

      let updatedCount = 0;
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
               WHERE prompt_key = ? AND is_active = 1
               ORDER BY version DESC, id DESC LIMIT 1`
            )
              .bind(sch?.prompt_key || "script_hook_cta")
              .first();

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
            doneStatus,
            Number(vid.id)
          )
          .run();

        updatedCount += 1;
        totalUpdated += 1;
      }

      const msg =
        updatedCount > 0
          ? `[Demo] Đã xử lý ${updatedCount} mục tới lịch -> '${doneStatus}'`
          : "[Demo] Chưa có mục nào tới ngày & giờ thực thi";

      await env.DB.prepare(
        `UPDATE ai_schedules SET
          last_run_at = datetime('now'),
          last_run_status = 'success',
          last_run_summary = ?,
          updated_at = datetime('now')
         WHERE id = ?`
      )
        .bind(msg, Number(sch.id))
        .run();

      summaryList.push({
        schedule_id: sch.id,
        name: sch.name,
        updated: updatedCount,
        status: "success",
        summary: msg,
      });
    } catch (err) {
      const errMsg = err?.message || "Lỗi thực thi lịch demo";
      await env.DB.prepare(
        `UPDATE ai_schedules SET
          last_run_at = datetime('now'),
          last_run_status = 'failed',
          last_run_summary = ?,
          updated_at = datetime('now')
         WHERE id = ?`
      )
        .bind(errMsg, Number(sch.id))
        .run();

      summaryList.push({
        schedule_id: sch.id,
        name: sch.name,
        updated: 0,
        status: "failed",
        summary: errMsg,
      });
    }
  }

  return {
    mode: "demo_no_ai",
    schedules_processed: activeSchedules.length,
    total_videos_updated: totalUpdated,
    details: summaryList,
  };
}

export async function handleRunSchedulesNow(env, body = {}) {
  const result = await runScheduledAiScripts(env, {
    scheduleId: body?.schedule_id || null,
    ignoreScheduleTime: Boolean(body?.force),
  });
  return jsonOk(result);
}

export async function handleSchedulesList(env) {
  const { results } = await env.DB.prepare(
    "SELECT * FROM ai_schedules ORDER BY is_active DESC, id DESC"
  ).all();
  return jsonOk(results || []);
}

export async function handleCreateSchedule(env, body) {
  if (!body?.name || !body?.prompt_key) {
    return jsonError("Cần nhập tên lịch và prompt_key", 400);
  }
  const ins = await env.DB.prepare(
    `INSERT INTO ai_schedules (
      name, prompt_key, cron_expr, min_hot_score, batch_size, target_status, is_active, last_run_status, last_run_summary
    ) VALUES (?, ?, ?, ?, ?, ?, ?, 'idle', 'Đang chờ tới ngày & giờ thực thi')`
  )
    .bind(
      String(body.name).trim(),
      String(body.prompt_key).trim(),
      String(body.cron_expr || "0 */2 * * *").trim(),
      Number(body.min_hot_score || 0),
      Math.min(100, Math.max(1, Number(body.batch_size || 50))),
      String(body.target_status || "pending_approval"),
      Number(body.is_active ?? 1) === 1 ? 1 : 0
    )
    .run();

  const row = await env.DB.prepare("SELECT * FROM ai_schedules WHERE id = ?")
    .bind(ins.meta?.last_row_id)
    .first();
  return jsonOk(row, 201);
}

export async function handleUpdateSchedule(env, id, body) {
  const pid = Number(id);
  const existing = await env.DB.prepare("SELECT * FROM ai_schedules WHERE id = ?").bind(pid).first();
  if (!existing) return jsonError(`Không tìm thấy lịch #${pid}`, 404);

  const next = {
    name: body?.name !== undefined ? String(body.name).trim() : existing.name,
    prompt_key: body?.prompt_key !== undefined ? String(body.prompt_key).trim() : existing.prompt_key,
    cron_expr: body?.cron_expr !== undefined ? String(body.cron_expr).trim() : existing.cron_expr,
    min_hot_score: body?.min_hot_score !== undefined ? Number(body.min_hot_score) : existing.min_hot_score,
    batch_size:
      body?.batch_size !== undefined
        ? Math.min(100, Math.max(1, Number(body.batch_size)))
        : existing.batch_size,
    target_status:
      body?.target_status !== undefined ? String(body.target_status) : existing.target_status,
    is_active:
      body?.is_active !== undefined ? (Number(body.is_active) === 1 ? 1 : 0) : existing.is_active,
  };

  await env.DB.prepare(
    `UPDATE ai_schedules SET
      name = ?, prompt_key = ?, cron_expr = ?, min_hot_score = ?,
      batch_size = ?, target_status = ?, is_active = ?, updated_at = datetime('now')
     WHERE id = ?`
  )
    .bind(
      next.name,
      next.prompt_key,
      next.cron_expr,
      next.min_hot_score,
      next.batch_size,
      next.target_status,
      next.is_active,
      pid
    )
    .run();

  const updated = await env.DB.prepare("SELECT * FROM ai_schedules WHERE id = ?").bind(pid).first();
  return jsonOk(updated);
}

export async function handleDeleteSchedule(env, id) {
  const pid = Number(id);
  await env.DB.prepare("DELETE FROM ai_schedules WHERE id = ?").bind(pid).run();
  return jsonOk({ id: pid, deleted: true });
}
