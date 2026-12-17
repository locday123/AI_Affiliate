import { jsonError, jsonOk } from "../lib/response.js";

const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB
const ALLOWED_MIME_TO_EXT = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
};

/**
 * Upload ảnh sản phẩm lên Cloudflare R2 bucket (binding: MEDIA_BUCKET)
 * POST /api/upload/product-image (multipart/form-data, field: file)
 */
export async function handleUploadProductImage(request, env) {
  if (!env?.MEDIA_BUCKET) {
    return jsonError(
      "Chưa cấu hình R2 bucket (MEDIA_BUCKET). Vui lòng tạo bucket R2 và bật binding trong wrangler.toml.",
      503
    );
  }

  let formData;
  try {
    formData = await request.formData();
  } catch {
    return jsonError("Dữ liệu upload phải ở định dạng multipart/form-data.", 400);
  }

  const file = formData.get("file");
  if (!file || typeof file === "string") {
    return jsonError("Thiếu file ảnh (field 'file').", 400);
  }

  const mimeType = String(file.type || "").toLowerCase();
  const ext = ALLOWED_MIME_TO_EXT[mimeType];
  if (!ext) {
    return jsonError(
      "Định dạng ảnh không được hỗ trợ. Chỉ chấp nhận JPG, PNG, WebP hoặc GIF.",
      400
    );
  }

  if (file.size > MAX_FILE_SIZE_BYTES) {
    return jsonError("Kích thước ảnh vượt quá giới hạn 5 MB.", 400);
  }

  const key = `products/${Date.now()}-${crypto.randomUUID()}.${ext}`;
  await env.MEDIA_BUCKET.put(key, file.stream(), {
    httpMetadata: {
      contentType: mimeType,
      cacheControl: "public, max-age=31536000, immutable",
    },
  });

  const publicBase = String(env?.MEDIA_PUBLIC_URL || "").trim().replace(/\/+$/, "");
  const origin = new URL(request.url).origin;
  const url = publicBase ? `${publicBase}/${key}` : `${origin}/api/media/${key}`;

  return jsonOk({ key, url, content_type: mimeType, size: file.size }, 201);
}

/**
 * Phục vụ ảnh từ Cloudflare R2 qua Worker (dùng khi chưa bật R2 Public URL)
 * GET /api/media/:key
 */
export async function handleServeMedia(env, rawKey) {
  if (!env?.MEDIA_BUCKET) {
    return jsonError("Chưa cấu hình R2 bucket (MEDIA_BUCKET).", 503);
  }

  const key = decodeURIComponent(String(rawKey || "")).replace(/^\/+/, "");
  if (!key || key.includes("..")) {
    return jsonError("Đường dẫn file không hợp lệ.", 400);
  }

  const obj = await env.MEDIA_BUCKET.get(key);
  if (!obj) {
    return jsonError("Không tìm thấy file ảnh.", 404);
  }

  const headers = new Headers();
  obj.writeHttpMetadata(headers);
  headers.set("Access-Control-Allow-Origin", "*");
  headers.set("Cache-Control", headers.get("Cache-Control") || "public, max-age=31536000, immutable");
  headers.set("ETag", obj.httpEtag);

  return new Response(obj.body, { status: 200, headers });
}
