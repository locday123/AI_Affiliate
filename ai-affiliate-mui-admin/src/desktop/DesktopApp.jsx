import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Alert, CssBaseline, Snackbar, ThemeProvider } from "@mui/material";

import { createAppTheme, getSavedColorMode, saveColorMode } from "../theme.js";
import { d1Api } from "../services/d1Api.js";
import { autoEnrichProductAfterCreate } from "../services/productEnrich.js";
import { aiApi } from "../services/aiApi.js";
import DashboardTab from "../features/dashboard/DashboardTab.jsx";
import ProductsTab from "../features/products/ProductsTab.jsx";
import HashtagsTab from "../features/hashtags/HashtagsTab.jsx";
import PromptsTab from "../features/prompts/PromptsTab.jsx";
import VideosTab from "../features/videos/VideosTab.jsx";
import LogsTab from "../features/logs/LogsTab.jsx";
import AiConfigDialog from "../features/settings/AiConfigDialog.jsx";
import ErrorBoundary from "../components/ErrorBoundary.jsx";
import AdminKeyDialog from "../components/AdminKeyDialog.jsx";
import AiStudioWindow from "./components/AiStudioWindow.jsx";

import {
  LS_OS_STYLE,
  LS_PERF_FLAT,
  LS_PROD_PROMPTS,
  LS_TB_ORDER,
  LS_UI_SCALE,
  SCRIPT_ANGLES,
  WIN_MAP,
  readSavedOrder,
  readSavedProdPrompts,
} from "./constants.js";
import {
  getDefaultScheduleInput,
  getVnDateKeyFromRaw,
  isExecutedSuccessVideoRecord,
  isImagePrompt,
  isWaitingVideoRecord,
  parseSortableTime,
} from "./utils/desktopHelpers.js";
import { buildFileSystem } from "./utils/buildFileSystem.js";
import ExplorerWindow from "./components/ExplorerWindow.jsx";
import FloatingWindows from "./components/FloatingWindows.jsx";
import Taskbar from "./components/Taskbar.jsx";
import Overlays from "./components/Overlays.jsx";
import FileViewerModal from "./modals/FileViewerModal.jsx";
import PromptPickerModal from "./modals/PromptPickerModal.jsx";
import ScheduleScriptModal from "./modals/ScheduleScriptModal.jsx";
import "./desktop.css";

export default function DesktopApp() {
  const [colorMode, setColorMode] = useState(() => getSavedColorMode());
  const [aiConfigOpen, setAiConfigOpen] = useState(false);
  const [adminKeyOpen, setAdminKeyOpen] = useState(false);
  useEffect(() => {
    const onUnauthorized = () => setAdminKeyOpen(true);
    window.addEventListener("ai-affiliate:unauthorized", onUnauthorized);
    return () => window.removeEventListener("ai-affiliate:unauthorized", onUnauthorized);
  }, []);
  const [autopilotMode, setAutopilotMode] = useState("hybrid");

  useEffect(() => {
    let active = true;
    d1Api
      .getAiConfig()
      .then((res) => {
        const mode = String(res?.data?.autopilot_mode || "hybrid").trim().toLowerCase();
        if (active && ["full_auto", "hybrid", "manual_only"].includes(mode)) {
          setAutopilotMode(mode);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);
  const [viewerItem, setViewerItem] = useState(null);
  const [creatingScript, setCreatingScript] = useState(false);
  const [prodPromptsMap, setProdPromptsMap] = useState(readSavedProdPrompts);
  const [promptPickerProd, setPromptPickerProd] = useState(null);
  const [scheduleModal, setScheduleModal] = useState(null);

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

  // CPS Desktop OS preferences
  const [osStyle, setOsStyle] = useState(() => {
    try { return localStorage.getItem(LS_OS_STYLE) || "win11"; } catch { return "win11"; }
  });
  const [uiScale, setUiScale] = useState(() => {
    try {
      const n = parseFloat(localStorage.getItem(LS_UI_SCALE) || "1");
      return Number.isFinite(n) ? n : 1;
    } catch { return 1; }
  });
  const [perfFlat, setPerfFlat] = useState(() => {
    try { return localStorage.getItem(LS_PERF_FLAT) === "1"; } catch { return false; }
  });
  const [tbOrder, setTbOrder] = useState(readSavedOrder);
  const [dragTbKey, setDragTbKey] = useState(null);
  const [stylePopOpen, setStylePopOpen] = useState(false);
  const [ctxMenu, setCtxMenu] = useState(null);
  const [switcher, setSwitcher] = useState({ open: false, idx: 0, items: [] });
  const [clockText, setClockText] = useState({ time: "", date: "" });

  // Toggleable File Explorer (hidden by default)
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

  // Explorer navigation state
  const [tabs, setTabs] = useState([
    { id: "tab-1", folderId: "func-products", history: ["root", "func-products"], selectedId: null },
  ]);
  const [activeTabId, setActiveTabId] = useState("tab-1");
  const [viewMode, setViewMode] = useState("icons");
  const [groupBy, setGroupBy] = useState("none");
  const [collapsedGroups, setCollapsedGroups] = useState({});
  const [search, setSearch] = useState("");
  const [showPreview, setShowPreview] = useState(false);
  const [splitOpen, setSplitOpen] = useState(false);
  const [activePane, setActivePane] = useState("left");
  const [rightFolderId, setRightFolderId] = useState("func-videos");
  const [rightSelectedId, setRightSelectedId] = useState(null);

  const [windows, setWindows] = useState([]);
  const zRef = useRef(200);
  const dragRef = useRef(null);
  const resizeRef = useRef(null);

  const isDark = colorMode === "dark";
  const theme = useMemo(() => createAppTheme(colorMode), [colorMode]);

  const notify = useCallback((message, severity = "success") => {
    setToast({ open: true, message, severity });
  }, []);

  const handleChangeAutopilotMode = useCallback(
    async (nextMode) => {
      if (!["full_auto", "hybrid", "manual_only"].includes(nextMode) || nextMode === autopilotMode) return;
      const prevMode = autopilotMode;
      setAutopilotMode(nextMode);
      try {
        await d1Api.updateAiConfig({ autopilot_mode: nextMode });
        d1Api
          .createDecisionLog({
            actor: "user",
            action: "switch_autopilot_mode",
            target_type: "system",
            reason: `Chuyển chế độ điều hành từ ${prevMode} → ${nextMode}`,
            meta: { from: prevMode, to: nextMode },
          })
          .catch(() => {});
        const label =
          nextMode === "full_auto"
            ? "Auto (AI tự chạy)"
            : nextMode === "manual_only"
            ? "Manual (Chỉ chạy tay)"
            : "Hybrid (AI + Tay)";
        notify?.(`Đã chuyển sang chế độ ${label}`, "success");
      } catch (err) {
        setAutopilotMode(prevMode);
        notify?.(`Không đổi được chế độ: ${err?.message || err}`, "error");
      }
    },
    [autopilotMode, notify]
  );

  const toggleColorMode = useCallback(() => {
    setColorMode((prev) => {
      const next = prev === "dark" ? "light" : "dark";
      saveColorMode(next);
      return next;
    });
  }, []);

  // Persist preferences
  useEffect(() => { try { localStorage.setItem(LS_OS_STYLE, osStyle); } catch {} }, [osStyle]);
  useEffect(() => { try { localStorage.setItem(LS_UI_SCALE, String(uiScale)); } catch {} }, [uiScale]);
  useEffect(() => { try { localStorage.setItem(LS_PERF_FLAT, perfFlat ? "1" : "0"); } catch {} }, [perfFlat]);
  useEffect(() => { try { localStorage.setItem(LS_TB_ORDER, JSON.stringify(tbOrder)); } catch {} }, [tbOrder]);
  useEffect(() => { try { localStorage.setItem(LS_PROD_PROMPTS, JSON.stringify(prodPromptsMap)); } catch {} }, [prodPromptsMap]);

  // Live clock
  useEffect(() => {
    const tick = () => {
      const now = new Date();
      setClockText({
        time: now.toLocaleTimeString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", hour: "2-digit", minute: "2-digit", hour12: false }),
        date: now.toLocaleDateString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", day: "2-digit", month: "2-digit", year: "numeric" }),
      });
    };
    tick();
    const id = setInterval(tick, 15000);
    return () => clearInterval(id);
  }, []);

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

      Promise.allSettled([
        Promise.allSettled(pList.map((p) => d1Api.getProductImages(p.id).then((r) => ({ id: p.id, list: Array.isArray(r?.data) ? r.data : [] })))),
        Promise.allSettled(vList.map((v) => d1Api.getVideoImages(v.id).then((r) => ({ id: v.id, list: Array.isArray(r?.data) ? r.data : [] })))),
      ]).then(([pImgResults, vImgResults]) => {
        if (pImgResults.status === "fulfilled") {
          const nextP = {};
          pImgResults.value.forEach((res) => { if (res.status === "fulfilled") nextP[res.value.id] = res.value.list; });
          setProductImagesMap(nextP);
        }
        if (vImgResults.status === "fulfilled") {
          const nextV = {};
          vImgResults.value.forEach((res) => { if (res.status === "fulfilled") nextV[res.value.id] = res.value.list; });
          setVideoImagesMap(nextV);
        }
      });
    } catch (err) {
      notify(err.message || "Lỗi tải dữ liệu từ D1", "error");
    }
  }, [notify]);

  useEffect(() => { loadAllData(); }, [loadAllData]);

  const dashboardStats = useMemo(() => {
    const todayKey = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Ho_Chi_Minh" });
    const pendingVideos = (videos || []).filter(isWaitingVideoRecord);
    const todayExecutedVideos = (videos || []).filter(isExecutedSuccessVideoRecord).filter((vid) => {
      const dk = getVnDateKeyFromRaw(vid.updated_at) || getVnDateKeyFromRaw(vid.scheduled_at) || getVnDateKeyFromRaw(vid.created_at);
      return dk === todayKey;
    });
    return {
      products: products.length,
      hashtags: hashtags.length,
      prompts: prompts.length,
      videos: videos.length,
      logs: logs.length,
      todayKey,
      dailyLimit: Number(auto24hConfig?.daily_video_limit || 6),
      todayExecutedCount: todayExecutedVideos.length,
      pendingCount: pendingVideos.length,
      publishedCount: videos.filter((v) => String(v?.status || "").toLowerCase() === "published").length,
      autoEnabled: Boolean(auto24hConfig?.enabled),
    };
  }, [products, hashtags, prompts, videos, logs, auto24hConfig]);

  const fsMap = useMemo(
    () => buildFileSystem({ products, videos, prompts, hashtags, logs, auto24hConfig, productImagesMap, videoImagesMap, prodPromptsMap }),
    [products, videos, prompts, hashtags, logs, auto24hConfig, productImagesMap, videoImagesMap, prodPromptsMap]
  );

  const activeTab = useMemo(() => tabs.find((t) => t.id === activeTabId) || tabs[0], [tabs, activeTabId]);
  const currentFolderId = splitOpen && activePane === "right" ? rightFolderId : activeTab.folderId;

  const activeProduct = useMemo(() => {
    let cur = currentFolderId;
    while (cur && fsMap[cur]) {
      if (fsMap[cur].productId != null) return { id: fsMap[cur].productId, name: fsMap[cur].name };
      cur = fsMap[cur].parent;
    }
    return null;
  }, [fsMap, currentFolderId]);
  const is24hFolder = currentFolderId === "func-auto24h";

  const selectedItem = useMemo(() => {
    const folderId = splitOpen && activePane === "right" ? rightFolderId : activeTab.folderId;
    const selId = splitOpen && activePane === "right" ? rightSelectedId : activeTab.selectedId;
    return (fsMap[folderId]?.items || []).find((x) => x.id === selId) || null;
  }, [fsMap, splitOpen, activePane, rightFolderId, rightSelectedId, activeTab]);

  const navigateTo = useCallback((folderId) => {
    if (!fsMap[folderId]) return;
    if (splitOpen && activePane === "right") {
      setRightFolderId(folderId);
      setRightSelectedId(fsMap[folderId].items?.[0]?.id || null);
    } else {
      setTabs((prev) =>
        prev.map((t) =>
          t.id === activeTab.id
            ? { ...t, folderId, history: [...t.history, folderId], selectedId: fsMap[folderId].items?.[0]?.id || null }
            : t
        )
      );
    }
    setSearch("");
  }, [fsMap, splitOpen, activePane, activeTab.id]);

  // Window management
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
    if (!expOpen || expWin.minimized) focusExplorer();
    else if (expWin.z === maxZ) setExpWin((prev) => ({ ...prev, minimized: true }));
    else focusExplorer();
  }, [expOpen, expWin.minimized, expWin.z, maxZ, focusExplorer]);

  const openWindow = useCallback((winKey) => {
    const def = WIN_MAP[winKey];
    if (!def) return;
    setWindows((prev) => {
      const existing = prev.find((w) => w.key === winKey);
      const nextZ = ++zRef.current;
      if (existing) return prev.map((w) => (w.key === winKey ? { ...w, minimized: false, z: nextZ } : w));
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
    if (key === "explorer") setExpOpen(false);
    else setWindows((prev) => prev.filter((w) => w.key !== key));
  }, []);

  const toggleMinWindow = useCallback((key) => {
    if (key === "explorer") setExpWin((prev) => ({ ...prev, minimized: !prev.minimized, z: ++zRef.current }));
    else setWindows((prev) => prev.map((w) => (w.key === key ? { ...w, minimized: !w.minimized, z: ++zRef.current } : w)));
  }, []);

  const toggleMaxWindow = useCallback((key) => {
    if (key === "explorer") setExpWin((prev) => ({ ...prev, maximized: !prev.maximized, z: ++zRef.current }));
    else setWindows((prev) => prev.map((w) => (w.key === key ? { ...w, maximized: !w.maximized, z: ++zRef.current } : w)));
  }, []);

  const focusWindow = useCallback((key) => {
    if (key === "explorer") focusExplorer();
    else setWindows((prev) => prev.map((w) => (w.key === key ? { ...w, z: ++zRef.current, minimized: false } : w)));
  }, [focusExplorer]);

  const startDrag = useCallback((key, startX, startY, origLeft, origTop) => {
    if (window.innerWidth <= 768) return;
    dragRef.current = { key, startX, startY, origLeft, origTop };
    document.body.style.userSelect = "none";
  }, []);

  const startResize = useCallback((key, dir, startX, startY, rect) => {
    if (window.innerWidth <= 768) return;
    resizeRef.current = {
      key,
      dir,
      startX,
      startY,
      origLeft: rect.left,
      origTop: rect.top,
      origW: rect.width,
      origH: rect.height,
    };
    document.body.style.userSelect = "none";
  }, []);

  useEffect(() => {
    let rafId = null;
    const clampWin = (w) => {
      if (w.maximized || window.innerWidth <= 768) return w;
      const maxW = Math.max(320, window.innerWidth);
      const maxH = Math.max(220, window.innerHeight - 44);
      const width = Math.min(w.width, maxW);
      const height = Math.min(w.height, maxH);
      const left = Math.max(0, Math.min(Math.max(0, window.innerWidth - Math.min(width, 160)), w.left));
      const top = Math.max(0, Math.min(Math.max(0, window.innerHeight - 80), w.top));
      if (left === w.left && top === w.top && width === w.width && height === w.height) return w;
      return { ...w, left: Math.round(left), top: Math.round(top), width: Math.round(width), height: Math.round(height) };
    };

    const onMove = (e) => {
      const r = resizeRef.current;
      const d = dragRef.current;
      if (!r && !d) return;

      const clientX = e.clientX;
      const clientY = e.clientY;
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        if (r) {
          const MIN_W = 360;
          const MIN_H = 220;
          const MAX_BOTTOM = window.innerHeight - 44;
          const dx = clientX - r.startX;
          const dy = clientY - r.startY;
          let left = r.origLeft;
          let top = r.origTop;
          let width = r.origW;
          let height = r.origH;

          if (r.dir.includes("e")) {
            width = Math.max(MIN_W, Math.min(window.innerWidth - left, r.origW + dx));
          }
          if (r.dir.includes("s")) {
            height = Math.max(MIN_H, Math.min(MAX_BOTTOM - top, r.origH + dy));
          }
          if (r.dir.includes("w")) {
            const maxShift = r.origW - MIN_W;
            const shift = Math.max(-r.origLeft, Math.min(maxShift, dx));
            left = r.origLeft + shift;
            width = r.origW - shift;
          }
          if (r.dir.includes("n")) {
            const maxShift = r.origH - MIN_H;
            const shift = Math.max(-r.origTop, Math.min(maxShift, dy));
            top = r.origTop + shift;
            height = r.origH - shift;
          }

          const patch = { left: Math.round(left), top: Math.round(top), width: Math.round(width), height: Math.round(height) };
          if (r.key === "explorer") setExpWin((prev) => ({ ...prev, ...patch }));
          else setWindows((prev) => prev.map((w) => (w.key === r.key ? { ...w, ...patch } : w)));
          return;
        }

        if (d) {
          const nx = Math.max(0, Math.min(window.innerWidth - 160, d.origLeft + clientX - d.startX));
          const ny = Math.max(0, Math.min(window.innerHeight - 80, d.origTop + clientY - d.startY));
          if (d.key === "explorer") setExpWin((prev) => ({ ...prev, left: nx, top: ny }));
          else setWindows((prev) => prev.map((w) => (w.key === d.key ? { ...w, left: nx, top: ny } : w)));
        }
      });
    };

    const onUp = () => {
      dragRef.current = null;
      resizeRef.current = null;
      document.body.style.userSelect = "";
    };

    const onViewportResize = () => {
      setExpWin((prev) => clampWin(prev));
      setWindows((prev) => prev.map((w) => clampWin(w)));
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    window.addEventListener("resize", onViewportResize);
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      document.body.style.userSelect = "";
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      window.removeEventListener("resize", onViewportResize);
    };
  }, []);

  const tileAllWindows = useCallback(() => {
    const items = [
      ...(expOpen && !expWin.minimized ? [{ key: "explorer" }] : []),
      ...windows.filter((w) => !w.minimized).map((w) => ({ key: w.key })),
    ];
    if (!items.length) return notify("Chưa có cửa sổ nào đang mở để xếp lưới", "info");
    const cols = items.length === 1 ? 1 : items.length <= 4 ? 2 : 3;
    const rows = Math.ceil(items.length / cols);
    const pad = 8;
    const cellW = Math.floor((window.innerWidth - pad * (cols + 1)) / cols);
    const cellH = Math.floor((window.innerHeight - 44 - pad * (rows + 1)) / rows);
    const posMap = {};
    items.forEach((it, idx) => {
      posMap[it.key] = { left: pad + (idx % cols) * (cellW + pad), top: pad + Math.floor(idx / cols) * (cellH + pad), width: cellW, height: cellH };
    });
    if (posMap.explorer) setExpWin((prev) => ({ ...prev, ...posMap.explorer, maximized: false }));
    setWindows((prev) => prev.map((w) => (posMap[w.key] ? { ...w, ...posMap[w.key], maximized: false } : w)));
  }, [windows, expOpen, expWin.minimized, notify]);

  const minimizeAllWindows = useCallback(() => {
    if (expOpen) setExpWin((prev) => ({ ...prev, minimized: true }));
    setWindows((prev) => prev.map((w) => ({ ...w, minimized: true })));
  }, [expOpen]);

  // Alt+Q visual switcher
  const openSwitcher = useCallback(() => {
    const items = [
      ...(expOpen ? [{ key: "explorer", label: "File Explorer", icon: "📁", minimized: expWin.minimized }] : []),
      ...windows.map((w) => ({ key: w.key, label: WIN_MAP[w.key]?.label || w.key, icon: WIN_MAP[w.key]?.icon || "🪟", minimized: w.minimized })),
    ];
    if (!items.length) return notify("Chưa có cửa sổ nào đang mở", "info");
    setSwitcher((prev) => (prev.open ? { open: true, items, idx: (prev.idx + 1) % items.length } : { open: true, items, idx: items.length > 1 ? 1 : 0 }));
  }, [expOpen, expWin.minimized, windows, notify]);

  const commitSwitcher = useCallback((targetIdx) => {
    setSwitcher((prev) => {
      if (!prev.open || !prev.items.length) return prev;
      const chosen = prev.items[targetIdx ?? prev.idx];
      if (chosen) setTimeout(() => focusWindow(chosen.key), 0);
      return { open: false, idx: 0, items: [] };
    });
  }, [focusWindow]);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.altKey && (e.key === "q" || e.key === "Q")) { e.preventDefault(); openSwitcher(); return; }
      if (!switcher.open) return;
      if (e.key === "ArrowRight") { e.preventDefault(); setSwitcher((prev) => ({ ...prev, idx: (prev.idx + 1) % prev.items.length })); }
      else if (e.key === "ArrowLeft") { e.preventDefault(); setSwitcher((prev) => ({ ...prev, idx: (prev.idx - 1 + prev.items.length) % prev.items.length })); }
      else if (e.key === "Enter") { e.preventDefault(); commitSwitcher(); }
      else if (e.key === "Escape") { e.preventDefault(); setSwitcher({ open: false, idx: 0, items: [] }); }
    };
    const onKeyUp = (e) => { if (e.key === "Alt" && switcher.open) commitSwitcher(); };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, [switcher.open, openSwitcher, commitSwitcher]);

  const handleOpenItem = useCallback((item) => {
    if (!item) return;
    if (item.type === "folder" && fsMap[item.id]) navigateTo(item.id);
    else if (item.type === "settings") setAiConfigOpen(true);
    else if (item.type === "image" && item.mediaUrl) setViewerItem({ type: "image", name: item.name, url: item.mediaUrl, winKey: item.winKey || "products" });
    else if (item.type === "video" && (item.playUrl || item.mediaUrl)) setViewerItem({ type: "video", name: item.name, url: item.playUrl || item.mediaUrl, poster: item.mediaUrl, winKey: item.winKey || "videos" });
    else if (item.type === "audio" && (item.playUrl || item.mediaUrl)) setViewerItem({ type: "audio", name: item.name, url: item.playUrl || item.mediaUrl, winKey: item.winKey || "videos" });
    else if (item.type === "script" && item.fullContent) setViewerItem({ type: "script", name: item.name, content: item.fullContent, audioUrl: item.audioUrl || undefined, videoId: item.videoId, productId: item.productId, productName: item.productName, status: item.status, winKey: item.winKey || "videos" });
    else if (item.winKey) openWindow(item.winKey);
  }, [fsMap, navigateTo, openWindow]);

  const handleRunDue24h = useCallback(async () => {
    try {
      const res = await d1Api.runScheduledNow(null, { ignoreScheduleTime: true });
      const count = res?.data?.total_videos_updated ?? 0;
      const created = res?.data?.auto_plan?.created_count ?? 0;
      notify(count > 0 || created > 0 ? `Đã tạo ${created} lịch mới & chạy ${count} mục tới giờ!` : "Chưa có mục nào tới ngày & giờ chạy");
      await loadAllData();
    } catch (err) {
      notify(err.message || "Lỗi chạy lịch Auto 24h", "error");
    }
  }, [notify, loadAllData]);

  const handleCreateNewAiScript = useCallback(async (productId) => {
    if (creatingScript) return;
    const prod = products.find((p) => String(p.id) === String(productId));
    if (!prod) return notify("Không tìm thấy sản phẩm trong thư mục này", "error");
    setCreatingScript(true);
    try {
      let tagText = "";
      try {
        const tRes = await d1Api.getProductHashtags(prod.id);
        tagText = (Array.isArray(tRes?.data) ? tRes.data : []).map((t) => (typeof t === "string" ? t : t?.tag || t?.name || "")).filter(Boolean).join(" ");
      } catch (_) {}

      const prodVideos = videos
        .filter((v) => String(v.product_id) === String(prod.id))
        .sort((a, b) => parseSortableTime(b.updated_at || b.created_at) - parseSortableTime(a.updated_at || a.created_at));
      const scriptPromptsPool = prompts.filter((pr) => !isImagePrompt(pr));
      const savedIds = Array.isArray(prodPromptsMap[String(prod.id)]) ? prodPromptsMap[String(prod.id)].map(Number) : [];
      const savedScriptPrompts = savedIds.map((pid) => scriptPromptsPool.find((pr) => Number(pr.id) === Number(pid))).filter(Boolean);

      const recentVideoScriptPrompts = [];
      const seenPid = new Set();
      prodVideos.forEach((v) => {
        const pid = Number(v.prompt_id);
        if (!pid || seenPid.has(pid)) return;
        const match = scriptPromptsPool.find((pr) => Number(pr.id) === pid);
        if (match) { seenPid.add(pid); recentVideoScriptPrompts.push(match); }
      });

      const globalActiveScript = [...scriptPromptsPool]
        .filter((pr) => Number(pr?.is_active ?? 1) === 1 || pr?.is_active === true)
        .sort((a, b) => Number(b.version || 0) - Number(a.version || 0))[0];

      const basePrompt = savedScriptPrompts[0] || recentVideoScriptPrompts[0] || globalActiveScript || scriptPromptsPool[0] || prompts[0] || null;
      const basePromptsList = savedScriptPrompts.length > 0 ? savedScriptPrompts : basePrompt ? [basePrompt] : [];
      const usedProdPrompt = savedScriptPrompts.length > 0 || recentVideoScriptPrompts.length > 0;

      const recentSummaries = prodVideos.slice(0, 8).map((v, idx) => {
        const cap = String(v.title_caption || v.title || "").trim();
        const hook = String(v.hook_text || "").trim();
        const bodyStart = String(v.script_body || "").trim().slice(0, 80);
        if (!cap && !hook && !bodyStart) return null;
        return `- Kịch bản cũ #${idx + 1}: ${cap ? `Tiêu đề "${cap}"` : ""}${hook ? ` | Hook "${hook}"` : ""}${bodyStart ? ` | Mở đầu "${bodyStart}..."` : ""}`;
      }).filter(Boolean);

      const chosenAngle = SCRIPT_ANGLES[prodVideos.length % SCRIPT_ANGLES.length];
      const antiDupNote = [
        "\n\n[YÊU CẦU ĐỔI MỚI NỘI DUNG — BẮT BUỘC]",
        `Hãy viết theo góc tiếp cận: ${chosenAngle}.`,
        recentSummaries.length > 0
          ? `TUYỆT ĐỐI KHÔNG lặp lại Hook, câu mở đầu, tiêu đề hoặc cấu trúc giống các kịch bản đã tạo dưới đây:\n${recentSummaries.join("\n")}`
          : "Tạo Hook 3s đầu thật khác biệt, tự nhiên và cuốn hút.",
      ].join("\n");

      const cloneWithAntiDup = (pr) => (pr ? { ...pr, user_template: `${String(pr.user_template || "").trim()}${antiDupNote}` } : null);

      const aiRes = await aiApi.generateScript({
        product: prod,
        hashtags_used: tagText,
        prompt: cloneWithAntiDup(basePrompt),
        prompts: basePromptsList.map(cloneWithAntiDup).filter(Boolean),
        previous_hooks: prodVideos.slice(0, 8).map((v) => String(v.hook_text || "").trim()).filter(Boolean),
        angle: chosenAngle,
      });
      const d = aiRes?.data || {};
      await d1Api.create("videos", {
        product_id: Number(prod.id),
        prompt_id: basePrompt?.id ? Number(basePrompt.id) : null,
        title_caption: d.title_caption || `Kịch bản AI — ${prod.title || prod.name || `SP #${prod.id}`}`,
        hashtags_used: d.hashtags_used || tagText || "",
        status: "draft",
        hook_text: d.hook_text || "",
        script_body: d.script_body || "",
        cta_text: d.cta_text || "",
        script_notes: d.script_notes || "",
        thumbnail_url: "",
      });
      await loadAllData();
      navigateTo(`prod-${prod.id}-scripts`);
      const angleShort = chosenAngle.split("—")[0].trim();
      const promptHint = usedProdPrompt
        ? `Prompt kịch bản "${basePrompt?.name || `#${basePrompt?.id}`}" · ${angleShort}`
        : basePrompt
        ? `Prompt mặc định "${basePrompt.name || `#${basePrompt.id}`}" · ${angleShort}`
        : angleShort;
      notify(d.note ? `Đã tạo kịch bản mới (${d.note} · ${promptHint})` : `Đã tạo kịch bản mới (${d.provider || "AI"} · ${promptHint})!`, "success");
    } catch (err) {
      notify(err.message || "Lỗi tạo kịch bản AI mới", "error");
    } finally {
      setCreatingScript(false);
    }
  }, [creatingScript, products, prompts, videos, prodPromptsMap, notify, loadAllData, navigateTo]);

  const handleScheduleScript = useCallback(async (videoId, scheduledAt, prodId) => {
    if (!videoId) return notify("Vui lòng chọn 1 kịch bản để lên lịch", "warning");
    try {
      await d1Api.update("videos", Number(videoId), { status: "scheduled", scheduled_at: scheduledAt || null });
      setScheduleModal(null);
      setViewerItem(null);
      await loadAllData();
      if (prodId != null) navigateTo(`prod-${prodId}-videos`);
      notify("Đã đưa kịch bản vào Video & Lịch đăng!", "success");
    } catch (err) {
      notify(err.message || "Lỗi lên lịch video", "error");
    }
  }, [notify, loadAllData, navigateTo]);

  const openScheduleForProduct = useCallback((prodId, prodName) => {
    const drafts = videos.filter((v) => String(v.product_id) === String(prodId) && String(v?.status || "").toLowerCase() === "draft");
    setScheduleModal({ prodId, prodName, selectedVideoId: drafts[0]?.id || "", scheduledAt: getDefaultScheduleInput() });
  }, [videos]);

  const renderTabContent = (key) => {
    if (key === "dashboard") return <DashboardTab stats={dashboardStats} />;
    if (key === "ai_studio") {
      return (
        <AiStudioWindow
          prompts={prompts}
          onNotify={notify}
          onRefreshData={loadAllData}
          onCreatePrompt={async (payload) => { await d1Api.create("prompts", payload); notify("Đã thêm Prompt mới cho AI!"); await loadAllData(); }}
          onUpdatePrompt={async (id, payload) => { await d1Api.update("prompts", id, payload); notify(`Đã cập nhật Prompt #${id}`); await loadAllData(); }}
          onDeletePrompt={async (id) => { await d1Api.remove("prompts", id); notify(`Đã xóa Prompt #${id}`); await loadAllData(); }}
        />
      );
    }
    if (key === "products") {
      return (
        <ProductsTab
          items={products}
          products={products}
          hashtags={hashtags}
          onCreate={async ({ productPayload, hashtagIds, images }) => {
            const res = await d1Api.create("products", productPayload);
            if (res.data?.id) {
              if (Array.isArray(hashtagIds) && hashtagIds.length > 0) await d1Api.syncProductHashtags(res.data.id, hashtagIds);
              if (Array.isArray(images) && images.length > 0) await d1Api.syncProductImages(res.data.id, images);
            }
            await loadAllData();
            if (res?.data?.id) {
              void autoEnrichProductAfterCreate({
                productId: res.data.id,
                productPayload,
                existingImages: Array.isArray(images) ? images : [],
                onNotify: notify,
                onRefresh: loadAllData,
              });
            } else {
              notify("Đã thêm sản phẩm mới!");
            }
          }}
          onUpdate={async ({ id, productPayload, images }) => {
            await d1Api.update("products", id, productPayload);
            if (Array.isArray(images)) await d1Api.syncProductImages(id, images);
            notify(`Đã cập nhật sản phẩm #${id}`);
            await loadAllData();
          }}
          onDelete={async (id) => { await d1Api.remove("products", id); notify(`Đã xóa sản phẩm #${id}`); await loadAllData(); }}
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
            if (res?.data?.id && Array.isArray(images) && images.length > 0) {
              try { await d1Api.syncVideoImages(res.data.id, images); } catch (err) { notify(`Đã lưu kịch bản nhưng lỗi lưu bộ ảnh (${err.message})`, "warning"); }
            }
            notify("Đã lưu lịch Kịch bản / Video!");
            await loadAllData();
          }}
          onUpdate={async (id, payload, images) => {
            await d1Api.update("videos", id, payload);
            if (Array.isArray(images)) {
              try { await d1Api.syncVideoImages(id, images); } catch (err) { notify(`Đã cập nhật kịch bản nhưng lỗi lưu bộ ảnh (${err.message})`, "warning"); }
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

  const anyVisibleWindow = (expOpen && !expWin.minimized) || windows.some((w) => !w.minimized);
  const expIsActive = expOpen && !expWin.minimized && expWin.z === maxZ;

  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <div
        className={`winexp-root style-${osStyle}${isDark ? " is-dark" : ""}${perfFlat ? " perf-flat" : ""}`}
        style={{ "--desk-ui-scale": uiScale }}
      >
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

        {expOpen && !expWin.minimized && (
          <ExplorerWindow
            expWin={expWin}
            osStyle={osStyle}
            fsMap={fsMap}
            productsCount={products.length}
            tabs={tabs}
            setTabs={setTabs}
            activeTab={activeTab}
            activeTabId={activeTabId}
            setActiveTabId={setActiveTabId}
            currentFolderId={currentFolderId}
            navigateTo={navigateTo}
            search={search}
            setSearch={setSearch}
            viewMode={viewMode}
            setViewMode={setViewMode}
            groupBy={groupBy}
            setGroupBy={setGroupBy}
            collapsedGroups={collapsedGroups}
            setCollapsedGroups={setCollapsedGroups}
            splitOpen={splitOpen}
            setSplitOpen={setSplitOpen}
            activePane={activePane}
            setActivePane={setActivePane}
            rightFolderId={rightFolderId}
            setRightFolderId={setRightFolderId}
            rightSelectedId={rightSelectedId}
            setRightSelectedId={setRightSelectedId}
            showPreview={showPreview}
            setShowPreview={setShowPreview}
            selectedItem={selectedItem}
            handleOpenItem={handleOpenItem}
            openWindow={openWindow}
            setAiConfigOpen={setAiConfigOpen}
            activeProduct={activeProduct}
            is24hFolder={is24hFolder}
            creatingScript={creatingScript}
            handleCreateNewAiScript={handleCreateNewAiScript}
            handleRunDue24h={handleRunDue24h}
            prodPromptsMap={prodPromptsMap}
            setPromptPickerProd={setPromptPickerProd}
            openScheduleForProduct={openScheduleForProduct}
            focusExplorer={focusExplorer}
            closeWindow={closeWindow}
            toggleMinWindow={toggleMinWindow}
            toggleMaxWindow={toggleMaxWindow}
            startDrag={startDrag}
            startResize={startResize}
          />
        )}

        <FloatingWindows
          windows={windows}
          osStyle={osStyle}
          focusWindow={focusWindow}
          toggleMaxWindow={toggleMaxWindow}
          toggleMinWindow={toggleMinWindow}
          closeWindow={closeWindow}
          startDrag={startDrag}
          startResize={startResize}
          renderTabContent={(key) => <ErrorBoundary name={key}>{renderTabContent(key)}</ErrorBoundary>}
        />

        <Taskbar
          expOpen={expOpen}
          expWin={expWin}
          expIsActive={expIsActive}
          toggleExplorerButton={toggleExplorerButton}
          tbOrder={tbOrder}
          windows={windows}
          maxZ={maxZ}
          dragTbKey={dragTbKey}
          setDragTbKey={setDragTbKey}
          setTbOrder={setTbOrder}
          openWindow={openWindow}
          toggleMinWindow={toggleMinWindow}
          focusWindow={focusWindow}
          tileAllWindows={tileAllWindows}
          openSwitcher={openSwitcher}
          minimizeAllWindows={minimizeAllWindows}
          stylePopOpen={stylePopOpen}
          setStylePopOpen={setStylePopOpen}
          setCtxMenu={setCtxMenu}
          autopilotMode={autopilotMode}
          onChangeAutopilotMode={handleChangeAutopilotMode}
          clockText={clockText}
        />

        <Overlays
          ctxMenu={ctxMenu}
          setCtxMenu={setCtxMenu}
          expOpen={expOpen}
          expWin={expWin}
          windows={windows}
          focusExplorer={focusExplorer}
          openWindow={openWindow}
          toggleMinWindow={toggleMinWindow}
          toggleMaxWindow={toggleMaxWindow}
          closeWindow={closeWindow}
          setExpOpen={setExpOpen}
          setWindows={setWindows}
          stylePopOpen={stylePopOpen}
          osStyle={osStyle}
          setOsStyle={setOsStyle}
          uiScale={uiScale}
          setUiScale={setUiScale}
          perfFlat={perfFlat}
          setPerfFlat={setPerfFlat}
          isDark={isDark}
          toggleColorMode={toggleColorMode}
          loadAllData={loadAllData}
          notify={notify}
          switcher={switcher}
          setSwitcher={setSwitcher}
          commitSwitcher={commitSwitcher}
        />

        <ScheduleScriptModal
          scheduleModal={scheduleModal}
          setScheduleModal={setScheduleModal}
          videos={videos}
          handleScheduleScript={handleScheduleScript}
        />

        <PromptPickerModal
          promptPickerProd={promptPickerProd}
          setPromptPickerProd={setPromptPickerProd}
          prompts={prompts}
          prodPromptsMap={prodPromptsMap}
          setProdPromptsMap={setProdPromptsMap}
          openWindow={openWindow}
          navigateTo={navigateTo}
          notify={notify}
        />

        <FileViewerModal
          viewerItem={viewerItem}
          setViewerItem={setViewerItem}
          setScheduleModal={setScheduleModal}
          openWindow={openWindow}
          notify={notify}
        />

        <AdminKeyDialog open={adminKeyOpen} onClose={() => setAdminKeyOpen(false)} onSaved={() => window.location.reload()} />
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
