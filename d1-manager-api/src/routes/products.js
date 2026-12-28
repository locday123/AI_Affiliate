import { computeHotScore } from "../lib/crud.js";
import { jsonError, jsonOk } from "../lib/response.js";

/**
 * Lấy danh sách hashtag đang gắn với một sản phẩm (JOIN product_hashtags + hashtags)
 */
export async function handleGetProductHashtags(env, productId) {
  const { results } = await env.DB.prepare(
    `SELECT h.*, ph.is_default
     FROM product_hashtags ph
     INNER JOIN hashtags h ON h.id = ph.hashtag_id
     WHERE ph.product_id = ?
     ORDER BY ph.is_default DESC, h.growth_score DESC, h.id DESC`
  )
    .bind(Number(productId))
    .all();

  return jsonOk(results || []);
}

/**
 * Thay thế toàn bộ danh sách hashtag gắn với một sản phẩm
 * Body: { hashtag_ids: [1, 2, 3] }
 */
export async function handleSyncProductHashtags(env, productId, body) {
  const pid = Number(productId);
  const product = await env.DB.prepare("SELECT id FROM products WHERE id = ?").bind(pid).first();
  if (!product) return jsonError(`Không tìm thấy sản phẩm #${pid}`, 404);

  const ids = Array.isArray(body?.hashtag_ids)
    ? [...new Set(body.hashtag_ids.map((x) => Number(x)).filter((x) => Number.isInteger(x) && x > 0))]
    : [];

  const statements = [
    env.DB.prepare("DELETE FROM product_hashtags WHERE product_id = ?").bind(pid),
    ...ids.map((hid) =>
      env.DB.prepare(
        "INSERT OR IGNORE INTO product_hashtags (product_id, hashtag_id, is_default) VALUES (?, ?, 1)"
      ).bind(pid, hid)
    ),
  ];

  await env.DB.batch(statements);
  return handleGetProductHashtags(env, pid);
}

/**
 * Endpoint cho bot crawler đẩy dữ liệu sản phẩm Shopee/TikTok lên D1:
 * - Tự động UPSERT theo (source, external_id)
 * - Tự động ghi 1 bản ghi lịch sử vào product_snapshots
 * - Tự động tính sales_7d từ snapshot 7 ngày trước và chấm hot_score
 */
export async function handleCrawlerUpsertProduct(env, body) {
  if (!body?.title || !body?.source) {
    return jsonError("Crawler cần gửi tối thiểu source và title", 400);
  }

  const source = String(body.source).trim();
  const externalId = body.external_id ? String(body.external_id).trim() : null;

  let existing = null;
  if (externalId) {
    existing = await env.DB.prepare(
      "SELECT * FROM products WHERE source = ? AND external_id = ? LIMIT 1"
    )
      .bind(source, externalId)
      .first();
  }

  const price = Number(body.price ?? existing?.price ?? 0);
  const originalPrice = Number(body.original_price ?? existing?.original_price ?? price);
  const stock = Number(body.stock ?? existing?.stock ?? 0);
  const commissionRate = Number(body.commission_rate ?? existing?.commission_rate ?? 0);
  const salesCount = Number(body.sales_count ?? existing?.sales_count ?? 0);
  const sales30d = Number(body.sales_30d ?? existing?.sales_30d ?? 0);
  const rating = Number(body.rating ?? existing?.rating ?? 0);
  const reviewCount = Number(body.review_count ?? existing?.review_count ?? 0);
  const creatorVideoCount = Number(body.creator_video_count ?? existing?.creator_video_count ?? 0);

  let productId = existing?.id || null;
  let sales7d = Number(body.sales_7d ?? 0);

  if (productId) {
    // Tính sales_7d từ snapshot gần mốc 7 ngày trước nếu crawler không gửi sẵn
    if (!body.sales_7d) {
      const snap7d = await env.DB.prepare(
        `SELECT sales_count FROM product_snapshots
         WHERE product_id = ? AND crawled_at <= datetime('now', '-6 days')
         ORDER BY crawled_at DESC LIMIT 1`
      )
        .bind(productId)
        .first();

      if (snap7d && salesCount >= Number(snap7d.sales_count || 0)) {
        sales7d = salesCount - Number(snap7d.sales_count || 0);
      } else {
        sales7d = Number(existing.sales_7d || 0);
      }
    }

    const merged = {
      source,
      external_id: externalId,
      shop_id: body.shop_id ?? existing.shop_id,
      shop_name: body.shop_name ?? existing.shop_name,
      shop_is_mall: Number(body.shop_is_mall ?? existing.shop_is_mall ?? 0),
      title: body.title ?? existing.title,
      category: body.category ?? existing.category,
      source_url: body.source_url ?? existing.source_url,
      thumbnail_url: body.thumbnail_url ?? existing.thumbnail_url,
      price,
      original_price: originalPrice,
      stock,
      commission_rate: commissionRate,
      has_free_sample: Number(body.has_free_sample ?? existing.has_free_sample ?? 0),
      sales_count: salesCount,
      sales_7d: sales7d,
      sales_30d: sales30d,
      rating,
      review_count: reviewCount,
      creator_video_count: creatorVideoCount,
      description: body.description ?? existing.description,
      status: stock <= 0 ? "out_of_stock" : body.status ?? existing.status ?? "new",
    };
    const hotScore = body.hot_score !== undefined ? Number(body.hot_score) : computeHotScore(merged);

    await env.DB.prepare(
      `UPDATE products SET
        shop_id = ?, shop_name = ?, shop_is_mall = ?, title = ?, category = ?,
        source_url = ?, thumbnail_url = ?, price = ?, original_price = ?, stock = ?,
        commission_rate = ?, has_free_sample = ?, sales_count = ?, sales_7d = ?,
        sales_30d = ?, rating = ?, review_count = ?, creator_video_count = ?,
        hot_score = ?, description = ?, status = ?,
        last_crawled_at = datetime('now'), updated_at = datetime('now')
       WHERE id = ?`
    )
      .bind(
        merged.shop_id,
        merged.shop_name,
        merged.shop_is_mall,
        merged.title,
        merged.category,
        merged.source_url,
        merged.thumbnail_url,
        merged.price,
        merged.original_price,
        merged.stock,
        merged.commission_rate,
        merged.has_free_sample,
        merged.sales_count,
        merged.sales_7d,
        merged.sales_30d,
        merged.rating,
        merged.review_count,
        merged.creator_video_count,
        hotScore,
        merged.description,
        merged.status,
        productId
      )
      .run();
  } else {
    const newRecord = {
      source,
      external_id: externalId,
      shop_id: body.shop_id || null,
      shop_name: body.shop_name || null,
      shop_is_mall: Number(body.shop_is_mall || 0),
      title: body.title,
      category: body.category || null,
      source_url: body.source_url || null,
      thumbnail_url: body.thumbnail_url || null,
      price,
      original_price: originalPrice,
      stock,
      commission_rate: commissionRate,
      has_free_sample: Number(body.has_free_sample || 0),
      sales_count: salesCount,
      sales_7d: sales7d,
      sales_30d: sales30d,
      rating,
      review_count: reviewCount,
      creator_video_count: creatorVideoCount,
      description: body.description || null,
      status: stock <= 0 ? "out_of_stock" : body.status || "new",
    };
    const hotScore = body.hot_score !== undefined ? Number(body.hot_score) : computeHotScore(newRecord);

    const ins = await env.DB.prepare(
      `INSERT INTO products (
        source, external_id, shop_id, shop_name, shop_is_mall, title, category,
        source_url, thumbnail_url, price, original_price, stock, commission_rate,
        has_free_sample, sales_count, sales_7d, sales_30d, rating, review_count,
        creator_video_count, hot_score, description, status, last_crawled_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))`
    )
      .bind(
        newRecord.source,
        newRecord.external_id,
        newRecord.shop_id,
        newRecord.shop_name,
        newRecord.shop_is_mall,
        newRecord.title,
        newRecord.category,
        newRecord.source_url,
        newRecord.thumbnail_url,
        newRecord.price,
        newRecord.original_price,
        newRecord.stock,
        newRecord.commission_rate,
        newRecord.has_free_sample,
        newRecord.sales_count,
        newRecord.sales_7d,
        newRecord.sales_30d,
        newRecord.rating,
        newRecord.review_count,
        newRecord.creator_video_count,
        hotScore,
        newRecord.description,
        newRecord.status
      )
      .run();

    productId = ins.meta?.last_row_id;
  }

  // Ghi snapshot lịch sử mỗi lần crawl
  await env.DB.prepare(
    `INSERT INTO product_snapshots (product_id, price, stock, commission_rate, sales_count, review_count)
     VALUES (?, ?, ?, ?, ?, ?)`
  )
    .bind(productId, price, stock, commissionRate, salesCount, reviewCount)
    .run();

  const saved = await env.DB.prepare("SELECT * FROM products WHERE id = ?")
    .bind(productId)
    .first();

  return jsonOk(saved, existing ? 200 : 201);
}

async function createProductImagesTable(env) {
  await env.DB.prepare(
    `CREATE TABLE IF NOT EXISTS product_images (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      product_id INTEGER NOT NULL,
      image_url TEXT NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 0,
      source TEXT NOT NULL DEFAULT 'raw',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
    )`
  ).run();
  await env.DB.prepare(
    `CREATE INDEX IF NOT EXISTS idx_product_images_product
      ON product_images(product_id, sort_order ASC, id ASC)`
  ).run();
}

function isMissingTableError(err) {
  const msg = String(err?.message || err || "").toLowerCase();
  return msg.includes("no such table") && msg.includes("product_images");
}

/**
 * Lấy danh sách ảnh (gallery) của một sản phẩm
 */
export async function handleGetProductImages(env, productId) {
  const pid = Number(productId);
  const runQuery = () =>
    env.DB.prepare(
      `SELECT * FROM product_images
       WHERE product_id = ?
       ORDER BY sort_order ASC, id ASC`
    )
      .bind(pid)
      .all();

  try {
    const { results } = await runQuery();
    return jsonOk(results || []);
  } catch (err) {
    if (isMissingTableError(err)) {
      await createProductImagesTable(env);
      const { results } = await runQuery();
      return jsonOk(results || []);
    }
    throw err;
  }
}

/**
 * Thay thế toàn bộ danh sách ảnh của một sản phẩm và đồng bộ ảnh bìa (thumbnail_url)
 * Body: { images: ["https://...", "https://..."] }
 */
export async function handleSyncProductImages(env, productId, body) {
  const pid = Number(productId);
  const product = await env.DB.prepare("SELECT id FROM products WHERE id = ?").bind(pid).first();
  if (!product) return jsonError(`Không tìm thấy sản phẩm #${pid}`, 404);

  const rawList = Array.isArray(body?.images) ? body.images : [];
  const seen = new Set();
  const urls = [];
  for (const item of rawList) {
    const url = String(typeof item === "string" ? item : item?.image_url || "").trim();
    if (url && !seen.has(url)) {
      seen.add(url);
      urls.push(url);
    }
  }

  const coverUrl = urls.length > 0 ? urls[0] : null;
  const runSync = async () => {
    await ensureProductImagesSourceCol(env);
    const statements = [
      env.DB.prepare("DELETE FROM product_images WHERE product_id = ? AND COALESCE(source, 'raw') != 'ai'").bind(pid),
      ...urls.map((url, idx) =>
        env.DB.prepare(
          "INSERT INTO product_images (product_id, image_url, sort_order) VALUES (?, ?, ?)"
        ).bind(pid, url, idx)
      ),
      env.DB.prepare(
        "UPDATE products SET thumbnail_url = ?, updated_at = datetime('now') WHERE id = ?"
      ).bind(coverUrl, pid),
    ];
    await env.DB.batch(statements);
  };

  try {
    await runSync();
  } catch (err) {
    if (isMissingTableError(err)) {
      await createProductImagesTable(env);
      await runSync();
    } else {
      throw err;
    }
  }

  return handleGetProductImages(env, pid);
}

async function ensureProductImagesSourceCol(env) {
  try {
    const { results } = await env.DB.prepare("PRAGMA table_info(product_images)").all();
    const hasSource = (results || []).some((c) => c?.name === "source");
    if (!hasSource) {
      await env.DB.prepare("ALTER TABLE product_images ADD COLUMN source TEXT NOT NULL DEFAULT 'raw'").run();
    }
  } catch {}
}

/**
 * Thêm 1 ảnh mới vào gallery sản phẩm mà không xóa ảnh cũ.
 * Body: { image_url: "https://...", source: "ai" | "raw" }
 */
export async function handleAppendProductImage(env, productId, body = {}) {
  const pid = Number(productId || body?.product_id || 0);
  const imageUrl = String(body?.image_url || body?.url || "").trim();
  const source = String(body?.source || "ai").trim().toLowerCase() === "raw" ? "raw" : "ai";
  if (!pid) return jsonError("Thiếu product_id hợp lệ.", 400);
  if (!imageUrl) return jsonError("Thiếu image_url hợp lệ.", 400);

  const product = await env.DB.prepare("SELECT id FROM products WHERE id = ?").bind(pid).first();
  if (!product) return jsonError(`Không tìm thấy sản phẩm #${pid}`, 404);

  const runInsert = async () => {
    await ensureProductImagesSourceCol(env);
    const row = await env.DB.prepare(
      "SELECT COALESCE(MAX(sort_order), -1) + 1 AS next_order FROM product_images WHERE product_id = ?"
    ).bind(pid).first();
    const nextOrder = Number(row?.next_order || 0);
    const res = await env.DB.prepare(
      "INSERT INTO product_images (product_id, image_url, sort_order, source) VALUES (?, ?, ?, ?)"
    ).bind(pid, imageUrl, nextOrder, source).run();
    return jsonOk({
      id: res?.meta?.last_row_id || null,
      product_id: pid,
      image_url: imageUrl,
      sort_order: nextOrder,
      source,
    }, 201);
  };

  try {
    return await runInsert();
  } catch (err) {
    if (isMissingTableError(err)) {
      await createProductImagesTable(env);
      return await runInsert();
    }
    throw err;
  }
}
