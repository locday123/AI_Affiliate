import { arrayBufferToBase64 } from "./response.js";

export function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}


export function aspectRatioToDimensions(aspectRatio) {
  switch (aspectRatio) {
    case "1:1":
      return { width: 1024, height: 1024 };
    case "4:5":
      return { width: 768, height: 960 };
    case "3:4":
      return { width: 768, height: 1024 };
    case "4:3":
      return { width: 1024, height: 768 };
    case "16:9":
      return { width: 1024, height: 576 };
    case "9:16":
    default:
      return { width: 576, height: 1024 };
  }
}


export function optimizeCloudinaryUrl(imageUrl) {
  const clean = String(imageUrl || "").trim();
  if (clean.includes("res.cloudinary.com/") && clean.includes("/image/upload/")) {
    if (!/\/image\/upload\/[^/]*(f_jpg|w_\d+)/.test(clean)) {
      return clean.replace("/image/upload/", "/image/upload/f_jpg,q_auto,w_1024/");
    }
  }
  return clean;
}


export async function fetchImageAsBlob(imageUrl) {
  const clean = String(imageUrl || "").trim();
  if (!clean) return null;
  if (clean.startsWith("data:image/")) {
    const res = await fetch(clean);
    if (!res.ok) return null;
    const blob = await res.blob();
    return blob && blob.size > 0 ? blob : null;
  }
  if (!clean.startsWith("http://") && !clean.startsWith("https://")) return null;

  const targetUrl = optimizeCloudinaryUrl(clean);
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 12000);
  try {
    const res = await fetch(targetUrl, { signal: controller.signal });
    if (!res.ok) return null;
    const blob = await res.blob();
    if (!blob || blob.size === 0) return null;
    return blob;
  } catch {
    return null;
  } finally {
    clearTimeout(timeoutId);
  }
}


export async function fetchImageAsDataUrl(imageUrl) {
  const clean = String(imageUrl || "").trim();
  if (!clean) return "";
  if (clean.startsWith("data:image/")) return clean;
  if (!clean.startsWith("http://") && !clean.startsWith("https://")) return "";

  let targetUrl = clean;
  if (targetUrl.includes("res.cloudinary.com/") && targetUrl.includes("/image/upload/")) {
    if (!/\/image\/upload\/[^/]*(f_jpg|w_\d+)/.test(targetUrl)) {
      targetUrl = targetUrl.replace("/image/upload/", "/image/upload/f_jpg,q_auto,w_1024/");
    }
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 10000);
  try {
    const res = await fetch(targetUrl, { signal: controller.signal });
    if (!res.ok) return "";
    const contentType = (res.headers.get("content-type") || "image/jpeg")
      .split(";")[0]
      .trim()
      .toLowerCase();
    if (!contentType.startsWith("image/")) return "";
    const buf = await res.arrayBuffer();
    if (!buf || buf.byteLength === 0) return "";
    return `data:${contentType};base64,${arrayBufferToBase64(buf)}`;
  } catch {
    return "";
  } finally {
    clearTimeout(timeoutId);
  }
}

