import { jsonError, jsonOk } from "../lib/response.js";

async function createVideoImagesTable(env) {
  await env.DB.prepare(
    `CREATE TABLE IF NOT EXISTS video_images (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      video_id INTEGER NOT NULL,
      image_url TEXT NOT NULL,
      scene_label TEXT,
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (video_id) REFERENCES videos(id) ON DELETE CASCADE
    )`
  ).run();
  await env.DB.prepare(
    `CREATE INDEX IF NOT EXISTS idx_video_images_video
      ON video_images(video_id, sort_order ASC, id ASC)`
  ).run();
}

function isMissingVideoImagesError(err) {
  const msg = String(err?.message || err || "").toLowerCase();
  return msg.includes("no such table") && msg.includes("video_images");
}

/**
 * Lấy danh sách ảnh cảnh quay (storyboard) của một kịch bản/video
 */
export async function handleGetVideoImages(env, videoId) {
  const vid = Number(videoId);
  const runQuery = () =>
    env.DB.prepare(
      `SELECT * FROM video_images
       WHERE video_id = ?
       ORDER BY sort_order ASC, id ASC`
    )
      .bind(vid)
      .all();

  try {
    const { results } = await runQuery();
    return jsonOk(results || []);
  } catch (err) {
    if (isMissingVideoImagesError(err)) {
      await createVideoImagesTable(env);
      const { results } = await runQuery();
      return jsonOk(results || []);
    }
    throw err;
  }
}

/**
 * Thay thế toàn bộ danh sách ảnh cảnh quay của một video và đồng bộ ảnh bìa (thumbnail_url = ảnh đầu tiên)
 * Body: { images: ["https://...", { image_url: "https://...", scene_label: "Cảnh 1" }] }
 */
export async function handleSyncVideoImages(env, videoId, body) {
  const vid = Number(videoId);
  const video = await env.DB.prepare("SELECT id FROM videos WHERE id = ?").bind(vid).first();
  if (!video) return jsonError(`Không tìm thấy video #${vid}`, 404);

  const rawList = Array.isArray(body?.images) ? body.images : [];
  const seen = new Set();
  const normalized = [];

  for (const item of rawList) {
    const url = String(typeof item === "string" ? item : item?.image_url || "").trim();
    if (!url || seen.has(url)) continue;
    seen.add(url);
    const label =
      typeof item === "object" && item?.scene_label
        ? String(item.scene_label).trim()
        : `Cảnh ${normalized.length + 1}`;
    normalized.push({ image_url: url, scene_label: label || `Cảnh ${normalized.length + 1}` });
  }

  const coverUrl = normalized.length > 0 ? normalized[0].image_url : null;

  const runSync = async () => {
    const statements = [
      env.DB.prepare("DELETE FROM video_images WHERE video_id = ?").bind(vid),
      ...normalized.map((it, idx) =>
        env.DB.prepare(
          "INSERT INTO video_images (video_id, image_url, scene_label, sort_order) VALUES (?, ?, ?, ?)"
        ).bind(vid, it.image_url, it.scene_label, idx)
      ),
      env.DB.prepare(
        "UPDATE videos SET thumbnail_url = ?, updated_at = datetime('now') WHERE id = ?"
      ).bind(coverUrl, vid),
    ];
    await env.DB.batch(statements);
  };

  try {
    await runSync();
  } catch (err) {
    if (isMissingVideoImagesError(err)) {
      await createVideoImagesTable(env);
      await runSync();
    } else {
      throw err;
    }
  }

  return handleGetVideoImages(env, vid);
}
