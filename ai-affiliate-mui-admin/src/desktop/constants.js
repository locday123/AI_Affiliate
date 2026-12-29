import { ADMIN_VERSION } from "../services/config.js";
export const DESKTOP_VERSION = ADMIN_VERSION;

export const WIN_DEFS = [
  { key: "dashboard", label: "Tổng quan", icon: "📊", box: { left: 48, top: 44, width: 920, height: 560 } },
  { key: "products", label: "Sản phẩm", icon: "📦", box: { left: 72, top: 56, width: 1060, height: 610 } },
  { key: "videos", label: "Kịch bản & Video", icon: "🎬", box: { left: 96, top: 40, width: 1120, height: 630 } },
  { key: "prompts", label: "Prompts", icon: "✨", box: { left: 118, top: 64, width: 920, height: 560 } },
  { key: "hashtags", label: "Hashtags", icon: "🏷️", box: { left: 132, top: 72, width: 860, height: 530 } },
  { key: "logs", label: "Nhật ký đăng", icon: "📜", box: { left: 148, top: 78, width: 920, height: 540 } },
  { key: "ai_studio", label: "Trợ lý AI", icon: "🤖", box: { left: 108, top: 44, width: 980, height: 640 } },
];

export const WIN_MAP = Object.fromEntries(WIN_DEFS.map((d) => [d.key, d]));
export const DEFAULT_TB_ORDER = WIN_DEFS.map((d) => d.key);
export const GROUP_ORDER = ["Today", "Last week", "Last month", "Earlier"];

export const LS_TB_ORDER = "aff_desk_exp_tb_order";
export const LS_OS_STYLE = "aff_desk_os_style";
export const LS_UI_SCALE = "aff_desk_ui_scale";
export const LS_PERF_FLAT = "aff_desk_perf_flat";
export const LS_PROD_PROMPTS = "aff_desk_prod_prompts_v1";

export const SCRIPT_ANGLES = [
  "Góc 1 — Trải nghiệm dùng thật & điểm bất ngờ nhất sau khi cầm trên tay",
  "Góc 2 — Cảnh báo sai lầm thường gặp trước khi mua / sử dụng sản phẩm",
  "Góc 3 — So sánh nhanh: ai thực sự nên mua và ai không cần mua",
  "Góc 4 — Tình huống đời thường / kể chuyện ngắn (storytelling) gần gũi",
  "Góc 5 — Giải đáp thẳng câu hỏi & băn khoăn hay gặp nhất của người mua",
];

export function readSavedOrder() {
  try {
    const raw = localStorage.getItem(LS_TB_ORDER);
    if (!raw) return DEFAULT_TB_ORDER;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return DEFAULT_TB_ORDER;
    const valid = parsed.filter((k) => Boolean(WIN_MAP[k]));
    DEFAULT_TB_ORDER.forEach((k) => {
      if (!valid.includes(k)) valid.push(k);
    });
    return valid;
  } catch {
    return DEFAULT_TB_ORDER;
  }
}

export function readSavedProdPrompts() {
  try {
    const raw = localStorage.getItem(LS_PROD_PROMPTS);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}
