import React, { useRef, useState } from "react";
import { Paper } from "@mui/material";

/**
 * PaperComponent cho phép kéo thả mọi MUI Dialog tự do bằng thanh tiêu đề (.MuiDialogTitle-root).
 * Không cần cài thư viện ngoài (như react-draggable).
 */
export default function DraggableDialogPaper(props) {
  const { sx, style, ...rest } = props;
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const dragRef = useRef(null);

  const handleMouseDown = (e) => {
    const titleEl = e.target.closest(".MuiDialogTitle-root");
    if (!titleEl) return;
    // Không bắt drag khi bấm vào nút/input/icon button trên thanh tiêu đề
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

  return (
    <Paper
      {...rest}
      onMouseDown={handleMouseDown}
      style={{
        ...style,
        transform: `translate3d(${offset.x}px, ${offset.y}px, 0)`,
      }}
      sx={{
        ...sx,
        "& .MuiDialogTitle-root": {
          cursor: "move",
          userSelect: "none",
          ...(sx?.["& .MuiDialogTitle-root"] || {}),
        },
      }}
    />
  );
}
