import { jsonError, jsonOk } from "../lib/response.js";

const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB (giới hạn Cloudinary Free)
const ALLOWED_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
]);
const SAFE_FOLDER_RE = /^[a-zA-Z0-9_-]+(?:\/[a-zA-Z0-9_-]+)*$/;

async function sha1Hex(input) {
  const bytes = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest("SHA-1", bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export function sanitizeCloudinaryFolder(rawFolder, fallback = "ai-affiliate/products") {
  const candidate = String(rawFolder || fallback).trim().replace(/^\/+|\/+$/g, "");
  if (!candidate || candidate.includes("..") || !SAFE_FOLDER_RE.test(candidate)) {
    return fallback;
  }
  return candidate;
}

export function isAllowedMediaSource(source, kind = "image") {
  const clean = String(source || "").trim();
  if (!clean) return false;
  if (kind === "image" && /^data:image\/(jpeg|jpg|png|webp|gif);base64,/i.test(clean)) {
    return true;
  }
  if (kind === "audio" && /^data:audio\/(mpeg|mp3|wav|ogg|webm|mp4);base64,/i.test(clean)) {
    return true;
  }
  try {
    const parsed = new URL(clean);
    return parsed.protocol === "https:";
  } catch {
    return false;
  }
}

async function uploadToCloudinary(env, { fileOrSource, filename = null, folder, resourceType = "image" }) {
  const cloudName = String(env?.CLOUDINARY_CLOUD_NAME || "").trim();
  const apiKey = String(env?.CLOUDINARY_API_KEY || "").trim();
  const apiSecret = String(env?.CLOUDINARY_API_SECRET || "").trim();
  const uploadPreset = String(env?.CLOUDINARY_UPLOAD_PRESET || "").trim();

  const hasSignedConfig = Boolean(cloudName && apiKey && apiSecret);
  const hasUnsignedConfig = Boolean(cloudName && uploadPreset);

  if (!hasSignedConfig && !hasUnsignedConfig) {
    return {
      ok: false,
      status: 503,
      error:
        "Chưa cấu hình Cloudinary. Hãy đặt CLOUDINARY_CLOUD_NAME cùng bộ (CLOUDINARY_API_KEY + CLOUDINARY_API_SECRET) hoặc CLOUDINARY_UPLOAD_PRESET.",
    };
  }

  const safeFolder = sanitizeCloudinaryFolder(folder, "ai-affiliate/products");
  const outForm = new FormData();
  if (filename) {
    outForm.append("file", fileOrSource, filename);
  } else {
    outForm.append("file", fileOrSource);
  }

  if (hasSignedConfig) {
    const timestamp = Math.floor(Date.now() / 1000);
    const paramsToSign = `folder=${safeFolder}&timestamp=${timestamp}${apiSecret}`;
    const signature = await sha1Hex(paramsToSign);
    outForm.append("api_key", apiKey);
    outForm.append("timestamp", String(timestamp));
    outForm.append("folder", safeFolder);
    outForm.append("signature", signature);
  } else {
    outForm.append("upload_preset", uploadPreset);
    outForm.append("folder", safeFolder);
  }

  const uploadUrl = `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/${resourceType}/upload`;
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 30000);
  try {
    const res = await fetch(uploadUrl, {
      method: "POST",
      body: outForm,
      signal: controller.signal,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data?.secure_url) {
      return {
        ok: false,
        status: 502,
        error: data?.error?.message || `Lỗi upload Cloudinary (HTTP ${res.status})`,
      };
    }
    return { ok: true, data };
  } catch (err) {
    const isAbort = err?.name === "AbortError";
    return {
      ok: false,
      status: 504,
      error: isAbort ? "Upload Cloudinary timeout (30s)" : String(err?.message || err),
    };
  } finally {
    clearTimeout(timeoutId);
  }
}

/**
 * Upload ảnh sản phẩm lên Cloudinary
 * POST /api/upload/product-image (multipart/form-data, field: file)
 */
export async function handleUploadProductImage(request, env) {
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

  const folder = env?.CLOUDINARY_FOLDER || "ai-affiliate/products";
  const result = await uploadToCloudinary(env, {
    fileOrSource: file,
    filename: file.name || "product-image",
    folder,
    resourceType: "image",
  });
  if (!result.ok) return jsonError(result.error, result.status);

  const { data } = result;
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
 */
export async function handleUploadImageFromUrl(request, env) {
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
  if (!isAllowedMediaSource(source, "image")) {
    return jsonError("Nguồn ảnh không hợp lệ. Chỉ chấp nhận HTTPS URL hoặc data:image/...;base64,...", 400);
  }

  const folder = sanitizeCloudinaryFolder(body?.folder, "ai-affiliate/videos");
  const result = await uploadToCloudinary(env, {
    fileOrSource: source,
    folder,
    resourceType: "image",
  });
  if (!result.ok) return jsonError(result.error, result.status);

  const { data } = result;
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
 * Lưu ý: Cloudinary lưu audio dưới resource_type "video".
 */
export async function handleUploadAudioFromUrl(request, env) {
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
  if (!isAllowedMediaSource(source, "audio")) {
    return jsonError("Nguồn audio không hợp lệ. Chỉ chấp nhận HTTPS URL hoặc data:audio/...;base64,...", 400);
  }

  const folder = sanitizeCloudinaryFolder(body?.folder, "ai-affiliate/audios");
  const result = await uploadToCloudinary(env, {
    fileOrSource: source,
    folder,
    resourceType: "video",
  });
  if (!result.ok) return jsonError(result.error, result.status);

  const { data } = result;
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
