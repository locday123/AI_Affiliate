import React, { useRef, useState } from "react";
import { Paper } from "@mui/material";

const MIN_DIALOG_W = 360;
const MIN_DIALOG_H = 240;

/**
 * PaperComponent cho phép kéo thả (bằng .MuiDialogTitle-root) VÀ kéo co giãn
 * (cạnh phải, cạnh dưới, góc dưới-phải) cho mọi MUI Dialog.
 * Không cần cài thư viện ngoài.
 */
export default function DraggableDialogPaper(props) {
  const { sx, style, children, ...rest } = props;
  const paperRef = useRef(null);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [size, setSize] = useState(null); // { width, height } | null
  const dragRef = useRef(null);
  const resizeRef = useRef(null);

  const handleMouseDown = (e) => {
    const titleEl = e.target.closest(".MuiDialogTitle-root");
    if (!titleEl) return;
    if (e.target.closest("button, a, input, textarea, select, [role='button']")) return;
    if (e.button !== 0) return;

    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      originX: offset.x,
      originY: offset.y,
    };

    const onMove = (ev) => {
      if (!dragRef.current) return;
      const dx = ev.clientX - dragRef.current.startX;
      const dy = ev.clientY - dragRef.current.startY;
      setOffset({
        x: Math.max(-window.innerWidth + 160, Math.min(window.innerWidth - 160, dragRef.current.originX + dx)),
        y: Math.max(-window.innerHeight + 100, Math.min(window.innerHeight - 100, dragRef.current.originY + dy)),
      });
    };

    const onUp = () => {
      dragRef.current = null;
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };

    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  };

  const startResize = (dir, e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    const el = paperRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    resizeRef.current = {
      dir,
      startX: e.clientX,
      startY: e.clientY,
      origW: rect.width,
      origH: rect.height,
    };

    const onMove = (ev) => {
      const r = resizeRef.current;
      if (!r) return;
      const dx = ev.clientX - r.startX;
      const dy = ev.clientY - r.startY;
      const maxW = window.innerWidth - 24;
      const maxH = window.innerHeight - 24;
      let nextW = r.origW;
      let nextH = r.origH;
      if (r.dir.includes("e")) nextW = Math.max(MIN_DIALOG_W, Math.min(maxW, r.origW + dx));
      if (r.dir.includes("s")) nextH = Math.max(MIN_DIALOG_H, Math.min(maxH, r.origH + dy));
      setSize({ width: nextW, height: nextH });
    };

    const onUp = () => {
      resizeRef.current = null;
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };

    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  };

  return (
    <Paper
      ref={paperRef}
      {...rest}
      onMouseDown={handleMouseDown}
      style={{
        ...style,
        transform: `translate3d(${offset.x}px, ${offset.y}px, 0)`,
        ...(size
          ? {
              width: size.width,
              maxWidth: "none",
              height: size.height,
              maxHeight: "none",
            }
          : {}),
      }}
      sx={{
        position: "relative",
        ...sx,
        "& .MuiDialogTitle-root": {
          cursor: "move",
          userSelect: "none",
          ...(sx?.["& .MuiDialogTitle-root"] || {}),
        },
      }}
    >
      {children}
      {/* Tay kéo co giãn cạnh phải / cạnh dưới / góc dưới-phải */}
      <div
        onMouseDown={(e) => startResize("e", e)}
        style={{
          position: "absolute",
          top: 8,
          right: 0,
          bottom: 14,
          width: 6,
          cursor: "ew-resize",
          zIndex: 20,
        }}
      />
      <div
        onMouseDown={(e) => startResize("s", e)}
        style={{
          position: "absolute",
          left: 8,
          right: 14,
          bottom: 0,
          height: 6,
          cursor: "ns-resize",
          zIndex: 20,
        }}
      />
      <div
        onMouseDown={(e) => startResize("se", e)}
        title="Kéo để co giãn cửa sổ"
        style={{
          position: "absolute",
          right: 2,
          bottom: 2,
          width: 14,
          height: 14,
          cursor: "nwse-resize",
          zIndex: 25,
          background:
            "linear-gradient(135deg, transparent 48%, rgba(148,163,184,0.5) 48%, rgba(148,163,184,0.5) 60%, transparent 60%, transparent 74%, rgba(148,163,184,0.5) 74%, rgba(148,163,184,0.5) 86%, transparent 86%)",
          borderRadius: "0 0 6px 0",
        }}
      />
    </Paper>
  );
}
