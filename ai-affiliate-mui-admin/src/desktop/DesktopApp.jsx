import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Alert, CssBaseline, Snackbar, ThemeProvider } from "@mui/material";

import { createAppTheme, getSavedColorMode, saveColorMode } from "../theme.js";
import { d1Api } from "../services/d1Api.js";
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
  { key: "dashboard", label: "Tổng quan", icon: "📊", maxable: true, defaultOpen: true, box: { left: 22, top: 18, width: 920, height: 560 } },
  { key: "products", label: "Sản phẩm", icon: "📦", maxable: true, defaultOpen: false, box: { left: 56, top: 34, width: 1060, height: 610 } },
  { key: "hashtags", label: "Hashtags", icon: "🏷️", maxable: true, defaultOpen: false, box: { left: 90, top: 48, width: 860, height: 540 } },
  { key: "prompts", label: "Prompts", icon: "✨", maxable: true, defaultOpen: false, box: { left: 118, top: 56, width: 920, height: 570 } },
  { key: "videos", label: "Kịch bản & Video", icon: "🎬", maxable: true, defaultOpen: false, box: { left: 74, top: 28, width: 1120, height: 630 } },
  { key: "logs", label: "Nhật ký đăng", icon: "📜", maxable: true, defaultOpen: false, box: { left: 136, top: 64, width: 920, height: 540 } },
];

const TB_ORDER_KEY = "aff_desk_react_tb_order";
const STYLE_KEY = "aff_desk_react_style";
const SCALE_KEY = "aff_desk_react_scale";
const PERF_KEY = "aff_desk_react_perf";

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

function isExecutedSuccessVideoRecord(vid) {
  const status = String(vid?.status || "").toLowerCase();
  return status === "pending_approval" || status === "published";
}

function isWaitingVideoRecord(vid) {
  const status = String(vid?.status || "").toLowerCase();
  return status === "scheduled" || status === "draft" || status === "generating";
}

function loadOrder() {
  const defOrder = WIN_DEFS.map((d) => d.key);
  try {
    const saved = JSON.parse(localStorage.getItem(TB_ORDER_KEY) || "[]");
    if (!Array.isArray(saved) || !saved.length) return defOrder;
    const valid = saved.filter((k) => defOrder.includes(k));
    const missing = defOrder.filter((k) => !valid.includes(k));
    return [...valid, ...missing];
  } catch {
    return defOrder;
  }
}

export default function DesktopApp() {
  // === 100% REAL UI v57 STATE & DATA LOADERS ===
  const [colorMode, setColorMode] = useState(() => getSavedColorMode());
  const [aiConfigOpen, setAiConfigOpen] = useState(false);
  const [products, setProducts] = useState([]);
  const [hashtags, setHashtags] = useState([]);
  const [prompts, setPrompts] = useState([]);
  const [videos, setVideos] = useState([]);
  const [logs, setLogs] = useState([]);
  const [auto24hConfig, setAuto24hConfig] = useState({
    enabled: true,
    daily_video_limit: 6,
    slots_text: "08:30,11:30,14:30,17:30,20:00,21:30",
    min_gap_minutes: 90,
  });
  const [toast, setToast] = useState({ open: false, message: "", severity: "success" });

  const isDark = colorMode === "dark";
  const theme = useMemo(() => createAppTheme(colorMode), [colorMode]);

  const notify = useCallback((message, severity = "success") => {
    setToast({ open: true, message, severity });
  }, []);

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
      setProducts(pRes.data || []);
      setHashtags(hRes.data || []);
      setPrompts(prRes?.data || []);
      setVideos(vRes.data || []);
      setLogs(lRes.data || []);
      if (cfgRes?.data) setAuto24hConfig(cfgRes.data);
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
      products: products.length,
      hashtags: hashtags.length,
      pendingVideos: pendingVideos.length,
      totalCreatedVideos: executedSuccessVideos.length,
      todayCreatedVideos: todayExecutedVideos.length,
    };
  }, [products.length, hashtags.length, videos]);

  const toggleColorMode = useCallback(() => {
    setColorMode((prev) => {
      const next = prev === "light" ? "dark" : "light";
      saveColorMode(next);
      return next;
    });
  }, []);

  // === WEB-OS DESKTOP WINDOW MANAGER ===
  const zCounterRef = useRef(100);
  const [wins, setWins] = useState(() => {
    const vw = typeof window !== "undefined" ? window.innerWidth : 1280;
    const vh = typeof window !== "undefined" ? window.innerHeight : 760;
    const map = {};
    WIN_DEFS.forEach((d, idx) => {
      const w = Math.min(d.box.width, vw - 24);
      const h = Math.min(d.box.height, vh - 82);
      map[d.key] = {
        open: Boolean(d.defaultOpen),
        min: false,
        max: false,
        left: Math.max(8, Math.min(vw - w - 8, d.box.left)),
        top: Math.max(8, Math.min(vh - 140, d.box.top)),
        width: w,
        height: h,
        z: 100 + idx,
      };
    });
    return map;
  });
  const [focusedKey, setFocusedKey] = useState("dashboard");
  const [tbOrder, setTbOrder] = useState(() => loadOrder());
  const [dragKey, setDragKey] = useState(null);
  const [dragOverKey, setDragOverKey] = useState(null);
  const [ctx, setCtx] = useState(null); // { key, x, y }
  const [popOpen, setPopOpen] = useState(false);
  const [osStyle, setOsStyle] = useState(() => {
    try { return localStorage.getItem(STYLE_KEY) || "macos"; } catch { return "macos"; }
  });
  const [uiScale, setUiScale] = useState(() => {
    try { return localStorage.getItem(SCALE_KEY) || "1"; } catch { return "1"; }
  });
  const [perfFlat, setPerfFlat] = useState(() => {
    try { return localStorage.getItem(PERF_KEY) === "1"; } catch { return false; }
  });
  const [swState, setSwState] = useState({ open: false, ids: [], idx: 0 });
  const [clock, setClock] = useState({ time: "--:--", date: "--/--" });

  useEffect(() => {
    const tick = () => {
      const now = new Date();
      const pad = (n) => String(n).padStart(2, "0");
      setClock({
        time: `${pad(now.getHours())}:${pad(now.getMinutes())}`,
        date: `${pad(now.getDate())}/${pad(now.getMonth() + 1)}`,
      });
    };
    tick();
    const t = setInterval(tick, 30000);
    return () => clearInterval(t);
  }, []);

  const focusWin = useCallback((key) => {
    const z = ++zCounterRef.current;
    setWins((prev) => ({
      ...prev,
      [key]: { ...prev[key], open: true, min: false, z },
    }));
    setFocusedKey(key);
  }, []);

  const minWin = useCallback((key) => {
    setWins((prev) => ({
      ...prev,
      [key]: { ...prev[key], open: false, min: true },
    }));
  }, []);

  const closeWin = useCallback((key) => {
    setWins((prev) => ({
      ...prev,
      [key]: { ...prev[key], open: false, min: false, max: false },
    }));
  }, []);

  const toggleMax = useCallback((key) => {
    const z = ++zCounterRef.current;
    setWins((prev) => ({
      ...prev,
      [key]: { ...prev[key], open: true, min: false, max: !prev[key].max, z },
    }));
    setFocusedKey(key);
  }, []);

  const toggleWin = useCallback(
    (key) => {
      const w = wins[key];
      if (!w) return;
      if (w.min || !w.open) focusWin(key);
      else if (focusedKey === key) minWin(key);
      else focusWin(key);
    },
    [wins, focusedKey, focusWin, minWin]
  );

  const tileOpen = useCallback(() => {
    const openKeys = WIN_DEFS.map((d) => d.key).filter((k) => wins[k]?.open);
    if (!openKeys.length) return;
    const cols = openKeys.length === 1 ? 1 : openKeys.length <= 4 ? 2 : 3;
    const rows = Math.ceil(openKeys.length / cols);
    const pad = 10;
    const w = Math.max(340, Math.floor((window.innerWidth - pad * (cols + 1)) / cols));
    const h = Math.max(240, Math.floor((window.innerHeight - 66 - pad * (rows + 1)) / rows));
    setWins((prev) => {
      const next = { ...prev };
      openKeys.forEach((k, i) => {
        const r = Math.floor(i / cols);
        const c = i % cols;
        next[k] = {
          ...next[k],
          max: false,
          left: pad + c * (w + pad),
          top: pad + r * (h + pad),
          width: w,
          height: h,
        };
      });
      return next;
    });
  }, [wins]);

  const startDrag = (e, key) => {
    if (e.target.closest("button") || wins[key]?.max) return;
    const sx = e.clientX;
    const sy = e.clientY;
    const initL = wins[key].left;
    const initT = wins[key].top;
    focusWin(key);
    const onMove = (ev) => {
      setWins((prev) => ({
        ...prev,
        [key]: {
          ...prev[key],
          left: Math.max(0, Math.min(window.innerWidth - 140, initL + (ev.clientX - sx))),
          top: Math.max(0, Math.min(window.innerHeight - 90, initT + (ev.clientY - sy))),
        },
      }));
    };
    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  // Visual Alt+Q switcher
  const openOrStepSwitcher = useCallback(
    (step = 1) => {
      const ids = WIN_DEFS.map((d) => d.key).filter((k) => wins[k]?.open || wins[k]?.min);
      if (!ids.length) return;
      if (ids.length === 1) {
        focusWin(ids[0]);
        return;
      }
      setSwState((prev) => {
        if (!prev.open) {
          const cur = ids.indexOf(focusedKey);
          return { open: true, ids, idx: cur >= 0 ? (cur + step + ids.length) % ids.length : 0 };
        }
        return { ...prev, ids, idx: (prev.idx + step + ids.length) % ids.length };
      });
    },
    [wins, focusedKey, focusWin]
  );

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.altKey && !e.ctrlKey && !e.metaKey && (e.code === "KeyQ" || e.code === "Backquote")) {
        e.preventDefault();
        openOrStepSwitcher(e.shiftKey ? -1 : 1);
        return;
      }
      if (!swState.open) return;
      if (e.key === "Escape") setSwState({ open: false, ids: [], idx: 0 });
      else if (e.key === "Enter") {
        const tid = swState.ids[swState.idx];
        setSwState({ open: false, ids: [], idx: 0 });
        if (tid) focusWin(tid);
      } else if (e.key === "ArrowRight") openOrStepSwitcher(1);
      else if (e.key === "ArrowLeft") openOrStepSwitcher(-1);
    };
    const onKeyUp = (e) => {
      if (swState.open && (e.key === "Alt" || e.code === "AltLeft" || e.code === "AltRight")) {
        const tid = swState.ids[swState.idx];
        setSwState({ open: false, ids: [], idx: 0 });
        if (tid) focusWin(tid);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, [swState, openOrStepSwitcher, focusWin]);

  const handleTbDrop = (targetKey) => {
    if (!dragKey || dragKey === targetKey) return;
    setTbOrder((prev) => {
      const next = [...prev];
      const from = next.indexOf(dragKey);
      const to = next.indexOf(targetKey);
      next.splice(from, 1);
      next.splice(to, 0, dragKey);
      try { localStorage.setItem(TB_ORDER_KEY, JSON.stringify(next)); } catch {}
      return next;
    });
    setDragKey(null);
    setDragOverKey(null);
  };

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
          items={videos}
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
          onRunDueNow={async () => {
            const res = await d1Api.runScheduledNow(null, { ignoreScheduleTime: true });
            const count = res?.data?.total_videos_updated ?? 0;
            const created = res?.data?.auto_plan?.created_count ?? 0;
            notify(count > 0 || created > 0 ? `Đã tạo ${created} lịch mới & chạy ${count} mục tới giờ!` : "Chưa có mục nào tới ngày & giờ chạy");
            await loadAllData();
          }}
        />
      );
    }
    if (key === "logs") return <LogsTab items={logs} />;
    return null;
  };

  const orderedDefs = tbOrder.map((k) => WIN_DEFS.find((d) => d.key === k)).filter(Boolean);

  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <div
        className={`desk-root${isDark ? " is-dark" : ""} style-${osStyle}${perfFlat ? " perf-flat" : ""}`}
        style={{ "--desk-ui-scale": uiScale }}
        onClick={() => {
          if (ctx) setCtx(null);
          if (popOpen) setPopOpen(false);
        }}
      >
        <div className="desk-watermark">
          <strong>AI Affiliate Studio — Desktop OS</strong>
          <span>Full UI v57 · Alt + Q chuyển cửa sổ</span>
        </div>

        {/* FLOATING WINDOWS WITH 100% REAL UI v57 COMPONENTS */}
        {WIN_DEFS.map((def) => {
          const w = wins[def.key];
          if (!w || !w.open) return null;
          return (
            <section
              key={def.key}
              className={`desk-win${focusedKey === def.key ? " focused" : ""}${w.max ? " maximized" : ""}${osStyle === "win11" ? " os-win11" : ""}`}
              style={{
                left: w.left,
                top: w.top,
                width: w.width,
                height: w.height,
                zIndex: w.z,
              }}
              onPointerDown={() => focusWin(def.key)}
            >
              <header
                className="desk-win-head"
                onPointerDown={(e) => startDrag(e, def.key)}
                onDoubleClick={() => toggleMax(def.key)}
              >
                <div className="desk-win-title">
                  <span>{def.icon}</span>
                  <span>{def.label}</span>
                </div>
                <div className="desk-win-btns">
                  <button type="button" className="desk-ctrl min" title="Thu nhỏ" onClick={() => minWin(def.key)}>−</button>
                  <button type="button" className="desk-ctrl max" title="Phóng to / Khôi phục" onClick={() => toggleMax(def.key)}>⤢</button>
                  <button type="button" className="desk-ctrl close" title="Đóng" onClick={() => closeWin(def.key)}>×</button>
                </div>
              </header>
              <div className="desk-win-body">{renderTabContent(def.key)}</div>
            </section>
          );
        })}

        {/* TASKBAR */}
        <nav className="desk-taskbar" onClick={(e) => e.stopPropagation()}>
          <div className="desk-tb-group">
            <button type="button" className="desk-tb-btn" title="Xếp gọn cửa sổ" onClick={tileOpen}>⊞</button>
            <button type="button" className="desk-tb-btn" title="Chuyển cửa sổ (Alt+Q)" onClick={() => openOrStepSwitcher(1)}>⇄</button>
            <button
              type="button"
              className="desk-tb-btn"
              title="Thu nhỏ tất cả"
              onClick={() => WIN_DEFS.forEach((d) => { if (wins[d.key]?.open) minWin(d.key); })}
            >_</button>
          </div>

          <div className="desk-tb-group desk-tb-center">
            {orderedDefs.map((def) => {
              const w = wins[def.key];
              return (
                <button
                  key={def.key}
                  type="button"
                  draggable
                  className={`desk-tb-btn${w.open ? " open" : ""}${w.min ? " min" : ""}${w.open && focusedKey === def.key ? " focused" : ""}${dragKey === def.key ? " dragging" : ""}${dragOverKey === def.key ? " drag-over" : ""}`}
                  onClick={() => { setCtx(null); toggleWin(def.key); }}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    setCtx({ key: def.key, x: Math.max(8, Math.min(window.innerWidth - 198, e.clientX - 60)), y: Math.max(8, e.clientY - 148) });
                  }}
                  onDragStart={() => setDragKey(def.key)}
                  onDragEnd={() => { setDragKey(null); setDragOverKey(null); }}
                  onDragOver={(e) => { e.preventDefault(); if (dragKey && dragKey !== def.key) setDragOverKey(def.key); }}
                  onDrop={() => handleTbDrop(def.key)}
                >
                  <span>{def.icon}</span>
                  <span>{def.label}</span>
                </button>
              );
            })}
          </div>

          <div className="desk-tb-group">
            <VersionsButton />
            <button type="button" className="desk-tb-btn" title="Cấu hình AI (D1)" onClick={() => setAiConfigOpen(true)}>⚙️</button>
            <button type="button" className="desk-tb-btn" title="Làm mới dữ liệu" onClick={() => { loadAllData(); notify("Đã đồng bộ dữ liệu mới nhất!"); }}>↻</button>
            <button type="button" className="desk-tb-btn" title="Giao diện & Tỉ lệ UI" onClick={() => setPopOpen((v) => !v)}>🎨</button>
            <button type="button" className="desk-tb-btn" title="Đổi Sáng / Tối" onClick={toggleColorMode}>{isDark ? "☀️" : "🌙"}</button>
            <button
              type="button"
              className="desk-tb-btn"
              title="Quay lại giao diện UI v57 gốc"
              onClick={() => { window.location.href = "/"; }}
            >↩ v57</button>
            <div className="desk-clock">
              <span>{clock.time}</span>
              <small>{clock.date}</small>
            </div>
          </div>
        </nav>

        {/* APPEARANCE POPOVER */}
        {popOpen && (
          <div className="desk-pop" onClick={(e) => e.stopPropagation()}>
            <div className="desk-pop-title">🎨 Giao diện Desktop OS</div>
            <div className="desk-pop-row">
              {[["macos", "🍎 macOS"], ["win11", "⊞ Win 11"], ["cps", "CPS"]].map(([val, lbl]) => (
                <button
                  key={val}
                  type="button"
                  className={`desk-chip${osStyle === val ? " active" : ""}`}
                  onClick={() => { setOsStyle(val); try { localStorage.setItem(STYLE_KEY, val); } catch {} }}
                >{lbl}</button>
              ))}
            </div>
            <div className="desk-pop-row">
              <span style={{ fontSize: 11, opacity: 0.72, marginRight: "auto", fontWeight: 600 }}>Tỉ lệ UI</span>
              {["0.9", "1", "1.1"].map((s) => (
                <button
                  key={s}
                  type="button"
                  className={`desk-chip${uiScale === s ? " active" : ""}`}
                  onClick={() => { setUiScale(s); try { localStorage.setItem(SCALE_KEY, s); } catch {} }}
                >{Math.round(Number(s) * 100)}%</button>
              ))}
            </div>
            <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 11.5, cursor: "pointer" }}>
              <input
                type="checkbox"
                checked={perfFlat}
                onChange={(e) => { setPerfFlat(e.target.checked); try { localStorage.setItem(PERF_KEY, e.target.checked ? "1" : "0"); } catch {} }}
              />
              Chế độ Mượt (tắt blur GPU)
            </label>
          </div>
        )}

        {/* TASKBAR RIGHT-CLICK MENU */}
        {ctx && (() => {
          const def = WIN_DEFS.find((d) => d.key === ctx.key);
          const w = wins[ctx.key];
          if (!def || !w) return null;
          return (
            <div className="desk-ctx" style={{ left: ctx.x, top: ctx.y }} onClick={(e) => e.stopPropagation()}>
              <div className="desk-ctx-head">{def.icon} {def.label}</div>
              <button type="button" className="desk-ctx-item" onClick={() => { w.open ? minWin(ctx.key) : focusWin(ctx.key); setCtx(null); }}>
                {w.open ? "— Thu nhỏ" : "↗ Mở ứng dụng"}
              </button>
              <button type="button" className="desk-ctx-item" onClick={() => { toggleMax(ctx.key); setCtx(null); }}>
                {w.max ? "⤡ Khôi phục kích thước" : "⤢ Phóng to"}
              </button>
              <button type="button" className="desk-ctx-item danger" disabled={!w.open && !w.min} onClick={() => { closeWin(ctx.key); setCtx(null); }}>
                ✕ Đóng ứng dụng
              </button>
              <button type="button" className="desk-ctx-item" onClick={() => { WIN_DEFS.forEach((d) => { if (d.key !== ctx.key) closeWin(d.key); }); setCtx(null); }}>
                ⊘ Đóng các ứng dụng khác
              </button>
            </div>
          );
        })()}

        {/* ALT+Q VISUAL SWITCHER */}
        {swState.open && (
          <div className="desk-sw-backdrop" onClick={() => setSwState({ open: false, ids: [], idx: 0 })}>
            <div className="desk-sw-bar" onClick={(e) => e.stopPropagation()}>
              {swState.ids.map((k, i) => {
                const def = WIN_DEFS.find((d) => d.key === k);
                if (!def) return null;
                return (
                  <button
                    key={k}
                    type="button"
                    className={`desk-sw-card${i === swState.idx ? " active" : ""}`}
                    onClick={() => { setSwState({ open: false, ids: [], idx: 0 }); focusWin(k); }}
                  >
                    <div className="desk-sw-head">
                      <span>{def.icon}</span>
                      <span>{def.label}</span>
                      {wins[k]?.min && <i className="desk-sw-dot" />}
                    </div>
                    <div className="desk-sw-mock"><span /><span /></div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* REAL UI v57 AI CONFIG DIALOG */}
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
