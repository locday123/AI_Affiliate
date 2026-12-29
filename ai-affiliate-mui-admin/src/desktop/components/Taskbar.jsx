import React, { useState } from "react";
import { DESKTOP_VERSION, WIN_MAP } from "../constants.js";

export default function Taskbar({
  expOpen,
  expWin,
  expIsActive,
  toggleExplorerButton,
  tbOrder,
  windows,
  maxZ,
  dragTbKey,
  setDragTbKey,
  setTbOrder,
  openWindow,
  toggleMinWindow,
  focusWindow,
  tileAllWindows,
  openSwitcher,
  minimizeAllWindows,
  stylePopOpen,
  setStylePopOpen,
  setCtxMenu,
  autopilotMode = "hybrid",
  onChangeAutopilotMode,
  clockText,
}) {
  const [toolsOpen, setToolsOpen] = useState(false);
  const modeDotColor =
    autopilotMode === "full_auto" ? "#10b981" : autopilotMode === "manual_only" ? "#f59e0b" : "#3b82f6";

  return (
    <div className="winexp-taskbar">
      <div className="winexp-tb-left">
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
        <button
          type="button"
          className={`winexp-icon-btn${toolsOpen ? " active" : ""}`}
          title={toolsOpen ? "Ẩn thanh công cụ nhanh" : `Hiện thanh công cụ nhanh (Chế độ: ${autopilotMode})`}
          onClick={() => setToolsOpen((v) => !v)}
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 5,
            padding: "0 8px",
            height: 28,
            fontSize: 12,
            fontWeight: 700,
          }}
        >
          <span
            style={{
              width: 7,
              height: 7,
              borderRadius: "50%",
              background: modeDotColor,
              display: "inline-block",
              flexShrink: 0,
            }}
          />
          <span>{toolsOpen ? "›" : "‹"}</span>
        </button>

        {toolsOpen && (
          <div style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
        <div
          className="hide-sm"
          title="Chế độ điều hành: Auto (AI tự chạy) · Hybrid (AI + Tay) · Manual (Chỉ chạy tay)"
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 2,
            padding: 2,
            borderRadius: 8,
            border: "1px solid var(--border)",
            background: "var(--bg)",
          }}
        >
          {[
            { key: "full_auto", label: "Auto", color: "#10b981" },
            { key: "hybrid", label: "Hybrid", color: "#3b82f6" },
            { key: "manual_only", label: "Manual", color: "#f59e0b" },
          ].map((m) => {
            const active = autopilotMode === m.key;
            return (
              <button
                key={m.key}
                type="button"
                onClick={() => onChangeAutopilotMode?.(m.key)}
                style={{
                  border: "none",
                  cursor: "pointer",
                  fontSize: 10.5,
                  fontWeight: active ? 700 : 500,
                  padding: "3px 7px",
                  borderRadius: 6,
                  background: active ? m.color : "transparent",
                  color: active ? "#fff" : "var(--muted)",
                  transition: "all 0.15s ease",
                  whiteSpace: "nowrap",
                }}
              >
                {m.label}
              </button>
            );
          })}
        </div>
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
          </div>
        )}
        <span
          className="hide-sm"
          style={{
            fontSize: 10.5,
            fontWeight: 700,
            padding: "3px 7px",
            borderRadius: 6,
            border: "1px solid var(--border)",
            background: "var(--bg)",
            color: "var(--muted)",
            whiteSpace: "nowrap",
          }}
          title="Phiên bản UI Desktop"
        >
          Desktop {DESKTOP_VERSION}
        </span>
        <div className="winexp-clock hide-sm">
          <span style={{ fontWeight: 600 }}>{clockText.time}</span>
          <span className="winexp-clock-date">{clockText.date}</span>
        </div>
      </div>
    </div>
  );
}
