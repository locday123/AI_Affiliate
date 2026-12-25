import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Alert, CssBaseline, Snackbar, ThemeProvider } from "@mui/material";

import { createAppTheme, getSavedColorMode, saveColorMode } from "../theme.js";
import { d1Api } from "../services/d1Api.js";
import { aiApi } from "../services/aiApi.js";
import DashboardTab from "../features/dashboard/DashboardTab.jsx";
import ProductsTab from "../features/products/ProductsTab.jsx";
import HashtagsTab from "../features/hashtags/HashtagsTab.jsx";
import PromptsTab from "../features/prompts/PromptsTab.jsx";
import VideosTab from "../features/videos/VideosTab.jsx";
import LogsTab from "../features/logs/LogsTab.jsx";
import AiConfigDialog from "../features/settings/AiConfigDialog.jsx";
import VersionsButton from "../features/settings/VersionsButton.jsx";
import "./desktop.css";

const WIN_DEFS = [
  { key: "dashboard", label: "Tổng quan", icon: "📊", box: { left: 48, top: 44, width: 920, height: 560 } },
  { key: "products", label: "Sản phẩm", icon: "📦", box: { left: 72, top: 56, width: 1060, height: 610 } },
  { key: "videos", label: "Kịch bản & Video", icon: "🎬", box: { left: 96, top: 40, width: 1120, height: 630 } },
  { key: "prompts", label: "Prompts", icon: "✨", box: { left: 118, top: 64, width: 920, height: 560 } },
  { key: "hashtags", label: "Hashtags", icon: "🏷️", box: { left: 132, top: 72, width: 860, height: 530 } },
  { key: "logs", label: "Nhật ký đăng", icon: "📜", box: { left: 148, top: 78, width: 920, height: 540 } },
];

const WIN_MAP = Object.fromEntries(WIN_DEFS.map((d) => [d.key, d]));
const DEFAULT_TB_ORDER = WIN_DEFS.map((d) => d.key);

const LS_TB_ORDER = "aff_desk_exp_tb_order";
const LS_OS_STYLE = "aff_desk_os_style";
const LS_UI_SCALE = "aff_desk_ui_scale";
const LS_PERF_FLAT = "aff_desk_perf_flat";
const LS_PROD_PROMPTS = "aff_desk_prod_prompts_v1";

function readSavedProdPrompts() {
  try {
    const raw = localStorage.getItem(LS_PROD_PROMPTS);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function buildFullPromptText(pr) {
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
function isImagePrompt(row) {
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

const SCRIPT_ANGLES = [
  "Góc 1 — Trải nghiệm dùng thật & điểm bất ngờ nhất sau khi cầm trên tay",
  "Góc 2 — Cảnh báo sai lầm thường gặp trước khi mua / sử dụng sản phẩm",
  "Góc 3 — So sánh nhanh: ai thực sự nên mua và ai không cần mua",
  "Góc 4 — Tình huống đời thường / kể chuyện ngắn (storytelling) gần gũi",
  "Góc 5 — Giải đáp thẳng câu hỏi & băn khoăn hay gặp nhất của người mua",
];

function parseSortableTime(raw) {
  if (!raw) return 0;
  const s = String(raw).trim();
  const normalized = s.includes("T") ? s : s.replace(" ", "T");
  const hasTz = /[zZ]|[+-]\d{2}:?\d{2}$/.test(normalized);
  const t = new Date(hasTz ? normalized : `${normalized}Z`).getTime();
  return Number.isNaN(t) ? 0 : t;
}

function getDefaultScheduleInput() {
  const d = new Date(Date.now() + 60 * 60 * 1000);
  d.setMinutes(Math.ceil(d.getMinutes() / 15) * 15, 0, 0);
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function getStatusBadgeInfo(status) {
  const s = String(status || "").toLowerCase();
  if (s === "draft") return { label: "Nháp", cls: "st-draft" };
  if (s === "scheduled") return { label: "Lên lịch", cls: "st-scheduled" };
  if (s === "generating") return { label: "Đang tạo", cls: "st-generating" };
  if (s === "pending_approval") return { label: "Chờ duyệt", cls: "st-pending" };
  if (s === "published") return { label: "Đã đăng", cls: "st-published" };
  return null;
}

function readSavedOrder() {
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

function getVnDateKeyFromRaw(raw) {
  if (!raw) return null;
  const s = String(raw).trim();
  if (!s) return null;
  const normalized = s.includes("T") ? s : s.replace(" ", "T");
  const hasTz = /[zZ]|[+-]\d{2}:?\d{2}$/.test(normalized);
  const parsed = new Date(hasTz ? normalized : `${normalized}Z`);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toLocaleDateString("en-CA", { timeZone: "Asia/Ho_Chi_Minh" });
}

function formatDateShort(raw) {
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

function groupBucketForRaw(raw, todayKey) {
  const dk = getVnDateKeyFromRaw(raw);
  if (!dk) return "Earlier";
  if (dk === todayKey) return "Today";
  const diffDays = Math.floor((new Date(todayKey) - new Date(dk)) / 86400000);
  if (diffDays <= 7) return "Last week";
  if (diffDays <= 31) return "Last month";
  return "Earlier";
}

function isExecutedSuccessVideoRecord(vid) {
  const status = String(vid?.status || "").toLowerCase();
  return status === "pending_approval" || status === "published";
}

function isWaitingVideoRecord(vid) {
  const status = String(vid?.status || "").toLowerCase();
  return status === "scheduled" || status === "draft" || status === "generating";
}

function getVideoLabel(v) {
  const raw = String(v?.title_caption || v?.title || "").trim();
  if (raw) return raw.length > 64 ? raw.slice(0, 62) + "…" : raw;
  return `Video #${v?.id}`;
}

function buildFullScriptText(v) {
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

/* Crisp Windows 11 Style SVGs */
function SmallIcon({ kind }) {
  if (kind === "folder") {
    return (
      <svg width="18" height="16" viewBox="0 0 24 20" fill="none" style={{ flexShrink: 0 }}>
        <path d="M1 3.5C1 2.12 2.12 1 3.5 1H9L11.2 3.8H20.5C21.88 3.8 23 4.92 23 6.3V16.5C23 17.88 21.88 19 20.5 19H3.5C2.12 19 1 17.88 1 16.5V3.5Z" fill="#f5c542" />
        <path d="M1 6.5C1 5.67 1.67 5 2.5 5H21.5C22.33 5 23 5.67 23 6.5V16.5C23 17.88 21.88 19 20.5 19H3.5C2.12 19 1 17.88 1 16.5V6.5Z" fill="#ffd966" />
        <path d="M1 6.5C1 5.67 1.67 5 2.5 5H21.5C22.33 5 23 5.67 23 6.5V7.5H1V6.5Z" fill="#ffe599" />
      </svg>
    );
  }
  if (kind === "video") {
    return (
      <svg width="16" height="16" viewBox="0 0 20 20" fill="none" style={{ flexShrink: 0 }}>
        <rect x="2" y="4" width="16" height="12" rx="2" fill="#ede9fe" stroke="#7c3aed" strokeWidth="1.2" />
        <path d="M8.5 7.5L13 10l-4.5 2.5V7.5z" fill="#7c3aed" />
      </svg>
    );
  }
  if (kind === "audio") {
    return (
      <svg width="16" height="16" viewBox="0 0 20 20" fill="none" style={{ flexShrink: 0 }}>
        <rect x="2" y="3" width="16" height="14" rx="2.5" fill="#dcfce7" stroke="#16a34a" strokeWidth="1.2" />
        <path d="M8.5 13.5V7.5l5-1v6" stroke="#15803d" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="7.2" cy="13.5" r="1.4" fill="#16a34a" />
        <circle cx="12.2" cy="12.5" r="1.4" fill="#16a34a" />
      </svg>
    );
  }
  if (kind === "image") {
    return (
      <svg width="16" height="16" viewBox="0 0 20 20" fill="none" style={{ flexShrink: 0 }}>
        <rect x="2" y="3" width="16" height="14" rx="2" fill="#e0f2fe" stroke="#0284c7" strokeWidth="1.2" />
        <circle cx="7" cy="7.5" r="1.6" fill="#0284c7" />
        <path d="M3 15l4.2-4.2 3 3 2.5-2.5L17 15" stroke="#0369a1" strokeWidth="1.3" fill="none" />
      </svg>
    );
  }
  if (kind === "settings") {
    return (
      <svg width="16" height="16" viewBox="0 0 20 20" fill="none" style={{ flexShrink: 0 }}>
        <circle cx="10" cy="10" r="2.8" stroke="#64748b" strokeWidth="1.5" />
        <path d="M10 2.5v2M10 15.5v2M2.5 10h2M15.5 10h2M4.7 4.7l1.4 1.4M13.9 13.9l1.4 1.4M15.3 4.7l-1.4 1.4M6.1 13.9l-1.4 1.4" stroke="#64748b" strokeWidth="1.5" strokeLinecap="round" />
      </svg>
    );
  }
  if (kind === "app") {
    return (
      <svg width="16" height="16" viewBox="0 0 20 20" fill="none" style={{ flexShrink: 0 }}>
        <rect x="2" y="2" width="16" height="16" rx="3" fill="#dbeafe" stroke="#2563eb" strokeWidth="1.2" />
        <path d="M6 12l2.5-3 2.5 2 3-4" stroke="#2563eb" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }
  return (
    <svg width="16" height="16" viewBox="0 0 20 20" fill="none" style={{ flexShrink: 0 }}>
      <rect x="3" y="2" width="14" height="16" rx="2" fill="#fff" stroke="#94a3b8" strokeWidth="1.3" />
      <path d="M6 7h8M6 10h8M6 13h5" stroke="#475569" strokeWidth="1.3" strokeLinecap="round" />
    </svg>
  );
}

function LargeIcon({ kind }) {
  if (kind === "folder") {
    return (
      <svg width="66" height="54" viewBox="0 0 68 56" fill="none">
        <path d="M2 10C2 6.686 4.686 4 8 4H25L30.5 11H60C63.314 11 66 13.686 66 17V47C66 50.314 63.314 53 60 53H8C4.686 53 2 50.314 2 47V10Z" fill="#f3c13a" />
        <path d="M2 14.5C2 12.567 3.567 11 5.5 11H62.5C64.433 11 66 12.567 66 14.5V47C66 50.314 63.314 53 60 53H8C4.686 53 2 50.314 2 47V14.5Z" fill="#f7cf57" />
        <path d="M5 13H63V17H5V13Z" fill="#ffffff" fillOpacity="0.72" />
        <path d="M2 17.5C2 15.567 3.567 14 5.5 14H62.5C64.433 14 66 15.567 66 17.5V47C66 50.314 63.314 53 60 53H8C4.686 53 2 50.314 2 47V17.5Z" fill="#ffd966" />
      </svg>
    );
  }
  if (kind === "video") {
    return (
      <svg width="58" height="50" viewBox="0 0 56 48" fill="none">
        <rect x="3" y="6" width="50" height="36" rx="4" fill="#ede9fe" stroke="#7c3aed" strokeWidth="2" />
        <path d="M23 16l15 8-15 8V16z" fill="#7c3aed" />
      </svg>
    );
  }
  if (kind === "audio") {
    return (
      <svg width="58" height="50" viewBox="0 0 56 48" fill="none">
        <rect x="4" y="5" width="48" height="38" rx="6" fill="#dcfce7" stroke="#16a34a" strokeWidth="2" />
        <path d="M22 31V16l16-3v15" stroke="#15803d" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="19" cy="31" r="3.6" fill="#16a34a" />
        <circle cx="35" cy="28" r="3.6" fill="#16a34a" />
        <text x="28" y="40" textAnchor="middle" fill="#15803d" fontSize="8" fontWeight="700" fontFamily="sans-serif">MP3</text>
      </svg>
    );
  }
  if (kind === "image") {
    return (
      <svg width="58" height="50" viewBox="0 0 56 48" fill="none">
        <rect x="3" y="4" width="50" height="40" rx="4" fill="#e0f2fe" stroke="#0284c7" strokeWidth="2" />
        <circle cx="17" cy="16" r="4.5" fill="#0284c7" />
        <path d="M6 38l12-12 9 9 7-7 16 10" stroke="#0369a1" strokeWidth="2.5" strokeLinejoin="round" fill="none" />
      </svg>
    );
  }
  if (kind === "app" || kind === "settings") {
    return (
      <svg width="56" height="52" viewBox="0 0 56 52" fill="none">
        <rect x="4" y="4" width="48" height="44" rx="7" fill="#dbeafe" stroke="#2563eb" strokeWidth="2" />
        <path d="M14 33l8-10 7 6 11-13" stroke="#2563eb" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }
  return (
    <svg width="52" height="54" viewBox="0 0 48 54" fill="none">
      <rect x="6" y="3" width="36" height="48" rx="4" fill="#ffffff" stroke="#94a3b8" strokeWidth="2" />
      <path d="M14 16h20M14 24h20M14 32h14" stroke="#475569" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  );
}

const GROUP_ORDER = ["Today", "Last week", "Last month", "Earlier"];

export default function DesktopApp() {
  // === 100% REAL UI v57 STATE & DATA LOADERS ===
  const [colorMode, setColorMode] = useState(() => getSavedColorMode());
  const [aiConfigOpen, setAiConfigOpen] = useState(false);
  const [viewerItem, setViewerItem] = useState(null);
  const [creatingScript, setCreatingScript] = useState(false);
  const [prodPromptsMap, setProdPromptsMap] = useState(readSavedProdPrompts);
  const [promptPickerProd, setPromptPickerProd] = useState(null); // { id, name }
  const [scheduleModal, setScheduleModal] = useState(null); // { prodId, prodName, selectedVideoId, scheduledAt }
  const [products, setProducts] = useState([]);
  const [hashtags, setHashtags] = useState([]);
  const [prompts, setPrompts] = useState([]);
  const [videos, setVideos] = useState([]);
  const [logs, setLogs] = useState([]);
  const [productImagesMap, setProductImagesMap] = useState({});
  const [videoImagesMap, setVideoImagesMap] = useState({});
  const [auto24hConfig, setAuto24hConfig] = useState({
    enabled: true,
    daily_video_limit: 6,
    slots_text: "08:30,11:30,14:30,17:30,20:00,21:30",
    min_gap_minutes: 90,
  });
  const [toast, setToast] = useState({ open: false, message: "", severity: "success" });

  // === CPS DESKTOP OS PREFERENCES ===
  const [osStyle, setOsStyle] = useState(() => {
    try {
      return localStorage.getItem(LS_OS_STYLE) || "win11";
    } catch {
      return "win11";
    }
  });
  const [uiScale, setUiScale] = useState(() => {
    try {
      const n = parseFloat(localStorage.getItem(LS_UI_SCALE) || "1");
      return Number.isFinite(n) ? n : 1;
    } catch {
      return 1;
    }
  });
  const [perfFlat, setPerfFlat] = useState(() => {
    try {
      return localStorage.getItem(LS_PERF_FLAT) === "1";
    } catch {
      return false;
    }
  });
  const [tbOrder, setTbOrder] = useState(readSavedOrder);
  const [dragTbKey, setDragTbKey] = useState(null);
  const [stylePopOpen, setStylePopOpen] = useState(false);
  const [ctxMenu, setCtxMenu] = useState(null); // { x, y, key }
  const [switcher, setSwitcher] = useState({ open: false, idx: 0, items: [] });
  const [clockText, setClockText] = useState({ time: "", date: "" });

  // === TOGGLEABLE FILE EXPLORER WINDOW (HIDDEN BY DEFAULT) ===
  const [expOpen, setExpOpen] = useState(false);
  const [expWin, setExpWin] = useState(() => ({
    left: 44,
    top: 28,
    width: Math.min(1120, Math.max(420, (typeof window !== "undefined" ? window.innerWidth : 1280) - 88)),
    height: Math.min(680, Math.max(360, (typeof window !== "undefined" ? window.innerHeight : 800) - 96)),
    z: 150,
    minimized: false,
    maximized: false,
  }));

  // === EXPLORER CONTENT STATE ===
  const [tabs, setTabs] = useState([
    { id: "tab-1", folderId: "func-products", history: ["root", "func-products"], selectedId: null },
  ]);
  const [activeTabId, setActiveTabId] = useState("tab-1");
  const [viewMode, setViewMode] = useState("icons"); // "icons" | "details"
  const [groupBy, setGroupBy] = useState("none"); // "none" | "date" | "type"
  const [collapsedGroups, setCollapsedGroups] = useState({});
  const [search, setSearch] = useState("");
  const [showPreview, setShowPreview] = useState(false);
  const [splitOpen, setSplitOpen] = useState(false);
  const [activePane, setActivePane] = useState("left"); // "left" | "right"
  const [rightFolderId, setRightFolderId] = useState("func-videos");
  const [rightSelectedId, setRightSelectedId] = useState(null);

  // === MULTITASK FLOATING WINDOWS (REAL UI v57 COMPONENTS) ===
  const [windows, setWindows] = useState([]); // [{ key, left, top, width, height, z, minimized, maximized }]
  const zRef = useRef(200);
  const dragRef = useRef(null);

  const isDark = colorMode === "dark";
  const theme = useMemo(() => createAppTheme(colorMode), [colorMode]);

  const notify = useCallback((message, severity = "success") => {
    setToast({ open: true, message, severity });
  }, []);

  const toggleColorMode = useCallback(() => {
    setColorMode((prev) => {
      const next = prev === "dark" ? "light" : "dark";
      saveColorMode(next);
      return next;
    });
  }, []);

  // Persist CPS OS preferences
  useEffect(() => {
    try {
      localStorage.setItem(LS_OS_STYLE, osStyle);
    } catch {}
  }, [osStyle]);
  useEffect(() => {
    try {
      localStorage.setItem(LS_UI_SCALE, String(uiScale));
    } catch {}
  }, [uiScale]);
  useEffect(() => {
    try {
      localStorage.setItem(LS_PERF_FLAT, perfFlat ? "1" : "0");
    } catch {}
  }, [perfFlat]);
  useEffect(() => {
    try {
      localStorage.setItem(LS_TB_ORDER, JSON.stringify(tbOrder));
    } catch {}
  }, [tbOrder]);
  useEffect(() => {
    try {
      localStorage.setItem(LS_PROD_PROMPTS, JSON.stringify(prodPromptsMap));
    } catch {}
  }, [prodPromptsMap]);

  // Live Clock (HH:mm + Date, Asia/Ho_Chi_Minh)
  useEffect(() => {
    const tick = () => {
      const now = new Date();
      setClockText({
        time: now.toLocaleTimeString("vi-VN", {
          timeZone: "Asia/Ho_Chi_Minh",
          hour: "2-digit",
          minute: "2-digit",
          hour12: false,
        }),
        date: now.toLocaleDateString("vi-VN", {
          timeZone: "Asia/Ho_Chi_Minh",
          day: "2-digit",
          month: "2-digit",
          year: "numeric",
        }),
      });
    };
    tick();
    const id = setInterval(tick, 15000);
    return () => clearInterval(id);
  }, []);

  // Close context menu / style popover on outside click
  useEffect(() => {
    const onClick = (e) => {
      if (ctxMenu && !e.target.closest?.(".winexp-ctx-menu")) setCtxMenu(null);
      if (stylePopOpen && !e.target.closest?.(".winexp-pop") && !e.target.closest?.("[data-style-btn]")) {
        setStylePopOpen(false);
      }
    };
    window.addEventListener("mousedown", onClick);
    return () => window.removeEventListener("mousedown", onClick);
  }, [ctxMenu, stylePopOpen]);

  const loadAllData = useCallback(async () => {
    try {
      const [pRes, hRes, prRes, vRes, lRes, cfgRes] = await Promise.all([
        d1Api.list("products"),
        d1Api.list("hashtags"),
        d1Api.list("prompts").catch(() => ({ data: [] })),
        d1Api.list("videos"),
        d1Api.list("publish_logs"),
        d1Api.getAuto24hConfig().catch(() => null),
      ]);
      const pList = pRes.data || [];
      const vList = vRes.data || [];
      setProducts(pList);
      setHashtags(hRes.data || []);
      setPrompts(prRes?.data || []);
      setVideos(vList);
      setLogs(lRes.data || []);
      if (cfgRes?.data) setAuto24hConfig(cfgRes.data);

      // Fetch real raw product images & video storyboard/AI images in background
      Promise.allSettled([
        Promise.allSettled(
          pList.map((p) =>
            d1Api.getProductImages(p.id).then((r) => ({ id: p.id, list: Array.isArray(r?.data) ? r.data : [] }))
          )
        ),
        Promise.allSettled(
          vList.map((v) =>
            d1Api.getVideoImages(v.id).then((r) => ({ id: v.id, list: Array.isArray(r?.data) ? r.data : [] }))
          )
        ),
      ]).then(([pImgResults, vImgResults]) => {
        if (pImgResults.status === "fulfilled") {
          const nextP = {};
          pImgResults.value.forEach((res) => {
            if (res.status === "fulfilled") nextP[res.value.id] = res.value.list;
          });
          setProductImagesMap(nextP);
        }
        if (vImgResults.status === "fulfilled") {
          const nextV = {};
          vImgResults.value.forEach((res) => {
            if (res.status === "fulfilled") nextV[res.value.id] = res.value.list;
          });
          setVideoImagesMap(nextV);
        }
      });
    } catch (err) {
      notify(err.message || "Lỗi tải dữ liệu từ D1", "error");
    }
  }, [notify]);

  useEffect(() => {
    loadAllData();
  }, [loadAllData]);

  const dashboardStats = useMemo(() => {
    const todayKey = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Ho_Chi_Minh" });
    const pendingVideos = (videos || []).filter(isWaitingVideoRecord);
    const executedSuccessVideos = (videos || []).filter(isExecutedSuccessVideoRecord);
    const todayExecutedVideos = executedSuccessVideos.filter((vid) => {
      const dateKey =
        getVnDateKeyFromRaw(vid.updated_at) ||
        getVnDateKeyFromRaw(vid.scheduled_at) ||
        getVnDateKeyFromRaw(vid.created_at);
      return dateKey === todayKey;
    });
    return {
      products: (products || []).length,
      hashtags: (hashtags || []).length,
      prompts: (prompts || []).length,
      videos: (videos || []).length,
      logs: (logs || []).length,
      todayKey,
      dailyLimit: Number(auto24hConfig?.daily_video_limit || 6),
      todayExecutedCount: todayExecutedVideos.length,
      pendingCount: pendingVideos.length,
      publishedCount: (videos || []).filter((v) => String(v?.status || "").toLowerCase() === "published").length,
      autoEnabled: Boolean(auto24hConfig?.enabled),
    };
  }, [products, hashtags, prompts, videos, logs, auto24hConfig]);

  // === BUILD LIVE FILE SYSTEM FROM REAL D1 DATA ===
  const fsMap = useMemo(() => {
    const todayKey = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Ho_Chi_Minh" });
    const map = {};

    map.root = {
      name: "AI Affiliate Studio",
      parent: null,
      items: [
        { id: "func-products", name: "Sản phẩm", type: "folder", typeLabel: "Thư mục chức năng", date: "Hôm nay", group: "Today", size: `${products.length} SP`, icon: "folder", desc: "Danh sách toàn bộ thư mục sản phẩm thật từ D1." },
        { id: "func-videos", name: "Kịch bản & Video", type: "folder", typeLabel: "Thư mục chức năng", date: "Hôm nay", group: "Today", size: `${videos.length} mục`, icon: "folder", desc: "Toàn bộ kịch bản, video, lịch đăng và TTS Audio." },
        { id: "func-prompts", name: "Prompts", type: "folder", typeLabel: "Thư mục chức năng", date: "Hôm nay", group: "Today", size: `${prompts.length} mục`, icon: "folder", desc: "Kho Prompt AI tạo kịch bản & hook." },
        { id: "func-hashtags", name: "Hashtags", type: "folder", typeLabel: "Thư mục chức năng", date: "Hôm nay", group: "Today", size: `${hashtags.length} mục`, icon: "folder", desc: "Bộ Hashtag dùng cho sản phẩm & video." },
        { id: "func-auto24h", name: "Tự động 24h", type: "folder", typeLabel: "Thư mục Auto 24h", date: "Hôm nay", group: "Today", size: `${auto24hConfig?.daily_video_limit || 6} slot/ngày`, icon: "folder", desc: "Lọc video theo trạng thái và chạy ngay lịch đến hạn." },
        { id: "func-logs", name: "Nhật ký đăng", type: "folder", typeLabel: "Thư mục chức năng", date: "Hôm nay", group: "Today", size: `${logs.length} dòng`, icon: "folder", desc: "Toàn bộ publish_logs từ database D1." },
        { id: "open-win-dashboard", name: "Tổng quan (UI v57)", type: "win", winKey: "dashboard", typeLabel: "Cửa sổ UI v57", date: "Hôm nay", group: "Today", size: "Dashboard", icon: "app", desc: "Mở cửa sổ đa nhiệm DashboardTab.jsx gốc." },
        { id: "open-ai-cfg", name: "Cấu hình AI", type: "settings", typeLabel: "Cài đặt hệ thống", date: "Hôm nay", group: "Today", size: "3 panel", icon: "settings", desc: "Mở AiConfigDialog.jsx (LLM, Cloudflare AI, ElevenLabs)." },
      ],
    };

    map["func-products"] = {
      name: "Sản phẩm",
      parent: "root",
      winKey: "products",
      items: products.map((p) => {
        const pVideos = videos.filter((v) => String(v.product_id) === String(p.id));
        const rawDate = p.updated_at || p.created_at;
        return {
          id: `prod-${p.id}`,
          productId: p.id,
          name: p.name || p.title || `Sản phẩm #${p.id}`,
          type: "folder",
          typeLabel: "Thư mục sản phẩm",
          date: formatDateShort(rawDate),
          group: groupBucketForRaw(rawDate, todayKey),
          size: `${pVideos.length} video`,
          icon: "folder",
          desc: p.description || p.affiliate_url || `Sản phẩm #${p.id} (bấm "Mở UI đầy đủ" để chỉnh sửa chi tiết).`,
        };
      }),
    };

    const getFirstImgUrl = (list) => {
      if (!Array.isArray(list) || !list.length) return "";
      const x = list[0];
      return typeof x === "string" ? x : String(x?.image_url || x?.url || "").trim();
    };
    const getVideoCoverUrl = (v, prod) => {
      const own = String(v?.thumbnail_url || v?.image_url || "").trim();
      if (own) return own;
      const vidImg = getFirstImgUrl(videoImagesMap[v?.id]);
      if (vidImg) return vidImg;
      const pObj = prod || products.find((x) => String(x.id) === String(v?.product_id));
      const pThumb = String(pObj?.thumbnail_url || pObj?.image_url || "").trim();
      if (pThumb) return pThumb;
      return getFirstImgUrl(productImagesMap[pObj?.id]);
    };

    products.forEach((p) => {
      const pName = p.name || p.title || `Sản phẩm #${p.id}`;
      const pVideos = videos.filter((v) => String(v.product_id) === String(p.id));
      // Separate library scripts vs actually scheduled/active videos
      const pScripts = pVideos.filter((v) => Boolean(buildFullScriptText(v)));
      const pScheduledVideos = pVideos.filter((v) => String(v?.status || "").toLowerCase() !== "draft");
      const pAudios = pVideos.filter((v) => Boolean(v.audio_url && String(v.audio_url).trim()));

      // 1. Image Raw: product.thumbnail_url / image_url + d1Api.getProductImages(p.id)
      const rawUrlSet = new Set();
      const pRawImages = [];
      const pushRaw = (url, id, name, rawDate) => {
        const clean = String(url || "").trim();
        if (!clean || rawUrlSet.has(clean)) return;
        rawUrlSet.add(clean);
        pRawImages.push({ id, name, url: clean, rawDate });
      };
      pushRaw(p.thumbnail_url || p.image_url, `praw-main-${p.id}`, "Ảnh gốc chính", p.updated_at || p.created_at);
      (productImagesMap[p.id] || []).forEach((img, idx) => {
        const url = typeof img === "string" ? img : img?.image_url || img?.url;
        pushRaw(url, `praw-${p.id}-${idx}`, `Ảnh gốc #${idx + 1}`, img?.created_at || p.updated_at || p.created_at);
      });

      // 2. Hình ảnh AI: video_images + video.thumbnail_url / image_url that are NOT raw product photos
      const aiUrlSet = new Set();
      const pAiImages = [];
      const pushAi = (url, id, name, rawDate) => {
        const clean = String(url || "").trim();
        if (!clean || rawUrlSet.has(clean) || aiUrlSet.has(clean)) return;
        aiUrlSet.add(clean);
        pAiImages.push({ id, name, url: clean, rawDate });
      };
      pVideos.forEach((v) => {
        const vLabel = v.title || `Video #${v.id}`;
        (videoImagesMap[v.id] || []).forEach((img, idx) => {
          const url = typeof img === "string" ? img : img?.image_url || img?.url;
          pushAi(url, `vai-${v.id}-${idx}`, `Cảnh ${idx + 1} · ${vLabel}`, img?.created_at || v.updated_at || v.created_at);
        });
        pushAi(v.thumbnail_url || v.image_url, `vimg-${v.id}`, `Ảnh AI · ${vLabel}`, v.updated_at || v.created_at);
      });

      // Prompts assigned to this product (explicitly saved, or inferred from product's videos)
      const savedIds = Array.isArray(prodPromptsMap[String(p.id)]) ? prodPromptsMap[String(p.id)].map(Number) : [];
      const inferredIds = pVideos.map((v) => Number(v.prompt_id)).filter((n) => Number.isFinite(n) && n > 0);
      const effectivePromptIds = savedIds.length > 0 ? savedIds : Array.from(new Set(inferredIds));
      const pPrompts = effectivePromptIds
        .map((pid) => prompts.find((pr) => Number(pr.id) === Number(pid)))
        .filter(Boolean);

      const pLogs = logs.filter((l) => String(l.product_id) === String(p.id));
      const pDate = formatDateShort(p.updated_at || p.created_at);

      const promptsId = `prod-${p.id}-prompts`;
      const scriptsId = `prod-${p.id}-scripts`;
      const videosId = `prod-${p.id}-videos`;
      const rawImagesId = `prod-${p.id}-raw-images`;
      const imagesId = `prod-${p.id}-images`;
      const audiosId = `prod-${p.id}-audios`;
      const logsId = `prod-${p.id}-logs`;

      map[`prod-${p.id}`] = {
        name: pName,
        parent: "func-products",
        productId: p.id,
        winKey: "products",
        items: [
          { id: rawImagesId, name: "Image Raw", type: "folder", typeLabel: "Ảnh gốc sản phẩm", date: pDate, group: "Today", size: `${pRawImages.length} ảnh`, icon: "folder", desc: `Ảnh gốc upload của "${pName}" (lưu trong product_images).` },
          { id: imagesId, name: "Hình ảnh AI", type: "folder", typeLabel: "Thư mục AI", date: pDate, group: "Today", size: `${pAiImages.length} ảnh`, icon: "folder", desc: `Ảnh do AI tạo cho "${pName}" (từ video_images / cảnh quay).` },
          { id: promptsId, name: "Prompts", type: "folder", typeLabel: "Prompt sản phẩm", date: pDate, group: "Today", size: `${pPrompts.length} prompt`, icon: "folder", desc: `Prompt riêng dùng khi tạo kịch bản AI cho "${pName}".` },
          { id: scriptsId, name: "Kịch bản AI", type: "folder", typeLabel: "Thư mục AI", date: pDate, group: "Today", size: `${pScripts.length} kịch bản`, icon: "folder", desc: `Toàn bộ kịch bản AI thuộc "${pName}".` },
          { id: audiosId, name: "Audio TTS", type: "folder", typeLabel: "Thư mục AI", date: pDate, group: "Today", size: `${pAudios.length} audio`, icon: "folder", desc: `File giọng đọc ElevenLabs TTS thuộc "${pName}".` },
          { id: videosId, name: "Video & Lịch đăng", type: "folder", typeLabel: "Thư mục Video", date: pDate, group: "Today", size: `${pScheduledVideos.length} đã lên lịch`, icon: "folder", desc: `Chỉ gồm các video đã lên lịch / chờ duyệt / đã đăng của "${pName}" (chưa tính bản nháp).` },
          { id: logsId, name: "Nhật ký đăng", type: "folder", typeLabel: "Thư mục Log", date: pDate, group: "Today", size: `${pLogs.length} dòng`, icon: "folder", desc: `Lịch sử publish_logs của "${pName}".` },
          {
            id: `prod-open-edit-${p.id}`,
            name: "Thông tin sản phẩm (UI v57)",
            type: "win",
            winKey: "products",
            typeLabel: "Cửa sổ UI v57",
            date: pDate,
            group: "Today",
            size: `SP #${p.id}`,
            icon: "app",
            desc: `Mở ProductsTab để chỉnh sửa thông tin, ảnh Cloudinary & Hashtags cho "${pName}".`,
          },
        ],
      };

      map[promptsId] = {
        name: "Prompts",
        parent: `prod-${p.id}`,
        winKey: "prompts",
        items: pPrompts.map((pr) => {
          const fullText = buildFullPromptText(pr);
          return {
            id: `ppr-${p.id}-${pr.id}`,
            name: pr.name || pr.title || `Prompt #${pr.id}`,
            type: "script",
            winKey: "prompts",
            typeLabel: `${isImagePrompt(pr) ? "Ảnh AI" : "Kịch bản"} · ${savedIds.length > 0 ? "Đã gắn" : "Video cũ"}`,
            date: formatDateShort(pr.updated_at || pr.created_at),
            group: groupBucketForRaw(pr.updated_at || pr.created_at, todayKey),
            size: `v${pr.version || 1}`,
            icon: "prompt",
            fullContent: fullText,
            desc: fullText.slice(0, 220),
          };
        }),
      };

      map[scriptsId] = {
        name: "Kịch bản AI",
        parent: `prod-${p.id}`,
        winKey: "videos",
        items: pScripts.map((v) => {
          const fullText = buildFullScriptText(v);
          const st = String(v?.status || "draft").toLowerCase();
          return {
            id: `scr-${v.id}`,
            videoId: v.id,
            productId: p.id,
            productName: pName,
            status: st,
            name: `${getVideoLabel(v)}.txt`,
            type: "script",
            winKey: "videos",
            badge: getStatusBadgeInfo(st),
            typeLabel: st === "draft" ? "Chưa dùng (Nháp)" : st === "published" ? "Đã đăng" : st === "pending_approval" ? "Đang dùng (Chờ duyệt)" : "Đang dùng (Lên lịch)",
            date: formatDateShort(v.updated_at || v.created_at),
            group: groupBucketForRaw(v.updated_at || v.created_at, todayKey),
            size: `${fullText.length} ký tự`,
            icon: "prompt",
            fullContent: fullText,
            audioUrl: v.audio_url || undefined,
            desc: fullText.slice(0, 240),
          };
        }),
      };

      map[rawImagesId] = {
        name: "Image Raw",
        parent: `prod-${p.id}`,
        winKey: "products",
        items: pRawImages.map((img) => ({
          id: img.id,
          name: img.name,
          type: "image",
          winKey: "products",
          typeLabel: "Ảnh gốc",
          date: formatDateShort(img.rawDate),
          group: groupBucketForRaw(img.rawDate, todayKey),
          size: "Raw",
          icon: "image",
          mediaUrl: img.url,
          desc: img.url,
        })),
      };

      map[imagesId] = {
        name: "Hình ảnh AI",
        parent: `prod-${p.id}`,
        winKey: "videos",
        items: pAiImages.map((img) => ({
          id: img.id,
          name: img.name,
          type: "image",
          winKey: "videos",
          typeLabel: "Ảnh AI",
          date: formatDateShort(img.rawDate),
          group: groupBucketForRaw(img.rawDate, todayKey),
          size: "AI Generated",
          icon: "image",
          mediaUrl: img.url,
          desc: img.url,
        })),
      };

      map[audiosId] = {
        name: "Audio TTS",
        parent: `prod-${p.id}`,
        winKey: "videos",
        items: pAudios.map((v) => ({
          id: `aud-${v.id}`,
          name: `${getVideoLabel(v)}.mp3`,
          type: "audio",
          winKey: "videos",
          typeLabel: "Audio TTS",
          date: formatDateShort(v.updated_at || v.created_at),
          group: groupBucketForRaw(v.updated_at || v.created_at, todayKey),
          size: "ElevenLabs",
          icon: "audio",
          playUrl: v.audio_url,
          desc: v.audio_url,
        })),
      };

      map[videosId] = {
        name: "Video & Lịch đăng",
        parent: `prod-${p.id}`,
        winKey: "videos",
        items: pScheduledVideos.map((v) => {
          const fullText = buildFullScriptText(v);
          return {
            id: `vid-${v.id}`,
            name: getVideoLabel(v),
            type: v.video_url ? "video" : v.audio_url ? "audio" : fullText ? "script" : "win",
            winKey: "videos",
            badge: getStatusBadgeInfo(v.status),
            typeLabel: v.status || "Video",
            date: formatDateShort(v.updated_at || v.scheduled_at || v.created_at),
            group: groupBucketForRaw(v.updated_at || v.scheduled_at || v.created_at, todayKey),
            size: v.video_url ? "Video MP4" : v.audio_url ? "Có Audio" : "Kịch bản",
            icon: getVideoCoverUrl(v, p) ? "image" : (v.video_url ? "video" : v.audio_url ? "audio" : "prompt"),
            mediaUrl: getVideoCoverUrl(v, p) || undefined,
            playUrl: v.video_url || v.audio_url || undefined,
            fullContent: fullText || undefined,
            desc: fullText ? fullText.slice(0, 180) : `Kịch bản & Video #${v.id}.`,
          };
        }),
      };

      map[logsId] = {
        name: "Nhật ký đăng",
        parent: `prod-${p.id}`,
        winKey: "logs",
        items: pLogs.slice(0, 30).map((l) => ({
          id: `log-${l.id}`,
          name: l.message || l.action || `Log #${l.id}`,
          type: "win",
          winKey: "logs",
          typeLabel: l.status || "Log",
          date: formatDateShort(l.created_at),
          group: groupBucketForRaw(l.created_at, todayKey),
          size: "publish_logs",
          icon: "prompt",
          desc: JSON.stringify(l.message || l.status || l),
        })),
      };
    });

    map["func-videos"] = {
      name: "Kịch bản & Video",
      parent: "root",
      winKey: "videos",
      items: videos.map((v) => {
        const fullText = buildFullScriptText(v);
        return {
          id: `all-vid-${v.id}`,
          name: getVideoLabel(v),
          type: v.video_url ? "video" : v.audio_url ? "audio" : fullText ? "script" : "win",
          winKey: "videos",
          badge: getStatusBadgeInfo(v.status),
          typeLabel: v.status || "video",
          date: formatDateShort(v.updated_at || v.scheduled_at || v.created_at),
          group: groupBucketForRaw(v.updated_at || v.scheduled_at || v.created_at, todayKey),
          size: v.video_url ? "Video MP4" : v.audio_url ? "Có TTS" : "Chưa TTS",
          icon: getVideoCoverUrl(v) ? "image" : (v.video_url ? "video" : v.audio_url ? "audio" : "prompt"),
          mediaUrl: getVideoCoverUrl(v) || undefined,
          playUrl: v.video_url || v.audio_url || undefined,
          fullContent: fullText || undefined,
          desc: fullText ? fullText.slice(0, 180) : `Nhấp đôi để xem hoặc mở VideosTab.jsx (#${v.id}).`,
        };
      }),
    };

    map["func-prompts"] = {
      name: "Prompts",
      parent: "root",
      winKey: "prompts",
      items: prompts.map((pr) => ({
        id: `pr-${pr.id}`,
        name: pr.name || pr.title || `Prompt #${pr.id}`,
        type: "win",
        winKey: "prompts",
        typeLabel: pr.is_active ? "Prompt Active" : "Prompt",
        date: formatDateShort(pr.updated_at || pr.created_at),
        group: groupBucketForRaw(pr.updated_at || pr.created_at, todayKey),
        size: `#${pr.id}`,
        icon: "prompt",
        desc: pr.content ? String(pr.content).slice(0, 180) : `Nhấp đôi để mở PromptsTab.jsx (#${pr.id}).`,
      })),
    };

    map["func-hashtags"] = {
      name: "Hashtags",
      parent: "root",
      winKey: "hashtags",
      items: hashtags.map((h) => ({
        id: `ht-${h.id}`,
        name: h.tag || h.name || `#${h.id}`,
        type: "win",
        winKey: "hashtags",
        typeLabel: "Hashtag",
        date: formatDateShort(h.updated_at || h.created_at),
        group: groupBucketForRaw(h.updated_at || h.created_at, todayKey),
        size: `#${h.id}`,
        icon: "prompt",
        desc: `Nhấp đôi để mở HashtagsTab.jsx chỉnh sửa hashtag.`,
      })),
    };

    map["func-auto24h"] = {
      name: "Tự động 24h",
      parent: "root",
      winKey: "videos",
      items: [
        {
          id: "auto-cfg-open",
          name: `Cấu hình Auto 24h (${auto24hConfig?.enabled ? "BẬT" : "TẮT"})`,
          type: "win",
          winKey: "videos",
          typeLabel: "auto_24h_config",
          date: "Hôm nay",
          group: "Today",
          size: `${auto24hConfig?.daily_video_limit || 6} video/ngày`,
          icon: "app",
          desc: `Khung giờ: ${auto24hConfig?.slots_text || "—"} · Khoảng cách tối thiểu: ${auto24hConfig?.min_gap_minutes || 90} phút.`,
        },
        ...videos
          .filter((v) => isWaitingVideoRecord(v) || String(v?.status || "").toLowerCase() === "pending_approval")
          .map((v) => ({
            id: `a24-vid-${v.id}`,
            name: v.title || `Video #${v.id}`,
            type: "win",
            winKey: "videos",
            typeLabel: v.status || "scheduled",
            date: formatDateShort(v.scheduled_at || v.updated_at),
            group: groupBucketForRaw(v.scheduled_at || v.updated_at, todayKey),
            size: "Chờ chạy/duyệt",
            icon: "video",
            mediaUrl: getVideoCoverUrl(v) || undefined,
            desc: `Nhấp đôi để mở VideosTab.jsx kiểm tra hoặc chạy.`,
          })),
      ],
    };

    map["func-logs"] = {
      name: "Nhật ký đăng",
      parent: "root",
      winKey: "logs",
      items: logs.map((l) => ({
        id: `all-log-${l.id}`,
        name: l.message || l.action || `Log #${l.id}`,
        type: "win",
        winKey: "logs",
        typeLabel: l.status || "log",
        date: formatDateShort(l.created_at),
        group: groupBucketForRaw(l.created_at, todayKey),
        size: `#${l.id}`,
        icon: "prompt",
        desc: `Nhấp đôi để mở LogsTab.jsx.`,
      })),
    };

    return map;
  }, [products, videos, prompts, hashtags, logs, auto24hConfig, productImagesMap, videoImagesMap, prodPromptsMap]);

  const activeTab = useMemo(
    () => tabs.find((t) => t.id === activeTabId) || tabs[0],
    [tabs, activeTabId]
  );

  const currentFolderId = splitOpen && activePane === "right" ? rightFolderId : activeTab.folderId;

  const getProductContext = useCallback(
    (folderId) => {
      let cur = folderId;
      while (cur && fsMap[cur]) {
        if (fsMap[cur].productId != null) {
          return { id: fsMap[cur].productId, name: fsMap[cur].name };
        }
        cur = fsMap[cur].parent;
      }
      return null;
    },
    [fsMap]
  );

  const activeProduct = getProductContext(currentFolderId);
  const is24hFolder = currentFolderId === "func-auto24h";

  const navigateTo = useCallback(
    (folderId) => {
      if (!fsMap[folderId]) return;
      if (splitOpen && activePane === "right") {
        setRightFolderId(folderId);
        setRightSelectedId(fsMap[folderId].items?.[0]?.id || null);
      } else {
        setTabs((prev) =>
          prev.map((t) =>
            t.id === activeTab.id
              ? {
                  ...t,
                  folderId,
                  history: [...t.history, folderId],
                  selectedId: fsMap[folderId].items?.[0]?.id || null,
                }
              : t
          )
        );
      }
      setSearch("");
    },
    [fsMap, splitOpen, activePane, activeTab.id]
  );

  // === WINDOW MANAGEMENT (EXPLORER + UI v57 FLOATING WINDOWS) ===
  const maxZ = useMemo(() => {
    const zs = windows.filter((w) => !w.minimized).map((w) => w.z);
    if (expOpen && !expWin.minimized) zs.push(expWin.z);
    return Math.max(0, ...zs);
  }, [windows, expOpen, expWin.minimized, expWin.z]);

  const focusExplorer = useCallback(() => {
    const nextZ = ++zRef.current;
    setExpOpen(true);
    setExpWin((prev) => ({ ...prev, minimized: false, z: nextZ }));
  }, []);

  const toggleExplorerButton = useCallback(() => {
    if (!expOpen || expWin.minimized) {
      focusExplorer();
    } else if (expWin.z === maxZ) {
      setExpWin((prev) => ({ ...prev, minimized: true }));
    } else {
      focusExplorer();
    }
  }, [expOpen, expWin.minimized, expWin.z, maxZ, focusExplorer]);

  const openWindow = useCallback((winKey) => {
    const def = WIN_MAP[winKey];
    if (!def) return;
    setWindows((prev) => {
      const existing = prev.find((w) => w.key === winKey);
      const nextZ = ++zRef.current;
      if (existing) {
        return prev.map((w) => (w.key === winKey ? { ...w, minimized: false, z: nextZ } : w));
      }
      const offset = (prev.length % 5) * 24;
      return [
        ...prev,
        {
          key: winKey,
          left: Math.min(Math.max(12, def.box.left + offset), Math.max(12, window.innerWidth - 420)),
          top: Math.min(Math.max(16, def.box.top + offset), Math.max(16, window.innerHeight - 300)),
          width: Math.min(def.box.width, window.innerWidth - 28),
          height: Math.min(def.box.height, window.innerHeight - 96),
          z: nextZ,
          minimized: false,
          maximized: false,
        },
      ];
    });
  }, []);

  const closeWindow = useCallback((key) => {
    if (key === "explorer") {
      setExpOpen(false);
      return;
    }
    setWindows((prev) => prev.filter((w) => w.key !== key));
  }, []);

  const toggleMinWindow = useCallback((key) => {
    if (key === "explorer") {
      setExpWin((prev) => ({ ...prev, minimized: !prev.minimized, z: ++zRef.current }));
      return;
    }
    setWindows((prev) =>
      prev.map((w) => (w.key === key ? { ...w, minimized: !w.minimized, z: ++zRef.current } : w))
    );
  }, []);

  const toggleMaxWindow = useCallback((key) => {
    if (key === "explorer") {
      setExpWin((prev) => ({ ...prev, maximized: !prev.maximized, z: ++zRef.current }));
      return;
    }
    setWindows((prev) =>
      prev.map((w) => (w.key === key ? { ...w, maximized: !w.maximized, z: ++zRef.current } : w))
    );
  }, []);

  const focusWindow = useCallback(
    (key) => {
      if (key === "explorer") {
        focusExplorer();
        return;
      }
      setWindows((prev) => prev.map((w) => (w.key === key ? { ...w, z: ++zRef.current, minimized: false } : w)));
    },
    [focusExplorer]
  );

  // CPS: Tile all visible windows evenly
  const tileAllWindows = useCallback(() => {
    const visibleAppWins = windows.filter((w) => !w.minimized);
    const items = [
      ...(expOpen && !expWin.minimized ? [{ key: "explorer" }] : []),
      ...visibleAppWins.map((w) => ({ key: w.key })),
    ];
    if (items.length === 0) {
      notify("Chưa có cửa sổ nào đang mở để xếp lưới", "info");
      return;
    }
    const cols = items.length === 1 ? 1 : items.length <= 4 ? 2 : 3;
    const rows = Math.ceil(items.length / cols);
    const pad = 8;
    const availW = window.innerWidth - pad * (cols + 1);
    const availH = window.innerHeight - 44 - pad * (rows + 1);
    const cellW = Math.floor(availW / cols);
    const cellH = Math.floor(availH / rows);

    const posMap = {};
    items.forEach((it, idx) => {
      const c = idx % cols;
      const r = Math.floor(idx / cols);
      posMap[it.key] = {
        left: pad + c * (cellW + pad),
        top: pad + r * (cellH + pad),
        width: cellW,
        height: cellH,
      };
    });

    if (posMap.explorer) {
      setExpWin((prev) => ({ ...prev, ...posMap.explorer, maximized: false }));
    }
    setWindows((prev) =>
      prev.map((w) => (posMap[w.key] ? { ...w, ...posMap[w.key], maximized: false } : w))
    );
  }, [windows, expOpen, expWin.minimized, notify]);

  const minimizeAllWindows = useCallback(() => {
    if (expOpen) setExpWin((prev) => ({ ...prev, minimized: true }));
    setWindows((prev) => prev.map((w) => ({ ...w, minimized: true })));
  }, [expOpen]);

  // CPS: Alt+Q Visual Window Switcher
  const getSwitcherItems = useCallback(() => {
    const list = [];
    if (expOpen) {
      list.push({ key: "explorer", label: "File Explorer", icon: "📁", minimized: expWin.minimized });
    }
    windows.forEach((w) => {
      const def = WIN_MAP[w.key];
      if (def) list.push({ key: w.key, label: def.label, icon: def.icon, minimized: w.minimized });
    });
    return list;
  }, [expOpen, expWin.minimized, windows]);

  const openSwitcher = useCallback(() => {
    const items = getSwitcherItems();
    if (!items.length) {
      notify("Chưa có cửa sổ nào đang mở", "info");
      return;
    }
    setSwitcher((prev) => {
      if (prev.open) {
        return { open: true, items, idx: (prev.idx + 1) % items.length };
      }
      return { open: true, items, idx: items.length > 1 ? 1 : 0 };
    });
  }, [getSwitcherItems, notify]);

  const commitSwitcher = useCallback(
    (targetIdx) => {
      setSwitcher((prev) => {
        if (!prev.open || !prev.items.length) return prev;
        const chosen = prev.items[targetIdx ?? prev.idx];
        if (chosen) {
          setTimeout(() => focusWindow(chosen.key), 0);
        }
        return { open: false, idx: 0, items: [] };
      });
    },
    [focusWindow]
  );

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.altKey && (e.key === "q" || e.key === "Q")) {
        e.preventDefault();
        openSwitcher();
        return;
      }
      if (!switcher.open) return;
      if (e.key === "ArrowRight") {
        e.preventDefault();
        setSwitcher((prev) => ({ ...prev, idx: (prev.idx + 1) % prev.items.length }));
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        setSwitcher((prev) => ({ ...prev, idx: (prev.idx - 1 + prev.items.length) % prev.items.length }));
      } else if (e.key === "Enter") {
        e.preventDefault();
        commitSwitcher();
      } else if (e.key === "Escape") {
        e.preventDefault();
        setSwitcher({ open: false, idx: 0, items: [] });
      }
    };
    const onKeyUp = (e) => {
      if (e.key === "Alt" && switcher.open) {
        commitSwitcher();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, [switcher.open, openSwitcher, commitSwitcher]);

  // Drag handler for both Explorer and floating windows
  useEffect(() => {
    const onMove = (e) => {
      const d = dragRef.current;
      if (!d) return;
      const nx = Math.max(0, Math.min(window.innerWidth - 160, d.origLeft + e.clientX - d.startX));
      const ny = Math.max(0, Math.min(window.innerHeight - 80, d.origTop + e.clientY - d.startY));
      if (d.key === "explorer") {
        setExpWin((prev) => ({ ...prev, left: nx, top: ny }));
      } else {
        setWindows((prev) => prev.map((w) => (w.key === d.key ? { ...w, left: nx, top: ny } : w)));
      }
    };
    const onUp = () => {
      dragRef.current = null;
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
    return () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
  }, []);

  const handleOpenItem = useCallback(
    (item) => {
      if (!item) return;
      if (item.type === "folder" && fsMap[item.id]) {
        navigateTo(item.id);
      } else if (item.type === "settings") {
        setAiConfigOpen(true);
      } else if (item.type === "image" && item.mediaUrl) {
        setViewerItem({ type: "image", name: item.name, url: item.mediaUrl, winKey: item.winKey || "products" });
      } else if (item.type === "video" && (item.playUrl || item.mediaUrl)) {
        setViewerItem({ type: "video", name: item.name, url: item.playUrl || item.mediaUrl, poster: item.mediaUrl, winKey: item.winKey || "videos" });
      } else if (item.type === "audio" && (item.playUrl || item.mediaUrl)) {
        setViewerItem({ type: "audio", name: item.name, url: item.playUrl || item.mediaUrl, winKey: item.winKey || "videos" });
      } else if (item.type === "script" && item.fullContent) {
        setViewerItem({ type: "script", name: item.name, content: item.fullContent, audioUrl: item.audioUrl || undefined, videoId: item.videoId, productId: item.productId, productName: item.productName, status: item.status, winKey: item.winKey || "videos" });
      } else if (item.winKey) {
        openWindow(item.winKey);
      }
    },
    [fsMap, navigateTo, openWindow]
  );

  const handleRunDue24h = useCallback(async () => {
    try {
      const res = await d1Api.runScheduledNow(null, { ignoreScheduleTime: true });
      const count = res?.data?.total_videos_updated ?? 0;
      const created = res?.data?.auto_plan?.created_count ?? 0;
      notify(
        count > 0 || created > 0
          ? `Đã tạo ${created} lịch mới & chạy ${count} mục tới giờ!`
          : "Chưa có mục nào tới ngày & giờ chạy"
      );
      await loadAllData();
    } catch (err) {
      notify(err.message || "Lỗi chạy lịch Auto 24h", "error");
    }
  }, [notify, loadAllData]);

  const handleCreateNewAiScript = useCallback(
    async (productId) => {
      if (creatingScript) return;
      const prod = products.find((p) => String(p.id) === String(productId));
      if (!prod) {
        notify("Không tìm thấy sản phẩm trong thư mục này", "error");
        return;
      }
      setCreatingScript(true);
      try {
        let tagText = "";
        try {
          const tRes = await d1Api.getProductHashtags(prod.id);
          const tagList = Array.isArray(tRes?.data) ? tRes.data : [];
          tagText = tagList
            .map((t) => (typeof t === "string" ? t : t?.tag || t?.name || ""))
            .filter(Boolean)
            .join(" ");
        } catch (_) {}

        // 1. Gather this product's existing videos sorted newest first
        const prodVideos = videos
          .filter((v) => String(v.product_id) === String(prod.id))
          .sort((a, b) => parseSortableTime(b.updated_at || b.created_at) - parseSortableTime(a.updated_at || a.created_at));

        // 2. Filter strictly to SCRIPT prompts (exclude image prompts using PromptsTab's isImagePrompt)
        const scriptPromptsPool = prompts.filter((pr) => !isImagePrompt(pr));

        // Priority: (a) product-assigned script prompts -> (b) newest video's script prompt -> (c) highest-version active script prompt
        const savedIds = Array.isArray(prodPromptsMap[String(prod.id)])
          ? prodPromptsMap[String(prod.id)].map(Number)
          : [];
        const savedScriptPrompts = savedIds
          .map((pid) => scriptPromptsPool.find((pr) => Number(pr.id) === Number(pid)))
          .filter(Boolean);

        const recentVideoScriptPrompts = [];
        const seenPid = new Set();
        prodVideos.forEach((v) => {
          const pid = Number(v.prompt_id);
          if (!pid || seenPid.has(pid)) return;
          const match = scriptPromptsPool.find((pr) => Number(pr.id) === pid);
          if (match) {
            seenPid.add(pid);
            recentVideoScriptPrompts.push(match);
          }
        });

        const globalActiveScript = [...scriptPromptsPool]
          .filter((pr) => Number(pr?.is_active ?? 1) === 1 || pr?.is_active === true)
          .sort((a, b) => Number(b.version || 0) - Number(a.version || 0))[0];

        const basePrompt =
          savedScriptPrompts[0] ||
          recentVideoScriptPrompts[0] ||
          globalActiveScript ||
          scriptPromptsPool[0] ||
          prompts[0] ||
          null;

        const basePromptsList =
          savedScriptPrompts.length > 0
            ? savedScriptPrompts
            : basePrompt
            ? [basePrompt]
            : [];
        const usedProdPrompt = savedScriptPrompts.length > 0 || recentVideoScriptPrompts.length > 0;
        const productPrompts = basePromptsList;

        // 3. Anti-duplicate & angle rotation using up to 8 most recent scripts of this product
        const recentSummaries = prodVideos
          .slice(0, 8)
          .map((v, idx) => {
            const cap = String(v.title_caption || v.title || "").trim();
            const hook = String(v.hook_text || "").trim();
            const bodyStart = String(v.script_body || "").trim().slice(0, 80);
            if (!cap && !hook && !bodyStart) return null;
            return `- Kịch bản cũ #${idx + 1}: ${cap ? `Tiêu đề "${cap}"` : ""}${hook ? ` | Hook "${hook}"` : ""}${bodyStart ? ` | Mở đầu "${bodyStart}..."` : ""}`;
          })
          .filter(Boolean);

        const chosenAngle = SCRIPT_ANGLES[prodVideos.length % SCRIPT_ANGLES.length];
        const antiDupNote = [
          "\n\n[YÊU CẦU ĐỔI MỚI NỘI DUNG — BẮT BUỘC]",
          `Hãy viết theo góc tiếp cận: ${chosenAngle}.`,
          recentSummaries.length > 0
            ? `TUYỆT ĐỐI KHÔNG lặp lại Hook, câu mở đầu, tiêu đề hoặc cấu trúc giống các kịch bản đã tạo dưới đây:\n${recentSummaries.join("\n")}`
            : "Tạo Hook 3s đầu thật khác biệt, tự nhiên và cuốn hút.",
        ].join("\n");

        const cloneWithAntiDup = (pr) => {
          if (!pr) return null;
          return {
            ...pr,
            user_template: `${String(pr.user_template || "").trim()}${antiDupNote}`,
          };
        };

        const activePrompt = cloneWithAntiDup(basePrompt);
        const chosenPrompts = basePromptsList.map(cloneWithAntiDup).filter(Boolean);

        const aiRes = await aiApi.generateScript({
          product: prod,
          hashtags_used: tagText,
          prompt: activePrompt,
          prompts: chosenPrompts,
          previous_hooks: prodVideos.slice(0, 8).map((v) => String(v.hook_text || "").trim()).filter(Boolean),
          angle: chosenAngle,
        });
        const d = aiRes?.data || {};
        const payload = {
          product_id: Number(prod.id),
          prompt_id: activePrompt?.id ? Number(activePrompt.id) : null,
          title_caption: d.title_caption || `Kịch bản AI — ${prod.title || prod.name || `SP #${prod.id}`}`,
          hashtags_used: d.hashtags_used || tagText || "",
          status: "draft",
          hook_text: d.hook_text || "",
          script_body: d.script_body || "",
          cta_text: d.cta_text || "",
          script_notes: d.script_notes || "",
          thumbnail_url: "",
        };

        await d1Api.create("videos", payload);
        await loadAllData();
        navigateTo(`prod-${prod.id}-scripts`);
        const angleShort = chosenAngle.split("—")[0].trim();
        const promptHint = usedProdPrompt
          ? `Prompt kịch bản "${basePrompt?.name || `#${basePrompt?.id}`}" · ${angleShort}`
          : basePrompt
          ? `Prompt mặc định "${basePrompt.name || `#${basePrompt.id}`}" · ${angleShort}`
          : angleShort;
        notify(
          d.note
            ? `Đã tạo kịch bản mới (${d.note} · ${promptHint})`
            : `Đã tạo kịch bản mới (${d.provider || "AI"} · ${promptHint})!`,
          "success"
        );
      } catch (err) {
        notify(err.message || "Lỗi tạo kịch bản AI mới", "error");
      } finally {
        setCreatingScript(false);
      }
    },
    [creatingScript, products, prompts, videos, prodPromptsMap, notify, loadAllData, navigateTo]
  );

  const handleScheduleScript = useCallback(
    async (videoId, scheduledAt, prodId) => {
      if (!videoId) {
        notify("Vui lòng chọn 1 kịch bản để lên lịch", "warning");
        return;
      }
      try {
        await d1Api.update("videos", Number(videoId), {
          status: "scheduled",
          scheduled_at: scheduledAt || null,
        });
        setScheduleModal(null);
        setViewerItem(null);
        await loadAllData();
        if (prodId != null) navigateTo(`prod-${prodId}-videos`);
        notify("Đã đưa kịch bản vào Video & Lịch đăng!", "success");
      } catch (err) {
        notify(err.message || "Lỗi lên lịch video", "error");
      }
    },
    [notify, loadAllData, navigateTo]
  );

  // === EXACT REAL UI v57 COMPONENT RENDERER ===
  const renderTabContent = (key) => {
    if (key === "dashboard") return <DashboardTab stats={dashboardStats} />;
    if (key === "products") {
      return (
        <ProductsTab
          items={products}
          products={products}
          hashtags={hashtags}
          onCreate={async ({ productPayload, hashtagIds, images }) => {
            const res = await d1Api.create("products", productPayload);
            const createdProduct = res.data;
            if (createdProduct?.id) {
              if (Array.isArray(hashtagIds) && hashtagIds.length > 0) {
                await d1Api.syncProductHashtags(createdProduct.id, hashtagIds);
              }
              if (Array.isArray(images) && images.length > 0) {
                await d1Api.syncProductImages(createdProduct.id, images);
              }
            }
            notify("Đã thêm sản phẩm mới!");
            await loadAllData();
          }}
          onUpdate={async ({ id, productPayload, images }) => {
            await d1Api.update("products", id, productPayload);
            if (Array.isArray(images)) await d1Api.syncProductImages(id, images);
            notify(`Đã cập nhật sản phẩm #${id}`);
            await loadAllData();
          }}
          onDelete={async (id) => {
            await d1Api.remove("products", id);
            notify(`Đã xóa sản phẩm #${id}`);
            await loadAllData();
          }}
          onToggleAi={async (prod) => {
            const nextVal = Number(prod.ai_enabled || 0) === 1 ? 0 : 1;
            await d1Api.update("products", prod.id, { ai_enabled: nextVal });
            notify(nextVal === 1 ? `Đã BẬT tự động cho SP #${prod.id}` : `Đã TẮT tự động cho SP #${prod.id}`);
            await loadAllData();
          }}
          onFetchProductHashtags={async (productId) => (await d1Api.getProductHashtags(productId)).data || []}
          onSyncProductHashtags={async (productId, hashtagIds) => {
            await d1Api.syncProductHashtags(productId, hashtagIds);
            notify(`Đã cập nhật hashtags cho sản phẩm #${productId}`);
            await loadAllData();
          }}
        />
      );
    }
    if (key === "hashtags") {
      return (
        <HashtagsTab
          items={hashtags}
          onNotify={notify}
          onCreate={async (payload) => { await d1Api.create("hashtags", payload); notify("Đã thêm hashtag mới!"); await loadAllData(); }}
          onUpdate={async (id, payload) => { await d1Api.update("hashtags", id, payload); notify(`Đã cập nhật hashtag #${id}`); await loadAllData(); }}
          onDelete={async (id) => { await d1Api.remove("hashtags", id); notify(`Đã xóa hashtag #${id}`); await loadAllData(); }}
        />
      );
    }
    if (key === "prompts") {
      return (
        <PromptsTab
          items={prompts}
          onNotify={notify}
          onCreate={async (payload) => { await d1Api.create("prompts", payload); notify("Đã thêm Prompt mới cho AI!"); await loadAllData(); }}
          onUpdate={async (id, payload) => { await d1Api.update("prompts", id, payload); notify(`Đã cập nhật Prompt #${id}`); await loadAllData(); }}
          onDelete={async (id) => { await d1Api.remove("prompts", id); notify(`Đã xóa Prompt #${id}`); await loadAllData(); }}
        />
      );
    }
    if (key === "videos") {
      return (
        <VideosTab
          items={videos.filter((v) => String(v?.status || "").toLowerCase() !== "draft")}
          products={products}
          prompts={prompts}
          auto24hConfig={auto24hConfig}
          onNotify={notify}
          onSaveAuto24hConfig={async (cfgPayload) => {
            const res = await d1Api.updateAuto24hConfig(cfgPayload);
            if (res?.data) setAuto24hConfig(res.data);
            notify("Đã lưu cấu hình tự động 24h lên database D1!");
            await loadAllData();
          }}
          onFetchProductHashtags={async (productId) => (await d1Api.getProductHashtags(productId)).data || []}
          onCreate={async (payload, images) => {
            const res = await d1Api.create("videos", payload);
            const createdId = res?.data?.id;
            if (createdId && Array.isArray(images) && images.length > 0) {
              try { await d1Api.syncVideoImages(createdId, images); } catch (err) {
                notify(`Đã lưu kịch bản nhưng lỗi lưu bộ ảnh (${err.message})`, "warning");
              }
            }
            notify("Đã lưu lịch Kịch bản / Video!");
            await loadAllData();
          }}
          onUpdate={async (id, payload, images) => {
            await d1Api.update("videos", id, payload);
            if (Array.isArray(images)) {
              try { await d1Api.syncVideoImages(id, images); } catch (err) {
                notify(`Đã cập nhật kịch bản nhưng lỗi lưu bộ ảnh (${err.message})`, "warning");
              }
            }
            notify(`Đã cập nhật kịch bản #${id}`);
            await loadAllData();
          }}
          onDelete={async (id) => { await d1Api.remove("videos", id); notify(`Đã xóa video #${id}`); await loadAllData(); }}
          onRunDueNow={handleRunDue24h}
        />
      );
    }
    if (key === "logs") return <LogsTab items={logs} />;
    return null;
  };

  const renderBreadcrumb = () => {
    const segs = [];
    let cur = currentFolderId;
    while (cur && fsMap[cur]) {
      segs.unshift({ id: cur, name: fsMap[cur].name });
      cur = fsMap[cur].parent;
    }
    return segs.map((seg, i) => (
      <React.Fragment key={seg.id}>
        {i > 0 && <span style={{ color: "var(--muted)" }}>›</span>}
        <button
          type="button"
          className={`winexp-bc-btn${i === segs.length - 1 ? " is-last" : ""}`}
          onClick={() => navigateTo(seg.id)}
        >
          {seg.name}
        </button>
      </React.Fragment>
    ));
  };

  const renderItemsPane = (folderId, selectedId, onSelect, paneSide) => {
    const folder = fsMap[folderId] || fsMap.root;
    const q = paneSide === "left" ? search.trim().toLowerCase() : "";
    const items = (folder.items || []).filter(
      (it) => !q || `${it.name} ${it.typeLabel}`.toLowerCase().includes(q)
    );

    const renderList = (list) =>
      viewMode === "icons" ? (
        <div className="winexp-large-grid">
          {list.map((it) => (
            <div
              key={it.id}
              className={`winexp-large-tile${selectedId === it.id ? " selected" : ""}`}
              title={it.name}
              onClick={(e) => {
                e.stopPropagation();
                setActivePane(paneSide);
                onSelect(it.id);
              }}
              onDoubleClick={(e) => {
                e.stopPropagation();
                setActivePane(paneSide);
                handleOpenItem(it);
              }}
            >
              {it.badge && (
                <span className={`winexp-status-badge ${it.badge.cls}`}>{it.badge.label}</span>
              )}
              <div className="winexp-large-icon-box">
                {it.mediaUrl && it.icon !== "audio" ? (
                  <img src={it.mediaUrl} alt={it.name} className="winexp-thumb-img" loading="lazy" />
                ) : (
                  <LargeIcon kind={it.icon} />
                )}
              </div>
              <div className="winexp-large-label">{it.name}</div>
            </div>
          ))}
        </div>
      ) : (
        <div>
          {list.map((it) => (
            <div
              key={it.id}
              className={`winexp-row${selectedId === it.id ? " selected" : ""}`}
              onClick={(e) => {
                e.stopPropagation();
                setActivePane(paneSide);
                onSelect(it.id);
              }}
              onDoubleClick={(e) => {
                e.stopPropagation();
                setActivePane(paneSide);
                handleOpenItem(it);
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
                {it.mediaUrl && it.icon !== "audio" ? (
                  <img src={it.mediaUrl} alt={it.name} className="winexp-thumb-sm" loading="lazy" />
                ) : (
                  <SmallIcon kind={it.icon} />
                )}
                <span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>{it.name}</span>
                {it.badge && <span className={`winexp-status-pill-inline ${it.badge.cls}`}>{it.badge.label}</span>}
              </div>
              <div style={{ color: "var(--muted)" }}>{it.date}</div>
              <div className="col-hide-sm" style={{ color: "var(--muted)" }}>{it.typeLabel}</div>
              <div className="col-hide-sm" style={{ color: "var(--muted)", textAlign: "right" }}>{it.size}</div>
            </div>
          ))}
        </div>
      );

    let bodyContent = null;
    if (!items.length) {
      bodyContent = <div className="winexp-empty">Thư mục trống hoặc không khớp từ khóa.</div>;
    } else if (groupBy === "none") {
      bodyContent = renderList(items);
    } else if (groupBy === "date") {
      bodyContent = GROUP_ORDER.map((g) => {
        const list = items.filter((x) => x.group === g);
        if (!list.length) return null;
        const isCol = Boolean(collapsedGroups[g]);
        return (
          <div key={g}>
            <div
              className="winexp-group-hdr"
              onClick={() => setCollapsedGroups((prev) => ({ ...prev, [g]: !prev[g] }))}
            >
              <span style={{ fontSize: 11 }}>{isCol ? "›" : "⌄"}</span>
              <span>{g}</span>
            </div>
            {!isCol && renderList(list)}
          </div>
        );
      });
    } else {
      const byType = {};
      items.forEach((it) => {
        const k = it.typeLabel || "Khác";
        if (!byType[k]) byType[k] = [];
        byType[k].push(it);
      });
      bodyContent = Object.entries(byType).map(([label, list]) => {
        const isCol = Boolean(collapsedGroups[label]);
        return (
          <div key={label}>
            <div
              className="winexp-group-hdr"
              onClick={() => setCollapsedGroups((prev) => ({ ...prev, [label]: !prev[label] }))}
            >
              <span style={{ fontSize: 11 }}>{isCol ? "›" : "⌄"}</span>
              <span>{label} ({list.length})</span>
            </div>
            {!isCol && renderList(list)}
          </div>
        );
      });
    }

    return (
      <>
        {viewMode === "details" && (
          <div className="winexp-col-hdr">
            <div>Tên</div>
            <div>Ngày cập nhật</div>
            <div className="col-hide-sm">Loại</div>
            <div className="col-hide-sm">Quy mô</div>
          </div>
        )}
        <div className="winexp-pane-scroll">{bodyContent}</div>
      </>
    );
  };

  const renderWinControls = (winKey, isMaximized) => {
    if (osStyle === "macos") {
      return (
        <div className="mac-dots">
          <button type="button" className="mac-dot" style={{ background: "#ef4444" }} title="Đóng" onClick={() => closeWindow(winKey)} />
          <button type="button" className="mac-dot" style={{ background: "#f59e0b" }} title="Thu gọn" onClick={() => toggleMinWindow(winKey)} />
          <button type="button" className="mac-dot" style={{ background: "#10b981" }} title="Phóng to" onClick={() => toggleMaxWindow(winKey)} />
        </div>
      );
    }
    return (
      <div style={{ display: "flex", alignItems: "center", gap: 2 }}>
        <button type="button" className="winexp-win-btn" title="Thu gọn" onClick={() => toggleMinWindow(winKey)}>─</button>
        <button type="button" className="winexp-win-btn" title="Phóng to / Khôi phục" onClick={() => toggleMaxWindow(winKey)}>{isMaximized ? "❐" : "□"}</button>
        <button type="button" className="winexp-win-btn close" title="Đóng" onClick={() => closeWindow(winKey)}>✕</button>
      </div>
    );
  };

  const selectedItem = useMemo(() => {
    const folderId = splitOpen && activePane === "right" ? rightFolderId : activeTab.folderId;
    const selId = splitOpen && activePane === "right" ? rightSelectedId : activeTab.selectedId;
    return (fsMap[folderId]?.items || []).find((x) => x.id === selId) || null;
  }, [fsMap, splitOpen, activePane, rightFolderId, rightSelectedId, activeTab]);

  const anyVisibleWindow = (expOpen && !expWin.minimized) || windows.some((w) => !w.minimized);
  const expIsActive = expOpen && !expWin.minimized && expWin.z === maxZ;

  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <div
        className={`winexp-root style-${osStyle}${isDark ? " is-dark" : ""}${perfFlat ? " perf-flat" : ""}`}
        style={{ "--desk-ui-scale": uiScale }}
      >
        {/* Clean Desktop Wallpaper Hint when all windows are hidden/minimized */}
        {!anyVisibleWindow && (
          <div className="desk-wallpaper-hint">
            <div style={{ fontSize: 18, fontWeight: 700, color: "var(--text)", marginBottom: 6 }}>
              AI Affiliate Studio — Desktop OS
            </div>
            <div style={{ fontSize: 13 }}>
              Bấm <b>📁 File Explorer</b> ở góc dưới bên trái hoặc chọn ứng dụng trên Taskbar để bắt đầu.
            </div>
          </div>
        )}

        {/* Toggleable Windows 11 File Explorer Window (hidden by default on load) */}
        {expOpen && !expWin.minimized && (
          <div
            className={`winexp-shell${expWin.maximized ? " is-max" : ""}`}
            style={{
              left: expWin.left,
              top: expWin.top,
              width: expWin.width,
              height: expWin.height,
              zIndex: expWin.z,
            }}
            onMouseDown={focusExplorer}
          >
            {/* 1. Explorer Tabs Bar (draggable + double-click maximize) */}
            <div
              className="winexp-tabs"
              onDoubleClick={(e) => {
                if (!e.target.closest("button, .winexp-tab")) toggleMaxWindow("explorer");
              }}
              onMouseDown={(e) => {
                if (expWin.maximized || e.target.closest("button, .winexp-tab")) return;
                dragRef.current = {
                  key: "explorer",
                  startX: e.clientX,
                  startY: e.clientY,
                  origLeft: expWin.left,
                  origTop: expWin.top,
                };
              }}
            >
              <div className="winexp-tabs-left">
                {osStyle === "macos" && renderWinControls("explorer", expWin.maximized)}
                {tabs.map((t) => (
                  <div
                    key={t.id}
                    className={`winexp-tab${t.id === activeTab.id ? " active" : ""}`}
                    onClick={() => setActiveTabId(t.id)}
                  >
                    <SmallIcon kind="folder" />
                    <span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>
                      {fsMap[t.folderId]?.name || "Trang chủ"}
                    </span>
                    {tabs.length > 1 && (
                      <button
                        type="button"
                        className="winexp-tab-close"
                        onClick={(e) => {
                          e.stopPropagation();
                          const next = tabs.filter((x) => x.id !== t.id);
                          setTabs(next);
                          if (activeTabId === t.id) setActiveTabId(next[0].id);
                        }}
                      >
                        ×
                      </button>
                    )}
                  </div>
                ))}
                <button
                  type="button"
                  className="winexp-icon-btn"
                  title="Mở tab mới"
                  onClick={() => {
                    const id = `tab-${Date.now()}`;
                    setTabs((prev) => [...prev, { id, folderId: "root", history: ["root"], selectedId: null }]);
                    setActiveTabId(id);
                  }}
                >
                  ＋
                </button>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 4, paddingBottom: 3, flexShrink: 0 }}>
                <VersionsButton />
                <button type="button" className="winexp-icon-btn" title="Làm mới D1" onClick={() => { loadAllData(); notify("Đã đồng bộ dữ liệu mới nhất!"); }}>↻</button>
                <button type="button" className="winexp-icon-btn" onClick={toggleColorMode}>{isDark ? "☀️" : "🌙"}</button>
                {osStyle !== "macos" && renderWinControls("explorer", expWin.maximized)}
              </div>
            </div>

            {/* 2. Address & Navigation Bar */}
            <div className="winexp-addr-bar">
              <button
                type="button"
                className="winexp-icon-btn"
                disabled={activeTab.history.length <= 1 || (splitOpen && activePane === "right")}
                title="Quay lại"
                onClick={() => {
                  setTabs((prev) =>
                    prev.map((t) => {
                      if (t.id !== activeTab.id || t.history.length <= 1) return t;
                      const nh = t.history.slice(0, -1);
                      return { ...t, history: nh, folderId: nh[nh.length - 1], selectedId: null };
                    })
                  );
                }}
              >
                ←
              </button>
              <button
                type="button"
                className="winexp-icon-btn"
                disabled={!fsMap[currentFolderId]?.parent}
                title="Lên thư mục cha"
                onClick={() => {
                  const parent = fsMap[currentFolderId]?.parent;
                  if (parent) navigateTo(parent);
                }}
              >
                ↑
              </button>
              <div className="winexp-addr-box">{renderBreadcrumb()}</div>
              <input
                type="text"
                className="winexp-search"
                placeholder="Tìm trong thư mục..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            {/* 3. Pure File-Management Command Bar */}
            <div className="winexp-cmd-bar">
              <div className="winexp-cmd-group">
                <button
                  type="button"
                  className="winexp-icon-btn"
                  onClick={() => openWindow(fsMap[currentFolderId]?.winKey || "products")}
                  title="Mở cửa sổ UI v57 đầy đủ của thư mục hiện tại"
                >
                  <b>＋</b> Mở UI đầy đủ
                </button>
                <div className="winexp-sep" />
                <button
                  type="button"
                  className="winexp-icon-btn"
                  onClick={() => setViewMode((v) => (v === "icons" ? "details" : "icons"))}
                >
                  ⊞ {viewMode === "icons" ? "Biểu tượng lớn" : "Chi tiết"}
                </button>
                <button
                  type="button"
                  className="winexp-icon-btn"
                  onClick={() => setGroupBy((g) => (g === "none" ? "date" : g === "date" ? "type" : "none"))}
                >
                  ⇅ Nhóm: {groupBy === "date" ? "Thời gian" : groupBy === "type" ? "Loại" : "Không"}
                </button>
                <button
                  type="button"
                  className={`winexp-icon-btn${splitOpen ? " active" : ""}`}
                  onClick={() => {
                    setSplitOpen((prev) => {
                      const next = !prev;
                      if (next && rightFolderId === activeTab.folderId) {
                        setRightFolderId(activeTab.folderId === "func-videos" ? "func-products" : "func-videos");
                      }
                      if (!next) setActivePane("left");
                      return next;
                    });
                  }}
                >
                  ◫ Chia đôi
                </button>
              </div>
              <div className="winexp-cmd-group">
                <button
                  type="button"
                  className={`winexp-icon-btn${showPreview ? " active" : ""}`}
                  onClick={() => setShowPreview((v) => !v)}
                >
                  ◧ Xem nhanh
                </button>
              </div>
            </div>

            {/* 4. Body: Sidebar + Explorer (Single/Split) + Preview */}
            <div className="winexp-body">
              <aside className="winexp-sidebar">
                <div className="winexp-nav-label">Thư mục chức năng</div>
                <button type="button" className={`winexp-nav-item${currentFolderId === "root" ? " active" : ""}`} onClick={() => navigateTo("root")}>
                  <SmallIcon kind="app" /><span>Trang chủ</span>
                </button>
                <button type="button" className={`winexp-nav-item${currentFolderId === "func-products" || currentFolderId.startsWith("prod-") ? " active" : ""}`} onClick={() => navigateTo("func-products")}>
                  <SmallIcon kind="folder" /><span>Sản phẩm ({products.length})</span>
                </button>
                <button type="button" className={`winexp-nav-item${currentFolderId === "func-videos" ? " active" : ""}`} onClick={() => navigateTo("func-videos")}>
                  <SmallIcon kind="folder" /><span>Kịch bản & Video</span>
                </button>
                <button type="button" className={`winexp-nav-item${currentFolderId === "func-prompts" ? " active" : ""}`} onClick={() => navigateTo("func-prompts")}>
                  <SmallIcon kind="folder" /><span>Prompts</span>
                </button>
                <button type="button" className={`winexp-nav-item${currentFolderId === "func-hashtags" ? " active" : ""}`} onClick={() => navigateTo("func-hashtags")}>
                  <SmallIcon kind="folder" /><span>Hashtags</span>
                </button>
                <button type="button" className={`winexp-nav-item${currentFolderId === "func-auto24h" ? " active" : ""}`} onClick={() => navigateTo("func-auto24h")}>
                  <SmallIcon kind="folder" /><span>Tự động 24h</span>
                </button>
                <button type="button" className={`winexp-nav-item${currentFolderId === "func-logs" ? " active" : ""}`} onClick={() => navigateTo("func-logs")}>
                  <SmallIcon kind="folder" /><span>Nhật ký đăng</span>
                </button>

                <div className="winexp-nav-hr" />
                <div className="winexp-nav-label">Hệ thống (UI v57)</div>
                <button type="button" className="winexp-nav-item" onClick={() => openWindow("dashboard")}>
                  <SmallIcon kind="app" /><span>Tổng quan</span>
                </button>
                <button type="button" className="winexp-nav-item" onClick={() => setAiConfigOpen(true)}>
                  <SmallIcon kind="settings" /><span>Cấu hình AI</span>
                </button>
              </aside>

              <div className="winexp-split-wrap">
                <main
                  className={`winexp-pane${splitOpen && activePane === "left" ? " active-pane" : ""}`}
                  onMouseDown={() => splitOpen && setActivePane("left")}
                >
                  {splitOpen && (
                    <div className="winexp-pane-mini-bar">
                      <span style={{ fontWeight: 600 }}>1 · {fsMap[activeTab.folderId]?.name || "Trang chủ"}</span>
                      <span>Khung chính</span>
                    </div>
                  )}
                  {renderItemsPane(
                    activeTab.folderId,
                    activeTab.selectedId,
                    (id) => setTabs((prev) => prev.map((t) => (t.id === activeTab.id ? { ...t, selectedId: id } : t))),
                    "left"
                  )}
                </main>

                {splitOpen && <div className="winexp-split-divider" />}
                {splitOpen && (
                  <section
                    className={`winexp-pane${activePane === "right" ? " active-pane" : ""}`}
                    onMouseDown={() => setActivePane("right")}
                  >
                    <div className="winexp-pane-mini-bar">
                      <span style={{ fontWeight: 600 }}>2 · {fsMap[rightFolderId]?.name || "Thư mục"}</span>
                      <button type="button" className="winexp-icon-btn" style={{ height: 22, fontSize: 11 }} onClick={() => { setSplitOpen(false); setActivePane("left"); }}>
                        ✕ Đóng
                      </button>
                    </div>
                    {renderItemsPane(rightFolderId, rightSelectedId, setRightSelectedId, "right")}
                  </section>
                )}
              </div>

              {showPreview && (
                <aside className="winexp-preview">
                  <div style={{ fontSize: 11, fontWeight: 700, textTransform: "uppercase", color: "var(--muted)" }}>Xem nhanh</div>
                  {selectedItem ? (
                    <>
                      <div className="winexp-preview-card">
                        {selectedItem.mediaUrl && selectedItem.icon !== "audio" ? (
                          <img src={selectedItem.mediaUrl} alt={selectedItem.name} className="winexp-preview-img" />
                        ) : (
                          <LargeIcon kind={selectedItem.icon} />
                        )}
                      </div>
                      <div style={{ fontSize: 14, fontWeight: 700, wordBreak: "break-word" }}>{selectedItem.name}</div>
                      <div style={{ fontSize: 12, color: "var(--muted)", lineHeight: 1.5 }}>{selectedItem.desc}</div>
                      <div style={{ height: 1, background: "var(--border)" }} />
                      <div style={{ fontSize: 11.5, color: "var(--muted)", display: "flex", flexDirection: "column", gap: 4 }}>
                        <div><b>Loại:</b> {selectedItem.typeLabel}</div>
                        <div><b>Cập nhật:</b> {selectedItem.date}</div>
                        <div><b>Quy mô:</b> {selectedItem.size}</div>
                      </div>
                      <button type="button" className="winexp-primary-btn" onClick={() => handleOpenItem(selectedItem)}>
                        {selectedItem.type === "folder"
                      ? "Mở thư mục →"
                      : selectedItem.type === "image"
                      ? "Xem ảnh lớn →"
                      : selectedItem.type === "video"
                      ? "Phát Video →"
                      : selectedItem.type === "audio"
                      ? "Nghe Audio →"
                      : selectedItem.type === "script"
                      ? "Đọc kịch bản →"
                      : "Mở trong UI v57 →"}
                      </button>
                    </>
                  ) : (
                    <div style={{ fontSize: 12, color: "var(--muted)", margin: "auto 0", textAlign: "center" }}>
                      Chọn 1 thư mục hoặc mục để xem trước.
                    </div>
                  )}
                </aside>
              )}
            </div>

            {/* 5. Context-Aware AI Action Dock (ONLY visible inside a product folder or Auto 24h) */}
            {(activeProduct || is24hFolder) && (
              <div className="winexp-ai-dock">
                {activeProduct ? (
                  <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <span className="hide-sm" style={{ fontSize: 11.5, color: "var(--muted)", marginRight: 4 }}>
                      AI · <b style={{ color: "var(--text)" }}>{activeProduct.name}</b>
                    </span>
                    <button
                      type="button"
                      className="winexp-ai-pill"
                      disabled={creatingScript}
                      onClick={() => handleCreateNewAiScript(activeProduct.id)}
                      title="Tạo 1 kịch bản AI MỚI và lưu thẳng vào thư mục Kịch bản AI của sản phẩm này"
                    >
                      {creatingScript ? "⏳ Đang tạo kịch bản..." : "✨ Tạo kịch bản AI"}
                    </button>
                    <button type="button" className="winexp-ai-pill" onClick={() => openWindow("videos")}>
                      🖼️ Tạo ảnh AI
                    </button>
                    <button type="button" className="winexp-ai-pill" onClick={() => openWindow("videos")}>
                      🎙️ Tạo Audio TTS
                    </button>
                    <button
                      type="button"
                      className="winexp-ai-pill"
                      onClick={() => setPromptPickerProd({ id: activeProduct.id, name: activeProduct.name })}
                      title="Gắn / chọn Prompt riêng dùng khi tạo kịch bản AI cho sản phẩm này"
                    >
                      📝 Prompt SP ({(prodPromptsMap[String(activeProduct.id)] || []).length || "tự động"})
                    </button>
                    <button
                      type="button"
                      className="winexp-ai-pill accent"
                      onClick={() => {
                        const drafts = videos.filter(
                          (v) =>
                            String(v.product_id) === String(activeProduct.id) &&
                            String(v?.status || "").toLowerCase() === "draft"
                        );
                        setScheduleModal({
                          prodId: activeProduct.id,
                          prodName: activeProduct.name,
                          selectedVideoId: drafts[0]?.id || "",
                          scheduledAt: getDefaultScheduleInput(),
                        });
                      }}
                      title="Chọn 1 kịch bản nháp để lên lịch chạy trong Video & Lịch đăng"
                    >
                      📅 Lên video từ kịch bản
                    </button>
                  </div>
                ) : <div />}

                {is24hFolder && (
                  <button type="button" className="winexp-ai-pill accent" onClick={handleRunDue24h}>
                    ⚡ Chạy lịch 24h
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {/* 6. Floating Multitasking Windows hosting 100% REAL UI v57 components */}
        {windows
          .filter((w) => !w.minimized)
          .map((w) => {
            const def = WIN_MAP[w.key];
            if (!def) return null;
            return (
              <div
                key={w.key}
                className={`winexp-float-win${w.maximized ? " is-max" : ""}`}
                style={{
                  left: w.left,
                  top: w.top,
                  width: w.width,
                  height: w.height,
                  zIndex: w.z,
                }}
                onMouseDown={() => focusWindow(w.key)}
              >
                <div
                  className="winexp-float-hdr"
                  onDoubleClick={() => toggleMaxWindow(w.key)}
                  onMouseDown={(e) => {
                    if (w.maximized || e.target.closest("button")) return;
                    dragRef.current = {
                      key: w.key,
                      startX: e.clientX,
                      startY: e.clientY,
                      origLeft: w.left,
                      origTop: w.top,
                    };
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12.5, fontWeight: 600 }}>
                    {osStyle === "macos" && renderWinControls(w.key, w.maximized)}
                    <span>{def.icon}</span>
                    <span>{def.label} — UI v57</span>
                  </div>
                  {osStyle !== "macos" ? renderWinControls(w.key, w.maximized) : <span style={{ fontSize: 11, color: "var(--muted)" }}>UI v57</span>}
                </div>
                <div className="winexp-float-body">{renderTabContent(w.key)}</div>
              </div>
            );
          })}

        {/* 7. CPS-style Bottom Taskbar */}
        <div className="winexp-taskbar">
          <div className="winexp-tb-left">
            {/* Bottom-left File Explorer launcher button */}
            <button
              type="button"
              className={`winexp-tb-pill${expIsActive ? " active" : ""}${expOpen && expWin.minimized ? " minimized" : ""}`}
              onClick={toggleExplorerButton}
              onContextMenu={(e) => {
                e.preventDefault();
                setCtxMenu({ x: e.clientX, y: Math.max(8, e.clientY - 190), key: "explorer" });
              }}
              title="Mở / Thu gọn File Explorer"
            >
              <span>📁</span>
              <span>File Explorer</span>
              {expOpen && <span className="winexp-tb-dot" style={{ background: expIsActive ? "var(--accent)" : "#10b981" }} />}
            </button>

            <div className="winexp-sep" />

            {/* Draggable UI v57 app buttons */}
            {tbOrder.map((key) => {
              const d = WIN_MAP[key];
              if (!d) return null;
              const w = windows.find((x) => x.key === key);
              const isActive = w && !w.minimized && w.z === maxZ;
              return (
                <button
                  key={d.key}
                  type="button"
                  draggable
                  onDragStart={() => setDragTbKey(d.key)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => {
                    if (!dragTbKey || dragTbKey === d.key) return;
                    setTbOrder((prev) => {
                      const next = [...prev];
                      const from = next.indexOf(dragTbKey);
                      const to = next.indexOf(d.key);
                      if (from < 0 || to < 0) return prev;
                      next.splice(from, 1);
                      next.splice(to, 0, dragTbKey);
                      return next;
                    });
                    setDragTbKey(null);
                  }}
                  onDragEnd={() => setDragTbKey(null)}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    setCtxMenu({ x: e.clientX, y: Math.max(8, e.clientY - 190), key: d.key });
                  }}
                  className={`winexp-tb-pill${isActive ? " active" : ""}${w?.minimized ? " minimized" : ""}`}
                  onClick={() => {
                    if (!w) openWindow(d.key);
                    else if (!w.minimized && w.z === maxZ) toggleMinWindow(d.key);
                    else focusWindow(d.key);
                  }}
                >
                  <span>{d.icon}</span>
                  <span className="hide-sm">{d.label}</span>
                  {w && <span className="winexp-tb-dot" style={{ background: isActive ? "var(--accent)" : "#10b981" }} />}
                </button>
              );
            })}
          </div>

          <div className="winexp-tb-right">
            <button type="button" className="winexp-icon-btn hide-sm" title="Xếp lưới tất cả cửa sổ đang mở" onClick={tileAllWindows}>
              ⊞ Xếp lưới
            </button>
            <button type="button" className="winexp-icon-btn hide-sm" title="Chuyển nhanh cửa sổ (Alt+Q)" onClick={openSwitcher}>
              ⇄ Alt+Q
            </button>
            <button type="button" className="winexp-icon-btn" title="Thu gọn tất cả cửa sổ" onClick={minimizeAllWindows}>
              _ Thu gọn
            </button>
            <button
              type="button"
              data-style-btn="1"
              className={`winexp-icon-btn${stylePopOpen ? " active" : ""}`}
              title="Giao diện, Tỉ lệ & Chế độ Mượt"
              onClick={() => setStylePopOpen((v) => !v)}
            >
              🎨
            </button>
            <button type="button" className="winexp-icon-btn hide-sm" title="Quay về UI v57 cổ điển" onClick={() => { window.location.href = "/"; }}>
              ↩ v57
            </button>
            <div className="winexp-clock hide-sm">
              <span style={{ fontWeight: 600 }}>{clockText.time}</span>
              <span className="winexp-clock-date">{clockText.date}</span>
            </div>
          </div>
        </div>

        {/* Right-click Taskbar Context Menu */}
        {ctxMenu && (
          <div className="winexp-ctx-menu" style={{ left: Math.min(ctxMenu.x, window.innerWidth - 185), top: ctxMenu.y }}>
            <button
              type="button"
              className="winexp-ctx-item"
              onClick={() => {
                if (ctxMenu.key === "explorer") {
                  if (!expOpen || expWin.minimized) focusExplorer();
                  else toggleMinWindow("explorer");
                } else {
                  const w = windows.find((x) => x.key === ctxMenu.key);
                  if (!w || w.minimized) openWindow(ctxMenu.key);
                  else toggleMinWindow(ctxMenu.key);
                }
                setCtxMenu(null);
              }}
            >
              Mở / Thu gọn
            </button>
            <button
              type="button"
              className="winexp-ctx-item"
              onClick={() => {
                if (ctxMenu.key === "explorer") {
                  if (!expOpen) focusExplorer();
                  toggleMaxWindow("explorer");
                } else {
                  if (!windows.find((x) => x.key === ctxMenu.key)) openWindow(ctxMenu.key);
                  toggleMaxWindow(ctxMenu.key);
                }
                setCtxMenu(null);
              }}
            >
              Phóng to / Khôi phục
            </button>
            <button
              type="button"
              className="winexp-ctx-item"
              onClick={() => {
                if (ctxMenu.key === "explorer") setWindows([]);
                else {
                  setExpOpen(false);
                  setWindows((prev) => prev.filter((w) => w.key === ctxMenu.key));
                }
                setCtxMenu(null);
              }}
            >
              Đóng cửa sổ khác
            </button>
            <button
              type="button"
              className="winexp-ctx-item danger"
              onClick={() => {
                closeWindow(ctxMenu.key);
                setCtxMenu(null);
              }}
            >
              Đóng
            </button>
            <button
              type="button"
              className="winexp-ctx-item danger"
              onClick={() => {
                setExpOpen(false);
                setWindows([]);
                setCtxMenu(null);
              }}
            >
              Đóng tất cả
            </button>
          </div>
        )}

        {/* 🎨 Style, UI Scale & Performance Popover */}
        {stylePopOpen && (
          <div className="winexp-pop">
            <div>
              <div className="winexp-pop-label">Phong cách cửa sổ</div>
              <div className="winexp-pop-row">
                {[
                  { id: "macos", label: "macOS" },
                  { id: "win11", label: "Win 11" },
                  { id: "cps", label: "CPS" },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    className={`winexp-pop-btn${osStyle === opt.id ? " active" : ""}`}
                    onClick={() => setOsStyle(opt.id)}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="winexp-pop-label">Tỉ lệ hiển thị</div>
              <div className="winexp-pop-row">
                {[
                  { val: 0.9, label: "90%" },
                  { val: 1, label: "100%" },
                  { val: 1.1, label: "110%" },
                ].map((opt) => (
                  <button
                    key={opt.val}
                    type="button"
                    className={`winexp-pop-btn${uiScale === opt.val ? " active" : ""}`}
                    onClick={() => setUiScale(opt.val)}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
              <span style={{ fontSize: 12 }}>Chế độ Mượt (tắt blur)</span>
              <button
                type="button"
                className={`winexp-pop-btn${perfFlat ? " active" : ""}`}
                style={{ minWidth: 64 }}
                onClick={() => setPerfFlat((v) => !v)}
              >
                {perfFlat ? "BẬT" : "TẮT"}
              </button>
            </div>

            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
              <span style={{ fontSize: 12 }}>Giao diện</span>
              <button type="button" className="winexp-pop-btn" style={{ minWidth: 80 }} onClick={toggleColorMode}>
                {isDark ? "☀️ Sáng" : "🌙 Tối"}
              </button>
            </div>
          </div>
        )}

        {/* Visual Alt+Q Window Switcher Overlay */}
        {switcher.open && (
          <div className="winexp-switcher-bg" onClick={() => setSwitcher({ open: false, idx: 0, items: [] })}>
            <div className="winexp-switcher-card" onClick={(e) => e.stopPropagation()}>
              <div style={{ fontSize: 12, color: "var(--muted)", display: "flex", justifyContent: "space-between", gap: 16 }}>
                <span><b>Chuyển cửa sổ</b> (Alt+Q / ← → / Enter)</span>
                <span>{switcher.items.length} cửa sổ</span>
              </div>
              <div className="winexp-switcher-grid">
                {switcher.items.map((it, i) => (
                  <button
                    key={it.key}
                    type="button"
                    className={`winexp-sw-item${i === switcher.idx ? " active" : ""}`}
                    onClick={() => commitSwitcher(i)}
                  >
                    <div className="winexp-sw-preview">
                      <div className="winexp-sw-bar" />
                      <div className="winexp-sw-line" />
                      <div className="winexp-sw-line" style={{ width: "60%" }} />
                    </div>
                    <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, fontWeight: 600 }}>
                      <span>{it.icon}</span>
                      <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{it.label}</span>
                      {it.minimized && <span style={{ width: 6, height: 6, borderRadius: "50%", background: "#f59e0b", flexShrink: 0 }} title="Đang thu gọn" />}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Schedule Video From Script Modal */}
        {scheduleModal && (() => {
          const draftScripts = videos.filter(
            (v) =>
              String(v.product_id) === String(scheduleModal.prodId) &&
              String(v?.status || "").toLowerCase() === "draft"
          );
          return (
            <div className="winexp-viewer-bg" onClick={() => setScheduleModal(null)}>
              <div className="winexp-viewer-card" style={{ width: 520 }} onClick={(e) => e.stopPropagation()}>
                <div className="winexp-viewer-hdr">
                  <span>📅 Lên video từ kịch bản — {scheduleModal.prodName}</span>
                  <button type="button" className="winexp-win-btn close" onClick={() => setScheduleModal(null)}>✕</button>
                </div>
                <div className="winexp-viewer-body" style={{ alignItems: "stretch" }}>
                  {draftScripts.length === 0 ? (
                    <div style={{ color: "var(--muted)", fontSize: 12.5, textAlign: "center", padding: 18 }}>
                      Sản phẩm này chưa có kịch bản nháp nào. Bấm <b>✨ Tạo kịch bản AI</b> để tạo trước.
                    </div>
                  ) : (
                    <>
                      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                        <label style={{ fontSize: 12, fontWeight: 600 }}>Chọn kịch bản nháp:</label>
                        <select
                          value={scheduleModal.selectedVideoId}
                          onChange={(e) =>
                            setScheduleModal((prev) => ({ ...prev, selectedVideoId: e.target.value }))
                          }
                          style={{
                            padding: "8px 10px",
                            borderRadius: 6,
                            border: "1px solid var(--border)",
                            background: "var(--bg-nav)",
                            color: "var(--text)",
                            fontSize: 12.5,
                          }}
                        >
                          {draftScripts.map((v) => (
                            <option key={v.id} value={v.id}>
                              #{v.id} — {getVideoLabel(v)}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                        <label style={{ fontSize: 12, fontWeight: 600 }}>Ngày & giờ chạy video:</label>
                        <input
                          type="datetime-local"
                          value={scheduleModal.scheduledAt}
                          onChange={(e) =>
                            setScheduleModal((prev) => ({ ...prev, scheduledAt: e.target.value }))
                          }
                          style={{
                            padding: "8px 10px",
                            borderRadius: 6,
                            border: "1px solid var(--border)",
                            background: "var(--bg-nav)",
                            color: "var(--text)",
                            fontSize: 12.5,
                          }}
                        />
                      </div>
                    </>
                  )}
                </div>
                <div className="winexp-viewer-ftr">
                  <button type="button" className="winexp-ai-pill" onClick={() => setScheduleModal(null)}>
                    Hủy
                  </button>
                  {draftScripts.length > 0 && (
                    <button
                      type="button"
                      className="winexp-ai-pill accent"
                      onClick={() =>
                        handleScheduleScript(
                          scheduleModal.selectedVideoId,
                          scheduleModal.scheduledAt,
                          scheduleModal.prodId
                        )
                      }
                    >
                      Xác nhận lên lịch
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })()}

        {/* Per-Product Prompt Picker Modal */}
        {promptPickerProd && (() => {
          const pidKey = String(promptPickerProd.id);
          const selectedIds = Array.isArray(prodPromptsMap[pidKey]) ? prodPromptsMap[pidKey].map(Number) : [];
          return (
            <div className="winexp-viewer-bg" onClick={() => setPromptPickerProd(null)}>
              <div className="winexp-viewer-card" style={{ width: 540 }} onClick={(e) => e.stopPropagation()}>
                <div className="winexp-viewer-hdr">
                  <span>📝 Chọn Prompt cho: {promptPickerProd.name}</span>
                  <button type="button" className="winexp-win-btn close" onClick={() => setPromptPickerProd(null)}>✕</button>
                </div>
                <div className="winexp-viewer-body" style={{ alignItems: "stretch", maxHeight: "58vh" }}>
                  {prompts.length === 0 ? (
                    <div style={{ color: "var(--muted)", fontSize: 12.5, textAlign: "center", padding: 20 }}>
                      Chưa có Prompt nào trong D1. Bấm "Quản lý Prompts" để tạo.
                    </div>
                  ) : (
                    prompts.map((pr) => {
                      const idNum = Number(pr.id);
                      const checked = selectedIds.includes(idNum);
                      return (
                        <label
                          key={pr.id}
                          style={{
                            display: "flex",
                            alignItems: "flex-start",
                            gap: 10,
                            padding: "10px 12px",
                            borderRadius: 8,
                            border: `1px solid ${checked ? "var(--selected-border)" : "var(--border)"}`,
                            background: checked ? "var(--selected)" : "var(--bg-nav)",
                            cursor: "pointer",
                            width: "100%",
                          }}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => {
                              setProdPromptsMap((prev) => {
                                const cur = Array.isArray(prev[pidKey]) ? prev[pidKey].map(Number) : [];
                                const next = cur.includes(idNum) ? cur.filter((x) => x !== idNum) : [...cur, idNum];
                                return { ...prev, [pidKey]: next };
                              });
                            }}
                            style={{ marginTop: 2 }}
                          />
                          <div style={{ minWidth: 0, flex: 1 }}>
                            <div style={{ fontSize: 13, fontWeight: 600 }}>
                              {isImagePrompt(pr) ? "🖼️ " : "🎬 "}
                              {pr.name || `Prompt #${pr.id}`}{" "}
                              <span style={{ fontSize: 11, color: "var(--muted)", fontWeight: 400 }}>
                                ({isImagePrompt(pr) ? "Ảnh AI" : "Kịch bản"} · v{pr.version || 1} · {Number(pr.is_active ?? 1) === 1 ? "Active" : "Tắt"})
                              </span>
                            </div>
                            <div style={{ fontSize: 11.5, color: "var(--muted)", marginTop: 2 }}>
                              {String(pr.system_prompt || pr.user_template || "").slice(0, 120)}
                            </div>
                          </div>
                        </label>
                      );
                    })
                  )}
                </div>
                <div className="winexp-viewer-ftr">
                  <button
                    type="button"
                    className="winexp-ai-pill"
                    onClick={() => {
                      setPromptPickerProd(null);
                      openWindow("prompts");
                    }}
                  >
                    Quản lý Prompts (UI v57)
                  </button>
                  <button
                    type="button"
                    className="winexp-ai-pill accent"
                    onClick={() => {
                      const targetId = promptPickerProd.id;
                      setPromptPickerProd(null);
                      navigateTo(`prod-${targetId}-prompts`);
                      notify("Đã lưu danh sách Prompt cho sản phẩm!");
                    }}
                  >
                    Xong
                  </button>
                </div>
              </div>
            </div>
          );
        })()}

        {/* Built-in File Viewer Modal (Image / Audio TTS / Script) */}
        {viewerItem && (
          <div className="winexp-viewer-bg" onClick={() => setViewerItem(null)}>
            <div className="winexp-viewer-card" onClick={(e) => e.stopPropagation()}>
              <div className="winexp-viewer-hdr">
                <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {viewerItem.type === "image" ? "🖼️" : viewerItem.type === "video" ? "🎬" : viewerItem.type === "audio" ? "🎙️" : "📄"} {viewerItem.name}
                </span>
                <button type="button" className="winexp-win-btn close" onClick={() => setViewerItem(null)}>✕</button>
              </div>
              <div className="winexp-viewer-body">
                {viewerItem.type === "image" && (
                  <img src={viewerItem.url} alt={viewerItem.name} className="winexp-viewer-img" />
                )}
                {viewerItem.type === "video" && (
                  <video controls autoPlay poster={viewerItem.poster || undefined} src={viewerItem.url} style={{ maxWidth: "100%", maxHeight: "66vh", borderRadius: 8 }} />
                )}
                {viewerItem.type === "audio" && (
                  <audio controls autoPlay src={viewerItem.url} style={{ width: "100%" }} />
                )}
                {viewerItem.type === "script" && (
                  <>
                    <div className="winexp-viewer-script">{viewerItem.content}</div>
                    {viewerItem.audioUrl && (
                      <div style={{ width: "100%", display: "flex", flexDirection: "column", gap: 4 }}>
                        <span style={{ fontSize: 11.5, color: "var(--muted)" }}>Bản nghe thử ElevenLabs:</span>
                        <audio controls src={viewerItem.audioUrl} style={{ width: "100%" }} />
                      </div>
                    )}
                  </>
                )}
              </div>
              <div className="winexp-viewer-ftr">
                {viewerItem.type === "script" && (
                  <button
                    type="button"
                    className="winexp-ai-pill"
                    onClick={() => {
                      navigator.clipboard?.writeText(viewerItem.content || "");
                      notify("Đã copy kịch bản!");
                    }}
                  >
                    📋 Copy kịch bản
                  </button>
                )}
                {viewerItem.type === "script" && viewerItem.videoId && viewerItem.status === "draft" && (
                  <button
                    type="button"
                    className="winexp-ai-pill accent"
                    onClick={() => {
                      setScheduleModal({
                        prodId: viewerItem.productId,
                        prodName: viewerItem.productName || "Sản phẩm",
                        selectedVideoId: viewerItem.videoId,
                        scheduledAt: getDefaultScheduleInput(),
                      });
                    }}
                  >
                    📅 Lên lịch chạy video
                  </button>
                )}
                {viewerItem.url && (
                  <a href={viewerItem.url} target="_blank" rel="noreferrer" className="winexp-ai-pill" style={{ textDecoration: "none" }}>
                    ↗ Mở tab mới
                  </a>
                )}
                <button
                  type="button"
                  className="winexp-ai-pill accent"
                  onClick={() => {
                    const wk = viewerItem.winKey || "videos";
                    setViewerItem(null);
                    openWindow(wk);
                  }}
                >
                  Sửa trong UI v57
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Real UI v57 AI Config Dialog */}
        <AiConfigDialog open={aiConfigOpen} onClose={() => setAiConfigOpen(false)} onNotify={notify} />

        <Snackbar
          open={toast.open}
          autoHideDuration={3000}
          onClose={() => setToast((t) => ({ ...t, open: false }))}
          anchorOrigin={{ vertical: "top", horizontal: "right" }}
        >
          <Alert severity={toast.severity} variant="filled" sx={{ width: "100%" }}>
            {toast.message}
          </Alert>
        </Snackbar>
      </div>
    </ThemeProvider>
  );
}
