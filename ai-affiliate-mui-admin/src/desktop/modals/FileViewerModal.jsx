import React from "react";
import { getDefaultScheduleInput } from "../utils/desktopHelpers.js";

export default function FileViewerModal({
  viewerItem,
  setViewerItem,
  setScheduleModal,
  openWindow,
  notify,
}) {
  if (!viewerItem) return null;
  return (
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
  );
}
