import React from "react";
import { getVideoLabel } from "../utils/desktopHelpers.js";

export default function ScheduleScriptModal({
  scheduleModal,
  setScheduleModal,
  videos,
  handleScheduleScript,
}) {
  if (!scheduleModal) return null;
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
}
