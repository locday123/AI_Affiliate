/**
 * Pure helper utilities & constants extracted from VideosTab.jsx
 * để bắt đầu tách nhỏ component 2.500+ dòng theo hướng feature-modular.
 */

export const VIDEO_STATUS_META = {
  draft: { label: "Nháp", color: "default" },
  scripted: { label: "Đã có kịch bản", color: "info" },
  scheduled: { label: "Đã lên lịch", color: "primary" },
  ready: { label: "Sẵn sàng đăng", color: "success" },
  posted: { label: "Đã đăng", color: "success" },
  failed: { label: "Lỗi", color: "error" },
};

export function getVideoStatusMeta(status) {
  const key = String(status || "draft").toLowerCase();
  return VIDEO_STATUS_META[key] || { label: status || "Không rõ", color: "default" };
}

export function formatVideoDuration(seconds) {
  const n = Number(seconds);
  if (!Number.isFinite(n) || n <= 0) return "--";
  const mins = Math.floor(n / 60);
  const secs = Math.round(n % 60);
  return mins > 0 ? `${mins}:${String(secs).padStart(2, "0")}` : `${secs}s`;
}

export function countScriptWords(video) {
  const combined = [video?.hook_text, video?.script_body, video?.cta_text]
    .filter(Boolean)
    .join(" ")
    .trim();
  if (!combined) return 0;
  return combined.split(/\s+/).length;
}

export function estimateReadingSeconds(wordCount, wordsPerSecond = 2.6) {
  if (!wordCount || wordCount <= 0) return 0;
  return Math.round(wordCount / wordsPerSecond);
}
