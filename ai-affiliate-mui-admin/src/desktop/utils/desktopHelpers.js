export function getVnDateKeyFromRaw(raw) {
  if (!raw) return null;
  const s = String(raw).trim();
  if (!s) return null;
  const normalized = s.includes("T") ? s : s.replace(" ", "T");
  const hasTz = /[zZ]|[+-]\d{2}:?\d{2}$/.test(normalized);
  const parsed = new Date(hasTz ? normalized : `${normalized}Z`);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toLocaleDateString("en-CA", { timeZone: "Asia/Ho_Chi_Minh" });
}

export function formatDateShort(raw) {
  if (!raw) return "—";
  const s = String(raw).trim();
  const normalized = s.includes("T") ? s : s.replace(" ", "T");
  const hasTz = /[zZ]|[+-]\d{2}:?\d{2}$/.test(normalized);
  const parsed = new Date(hasTz ? normalized : `${normalized}Z`);
  if (Number.isNaN(parsed.getTime())) return s;
  return parsed.toLocaleString("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

export function parseSortableTime(raw) {
  if (!raw) return 0;
  const s = String(raw).trim();
  const normalized = s.includes("T") ? s : s.replace(" ", "T");
  const hasTz = /[zZ]|[+-]\d{2}:?\d{2}$/.test(normalized);
  const t = new Date(hasTz ? normalized : `${normalized}Z`).getTime();
  return Number.isNaN(t) ? 0 : t;
}

export function groupBucketForRaw(raw, todayKey) {
  const dk = getVnDateKeyFromRaw(raw);
  if (!dk) return "Earlier";
  if (dk === todayKey) return "Today";
  const diffDays = Math.floor((new Date(todayKey) - new Date(dk)) / 86400000);
  if (diffDays <= 7) return "Last week";
  if (diffDays <= 31) return "Last month";
  return "Earlier";
}

export function isExecutedSuccessVideoRecord(vid) {
  const status = String(vid?.status || "").toLowerCase();
  return status === "pending_approval" || status === "published";
}

export function isWaitingVideoRecord(vid) {
  const status = String(vid?.status || "").toLowerCase();
  return status === "scheduled" || status === "draft" || status === "generating";
}

export function getVideoLabel(v) {
  const raw = String(v?.title_caption || v?.title || "").trim();
  if (raw) return raw.length > 64 ? raw.slice(0, 62) + "…" : raw;
  return `Video #${v?.id}`;
}

export function buildFullScriptText(v) {
  if (!v) return "";
  const parts = [];
  if (v.title_caption && String(v.title_caption).trim()) {
    parts.push(`TIÊU ĐỀ / CAPTION:\n${String(v.title_caption).trim()}`);
  }
  if (v.hook_text && String(v.hook_text).trim()) {
    parts.push(`HOOK (3s đầu):\n${String(v.hook_text).trim()}`);
  }
  if (v.script_body && String(v.script_body).trim()) {
    parts.push(`SCRIPT BODY:\n${String(v.script_body).trim()}`);
  }
  if (v.cta_text && String(v.cta_text).trim()) {
    parts.push(`CTA:\n${String(v.cta_text).trim()}`);
  }
  if (v.script_notes && String(v.script_notes).trim()) {
    parts.push(`GHI CHÚ CẢNH QUAY (không gửi TTS):\n${String(v.script_notes).trim()}`);
  }
  if (v.hashtags_used && String(v.hashtags_used).trim()) {
    parts.push(`HASHTAGS:\n${String(v.hashtags_used).trim()}`);
  }
  if (parts.length === 0 && v.script && String(v.script).trim()) {
    return String(v.script).trim();
  }
  return parts.join("\n\n");
}

export function buildFullPromptText(pr) {
  if (!pr) return "";
  const parts = [];
  if (pr.name) parts.push(`TÊN PROMPT:\n${pr.name}`);
  if (pr.prompt_key || pr.model_name) {
    parts.push(`KEY / MODEL:\n${pr.prompt_key || "—"} · ${pr.model_name || "—"}`);
  }
  if (pr.system_prompt) parts.push(`SYSTEM PROMPT:\n${String(pr.system_prompt).trim()}`);
  if (pr.user_template) parts.push(`USER TEMPLATE:\n${String(pr.user_template).trim()}`);
  if (!parts.length && pr.content) return String(pr.content).trim();
  return parts.join("\n\n");
}

// Exact same classification logic as PromptsTab.jsx
export function isImagePrompt(row) {
  const key = String(row?.prompt_key || "").toLowerCase();
  const model = String(row?.model_name || "").toLowerCase();
  return (
    key.startsWith("image") ||
    key.includes("photo") ||
    key.includes("thumbnail") ||
    model.includes("marketing-studio") ||
    model.includes("higgsfield") ||
    model.includes("flux") ||
    model.includes("soul") ||
    model.includes("image")
  );
}

export function getDefaultScheduleInput() {
  const d = new Date(Date.now() + 60 * 60 * 1000);
  d.setMinutes(Math.ceil(d.getMinutes() / 15) * 15, 0, 0);
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function getStatusBadgeInfo(status) {
  const s = String(status || "").toLowerCase();
  if (s === "draft") return { label: "Nháp", cls: "st-draft" };
  if (s === "scheduled") return { label: "Lên lịch", cls: "st-scheduled" };
  if (s === "generating") return { label: "Đang tạo", cls: "st-generating" };
  if (s === "pending_approval") return { label: "Chờ duyệt", cls: "st-pending" };
  if (s === "published") return { label: "Đã đăng", cls: "st-published" };
  return null;
}

export function getFirstImgUrl(list) {
  if (!Array.isArray(list) || !list.length) return "";
  const x = list[0];
  return typeof x === "string" ? x : String(x?.image_url || x?.url || "").trim();
}

export function getVideoCoverUrl(v, prod, products = [], videoImagesMap = {}, productImagesMap = {}) {
  const own = String(v?.thumbnail_url || v?.image_url || "").trim();
  if (own) return own;
  const vidImg = getFirstImgUrl(videoImagesMap[v?.id]);
  if (vidImg) return vidImg;
  const pObj = prod || products.find((x) => String(x.id) === String(v?.product_id));
  const pThumb = String(pObj?.thumbnail_url || pObj?.image_url || "").trim();
  if (pThumb) return pThumb;
  return getFirstImgUrl(productImagesMap[pObj?.id]);
}
