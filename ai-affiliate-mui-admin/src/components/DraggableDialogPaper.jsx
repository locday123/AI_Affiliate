import React, { useEffect, useRef, useState } from "react";
import { Paper, useMediaQuery, useTheme } from "@mui/material";

const MIN_DIALOG_W = 360;
const MIN_DIALOG_H = 240;

/**
 * PaperComponent cho phép kéo thả (bằng .MuiDialogTitle-root) VÀ kéo co giãn
 * (cạnh phải, cạnh dưới, góc dưới-phải) mượt 60fps bằng Pointer Events + rAF.
 * Tự động tắt drag/resize và trả full-viewport trên mobile (sm).
 */
export default function DraggableDialogPaper(props) {
  const { sx, style, children, ...rest } = props;
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down("sm"));
  const paperRef = useRef(null);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [size, setSize] = useState(null); // { width, height } | null
  const dragRef = useRef(null);
  const resizeRef = useRef(null);
  const rafRef = useRef(null);

  useEffect(() => {
    if (isMobile) {
      setOffset({ x: 0, y: 0 });
      setSize(null);
    }
  }, [isMobile]);

  useEffect(() => {
    const onWinResize = () => {
      if (window.innerWidth <= 600) {
        setOffset({ x: 0, y: 0 });
        setSize(null);
        return;
      }
      setSize((prev) => {
        if (!prev) return prev;
        const maxW = Math.max(MIN_DIALOG_W, window.innerWidth - 24);
        const maxH = Math.max(MIN_DIALOG_H, window.innerHeight - 24);
        if (prev.width <= maxW && prev.height <= maxH) return prev;
        return { width: Math.min(prev.width, maxW), height: Math.min(prev.height, maxH) };
      });
    };
    window.addEventListener("resize", onWinResize);
    return () => {
      window.removeEventListener("resize", onWinResize);
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const handlePointerDown = (e) => {
    if (isMobile) return;
    const titleEl = e.target.closest(".MuiDialogTitle-root");
    if (!titleEl) return;
    if (e.target.closest("button, a, input, textarea, select, [role='button']")) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;

    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      originX: offset.x,
      originY: offset.y,
    };
    const prevSelect = document.body.style.userSelect;
    document.body.style.userSelect = "none";

    const onMove = (ev) => {
      if (!dragRef.current) return;
      const dx = ev.clientX - dragRef.current.startX;
      const dy = ev.clientY - dragRef.current.startY;
      const nx = Math.max(-window.innerWidth + 160, Math.min(window.innerWidth - 160, dragRef.current.originX + dx));
      const ny = Math.max(-window.innerHeight + 100, Math.min(window.innerHeight - 100, dragRef.current.originY + dy));
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      rafRef.current = requestAnimationFrame(() => setOffset({ x: nx, y: ny }));
    };

    const onUp = () => {
      dragRef.current = null;
      document.body.style.userSelect = prevSelect;
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
  };

  const startResize = (dir, e) => {
    if (isMobile) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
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
    const prevSelect = document.body.style.userSelect;
    document.body.style.userSelect = "none";

    const onMove = (ev) => {
      const r = resizeRef.current;
      if (!r) return;
      const dx = ev.clientX - r.startX;
      const dy = ev.clientY - r.startY;
      const maxW = Math.max(MIN_DIALOG_W, window.innerWidth - 24);
      const maxH = Math.max(MIN_DIALOG_H, window.innerHeight - 24);
      let nextW = r.origW;
      let nextH = r.origH;
      if (r.dir.includes("e")) nextW = Math.max(MIN_DIALOG_W, Math.min(maxW, r.origW + dx));
      if (r.dir.includes("s")) nextH = Math.max(MIN_DIALOG_H, Math.min(maxH, r.origH + dy));
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      rafRef.current = requestAnimationFrame(() => setSize({ width: Math.round(nextW), height: Math.round(nextH) }));
    };

    const onUp = () => {
      resizeRef.current = null;
      document.body.style.userSelect = prevSelect;
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
  };

  return (
    <Paper
      ref={paperRef}
      {...rest}
      onPointerDown={handlePointerDown}
      style={{
        ...style,
        ...(isMobile
          ? {}
          : {
              transform: `translate3d(${offset.x}px, ${offset.y}px, 0)`,
              ...(size
                ? {
                    width: size.width,
                    maxWidth: "none",
                    height: size.height,
                    maxHeight: "none",
                  }
                : {}),
            }),
      }}
      sx={{
        position: "relative",
        ...sx,
        "& .MuiDialogTitle-root": {
          cursor: isMobile ? "default" : "move",
          userSelect: isMobile ? "auto" : "none",
          touchAction: isMobile ? "auto" : "none",
          ...(sx?.["& .MuiDialogTitle-root"] || {}),
        },
      }}
    >
      {children}
      {!isMobile && (
        <>
          <div
            onPointerDown={(e) => startResize("e", e)}
            style={{ position: "absolute", top: 8, right: 0, bottom: 16, width: 8, cursor: "ew-resize", zIndex: 20, touchAction: "none" }}
          />
          <div
            onPointerDown={(e) => startResize("s", e)}
            style={{ position: "absolute", left: 8, right: 16, bottom: 0, height: 8, cursor: "ns-resize", zIndex: 20, touchAction: "none" }}
          />
          <div
            onPointerDown={(e) => startResize("se", e)}
            title="Kéo để co giãn cửa sổ"
            style={{
              position: "absolute",
              right: 2,
              bottom: 2,
              width: 16,
              height: 16,
              cursor: "nwse-resize",
              zIndex: 25,
              touchAction: "none",
              background:
                "linear-gradient(135deg, transparent 48%, rgba(148,163,184,0.55) 48%, rgba(148,163,184,0.55) 60%, transparent 60%, transparent 74%, rgba(148,163,184,0.55) 74%, rgba(148,163,184,0.55) 86%, transparent 86%)",
              borderRadius: "0 0 6px 0",
            }}
          />
        </>
      )}
    </Paper>
  );
}
