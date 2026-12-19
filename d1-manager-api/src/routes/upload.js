import { jsonError, jsonOk } from "../lib/response.js";

const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB (giới hạn Cloudinary Free)
const ALLOWED_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
]);

async function sha1Hex(input) {
  const bytes = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest("SHA-1", bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

/**
 * Upload ảnh sản phẩm lên Cloudinary
 * POST /api/upload/product-image (multipart/form-data, field: file)
 *
 * Cấu hình hỗ trợ (chọn 1 trong 2):
 * 1) Signed upload (khuyên dùng): CLOUDINARY_CLOUD_NAME + CLOUDINARY_API_KEY + CLOUDINARY_API_SECRET
 * 2) Unsigned preset (nhanh hơn): CLOUDINARY_CLOUD_NAME + CLOUDINARY_UPLOAD_PRESET
 * Tùy chọn: CLOUDINARY_FOLDER (mặc định: "ai-affiliate/products")
 */
export async function handleUploadProductImage(request, env) {
  const cloudName = String(env?.CLOUDINARY_CLOUD_NAME || "").trim();
  const apiKey = String(env?.CLOUDINARY_API_KEY || "").trim();
  const apiSecret = String(env?.CLOUDINARY_API_SECRET || "").trim();
  const uploadPreset = String(env?.CLOUDINARY_UPLOAD_PRESET || "").trim();
  const folder = String(env?.CLOUDINARY_FOLDER || "ai-affiliate/products").trim();

  const hasSignedConfig = Boolean(cloudName && apiKey && apiSecret);
  const hasUnsignedConfig = Boolean(cloudName && uploadPreset);

  if (!hasSignedConfig && !hasUnsignedConfig) {
    return jsonError(
      "Chưa cấu hình Cloudinary. Hãy đặt CLOUDINARY_CLOUD_NAME cùng bộ (CLOUDINARY_API_KEY + CLOUDINARY_API_SECRET) hoặc CLOUDINARY_UPLOAD_PRESET.",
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
  if (!ALLOWED_MIME_TYPES.has(mimeType)) {
    return jsonError(
      "Định dạng ảnh không được hỗ trợ. Chỉ chấp nhận JPG, PNG, WebP hoặc GIF.",
      400
    );
  }

  if (file.size > MAX_FILE_SIZE_BYTES) {
    return jsonError("Kích thước ảnh vượt quá giới hạn 10 MB của gói Cloudinary Free.", 400);
  }

  const outForm = new FormData();
  outForm.append("file", file, file.name || "product-image");

  if (hasSignedConfig) {
    const timestamp = Math.floor(Date.now() / 1000);
    const paramsToSign = `folder=${folder}&timestamp=${timestamp}${apiSecret}`;
    const signature = await sha1Hex(paramsToSign);
    outForm.append("api_key", apiKey);
    outForm.append("timestamp", String(timestamp));
    outForm.append("folder", folder);
    outForm.append("signature", signature);
  } else {
    outForm.append("upload_preset", uploadPreset);
    if (folder) outForm.append("folder", folder);
  }

  const uploadUrl = `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/image/upload`;
  const res = await fetch(uploadUrl, {
    method: "POST",
    body: outForm,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.secure_url) {
    const errMsg = data?.error?.message || `Lỗi upload Cloudinary (HTTP ${res.status})`;
    return jsonError(errMsg, 502);
  }

  return jsonOk(
    {
      url: data.secure_url,
      public_id: data.public_id,
      format: data.format,
      width: data.width,
      height: data.height,
      bytes: data.bytes,
    },
    201
  );
}

/**
 * Lưu ảnh từ URL hoặc data:image/...;base64,... lên Cloudinary (dùng cho ảnh AI tạo)
 * POST /api/upload/image-from-url
 * Body: { source: "https://..." | "data:image/png;base64,...", folder?: "ai-affiliate/videos" }
 */
export async function handleUploadImageFromUrl(request, env) {
  const cloudName = String(env?.CLOUDINARY_CLOUD_NAME || "").trim();
  const apiKey = String(env?.CLOUDINARY_API_KEY || "").trim();
  const apiSecret = String(env?.CLOUDINARY_API_SECRET || "").trim();
  const uploadPreset = String(env?.CLOUDINARY_UPLOAD_PRESET || "").trim();

  const hasSignedConfig = Boolean(cloudName && apiKey && apiSecret);
  const hasUnsignedConfig = Boolean(cloudName && uploadPreset);
  if (!hasSignedConfig && !hasUnsignedConfig) {
    return jsonError(
      "Chưa cấu hình Cloudinary trên Worker (thiếu CLOUDINARY_CLOUD_NAME / API_KEY / API_SECRET).",
      503
    );
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return jsonError("Body phải là JSON hợp lệ.", 400);
  }

  const source = String(body?.source || body?.url || "").trim();
  if (!source) {
    return jsonError("Thiếu trường 'source' (URL ảnh hoặc base64 data URL).", 400);
  }
  const folder = String(body?.folder || "ai-affiliate/videos").trim();

  const outForm = new FormData();
  outForm.append("file", source);

  if (hasSignedConfig) {
    const timestamp = Math.floor(Date.now() / 1000);
    const paramsToSign = `folder=${folder}&timestamp=${timestamp}${apiSecret}`;
    const signature = await sha1Hex(paramsToSign);
    outForm.append("api_key", apiKey);
    outForm.append("timestamp", String(timestamp));
    outForm.append("folder", folder);
    outForm.append("signature", signature);
  } else {
    outForm.append("upload_preset", uploadPreset);
    if (folder) outForm.append("folder", folder);
  }

  const uploadUrl = `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/image/upload`;
  const res = await fetch(uploadUrl, {
    method: "POST",
    body: outForm,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.secure_url) {
    const errMsg = data?.error?.message || `Lỗi lưu ảnh lên Cloudinary (HTTP ${res.status})`;
    return jsonError(errMsg, 502);
  }

  return jsonOk(
    {
      url: data.secure_url,
      public_id: data.public_id,
      format: data.format,
      width: data.width,
      height: data.height,
      bytes: data.bytes,
    },
    201
  );
}


/**
 * Lưu file audio MP3 (data:audio/mpeg;base64,... hoặc URL) lên Cloudinary
 * POST /api/upload/audio-from-url
 * Body: { source: "data:audio/mpeg;base64,..." | "https://...", folder?: "ai-affiliate/audios" }
 * Lưu ý: Cloudinary lưu audio dưới resource_type "video".
 */
export async function handleUploadAudioFromUrl(request, env) {
  const cloudName = String(env?.CLOUDINARY_CLOUD_NAME || "").trim();
  const apiKey = String(env?.CLOUDINARY_API_KEY || "").trim();
  const apiSecret = String(env?.CLOUDINARY_API_SECRET || "").trim();
  const uploadPreset = String(env?.CLOUDINARY_UPLOAD_PRESET || "").trim();

  const hasSignedConfig = Boolean(cloudName && apiKey && apiSecret);
  const hasUnsignedConfig = Boolean(cloudName && uploadPreset);
  if (!hasSignedConfig && !hasUnsignedConfig) {
    return jsonError(
      "Chưa cấu hình Cloudinary trên Worker (thiếu CLOUDINARY_CLOUD_NAME / API_KEY / API_SECRET).",
      503
    );
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return jsonError("Body phải là JSON hợp lệ.", 400);
  }

  const source = String(body?.source || body?.url || "").trim();
  if (!source) {
    return jsonError("Thiếu trường 'source' (URL audio hoặc base64 data URL).", 400);
  }
  const folder = String(body?.folder || "ai-affiliate/audios").trim();

  const outForm = new FormData();
  outForm.append("file", source);

  if (hasSignedConfig) {
    const timestamp = Math.floor(Date.now() / 1000);
    const paramsToSign = `folder=${folder}&timestamp=${timestamp}${apiSecret}`;
    const signature = await sha1Hex(paramsToSign);
    outForm.append("api_key", apiKey);
    outForm.append("timestamp", String(timestamp));
    outForm.append("folder", folder);
    outForm.append("signature", signature);
  } else {
    outForm.append("upload_preset", uploadPreset);
    if (folder) outForm.append("folder", folder);
  }

  const uploadUrl = `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/video/upload`;
  const res = await fetch(uploadUrl, {
    method: "POST",
    body: outForm,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.secure_url) {
    const errMsg = data?.error?.message || `Lỗi lưu audio lên Cloudinary (HTTP ${res.status})`;
    return jsonError(errMsg, 502);
  }

  return jsonOk(
    {
      url: data.secure_url,
      public_id: data.public_id,
      format: data.format,
      duration: data.duration,
      bytes: data.bytes,
    },
    201
  );
}
