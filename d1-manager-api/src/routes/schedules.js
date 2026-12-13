import { ensureSchema } from "../lib/ensureSchema.js";
import { jsonError, jsonOk } from "../lib/response.js";

/**
 * Tạo kịch bản nháp/chờ duyệt từ sản phẩm + prompt active + hashtag mặc định của sản phẩm.
 * Nếu có GEMINI_API_KEY trong env sẽ gọi Gemini API; nếu chưa cấu hình API key sẽ dựng kịch bản mẫu từ template & dữ liệu sản phẩm.
 */
async function buildScriptForProduct(env, product, promptRow, hashtagsList) {
  const tagText =
    Array.isArray(hashtagsList) && hashtagsList.length > 0
      ? hashtagsList.map((h) => (h.tag.startsWith("#") ? h.tag : `#${h.tag}`)).join(" ")
      : "#xuhuong #tiktokmademebuyit";

  const highlights = product.description || "Thiết kế gọn nhẹ, dễ dùng, giá tốt cho người mua mới.";
  const priceText = `${Number(product.price || 0).toLocaleString("vi-VN")} VND`;

  const renderedUserPrompt = (
    promptRow?.user_template ||
    "Sản phẩm: {{title}}\nGiá bán: {{price}}\nĐiểm nổi bật: {{highlights}}\nHashtags: {{hashtags}}"
  )
    .replaceAll("{{title}}", product.title || "")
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
          title_caption: parsed.title_caption || `${product.title} — Đáng tiền thật sự!`,
          hook_text: parsed.hook_text || `Đừng lướt qua nếu đang tìm ${product.title}!`,
          script_body:
            parsed.script_body ||
            `Điểm đáng chú ý của ${product.title} (${priceText}): ${highlights}.`,
          cta_text: parsed.cta_text || "Bấm giỏ hàng góc trái để xem ưu đãi và chốt đơn ngay.",
          hashtags_used: tagText,
          generated_mode: "gemini",
        };
      }
    } catch {
      // Fallback sang bản dựng từ template nếu gọi Gemini gặp lỗi mạng/JSON
    }
  }

  return {
    title_caption: `${product.title} (${priceText}) — Review nhanh đáng mua`,
    hook_text: `Đang cần tìm ${product.title}? Xem ngay trước khi chốt!`,
    script_body: `${highlights} Giá tham khảo: ${priceText}. Phù hợp để làm video review ngắn gọn, tập trung vào lợi ích thực tế cho người xem.`,
    cta_text: "Nhấn vào giỏ hàng bên dưới để kiểm tra giá & khuyến mãi hiện tại.",
    hashtags_used: tagText,
    generated_mode: "template_auto",
  };
}

/**
 * Chạy 1 lượt quét các lịch đang bật (is_active = 1) và tự sinh kịch bản vào bảng videos.
 * Trạng thái:
 * - Đang chạy / chưa xong: 'draft' hoặc 'generating'
 * - Đã tạo xong: target_status (mặc định 'pending_approval')
 * - Lỗi: 'failed'
 */
export async function runScheduledAiScripts(env, options = {}) {
  await ensureSchema(env);
  const scheduleId = options?.scheduleId ? Number(options.scheduleId) : null;

  const { results: schedules } = scheduleId
    ? await env.DB.prepare("SELECT * FROM ai_schedules WHERE id = ?").bind(scheduleId).all()
    : await env.DB.prepare("SELECT * FROM ai_schedules WHERE is_active = 1 ORDER BY id ASC").all();

  const activeSchedules = schedules || [];
  const summaryList = [];
  let totalCreated = 0;

  for (const sch of activeSchedules) {
    const batchSize = Math.min(100, Math.max(1, Number(sch.batch_size || 50)));
    const minHot = Number(sch.min_hot_score || 0);
    const doneStatus = sch.target_status || "pending_approval";

    try {
      const promptRow = await env.DB.prepare(
        `SELECT * FROM prompts
         WHERE prompt_key = ? AND is_active = 1
         ORDER BY version DESC, id DESC LIMIT 1`
      )
        .bind(sch.prompt_key || "script_hook_cta")
        .first();

      // Chỉ chạy các sản phẩm ĐƯỢC BẬT AI (ai_enabled = 1), đạt ngưỡng hot_score và chưa có kịch bản nào
      const { results: candidates } = await env.DB.prepare(
        `SELECT p.* FROM products p
         WHERE COALESCE(p.ai_enabled, 0) = 1
           AND COALESCE(p.hot_score, 0) >= ?
           AND NOT EXISTS (SELECT 1 FROM videos v WHERE v.product_id = p.id)
         ORDER BY COALESCE(p.hot_score, 0) DESC, p.id DESC
         LIMIT ?`
      )
        .bind(minHot, batchSize)
        .all();

      let createdCount = 0;
      for (const product of candidates || []) {
        const { results: prodTags } = await env.DB.prepare(
          `SELECT h.tag FROM product_hashtags ph
           INNER JOIN hashtags h ON h.id = ph.hashtag_id
           WHERE ph.product_id = ?
           ORDER BY ph.is_default DESC, h.id DESC`
        )
          .bind(Number(product.id))
          .all();

        const draftIns = await env.DB.prepare(
          `INSERT INTO videos (product_id, prompt_id, status)
           VALUES (?, ?, 'generating')`
        )
          .bind(Number(product.id), promptRow?.id ? Number(promptRow.id) : null)
          .run();

        const videoId = draftIns.meta?.last_row_id;

        try {
          const built = await buildScriptForProduct(env, product, promptRow, prodTags || []);
          await env.DB.prepare(
            `UPDATE videos SET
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
              built.title_caption,
              built.hook_text,
              built.script_body,
              built.cta_text,
              built.hashtags_used,
              doneStatus,
              Number(videoId)
            )
            .run();

          createdCount += 1;
          totalCreated += 1;
        } catch (itemErr) {
          if (videoId) {
            await env.DB.prepare(
              `UPDATE videos SET status = 'failed', updated_at = datetime('now') WHERE id = ?`
            )
              .bind(Number(videoId))
              .run();
          }
          throw itemErr;
        }
      }

      const msg =
        createdCount > 0
          ? `Đã tự tạo ${createdCount} kịch bản -> trạng thái '${doneStatus}'`
          : "Không có sản phẩm nào đang BẬT AI thỏa điều kiện chưa có kịch bản";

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
        created: createdCount,
        status: "success",
        summary: msg,
      });
    } catch (err) {
      const errMsg = err?.message || "Lỗi chạy lịch tự động";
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
        created: 0,
        status: "failed",
        summary: errMsg,
      });
    }
  }

  return {
    schedules_processed: activeSchedules.length,
    total_videos_created: totalCreated,
    details: summaryList,
  };
}

export async function handleRunSchedulesNow(env, body = {}) {
  const result = await runScheduledAiScripts(env, {
    scheduleId: body?.schedule_id || null,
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
    ) VALUES (?, ?, ?, ?, ?, ?, ?, 'idle', 'Đã tạo lịch mới')`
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
