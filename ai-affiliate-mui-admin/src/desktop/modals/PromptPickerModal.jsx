import React from "react";
import { isImagePrompt } from "../utils/desktopHelpers.js";

export default function PromptPickerModal({
  promptPickerProd,
  setPromptPickerProd,
  prompts,
  prodPromptsMap,
  setProdPromptsMap,
  openWindow,
  navigateTo,
  notify,
}) {
  if (!promptPickerProd) return null;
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
}
