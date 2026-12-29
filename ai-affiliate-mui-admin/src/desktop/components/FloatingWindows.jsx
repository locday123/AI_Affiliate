import React from "react";
import { WIN_MAP } from "../constants.js";
import { ADMIN_VERSION } from "../../services/config.js";
import WindowResizeHandles from "./WindowResizeHandles.jsx";

export function WinControls({ winKey, isMaximized, osStyle, onClose, onMin, onMax }) {
  if (osStyle === "macos") {
    return (
      <div className="mac-dots">
        <button type="button" className="mac-dot" style={{ background: "#ef4444" }} title="Đóng" onClick={() => onClose(winKey)} />
        <button type="button" className="mac-dot" style={{ background: "#f59e0b" }} title="Thu gọn" onClick={() => onMin(winKey)} />
        <button type="button" className="mac-dot" style={{ background: "#10b981" }} title="Phóng to" onClick={() => onMax(winKey)} />
      </div>
    );
  }
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 2 }}>
      <button type="button" className="winexp-win-btn" title="Thu gọn" onClick={() => onMin(winKey)}>─</button>
      <button type="button" className="winexp-win-btn" title="Phóng to / Khôi phục" onClick={() => onMax(winKey)}>{isMaximized ? "❐" : "□"}</button>
      <button type="button" className="winexp-win-btn close" title="Đóng" onClick={() => onClose(winKey)}>✕</button>
    </div>
  );
}

export default function FloatingWindows({
  windows,
  osStyle,
  focusWindow,
  toggleMaxWindow,
  toggleMinWindow,
  closeWindow,
  startDrag,
  startResize,
  renderTabContent,
}) {
  return windows
    .filter((w) => !w.minimized)
    .map((w) => {
      const def = WIN_MAP[w.key];
      if (!def) return null;
      return (
        <div
          key={w.key}
          className={`winexp-float-win${w.maximized ? " is-max" : ""}`}
          style={{ left: w.left, top: w.top, width: w.width, height: w.height, zIndex: w.z }}
          onMouseDown={() => focusWindow(w.key)}
        >
          <div
            className="winexp-float-hdr"
            onDoubleClick={() => toggleMaxWindow(w.key)}
            onMouseDown={(e) => {
              if (w.maximized || e.target.closest("button")) return;
              startDrag(w.key, e.clientX, e.clientY, w.left, w.top);
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12.5, fontWeight: 600 }}>
              {osStyle === "macos" && (
                <WinControls
                  winKey={w.key}
                  isMaximized={w.maximized}
                  osStyle={osStyle}
                  onClose={closeWindow}
                  onMin={toggleMinWindow}
                  onMax={toggleMaxWindow}
                />
              )}
              <span>{def.icon}</span>
              <span>{def.label} — UI {ADMIN_VERSION}</span>
            </div>
            {osStyle !== "macos" ? (
              <WinControls
                winKey={w.key}
                isMaximized={w.maximized}
                osStyle={osStyle}
                onClose={closeWindow}
                onMin={toggleMinWindow}
                onMax={toggleMaxWindow}
              />
            ) : (
              <span style={{ fontSize: 11, color: "var(--muted)" }}>UI {ADMIN_VERSION}</span>
            )}
          </div>
          <div className="winexp-float-body">{renderTabContent(w.key)}</div>
          <WindowResizeHandles
            winKey={w.key}
            rect={w}
            disabled={Boolean(w.maximized)}
            onStartResize={startResize}
          />
        </div>
      );
    });
}
