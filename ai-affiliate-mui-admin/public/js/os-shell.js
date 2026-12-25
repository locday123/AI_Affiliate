// =========================================================
// AI Affiliate Desktop OS Shell (v0.1.0)
// Độc lập 100% khỏi MUI v57, không dùng WebSocket hay thư viện nặng
// =========================================================

export function showToast(msg, type = "ok") {
  const root = document.getElementById("toast_root");
  if (!root) return;
  const el = document.createElement("div");
  el.className = `toast toast-${type}`;
  el.textContent = msg;
  root.appendChild(el);
  setTimeout(() => el.classList.add("show"), 10);
  setTimeout(() => {
    el.classList.remove("show");
    setTimeout(() => el.remove(), 220);
  }, 2000);
}

export function createDesktopShell(winDefs, { onOpen } = {}) {
  const layer = document.getElementById("windows_layer");
  const tbRoot = document.getElementById("taskbar_root");
  const TB_ORDER_KEY = "aff_desk_tb_order_v1";
  const UI_SCALE_KEY = "aff_desk_scale_v1";
  const THEME_KEY = "aff_desk_theme";
  const STYLE_KEY = "aff_desk_style";
  const PERF_KEY = "aff_desk_perf";

  let topZ = 100;
  let focusedId = null;
  const minSet = new Set();
  let swOpen = false;
  let swIds = [];
  let swIdx = 0;

  function syncTaskbar() {
    document.querySelectorAll("[data-tb]").forEach((btn) => {
      const id = btn.getAttribute("data-tb");
      const el = document.getElementById(id);
      if (!el) return;
      const isOpen = el.classList.contains("open");
      const isMin = minSet.has(id);
      btn.classList.toggle("open", isOpen);
      btn.classList.toggle("minimized", isMin);
      btn.classList.toggle("focused", isOpen && focusedId === id);
    });
  }

  function focusWin(id) {
    const el = document.getElementById(id);
    if (!el) return;
    document.querySelectorAll(".os-win.focused").forEach((w) => w.classList.remove("focused"));
    el.style.zIndex = String(++topZ);
    el.classList.add("focused");
    focusedId = id;
    syncTaskbar();
  }

  function focusTopRemaining() {
    let best = null;
    let bestZ = -1;
    document.querySelectorAll(".os-win.open").forEach((w) => {
      const z = Number(w.style.zIndex || 0);
      if (z > bestZ) { bestZ = z; best = w.id; }
    });
    focusedId = best;
    if (best) document.getElementById(best)?.classList.add("focused");
    syncTaskbar();
  }

  function openWin(id) {
    const el = document.getElementById(id);
    if (!el) return;
    minSet.delete(id);
    el.classList.add("open");
    focusWin(id);
    if (typeof onOpen === "function") onOpen(id);
  }

  function minWin(id) {
    const el = document.getElementById(id);
    if (!el) return;
    el.classList.remove("open", "focused");
    minSet.add(id);
    if (focusedId === id) focusTopRemaining();
    else syncTaskbar();
  }

  function closeWin(id) {
    const el = document.getElementById(id);
    if (!el) return;
    el.classList.remove("open", "maximized", "focused");
    minSet.delete(id);
    if (focusedId === id) focusTopRemaining();
    else syncTaskbar();
  }

  function toggleWin(id) {
    const el = document.getElementById(id);
    if (!el) return;
    if (minSet.has(id) || !el.classList.contains("open")) {
      openWin(id);
    } else if (focusedId === id) {
      minWin(id);
    } else {
      focusWin(id);
    }
  }

  function toggleMax(id) {
    const el = document.getElementById(id);
    if (!el) return;
    el.classList.toggle("maximized");
    focusWin(id);
  }

  function tileOpen() {
    const opens = winDefs.map((d) => document.getElementById(d.id)).filter((el) => el && el.classList.contains("open"));
    if (!opens.length) return;
    const cols = opens.length === 1 ? 1 : opens.length <= 4 ? 2 : 3;
    const rows = Math.ceil(opens.length / cols);
    const pad = 12;
    const usableW = window.innerWidth - pad * (cols + 1);
    const usableH = window.innerHeight - 66 - pad * (rows + 1);
    const w = Math.max(300, Math.floor(usableW / cols));
    const h = Math.max(220, Math.floor(usableH / rows));
    opens.forEach((el, i) => {
      el.classList.remove("maximized");
      const r = Math.floor(i / cols);
      const c = i % cols;
      el.style.left = `${pad + c * (w + pad)}px`;
      el.style.top = `${pad + r * (h + pad)}px`;
      el.style.width = `${w}px`;
      el.style.height = `${h}px`;
    });
  }

  // Create windows
  winDefs.forEach((def) => {
    const win = document.createElement("section");
    win.id = def.id;
    win.className = "os-win" + (def.defaultOpen ? " open" : "");
    win.style.left = `${Math.max(8, Math.min(window.innerWidth - def.box.width - 8, def.box.left))}px`;
    win.style.top = `${Math.max(8, Math.min(window.innerHeight - 160, def.box.top))}px`;
    win.style.width = `${Math.min(def.box.width, window.innerWidth - 20)}px`;
    win.style.height = `${Math.min(def.box.height, window.innerHeight - 80)}px`;

    win.innerHTML = `
      <header class="os-win-head">
        <div class="os-win-title">${def.icon} <span>${def.title}</span></div>
        <div class="os-win-btns">
          <button type="button" class="os-ctrl min" data-act="min" title="Thu nhỏ">−</button>
          ${def.maxable !== false ? `<button type="button" class="os-ctrl max" data-act="max" title="Phóng to / Khôi phục">⤢</button>` : ""}
          <button type="button" class="os-ctrl close" data-act="close" title="Đóng">×</button>
        </div>
      </header>
      <div class="os-win-body" id="${def.bodyId}"></div>
    `;
    layer.appendChild(win);

    win.addEventListener("pointerdown", () => focusWin(def.id), true);
    win.querySelector('[data-act="min"]').addEventListener("click", () => minWin(def.id));
    win.querySelector('[data-act="max"]')?.addEventListener("click", () => toggleMax(def.id));
    win.querySelector('[data-act="close"]').addEventListener("click", () => closeWin(def.id));

    const head = win.querySelector(".os-win-head");
    if (def.maxable !== false) {
      head.addEventListener("dblclick", (e) => {
        if (e.target.closest("button")) return;
        toggleMax(def.id);
      });
    }

    // Drag window
    head.addEventListener("pointerdown", (e) => {
      if (e.target.closest("button") || win.classList.contains("maximized")) return;
      const sx = e.clientX;
      const sy = e.clientY;
      const rect = win.getBoundingClientRect();
      const onMove = (ev) => {
        const nx = Math.max(0, Math.min(window.innerWidth - 120, rect.left + (ev.clientX - sx)));
        const ny = Math.max(0, Math.min(window.innerHeight - 90, rect.top + (ev.clientY - sy)));
        win.style.left = `${nx}px`;
        win.style.top = `${ny}px`;
      };
      const onUp = () => {
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
      };
      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
    });
  });

  // Taskbar
  const tb = document.createElement("nav");
  tb.className = "os-taskbar";
  tb.innerHTML = `
    <div class="tb-left">
      <button type="button" class="tb-btn" id="tb_tile" title="Xếp gọn các cửa sổ đang mở">⊞</button>
      <button type="button" class="tb-btn" id="tb_cycle" title="Chuyển cửa sổ (Alt+Q / Alt+~)">⇄</button>
      <button type="button" class="tb-btn" id="tb_hideall" title="Thu nhỏ tất cả">_</button>
    </div>
    <div class="tb-center">
      ${winDefs.map((d) => `<button type="button" class="tb-btn" data-tb="${d.id}">${d.icon} <span class="tb-lbl">${d.label}</span></button>`).join("")}
    </div>
    <div class="tb-right">
      <button type="button" class="tb-btn" id="tb_style" title="Giao diện & Tỉ lệ UI">🎨</button>
      <button type="button" class="tb-btn" id="tb_theme" title="Sáng / Tối">🌓</button>
      <div class="tb-clock"><span id="tb_time">--:--</span><small id="tb_date">--/--</small></div>
    </div>
  `;
  tbRoot.appendChild(tb);

  // Clock
  function tickClock() {
    const now = new Date();
    const pad = (n) => String(n).padStart(2, "0");
    document.getElementById("tb_time").textContent = `${pad(now.getHours())}:${pad(now.getMinutes())}`;
    document.getElementById("tb_date").textContent = `${pad(now.getDate())}/${pad(now.getMonth() + 1)}`;
  }
  tickClock();
  setInterval(tickClock, 30000);

  // Taskbar actions
  document.getElementById("tb_tile").addEventListener("click", tileOpen);
  document.getElementById("tb_cycle").addEventListener("click", () => openSwitcher(1));
  document.getElementById("tb_hideall").addEventListener("click", () => {
    winDefs.forEach((d) => {
      const el = document.getElementById(d.id);
      if (el && el.classList.contains("open")) minWin(d.id);
    });
  });
  document.getElementById("tb_theme").addEventListener("click", () => {
    document.body.classList.toggle("dark-mode");
    const isDark = document.body.classList.contains("dark-mode");
    try { localStorage.setItem(THEME_KEY, isDark ? "dark" : "light"); } catch {}
  });

  // Appearance popover
  const pop = document.createElement("div");
  pop.className = "os-pop";
  pop.style.display = "none";
  pop.innerHTML = `
    <div class="os-pop-title">🎨 Giao diện Desktop</div>
    <div class="os-pop-row">
      <button type="button" class="chip-btn" data-style="macos">🍎 macOS</button>
      <button type="button" class="chip-btn" data-style="win11">⊞ Win 11</button>
      <button type="button" class="chip-btn" data-style="cps">CPS</button>
    </div>
    <div class="os-pop-row" style="margin-top:8px;">
      <span class="os-pop-lbl">Tỉ lệ UI</span>
      <button type="button" class="chip-btn" data-scale="0.9">90%</button>
      <button type="button" class="chip-btn" data-scale="1">100%</button>
      <button type="button" class="chip-btn" data-scale="1.1">110%</button>
    </div>
    <label class="os-pop-check">
      <input type="checkbox" id="pop_perf_chk"> Chế độ Mượt (tắt blur GPU)
    </label>
  `;
  document.body.appendChild(pop);

  function syncPop() {
    const curStyle = ["macos", "win11", "cps"].find((s) => document.body.classList.contains("os-style-" + s)) || "macos";
    pop.querySelectorAll("[data-style]").forEach((b) => b.classList.toggle("active", b.dataset.style === curStyle));
    const curScale = localStorage.getItem(UI_SCALE_KEY) || "1";
    document.documentElement.style.setProperty("--ui-scale", curScale);
    pop.querySelectorAll("[data-scale]").forEach((b) => b.classList.toggle("active", b.dataset.scale === curScale));
    document.getElementById("pop_perf_chk").checked = document.body.classList.contains("perf-flat");
  }
  syncPop();

  document.getElementById("tb_style").addEventListener("click", (e) => {
    e.stopPropagation();
    pop.style.display = pop.style.display === "none" ? "block" : "none";
    syncPop();
  });
  pop.querySelectorAll("[data-style]").forEach((b) =>
    b.addEventListener("click", () => {
      document.body.classList.remove("os-style-macos", "os-style-win11", "os-style-cps");
      document.body.classList.add("os-style-" + b.dataset.style);
      try { localStorage.setItem(STYLE_KEY, b.dataset.style); } catch {}
      syncPop();
    })
  );
  pop.querySelectorAll("[data-scale]").forEach((b) =>
    b.addEventListener("click", () => {
      try { localStorage.setItem(UI_SCALE_KEY, b.dataset.scale); } catch {}
      syncPop();
    })
  );
  document.getElementById("pop_perf_chk").addEventListener("change", (e) => {
    document.body.classList.toggle("perf-flat", e.target.checked);
    try { localStorage.setItem(PERF_KEY, e.target.checked ? "1" : "0"); } catch {}
  });
  document.addEventListener("click", (e) => {
    if (pop.style.display === "block" && !pop.contains(e.target) && e.target.id !== "tb_style") pop.style.display = "none";
  });

  // Taskbar buttons: click, drag-reorder, right-click close menu
  const tbCenter = tb.querySelector(".tb-center");
  try {
    const saved = JSON.parse(localStorage.getItem(TB_ORDER_KEY) || "[]");
    if (Array.isArray(saved)) saved.forEach((id) => {
      const b = tbCenter.querySelector(`[data-tb="${id}"]`);
      if (b) tbCenter.appendChild(b);
    });
  } catch {}

  const ctxMenu = document.createElement("div");
  ctxMenu.className = "os-ctx";
  ctxMenu.style.display = "none";
  document.body.appendChild(ctxMenu);
  const closeCtx = () => { ctxMenu.style.display = "none"; };

  let dragBtn = null;
  tbCenter.querySelectorAll("[data-tb]").forEach((btn) => {
    const id = btn.getAttribute("data-tb");
    btn.setAttribute("draggable", "true");
    btn.addEventListener("click", () => { closeCtx(); toggleWin(id); });
    btn.addEventListener("dragstart", () => { dragBtn = btn; btn.classList.add("tb-dragging"); });
    btn.addEventListener("dragend", () => {
      btn.classList.remove("tb-dragging");
      tbCenter.querySelectorAll(".tb-drag-over").forEach((x) => x.classList.remove("tb-drag-over"));
      dragBtn = null;
    });
    btn.addEventListener("dragover", (e) => {
      if (!dragBtn || dragBtn === btn) return;
      e.preventDefault();
      btn.classList.add("tb-drag-over");
    });
    btn.addEventListener("dragleave", () => btn.classList.remove("tb-drag-over"));
    btn.addEventListener("drop", (e) => {
      if (!dragBtn || dragBtn === btn) return;
      e.preventDefault();
      btn.classList.remove("tb-drag-over");
      const list = Array.from(tbCenter.querySelectorAll("[data-tb]"));
      if (list.indexOf(dragBtn) < list.indexOf(btn)) tbCenter.insertBefore(dragBtn, btn.nextSibling);
      else tbCenter.insertBefore(dragBtn, btn);
      const order = Array.from(tbCenter.querySelectorAll("[data-tb]")).map((b) => b.getAttribute("data-tb"));
      try { localStorage.setItem(TB_ORDER_KEY, JSON.stringify(order)); } catch {}
    });
    btn.addEventListener("contextmenu", (e) => {
      e.preventDefault();
      const def = winDefs.find((d) => d.id === id);
      const el = document.getElementById(id);
      if (!def || !el) return;
      const isOpen = el.classList.contains("open");
      const isActive = isOpen || minSet.has(id);
      ctxMenu.innerHTML = `
        <div class="os-ctx-head">${def.icon} ${def.label}</div>
        <button type="button" class="os-ctx-item" data-c="${isOpen ? "min" : "open"}">${isOpen ? "— Thu nhỏ" : "↗ Mở cửa sổ"}</button>
        <button type="button" class="os-ctx-item danger" data-c="close" ${isActive ? "" : "disabled"}>✕ Đóng ứng dụng</button>
        <button type="button" class="os-ctx-item" data-c="close_others">⊘ Đóng ứng dụng khác</button>
      `;
      ctxMenu.style.display = "block";
      const r = btn.getBoundingClientRect();
      ctxMenu.style.left = `${Math.max(8, Math.min(window.innerWidth - 190, r.left))}px`;
      ctxMenu.style.top = `${Math.max(8, r.top - ctxMenu.offsetHeight - 8)}px`;
      ctxMenu.querySelectorAll("[data-c]").forEach((cb) =>
        cb.addEventListener("click", () => {
          const act = cb.dataset.c;
          if (act === "open") openWin(id);
          else if (act === "min") minWin(id);
          else if (act === "close") closeWin(id);
          else if (act === "close_others") winDefs.forEach((d) => { if (d.id !== id) closeWin(d.id); });
          closeCtx();
        })
      );
    });
  });
  document.addEventListener("click", (e) => { if (!ctxMenu.contains(e.target)) closeCtx(); });

  // Visual Alt+Q switcher
  const sw = document.createElement("div");
  sw.className = "os-sw-backdrop";
  sw.style.display = "none";
  sw.innerHTML = '<div class="os-sw-bar" id="os_sw_bar"></div>';
  sw.addEventListener("click", (e) => { if (e.target === sw) closeSwitcher(false); });
  document.body.appendChild(sw);

  function renderSwitcher() {
    const bar = document.getElementById("os_sw_bar");
    bar.innerHTML = swIds.map((id, i) => {
      const def = winDefs.find((d) => d.id === id);
      return `<button type="button" class="sw-card${i === swIdx ? " active" : ""}" data-sw="${i}">
        <div class="sw-head">${def.icon} <span>${def.label}</span>${minSet.has(id) ? '<i class="sw-dot"></i>' : ""}</div>
        <div class="sw-mock"><span></span><span></span></div>
      </button>`;
    }).join("");
    bar.querySelectorAll("[data-sw]").forEach((b) =>
      b.addEventListener("click", () => { swIdx = Number(b.dataset.sw); closeSwitcher(true); })
    );
  }

  function openSwitcher(step = 1) {
    const ids = winDefs.map((d) => d.id).filter((id) => {
      const el = document.getElementById(id);
      return el && (el.classList.contains("open") || minSet.has(id));
    });
    if (!ids.length) return;
    if (ids.length === 1) return openWin(ids[0]);
    if (!swOpen) {
      swIds = ids;
      const cur = swIds.indexOf(focusedId);
      swIdx = cur >= 0 ? (cur + step + swIds.length) % swIds.length : 0;
      swOpen = true;
      sw.style.display = "flex";
    } else {
      swIdx = (swIdx + step + swIds.length) % swIds.length;
    }
    renderSwitcher();
  }

  function closeSwitcher(commit) {
    if (!swOpen) return;
    const tid = swIds[swIdx];
    swOpen = false;
    sw.style.display = "none";
    if (commit && tid) openWin(tid);
  }

  window.addEventListener("keydown", (e) => {
    if (e.altKey && !e.ctrlKey && !e.metaKey && (e.code === "KeyQ" || e.code === "Backquote")) {
      e.preventDefault();
      openSwitcher(e.shiftKey ? -1 : 1);
      return;
    }
    if (!swOpen) return;
    if (e.key === "Escape") closeSwitcher(false);
    else if (e.key === "Enter") closeSwitcher(true);
    else if (e.key === "ArrowRight") openSwitcher(1);
    else if (e.key === "ArrowLeft") openSwitcher(-1);
  });
  window.addEventListener("keyup", (e) => {
    if (swOpen && (e.key === "Alt" || e.code === "AltLeft" || e.code === "AltRight")) closeSwitcher(true);
  });

  // Initial focus
  const defOpen = winDefs.find((d) => d.defaultOpen);
  if (defOpen) focusWin(defOpen.id);
  else syncTaskbar();

  return { openWin, closeWin, minWin, toggleWin, tileOpen };
}
