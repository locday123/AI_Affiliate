import { ensureSchema } from "../lib/ensureSchema.js";
import { jsonError, jsonOk } from "../lib/response.js";

/**
 * Chuẩn hóa chuỗi thời gian scheduled_at (datetime-local 'YYYY-MM-DDTHH:mm', SQLite 'YYYY-MM-DD HH:mm:ss', hoặc ISO có timezone)
 * về timestamp ms để so sánh chính xác với thời điểm hiện tại.
 */
function parseScheduledTimeMs(raw) {
  if (!raw || typeof raw !== "string") return null;
  const s = raw.trim();
  if (!s) return null;

  // Nếu chuỗi có timezone (Z hoặc +HH:MM / -HH:MM) thì parse trực tiếp
  if (/[zZ]|[+-]\d{2}:?\d{2}$/.test(s)) {
    const ms = Date.parse(s);
    return Number.isNaN(ms) ? null : ms;
  }

  // Nếu là 'YYYY-MM-DDTHH:mm' hoặc 'YYYY-MM-DD HH:mm' (nhập từ form admin theo giờ VN +07:00)
  const normalized = s.replace(" ", "T");
  const withSeconds = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(normalized)
    ? `${normalized}:00`
    : normalized;
  const msVn = Date.parse(`${withSeconds}+07:00`);
  if (!Number.isNaN(msVn)) return msVn;

  const fallback = Date.parse(s);
  return Number.isNaN(fallback) ? null : fallback;
}

/**
 * Hoàn thiện nội dung kịch bản (caption, hook, body, cta, hashtags) cho một kịch bản đã tồn tại.
 */
async function generateScriptContent(env, videoRow, product, promptRow, prodTags) {
  const tagText =
    videoRow.hashtags_used ||
    (Array.isArray(prodTags) && prodTags.length > 0
      ? prodTags.map((h) => (h.tag.startsWith("#") ? h.tag : `#${h.tag}`)).join(" ")
      : "#xuhuong #tiktokmademebuyit");

  const highlights =
    product?.description || "Thiết kế gọn nhẹ, dễ dùng, giá tốt cho người mua mới.";
  const priceText = `${Number(product?.price || 0).toLocaleString("vi-VN")} VND`;
  const titleText = product?.title || videoRow.title_caption || `Sản phẩm #${videoRow.product_id}`;

  const renderedUserPrompt = (
    promptRow?.user_template ||
    "Sản phẩm: {{title}}\nGiá bán: {{price}}\nĐiểm nổi bật: {{highlights}}\nHashtags: {{hashtags}}"
  )
    .replaceAll("{{title}}", titleText)
    .replaceAll("{{price}}", priceText)
    .replaceAll("{{highlights}}", highlights)
    .replaceAll("{{hashtags}}", tagText);

  if (env.GEMINI_API_KEY) {
    try {
      const model = promptRow?.model_name || "gemini-2.5-flash";
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        model
      )}:generateContent?key=${encodeURIComponent(env.GEMINI_API_KEY)}`;

      const resp = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          systemInstruction: {
            parts: [
              {
                text:
                  (promptRow?.system_prompt ||
                    "Bạn là chuyên gia viết kịch bản video ngắn chuyển đổi cao.") +
                  " Trả về JSON thuần gồm 4 khóa: title_caption, hook_text, script_body, cta_text.",
              },
            ],
          },
          contents: [{ role: "user", parts: [{ text: renderedUserPrompt }] }],
          generationConfig: { responseMimeType: "application/json" },
        }),
      });

      if (resp.ok) {
        const json = await resp.json();
        const rawText = json?.candidates?.[0]?.content?.parts?.[0]?.text || "";
        const parsed = JSON.parse(rawText);
        return {
          title_caption:
            videoRow.title_caption ||
            parsed.title_caption ||
            `${titleText} — Đáng tiền thật sự!`,
          hook_text:
            videoRow.hook_text ||
            parsed.hook_text ||
            `Đừng lướt qua nếu đang tìm ${titleText}!`,
          script_body:
            videoRow.script_body ||
            parsed.script_body ||
            `Điểm đáng chú ý của ${titleText} (${priceText}): ${highlights}.`,
          cta_text:
            videoRow.cta_text ||
            parsed.cta_text ||
            "Bấm giỏ hàng góc trái để xem ưu đãi và chốt đơn ngay.",
          hashtags_used: tagText,
        };
      }
    } catch {
      // Fallback sang bản dựng từ template nếu gọi Gemini gặp lỗi
    }
  }

  return {
    title_caption:
      videoRow.title_caption || `${titleText} (${priceText}) — Review nhanh đáng mua`,
    hook_text:
      videoRow.hook_text || `Đang cần tìm ${titleText}? Xem ngay trước khi chốt!`,
    script_body:
      videoRow.script_body ||
      `${highlights} Giá tham khảo: ${priceText}. Phù hợp để làm video review ngắn gọn, tập trung vào lợi ích thực tế cho người xem.`,
    cta_text:
      videoRow.cta_text || "Nhấn vào giỏ hàng bên dưới để kiểm tra giá & khuyến mãi hiện tại.",
    hashtags_used: tagText,
  };
}

/**
 * Tự động nhận và thực thi các kịch bản theo thời gian thực thi (scheduled_at) đã nhập ở tab Kịch bản & Video.
 * - Khi chạy theo lịch / cron (ignoreScheduleTime = false): chỉ lấy các kịch bản có scheduled_at và đã tới giờ (scheduled_at <= now).
 * - Khi bấm nút "Chạy thử ngay" thủ công (ignoreScheduleTime = true): cho phép thực thi ngay các kịch bản đang chờ để kiểm thử.
 */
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
      const promptRow = await env.DB.prepare(
        `SELECT * FROM prompts
         WHERE prompt_key = ? AND is_active = 1
         ORDER BY version DESC, id DESC LIMIT 1`
      )
        .bind(sch.prompt_key || "script_hook_cta")
        .first();

      const { results: candidates } = await env.DB.prepare(
        `SELECT v.*, p.title AS product_title, p.price, p.description, p.hot_score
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
      for (const vid of dueVideos) {
        await env.DB.prepare(
          `UPDATE videos SET status = 'generating', updated_at = datetime('now') WHERE id = ?`
        )
          .bind(Number(vid.id))
          .run();

        try {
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
          };

          const built = await generateScriptContent(
            env,
            vid,
            productInfo,
            promptRow,
            prodTags || []
          );

          await env.DB.prepare(
            `UPDATE videos SET
              prompt_id = COALESCE(prompt_id, ?),
              title_caption = ?,
              hook_text = ?,
              script_body = ?,
              cta_text = ?,
              hashtags_used = ?,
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
              doneStatus,
              Number(vid.id)
            )
            .run();

          updatedCount += 1;
          totalUpdated += 1;
        } catch (itemErr) {
          await env.DB.prepare(
            `UPDATE videos SET status = 'failed', updated_at = datetime('now') WHERE id = ?`
          )
            .bind(Number(vid.id))
            .run();
          throw itemErr;
        }
      }

      const msg =
        updatedCount > 0
          ? `Đã thực thi ${updatedCount} kịch bản tới giờ -> '${doneStatus}'`
          : "Chưa có kịch bản nào tới thời gian thực thi";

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
      const errMsg = err?.message || "Lỗi thực thi lịch AI";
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
    ) VALUES (?, ?, ?, ?, ?, ?, ?, 'idle', 'Đang chờ tới giờ thực thi của kịch bản')`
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
