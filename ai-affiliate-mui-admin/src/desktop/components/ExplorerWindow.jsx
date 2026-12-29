import React from "react";
import { GROUP_ORDER } from "../constants.js";
import { LargeIcon, SmallIcon } from "./ExplorerIcons.jsx";
import { WinControls } from "./FloatingWindows.jsx";
import WindowResizeHandles from "./WindowResizeHandles.jsx";

export default function ExplorerWindow({
  expWin,
  osStyle,
  fsMap,
  productsCount,
  tabs,
  setTabs,
  activeTab,
  activeTabId,
  setActiveTabId,
  currentFolderId,
  navigateTo,
  search,
  setSearch,
  viewMode,
  setViewMode,
  groupBy,
  setGroupBy,
  collapsedGroups,
  setCollapsedGroups,
  splitOpen,
  setSplitOpen,
  activePane,
  setActivePane,
  rightFolderId,
  setRightFolderId,
  rightSelectedId,
  setRightSelectedId,
  showPreview,
  setShowPreview,
  selectedItem,
  handleOpenItem,
  openWindow,
  setAiConfigOpen,
  activeProduct,
  is24hFolder,
  creatingScript,
  handleCreateNewAiScript,
  handleRunDue24h,
  prodPromptsMap,
  setPromptPickerProd,
  openScheduleForProduct,
  focusExplorer,
  closeWindow,
  toggleMinWindow,
  toggleMaxWindow,
  startDrag,
  startResize,
}) {
  const renderBreadcrumb = () => {
    const segs = [];
    let cur = currentFolderId;
    while (cur && fsMap[cur]) {
      segs.unshift({ id: cur, name: fsMap[cur].name });
      cur = fsMap[cur].parent;
    }
    return segs.map((seg, i) => (
      <React.Fragment key={seg.id}>
        {i > 0 && <span style={{ color: "var(--muted)" }}>›</span>}
        <button
          type="button"
          className={`winexp-bc-btn${i === segs.length - 1 ? " is-last" : ""}`}
          onClick={() => navigateTo(seg.id)}
        >
          {seg.name}
        </button>
      </React.Fragment>
    ));
  };

  const renderItemsPane = (folderId, selectedId, onSelect, paneSide) => {
    const folder = fsMap[folderId] || fsMap.root;
    const q = paneSide === "left" ? search.trim().toLowerCase() : "";
    const items = (folder.items || []).filter(
      (it) => !q || `${it.name} ${it.typeLabel}`.toLowerCase().includes(q)
    );

    const renderList = (list) =>
      viewMode === "icons" ? (
        <div className="winexp-large-grid">
          {list.map((it) => (
            <div
              key={it.id}
              className={`winexp-large-tile${selectedId === it.id ? " selected" : ""}`}
              title={it.name}
              onClick={(e) => {
                e.stopPropagation();
                setActivePane(paneSide);
                onSelect(it.id);
              }}
              onDoubleClick={(e) => {
                e.stopPropagation();
                setActivePane(paneSide);
                handleOpenItem(it);
              }}
            >
              {it.badge && (
                <span className={`winexp-status-badge ${it.badge.cls}`}>{it.badge.label}</span>
              )}
              <div className="winexp-large-icon-box">
                {it.mediaUrl && it.icon !== "audio" ? (
                  <img src={it.mediaUrl} alt={it.name} className="winexp-thumb-img" loading="lazy" />
                ) : (
                  <LargeIcon kind={it.icon} />
                )}
              </div>
              <div className="winexp-large-label">{it.name}</div>
            </div>
          ))}
        </div>
      ) : (
        <div>
          {list.map((it) => (
            <div
              key={it.id}
              className={`winexp-row${selectedId === it.id ? " selected" : ""}`}
              onClick={(e) => {
                e.stopPropagation();
                setActivePane(paneSide);
                onSelect(it.id);
              }}
              onDoubleClick={(e) => {
                e.stopPropagation();
                setActivePane(paneSide);
                handleOpenItem(it);
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
                {it.mediaUrl && it.icon !== "audio" ? (
                  <img src={it.mediaUrl} alt={it.name} className="winexp-thumb-sm" loading="lazy" />
                ) : (
                  <SmallIcon kind={it.icon} />
                )}
                <span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>{it.name}</span>
                {it.badge && <span className={`winexp-status-pill-inline ${it.badge.cls}`}>{it.badge.label}</span>}
              </div>
              <div style={{ color: "var(--muted)" }}>{it.date}</div>
              <div className="col-hide-sm" style={{ color: "var(--muted)" }}>{it.typeLabel}</div>
              <div className="col-hide-sm" style={{ color: "var(--muted)", textAlign: "right" }}>{it.size}</div>
            </div>
          ))}
        </div>
      );

    let bodyContent = null;
    if (!items.length) {
      bodyContent = <div className="winexp-empty">Thư mục trống hoặc không khớp từ khóa.</div>;
    } else if (groupBy === "none") {
      bodyContent = renderList(items);
    } else if (groupBy === "date") {
      bodyContent = GROUP_ORDER.map((g) => {
        const list = items.filter((x) => x.group === g);
        if (!list.length) return null;
        const isCol = Boolean(collapsedGroups[g]);
        return (
          <div key={g}>
            <div
              className="winexp-group-hdr"
              onClick={() => setCollapsedGroups((prev) => ({ ...prev, [g]: !prev[g] }))}
            >
              <span style={{ fontSize: 11 }}>{isCol ? "›" : "⌄"}</span>
              <span>{g}</span>
            </div>
            {!isCol && renderList(list)}
          </div>
        );
      });
    } else {
      const byType = {};
      items.forEach((it) => {
        const k = it.typeLabel || "Khác";
        if (!byType[k]) byType[k] = [];
        byType[k].push(it);
      });
      bodyContent = Object.entries(byType).map(([label, list]) => {
        const isCol = Boolean(collapsedGroups[label]);
        return (
          <div key={label}>
            <div
              className="winexp-group-hdr"
              onClick={() => setCollapsedGroups((prev) => ({ ...prev, [label]: !prev[label] }))}
            >
              <span style={{ fontSize: 11 }}>{isCol ? "›" : "⌄"}</span>
              <span>{label} ({list.length})</span>
            </div>
            {!isCol && renderList(list)}
          </div>
        );
      });
    }

    return (
      <>
        {viewMode === "details" && (
          <div className="winexp-col-hdr">
            <div>Tên</div>
            <div>Ngày cập nhật</div>
            <div className="col-hide-sm">Loại</div>
            <div className="col-hide-sm">Quy mô</div>
          </div>
        )}
        <div className="winexp-pane-scroll">{bodyContent}</div>
      </>
    );
  };

  return (
    <div
      className={`winexp-shell${expWin.maximized ? " is-max" : ""}`}
      style={{
        left: expWin.left,
        top: expWin.top,
        width: expWin.width,
        height: expWin.height,
        zIndex: expWin.z,
      }}
      onMouseDown={focusExplorer}
    >
      <div
        className="winexp-tabs"
        onDoubleClick={(e) => {
          if (!e.target.closest("button, .winexp-tab")) toggleMaxWindow("explorer");
        }}
        onMouseDown={(e) => {
          if (expWin.maximized || e.target.closest("button, .winexp-tab")) return;
          startDrag("explorer", e.clientX, e.clientY, expWin.left, expWin.top);
        }}
      >
        <div className="winexp-tabs-left">
          {osStyle === "macos" && (
            <WinControls
              winKey="explorer"
              isMaximized={expWin.maximized}
              osStyle={osStyle}
              onClose={closeWindow}
              onMin={toggleMinWindow}
              onMax={toggleMaxWindow}
            />
          )}
          {tabs.map((t) => (
            <div
              key={t.id}
              className={`winexp-tab${t.id === activeTab.id ? " active" : ""}`}
              onClick={() => setActiveTabId(t.id)}
            >
              <SmallIcon kind="folder" />
              <span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>
                {fsMap[t.folderId]?.name || "Trang chủ"}
              </span>
              {tabs.length > 1 && (
                <button
                  type="button"
                  className="winexp-tab-close"
                  onClick={(e) => {
                    e.stopPropagation();
                    const next = tabs.filter((x) => x.id !== t.id);
                    setTabs(next);
                    if (activeTabId === t.id) setActiveTabId(next[0].id);
                  }}
                >
                  ×
                </button>
              )}
            </div>
          ))}
          <button
            type="button"
            className="winexp-icon-btn"
            title="Mở tab mới"
            onClick={() => {
              const id = `tab-${Date.now()}`;
              setTabs((prev) => [...prev, { id, folderId: "root", history: ["root"], selectedId: null }]);
              setActiveTabId(id);
            }}
          >
            ＋
          </button>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 4, paddingBottom: 3, flexShrink: 0 }}>
          {osStyle !== "macos" && (
            <WinControls
              winKey="explorer"
              isMaximized={expWin.maximized}
              osStyle={osStyle}
              onClose={closeWindow}
              onMin={toggleMinWindow}
              onMax={toggleMaxWindow}
            />
          )}
        </div>
      </div>

      <div className="winexp-addr-bar">
        <button
          type="button"
          className="winexp-icon-btn"
          disabled={activeTab.history.length <= 1 || (splitOpen && activePane === "right")}
          title="Quay lại"
          onClick={() => {
            setTabs((prev) =>
              prev.map((t) => {
                if (t.id !== activeTab.id || t.history.length <= 1) return t;
                const nh = t.history.slice(0, -1);
                return { ...t, history: nh, folderId: nh[nh.length - 1], selectedId: null };
              })
            );
          }}
        >
          ←
        </button>
        <button
          type="button"
          className="winexp-icon-btn"
          disabled={!fsMap[currentFolderId]?.parent}
          title="Lên thư mục cha"
          onClick={() => {
            const parent = fsMap[currentFolderId]?.parent;
            if (parent) navigateTo(parent);
          }}
        >
          ↑
        </button>
        <div className="winexp-addr-box">{renderBreadcrumb()}</div>
        <input
          type="text"
          className="winexp-search"
          placeholder="Tìm trong thư mục..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      <div className="winexp-cmd-bar">
        <div className="winexp-cmd-group">
          <button
            type="button"
            className="winexp-icon-btn"
            onClick={() => openWindow(fsMap[currentFolderId]?.winKey || "products")}
            title="Mở cửa sổ UI v57 đầy đủ của thư mục hiện tại"
          >
            <b>＋</b> Mở UI đầy đủ
          </button>
          <div className="winexp-sep" />
          <button
            type="button"
            className="winexp-icon-btn"
            onClick={() => setViewMode((v) => (v === "icons" ? "details" : "icons"))}
          >
            ⊞ {viewMode === "icons" ? "Biểu tượng lớn" : "Chi tiết"}
          </button>
          <button
            type="button"
            className="winexp-icon-btn"
            onClick={() => setGroupBy((g) => (g === "none" ? "date" : g === "date" ? "type" : "none"))}
          >
            ⇅ Nhóm: {groupBy === "date" ? "Thời gian" : groupBy === "type" ? "Loại" : "Không"}
          </button>
          <button
            type="button"
            className={`winexp-icon-btn${splitOpen ? " active" : ""}`}
            onClick={() => {
              setSplitOpen((prev) => {
                const next = !prev;
                if (next && rightFolderId === activeTab.folderId) {
                  setRightFolderId(activeTab.folderId === "func-videos" ? "func-products" : "func-videos");
                }
                if (!next) setActivePane("left");
                return next;
              });
            }}
          >
            ◫ Chia đôi
          </button>
        </div>
        <div className="winexp-cmd-group">
          <button
            type="button"
            className={`winexp-icon-btn${showPreview ? " active" : ""}`}
            onClick={() => setShowPreview((v) => !v)}
          >
            ◧ Xem nhanh
          </button>
        </div>
      </div>

      <div className="winexp-body">
        <aside className="winexp-sidebar">
          <div className="winexp-nav-label">Thư mục chức năng</div>
          <button type="button" className={`winexp-nav-item${currentFolderId === "root" ? " active" : ""}`} onClick={() => navigateTo("root")}>
            <SmallIcon kind="app" /><span>Trang chủ</span>
          </button>
          <button type="button" className={`winexp-nav-item${currentFolderId === "func-products" || currentFolderId.startsWith("prod-") ? " active" : ""}`} onClick={() => navigateTo("func-products")}>
            <SmallIcon kind="folder" /><span>Sản phẩm ({productsCount})</span>
          </button>
          <button type="button" className={`winexp-nav-item${currentFolderId === "func-videos" ? " active" : ""}`} onClick={() => navigateTo("func-videos")}>
            <SmallIcon kind="folder" /><span>Kịch bản & Video</span>
          </button>
          <button type="button" className={`winexp-nav-item${currentFolderId === "func-prompts" ? " active" : ""}`} onClick={() => navigateTo("func-prompts")}>
            <SmallIcon kind="folder" /><span>Prompts</span>
          </button>
          <button type="button" className={`winexp-nav-item${currentFolderId === "func-hashtags" ? " active" : ""}`} onClick={() => navigateTo("func-hashtags")}>
            <SmallIcon kind="folder" /><span>Hashtags</span>
          </button>
          <button type="button" className={`winexp-nav-item${currentFolderId === "func-auto24h" ? " active" : ""}`} onClick={() => navigateTo("func-auto24h")}>
            <SmallIcon kind="folder" /><span>Tự động 24h</span>
          </button>
          <button type="button" className={`winexp-nav-item${currentFolderId === "func-logs" ? " active" : ""}`} onClick={() => navigateTo("func-logs")}>
            <SmallIcon kind="folder" /><span>Nhật ký đăng</span>
          </button>

          <div className="winexp-nav-hr" />
          <div className="winexp-nav-label">Hệ thống (UI v57)</div>
          <button type="button" className="winexp-nav-item" onClick={() => openWindow("dashboard")}>
            <SmallIcon kind="app" /><span>Tổng quan</span>
          </button>
          <button type="button" className="winexp-nav-item" onClick={() => setAiConfigOpen(true)}>
            <SmallIcon kind="settings" /><span>Cấu hình AI</span>
          </button>
        </aside>

        <div className="winexp-split-wrap">
          <main
            className={`winexp-pane${splitOpen && activePane === "left" ? " active-pane" : ""}`}
            onMouseDown={() => splitOpen && setActivePane("left")}
          >
            {splitOpen && (
              <div className="winexp-pane-mini-bar">
                <span style={{ fontWeight: 600 }}>1 · {fsMap[activeTab.folderId]?.name || "Trang chủ"}</span>
                <span>Khung chính</span>
              </div>
            )}
            {renderItemsPane(
              activeTab.folderId,
              activeTab.selectedId,
              (id) => setTabs((prev) => prev.map((t) => (t.id === activeTab.id ? { ...t, selectedId: id } : t))),
              "left"
            )}
          </main>

          {splitOpen && <div className="winexp-split-divider" />}
          {splitOpen && (
            <section
              className={`winexp-pane${activePane === "right" ? " active-pane" : ""}`}
              onMouseDown={() => setActivePane("right")}
            >
              <div className="winexp-pane-mini-bar">
                <span style={{ fontWeight: 600 }}>2 · {fsMap[rightFolderId]?.name || "Thư mục"}</span>
                <button type="button" className="winexp-icon-btn" style={{ height: 22, fontSize: 11 }} onClick={() => { setSplitOpen(false); setActivePane("left"); }}>
                  ✕ Đóng
                </button>
              </div>
              {renderItemsPane(rightFolderId, rightSelectedId, setRightSelectedId, "right")}
            </section>
          )}
        </div>

        {showPreview && (
          <aside className="winexp-preview">
            <div style={{ fontSize: 11, fontWeight: 700, textTransform: "uppercase", color: "var(--muted)" }}>Xem nhanh</div>
            {selectedItem ? (
              <>
                <div className="winexp-preview-card">
                  {selectedItem.mediaUrl && selectedItem.icon !== "audio" ? (
                    <img src={selectedItem.mediaUrl} alt={selectedItem.name} className="winexp-preview-img" />
                  ) : (
                    <LargeIcon kind={selectedItem.icon} />
                  )}
                </div>
                <div style={{ fontSize: 14, fontWeight: 700, wordBreak: "break-word" }}>{selectedItem.name}</div>
                <div style={{ fontSize: 12, color: "var(--muted)", lineHeight: 1.5 }}>{selectedItem.desc}</div>
                <div style={{ height: 1, background: "var(--border)" }} />
                <div style={{ fontSize: 11.5, color: "var(--muted)", display: "flex", flexDirection: "column", gap: 4 }}>
                  <div><b>Loại:</b> {selectedItem.typeLabel}</div>
                  <div><b>Cập nhật:</b> {selectedItem.date}</div>
                  <div><b>Quy mô:</b> {selectedItem.size}</div>
                </div>
                <button type="button" className="winexp-primary-btn" onClick={() => handleOpenItem(selectedItem)}>
                  {selectedItem.type === "folder"
                    ? "Mở thư mục →"
                    : selectedItem.type === "image"
                    ? "Xem ảnh lớn →"
                    : selectedItem.type === "video"
                    ? "Phát Video →"
                    : selectedItem.type === "audio"
                    ? "Nghe Audio →"
                    : selectedItem.type === "script"
                    ? "Đọc kịch bản →"
                    : "Mở trong UI v57 →"}
                </button>
              </>
            ) : (
              <div style={{ fontSize: 12, color: "var(--muted)", margin: "auto 0", textAlign: "center" }}>
                Chọn 1 thư mục hoặc mục để xem trước.
              </div>
            )}
          </aside>
        )}
      </div>

      {(activeProduct || is24hFolder) && (
        <div className="winexp-ai-dock">
          {activeProduct ? (
            <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <span className="hide-sm" style={{ fontSize: 11.5, color: "var(--muted)", marginRight: 4 }}>
                AI · <b style={{ color: "var(--text)" }}>{activeProduct.name}</b>
              </span>
              <button
                type="button"
                className="winexp-ai-pill"
                disabled={creatingScript}
                onClick={() => handleCreateNewAiScript(activeProduct.id)}
                title="Tạo 1 kịch bản AI MỚI và lưu thẳng vào thư mục Kịch bản AI của sản phẩm này"
              >
                {creatingScript ? "⏳ Đang tạo kịch bản..." : "✨ Tạo kịch bản AI"}
              </button>
              <button type="button" className="winexp-ai-pill" onClick={() => openWindow("videos")}>
                🖼️ Tạo ảnh AI
              </button>
              <button type="button" className="winexp-ai-pill" onClick={() => openWindow("videos")}>
                🎙️ Tạo Audio TTS
              </button>
              <button
                type="button"
                className="winexp-ai-pill"
                onClick={() => setPromptPickerProd({ id: activeProduct.id, name: activeProduct.name })}
                title="Gắn / chọn Prompt riêng dùng khi tạo kịch bản AI cho sản phẩm này"
              >
                📝 Prompt SP ({(prodPromptsMap[String(activeProduct.id)] || []).length || "tự động"})
              </button>
              <button
                type="button"
                className="winexp-ai-pill accent"
                onClick={() => openScheduleForProduct(activeProduct.id, activeProduct.name)}
                title="Chọn 1 kịch bản nháp để lên lịch chạy trong Video & Lịch đăng"
              >
                📅 Lên video từ kịch bản
              </button>
            </div>
          ) : (
            <div />
          )}

          {is24hFolder && (
            <button type="button" className="winexp-ai-pill accent" onClick={handleRunDue24h}>
              ⚡ Chạy lịch 24h
            </button>
          )}
        </div>
      )}
      <WindowResizeHandles
        winKey="explorer"
        rect={expWin}
        disabled={Boolean(expWin.maximized)}
        onStartResize={startResize}
      />
    </div>
  );
}
