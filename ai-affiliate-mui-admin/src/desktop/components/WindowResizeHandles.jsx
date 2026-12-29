import React from "react";

const DIRS = ["n", "s", "e", "w", "ne", "nw", "se", "sw"];

/**
 * 8 thanh kéo co giãn cửa sổ (4 cạnh + 4 góc) dùng Pointer Events
 * để hỗ trợ mượt cả chuột, trackpad lẫn cảm ứng.
 */
export default function WindowResizeHandles({ winKey, rect, disabled = false, onStartResize }) {
  if (disabled || !onStartResize) return null;
  return (
    <>
      {DIRS.map((dir) => (
        <div
          key={dir}
          className={`winexp-resize-handle winexp-resize-${dir}`}
          aria-hidden="true"
          onPointerDown={(e) => {
            if (e.pointerType === "mouse" && e.button !== 0) return;
            e.preventDefault();
            e.stopPropagation();
            onStartResize(winKey, dir, e.clientX, e.clientY, {
              left: rect.left,
              top: rect.top,
              width: rect.width,
              height: rect.height,
            });
          }}
        />
      ))}
    </>
  );
}
