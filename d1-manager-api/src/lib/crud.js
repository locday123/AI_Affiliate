import { jsonError, jsonOk } from "./response.js";

/**
 * Cấu hình whitelist bảng và cột được phép thao tác trong D1
 */
export const TABLE_SCHEMAS = {
  products: {
    columns: [
      "source",
      "external_id",
      "shop_id",
      "shop_name",
      "shop_is_mall",
      "title",
      "category",
      "source_url",
      "thumbnail_url",
      "price",
      "original_price",
      "stock",
      "commission_rate",
      "has_free_sample",
      "sales_count",
      "sales_7d",
      "sales_30d",
      "rating",
      "review_count",
      "creator_video_count",
      "hot_score",
      "ai_enabled",
      "locked_by_user",
      "description",
      "status",
      "last_crawled_at",
    ],
    required: ["title"],
    orderBy: "hot_score DESC, id DESC",
    hasUpdatedAt: true,
  },
  product_snapshots: {
    columns: [
      "product_id",
      "price",
      "stock",
      "commission_rate",
      "sales_count",
      "review_count",
      "crawled_at",
    ],
    required: ["product_id"],
    orderBy: "crawled_at DESC, id DESC",
    hasUpdatedAt: false,
  },
  hashtags: {
    columns: ["tag", "category", "niche", "growth_score", "is_active"],
    required: ["tag"],
    orderBy: "growth_score DESC, id DESC",
    hasUpdatedAt: false,
  },
  prompts: {
    columns: [
      "prompt_key",
      "name",
      "model_name",
      "version",
      "system_prompt",
      "user_template",
      "is_active",
    ],
    required: ["prompt_key", "name", "system_prompt", "user_template"],
    orderBy: "is_active DESC, id DESC",
    hasUpdatedAt: true,
  },
  videos: {
    columns: [
      "product_id",
      "prompt_id",
      "title_caption",
      "hook_text",
      "script_body",
      "script_notes",
      "cta_text",
      "hashtags_used",
      "video_url",
      "audio_url",
      "audio_public_id",
      "thumbnail_url",
      "affiliate_link",
      "scheduled_at",
      "status",
      "manual_override",
      "lock_owner",
      "locked_at",
      "attempt_count",
      "last_error",
      "qa_score",
      "qa_notes",
      "script_status",
      "image_status",
      "audio_status",
    ],
    required: ["product_id"],
    orderBy: "id DESC",
    hasUpdatedAt: true,
  },
  ai_schedules: {
    columns: [
      "name",
      "prompt_key",
      "cron_expr",
      "min_hot_score",
      "batch_size",
      "target_status",
      "is_active",
      "last_run_at",
      "last_run_status",
      "last_run_summary",
    ],
    required: ["name", "prompt_key"],
    orderBy: "is_active DESC, id DESC",
    hasUpdatedAt: true,
  },
  ai_few_shot_examples: {
    columns: [
      "category",
      "title",
      "hook_text",
      "script_body",
      "cta_text",
      "performance_note",
      "rating",
      "is_active",
    ],
    required: ["title", "hook_text", "script_body"],
    orderBy: "rating DESC, id DESC",
    hasUpdatedAt: true,
  },
  publish_logs: {
    columns: [
      "video_id",
      "target_platform",
      "platform_post_id",
      "attempt_no",
      "status",
      "error_detail",
    ],
    required: ["video_id"],
    orderBy: "id DESC",
    hasUpdatedAt: false,
  },
};

/**
 * Tự động tính điểm độ hot (0 - 100) từ các chỉ số sàn crawl được
 */
export function computeHotScore(item) {
  const sales7d = Number(item.sales_7d || 0);
  const sales30d = Number(item.sales_30d || 0);
  const commission = Number(item.commission_rate || 0);
  const rating = Number(item.rating || 0);
  const reviews = Number(item.review_count || 0);
  const creatorVideos = Number(item.creator_video_count || 0);
  const stock = Number(item.stock ?? 100);

  if (stock <= 0) return 0;

  // 1. Tốc độ bán 7d / 30d (tối đa 40 điểm)
  const velocityBase = sales7d > 0 ? sales7d * 4 : sales30d;
  const salesScore = Math.min(40, Math.round((Math.log10(velocityBase + 1) / 4) * 40 * 10) / 10);

  // 2. Hoa hồng Affiliate (tối đa 25 điểm)
  const commissionScore = Math.min(25, Math.round((commission / 20) * 25 * 10) / 10);

  // 3. Độ tin cậy sao & review (tối đa 20 điểm)
  const ratingPart = rating >= 4.5 ? ((rating - 4.0) / 1.0) * 12 : (rating / 5.0) * 8;
  const reviewPart = Math.min(8, (Math.log10(reviews + 1) / 3.5) * 8);
  const trustScore = Math.min(20, Math.round((ratingPart + reviewPart) * 10) / 10);

  // 4. Độ sôi động KOC / Creator (tối đa 15 điểm)
  const creatorScore = Math.min(15, Math.round((Math.log10(creatorVideos + 1) / 2.5) * 15 * 10) / 10);

  return Math.min(100, Math.round((salesScore + commissionScore + trustScore + creatorScore) * 10) / 10);
}

export async function handleCrudList(env, table, url) {
  const cfg = TABLE_SCHEMAS[table];
  if (!cfg) return jsonError(`Bảng không hợp lệ: ${table}`, 404);

  const limit = Math.min(500, Math.max(1, Number(url.searchParams.get("limit") || 100)));
  const productId = url.searchParams.get("product_id");

  if (productId && cfg.columns.includes("product_id")) {
    const stmt = env.DB.prepare(
      `SELECT * FROM ${table} WHERE product_id = ? ORDER BY ${cfg.orderBy} LIMIT ?`
    ).bind(Number(productId), limit);
    const { results } = await stmt.all();
    return jsonOk(results || []);
  }

  const { results } = await env.DB.prepare(
    `SELECT * FROM ${table} ORDER BY ${cfg.orderBy} LIMIT ?`
  )
    .bind(limit)
    .all();

  return jsonOk(results || []);
}

export async function handleCrudGetById(env, table, id) {
  const cfg = TABLE_SCHEMAS[table];
  if (!cfg) return jsonError(`Bảng không hợp lệ: ${table}`, 404);

  const row = await env.DB.prepare(`SELECT * FROM ${table} WHERE id = ?`)
    .bind(Number(id))
    .first();

  if (!row) return jsonError(`Không tìm thấy bản ghi #${id} trong ${table}`, 404);
  return jsonOk(row);
}

export async function handleCrudCreate(env, table, body) {
  const cfg = TABLE_SCHEMAS[table];
  if (!cfg) return jsonError(`Bảng không hợp lệ: ${table}`, 404);

  for (const reqField of cfg.required) {
    if (body[reqField] === undefined || body[reqField] === null || body[reqField] === "") {
      return jsonError(`Thiếu trường bắt buộc: ${reqField}`, 400);
    }
  }

  const payload = { ...body };
  if (table === "prompts") {
    if (!payload.prompt_key) payload.prompt_key = "script_hook_cta";
    if (!payload.model_name) payload.model_name = "google/gemini-4-hydrogen";
    if (payload.version === undefined || payload.version === null || payload.version === "") {
      payload.version = 1;
    } else {
      payload.version = Number(payload.version);
    }
    if (payload.is_active === undefined || payload.is_active === null) {
      payload.is_active = 1;
    } else {
      payload.is_active = payload.is_active ? 1 : 0;
    }
  }
  if (table === "products" && (payload.hot_score === undefined || payload.hot_score === null || Number(payload.hot_score) === 0)) {
    payload.hot_score = computeHotScore(payload);
  }

  const cols = cfg.columns.filter((c) => payload[c] !== undefined);
  if (cols.length === 0) return jsonError("Không có dữ liệu hợp lệ để tạo", 400);

  const placeholders = cols.map(() => "?").join(", ");
  const values = cols.map((c) => payload[c]);

  let result;
  try {
    result = await env.DB.prepare(
      `INSERT INTO ${table} (${cols.join(", ")}) VALUES (${placeholders})`
    )
      .bind(...values)
      .run();
  } catch (dbErr) {
    const errMsg = dbErr?.message || String(dbErr);
    if (
      table === "prompts" &&
      /UNIQUE constraint failed.*prompts\.(prompt_key,\s*version|version,\s*prompt_key)/i.test(errMsg)
    ) {
      try {
        const verRow = await env.DB.prepare(
          "SELECT COALESCE(MAX(version), 0) + 1 AS next_ver FROM prompts WHERE prompt_key = ?"
        )
          .bind(payload.prompt_key)
          .first();
        const nextVer = Number(verRow?.next_ver || 1);
        payload.version = nextVer;
        const retryCols = cfg.columns.filter((c) => payload[c] !== undefined);
        const retryPlaceholders = retryCols.map(() => "?").join(", ");
        const retryValues = retryCols.map((c) => payload[c]);
        result = await env.DB.prepare(
          `INSERT INTO ${table} (${retryCols.join(", ")}) VALUES (${retryPlaceholders})`
        )
          .bind(...retryValues)
          .run();
      } catch (retryErr) {
        return jsonError(
          `Lỗi ghi D1 (${table}): ${retryErr?.message || String(retryErr)}`,
          500
        );
      }
    } else {
      return jsonError(`Lỗi ghi D1 (${table}): ${errMsg}`, 500);
    }
  }

  const newId = result.meta?.last_row_id;
  const created = await env.DB.prepare(`SELECT * FROM ${table} WHERE id = ?`)
    .bind(newId)
    .first();

  return jsonOk(created, 201);
}

export async function handleCrudUpdate(env, table, id, body) {
  const cfg = TABLE_SCHEMAS[table];
  if (!cfg) return jsonError(`Bảng không hợp lệ: ${table}`, 404);

  const existing = await env.DB.prepare(`SELECT * FROM ${table} WHERE id = ?`)
    .bind(Number(id))
    .first();
  if (!existing) return jsonError(`Không tìm thấy bản ghi #${id}`, 404);

  const payload = { ...body };
  if (table === "products" && payload.hot_score === undefined) {
    payload.hot_score = computeHotScore({ ...existing, ...payload });
  }

  const cols = cfg.columns.filter((c) => payload[c] !== undefined);
  if (cols.length === 0) return jsonError("Không có trường nào cần cập nhật", 400);

  const sets = cols.map((c) => `${c} = ?`);
  if (cfg.hasUpdatedAt) {
    sets.push("updated_at = datetime('now')");
  }
  const values = [...cols.map((c) => payload[c]), Number(id)];

  await env.DB.prepare(`UPDATE ${table} SET ${sets.join(", ")} WHERE id = ?`)
    .bind(...values)
    .run();

  const updated = await env.DB.prepare(`SELECT * FROM ${table} WHERE id = ?`)
    .bind(Number(id))
    .first();

  return jsonOk(updated);
}

export async function handleCrudDelete(env, table, id) {
  const cfg = TABLE_SCHEMAS[table];
  if (!cfg) return jsonError(`Bảng không hợp lệ: ${table}`, 404);

  await env.DB.prepare(`DELETE FROM ${table} WHERE id = ?`)
    .bind(Number(id))
    .run();

  return jsonOk({ id: Number(id), deleted: true });
}
