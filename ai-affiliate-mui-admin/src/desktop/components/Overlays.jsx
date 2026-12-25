import React from "react";

export default function Overlays({
  ctxMenu,
  setCtxMenu,
  expOpen,
  expWin,
  windows,
  focusExplorer,
  openWindow,
  toggleMinWindow,
  toggleMaxWindow,
  closeWindow,
  setExpOpen,
  setWindows,
  stylePopOpen,
  osStyle,
  setOsStyle,
  uiScale,
  setUiScale,
  perfFlat,
  setPerfFlat,
  isDark,
  toggleColorMode,
  loadAllData,
  notify,
  switcher,
  setSwitcher,
  commitSwitcher,
}) {
  return (
    <>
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

          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
            <span style={{ fontSize: 12 }}>Dữ liệu D1</span>
            <button
              type="button"
              className="winexp-pop-btn"
              style={{ minWidth: 80 }}
              onClick={() => {
                loadAllData();
                notify("Đã đồng bộ dữ liệu mới nhất!");
              }}
            >
              ↻ Làm mới
            </button>
          </div>
        </div>
      )}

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
    </>
  );
}
