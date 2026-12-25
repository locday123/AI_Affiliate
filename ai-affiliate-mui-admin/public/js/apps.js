import { createDesktopShell, showToast } from "./os-shell.js";
import { d1Api, aiApi } from "./api.js";
import { getEndpoints, saveEndpoints, DEFAULT_ENDPOINTS, DESKTOP_UI_VERSION } from "./config.js";

function esc(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function norm(s) {
  return String(s || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d");
}

function extractList(res) {
  if (!res) return [];
  if (Array.isArray(res)) return res;
  if (Array.isArray(res.data)) return res.data;
  if (Array.isArray(res.items)) return res.items;
  if (Array.isArray(res.results)) return res.results;
  return [];
}

async function copyText(text) {
  try { await navigator.clipboard.writeText(text); } catch {
    const ta = document.createElement("textarea");
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand("copy");
    ta.remove();
  }
  showToast("Đã copy vào clipboard!");
}

const WIN_DEFS = [
  { id: "win_dash", bodyId: "body_dash", title: "Tổng quan", label: "Tổng quan", icon: "📊", defaultOpen: true, box: { left: 26, top: 22, width: 760, height: 470 } },
  { id: "win_products", bodyId: "body_products", title: "Sản phẩm (D1)", label: "Sản phẩm", icon: "📦", defaultOpen: false, box: { left: 72, top: 44, width: 880, height: 540 } },
  { id: "win_videos", bodyId: "body_videos", title: "Kịch bản / Video (D1)", label: "Kịch bản", icon: "🎬", defaultOpen: false, box: { left: 108, top: 56, width: 900, height: 560 } },
  { id: "win_studio", bodyId: "body_studio", title: "AI Studio (Tạo kịch bản)", label: "AI Studio", icon: "✨", defaultOpen: false, box: { left: 150, top: 48, width: 720, height: 540 } },
  { id: "win_settings", bodyId: "body_settings", title: "Cài đặt & Quota", label: "Cài đặt", icon: "⚙️", defaultOpen: false, box: { left: 200, top: 64, width: 680, height: 480 } },
];

const state = {
  products: [],
  videos: [],
  loaded: { dash: false, products: false, videos: false, settings: false },
};

const shell = createDesktopShell(WIN_DEFS, {
  onOpen: (id) => {
    if (id === "win_products" && !state.loaded.products) loadProducts();
    if (id === "win_videos" && !state.loaded.videos) loadVideos();
    if (id === "win_settings" && !state.loaded.settings) loadSettings();
  },
});

// ---------------- 1. TỔNG QUAN ----------------
function renderDashShell() {
  document.getElementById("body_dash").innerHTML = `
    <div class="app-toolbar">
      <strong>AI Affiliate Studio <span class="muted">${DESKTOP_UI_VERSION}</span></strong>
      <button type="button" class="btn btn-sm" id="dash_refresh">↻ Làm mới</button>
    </div>
    <div class="kpi-grid" id="dash_kpis">
      <div class="kpi-card"><span>Sản phẩm (D1)</span><strong id="kpi_prod">...</strong></div>
      <div class="kpi-card"><span>Kịch bản / Video</span><strong id="kpi_vid">...</strong></div>
      <div class="kpi-card"><span>Đã có Audio</span><strong id="kpi_aud">...</strong></div>
      <div class="kpi-card"><span>AI Worker</span><strong id="kpi_ai">...</strong></div>
    </div>
    <div class="quick-links">
      <button type="button" class="btn btn-primary" data-go="win_products">📦 Mở Sản phẩm</button>
      <button type="button" class="btn" data-go="win_videos">🎬 Mở Kịch bản</button>
      <button type="button" class="btn" data-go="win_studio">✨ Tạo kịch bản AI</button>
      <button type="button" class="btn" data-go="win_settings">⚙️ Cài đặt &amp; Quota</button>
    </div>
    <div class="info-box">
      Thư mục <code>ai-affiliate-desktop-ui/</code> chạy <strong>độc lập hoàn toàn</strong> với <code>ai-affiliate-mui-admin (UI v57)</code> và gọi chung backend <code>d1-manager-api</code> + <code>ai-affiliate-ai-worker</code>.
    </div>
  `;
  document.getElementById("dash_refresh").addEventListener("click", loadDash);
  document.querySelectorAll("[data-go]").forEach((b) =>
    b.addEventListener("click", () => shell.openWin(b.dataset.go))
  );
}

async function loadDash() {
  state.loaded.dash = true;
  document.getElementById("kpi_prod").textContent = "...";
  document.getElementById("kpi_vid").textContent = "...";
  document.getElementById("kpi_aud").textContent = "...";
  document.getElementById("kpi_ai").textContent = "...";

  const [pRes, vRes, hRes] = await Promise.allSettled([
    d1Api.list("products", 200),
    d1Api.list("videos", 200),
    aiApi.health(),
  ]);

  if (pRes.status === "fulfilled") {
    state.products = extractList(pRes.value);
    document.getElementById("kpi_prod").textContent = String(state.products.length);
  } else {
    document.getElementById("kpi_prod").textContent = "Lỗi";
  }

  if (vRes.status === "fulfilled") {
    state.videos = extractList(vRes.value);
    document.getElementById("kpi_vid").textContent = String(state.videos.length);
    const hasAud = state.videos.filter((v) => v.audio_url || v.audioUrl).length;
    document.getElementById("kpi_aud").textContent = String(hasAud);
  } else {
    document.getElementById("kpi_vid").textContent = "Lỗi";
    document.getElementById("kpi_aud").textContent = "—";
  }

  if (hRes.status === "fulfilled") {
    const ver = hRes.value?.version || hRes.value?.worker_version || "OK";
    document.getElementById("kpi_ai").textContent = `Online (${ver})`;
  } else {
    document.getElementById("kpi_ai").textContent = "Offline";
  }
}

// ---------------- 2. SẢN PHẨM ----------------
function renderProductsShell() {
  document.getElementById("body_products").innerHTML = `
    <div class="app-toolbar">
      <input type="text" class="inp" id="prod_search" placeholder="Tìm sản phẩm không dấu...">
      <button type="button" class="btn btn-primary btn-sm" id="prod_toggle_add">➕ Thêm</button>
      <button type="button" class="btn btn-sm" id="prod_refresh">↻ Tải lại</button>
    </div>
    <div class="inline-form" id="prod_add_form" style="display:none;">
      <input type="text" class="inp" id="prod_new_name" placeholder="Tên sản phẩm *">
      <input type="text" class="inp" id="prod_new_cat" placeholder="Danh mục (tuỳ chọn)">
      <input type="url" class="inp" id="prod_new_link" placeholder="Link affiliate (https://...)">
      <button type="button" class="btn btn-primary btn-sm" id="prod_save_btn">Lưu D1</button>
    </div>
    <div class="list-meta" id="prod_meta">Chưa tải dữ liệu.</div>
    <div class="table-wrap">
      <table class="data-tbl">
        <thead><tr><th>ID</th><th>Tên sản phẩm</th><th>Danh mục</th><th>Trạng thái AI</th><th></th></tr></thead>
        <tbody id="prod_tbody"></tbody>
      </table>
    </div>
  `;
  document.getElementById("prod_refresh").addEventListener("click", loadProducts);
  document.getElementById("prod_search").addEventListener("input", renderProductsList);
  document.getElementById("prod_toggle_add").addEventListener("click", () => {
    const f = document.getElementById("prod_add_form");
    f.style.display = f.style.display === "none" ? "flex" : "none";
  });
  document.getElementById("prod_save_btn").addEventListener("click", async () => {
    const name = document.getElementById("prod_new_name").value.trim();
    if (!name) return showToast("Nhập tên sản phẩm trước", "err");
    try {
      await d1Api.create("products", {
        name,
        category: document.getElementById("prod_new_cat").value.trim() || null,
        affiliate_link: document.getElementById("prod_new_link").value.trim() || null,
      });
      document.getElementById("prod_new_name").value = "";
      document.getElementById("prod_new_cat").value = "";
      document.getElementById("prod_new_link").value = "";
      showToast("Đã thêm sản phẩm lên D1");
      loadProducts();
    } catch (e) {
      showToast("Lỗi: " + e.message, "err");
    }
  });
}

function renderProductsList() {
  const q = norm(document.getElementById("prod_search")?.value || "");
  const rows = state.products.filter((p) => !q || norm(`${p.name || ""} ${p.category || ""}`).includes(q));
  document.getElementById("prod_meta").textContent = `Hiển thị ${rows.length} / ${state.products.length} sản phẩm`;
  const tb = document.getElementById("prod_tbody");
  if (!rows.length) {
    tb.innerHTML = `<tr><td colspan="5" class="muted center">Không có sản phẩm phù hợp.</td></tr>`;
    return;
  }
  tb.innerHTML = rows.map((p) => `
    <tr>
      <td class="tabular muted">#${esc(p.id)}</td>
      <td><strong>${esc(p.name || p.title || "(Chưa đặt tên)")}</strong></td>
      <td>${esc(p.category || "—")}</td>
      <td>${p.ai_enabled ? '<span class="badge ok">Bật</span>' : '<span class="badge">Tắt</span>'}</td>
      <td class="right">
        <button type="button" class="btn btn-sm" data-send-ai="${esc(p.name || "")}" title="Đưa qua AI Studio">✨</button>
        <button type="button" class="btn btn-sm danger" data-del-prod="${esc(p.id)}" title="Xoá">✕</button>
      </td>
    </tr>
  `).join("");
  tb.querySelectorAll("[data-send-ai]").forEach((b) =>
    b.addEventListener("click", () => {
      shell.openWin("win_studio");
      const inp = document.getElementById("st_product");
      if (inp) inp.value = b.dataset.sendAi;
    })
  );
  tb.querySelectorAll("[data-del-prod]").forEach((b) =>
    b.addEventListener("click", async () => {
      if (!confirm(`Xoá sản phẩm #${b.dataset.delProd}?`)) return;
      try {
        await d1Api.remove("products", b.dataset.delProd);
        showToast("Đã xoá sản phẩm");
        loadProducts();
      } catch (e) {
        showToast("Lỗi xoá: " + e.message, "err");
      }
    })
  );
}

async function loadProducts() {
  state.loaded.products = true;
  document.getElementById("prod_meta").textContent = "Đang tải từ D1...";
  try {
    const res = await d1Api.list("products", 200);
    state.products = extractList(res);
    renderProductsList();
  } catch (e) {
    document.getElementById("prod_meta").textContent = "Lỗi tải sản phẩm: " + e.message;
  }
}

// ---------------- 3. KỊCH BẢN / VIDEO ----------------
function renderVideosShell() {
  document.getElementById("body_videos").innerHTML = `
    <div class="app-toolbar">
      <input type="text" class="inp" id="vid_search" placeholder="Tìm tiêu đề hoặc nội dung kịch bản...">
      <button type="button" class="btn btn-sm" id="vid_refresh">↻ Tải lại</button>
    </div>
    <div class="list-meta" id="vid_meta">Chưa tải dữ liệu.</div>
    <div class="cards-list" id="vid_list"></div>
  `;
  document.getElementById("vid_refresh").addEventListener("click", loadVideos);
  document.getElementById("vid_search").addEventListener("input", renderVideosList);
}

function renderVideosList() {
  const q = norm(document.getElementById("vid_search")?.value || "");
  const rows = state.videos.filter((v) => !q || norm(`${v.title || ""} ${v.script || ""}`).includes(q));
  document.getElementById("vid_meta").textContent = `Hiển thị ${rows.length} / ${state.videos.length} kịch bản`;
  const box = document.getElementById("vid_list");
  if (!rows.length) {
    box.innerHTML = `<div class="muted center" style="padding:18px;">Chưa có kịch bản nào khớp.</div>`;
    return;
  }
  box.innerHTML = rows.map((v) => {
    const script = String(v.script || v.voice_script || "").trim();
    const hasAudio = Boolean(v.audio_url || v.audioUrl);
    return `
      <article class="vid-card">
        <div class="vid-head">
          <strong>#${esc(v.id)} · ${esc(v.title || "Chưa đặt tiêu đề")}</strong>
          <div style="display:flex;gap:5px;align-items:center;">
            ${hasAudio ? '<span class="badge ok">🎵 Có Audio</span>' : '<span class="badge">Chưa Audio</span>'}
            ${script ? `<button type="button" class="btn btn-sm" data-copy-vid="${esc(v.id)}">📋 Copy</button>` : ""}
          </div>
        </div>
        <div class="vid-body">${esc(script || "(Chưa có nội dung kịch bản)")}</div>
      </article>
    `;
  }).join("");
  box.querySelectorAll("[data-copy-vid]").forEach((b) =>
    b.addEventListener("click", () => {
      const v = state.videos.find((x) => String(x.id) === b.dataset.copyVid);
      if (v) copyText(String(v.script || v.voice_script || ""));
    })
  );
}

async function loadVideos() {
  state.loaded.videos = true;
  document.getElementById("vid_meta").textContent = "Đang tải từ D1...";
  try {
    const res = await d1Api.list("videos", 200);
    state.videos = extractList(res);
    renderVideosList();
  } catch (e) {
    document.getElementById("vid_meta").textContent = "Lỗi tải kịch bản: " + e.message;
  }
}

// ---------------- 4. AI STUDIO ----------------
function renderStudioShell() {
  document.getElementById("body_studio").innerHTML = `
    <div class="form-grid">
      <label>Tên sản phẩm
        <input type="text" class="inp" id="st_product" placeholder="VD: Quạt cầm tay mini sạc Type-C">
      </label>
      <label>Ghi chú / USP nổi bật
        <input type="text" class="inp" id="st_notes" placeholder="VD: Pin 4000mAh, gió mạnh 5 cấp, gọn nhẹ">
      </label>
    </div>
    <div style="display:flex;gap:8px;align-items:center;margin-top:8px;">
      <button type="button" class="btn btn-primary" id="st_gen_btn">✨ Tạo kịch bản AI</button>
      <button type="button" class="btn btn-sm" id="st_copy_btn">📋 Copy kết quả</button>
      <span class="muted" id="st_status"></span>
    </div>
    <textarea class="inp studio-out" id="st_output" placeholder="Kết quả kịch bản sẽ hiện ở đây..."></textarea>
  `;
  document.getElementById("st_gen_btn").addEventListener("click", async () => {
    const productName = document.getElementById("st_product").value.trim();
    const notes = document.getElementById("st_notes").value.trim();
    if (!productName) return showToast("Nhập tên sản phẩm trước", "err");
    const btn = document.getElementById("st_gen_btn");
    const status = document.getElementById("st_status");
    btn.disabled = true;
    status.textContent = "Đang gọi AI Worker...";
    try {
      const res = await aiApi.generateScript({
        product_name: productName,
        productName,
        notes,
        description: notes,
      });
      const text = res.script || res.content || res.data?.script || JSON.stringify(res, null, 2);
      document.getElementById("st_output").value = text;
      status.textContent = "Hoàn tất!";
      showToast("Đã tạo kịch bản thành công");
    } catch (e) {
      status.textContent = "Lỗi: " + e.message;
      showToast("AI lỗi: " + e.message, "err");
    } finally {
      btn.disabled = false;
    }
  });
  document.getElementById("st_copy_btn").addEventListener("click", () => {
    const v = document.getElementById("st_output").value;
    if (v) copyText(v);
  });
}

// ---------------- 5. CÀI ĐẶT & QUOTA ----------------
function renderSettingsShell() {
  const ep = getEndpoints();
  document.getElementById("body_settings").innerHTML = `
    <div class="info-box" style="margin-bottom:10px;">
      <strong>Endpoints API</strong> (lưu override cục bộ trên trình duyệt — không ảnh hưởng <code>UI v57</code>)
    </div>
    <div class="form-grid" style="grid-template-columns:1fr;">
      <label>D1 Manager API URL
        <input type="url" class="inp" id="set_api_url" value="${esc(ep.API_BASE_URL)}">
      </label>
      <label>AI Worker URL
        <input type="url" class="inp" id="set_ai_url" value="${esc(ep.AI_API_BASE_URL)}">
      </label>
    </div>
    <div style="display:flex;gap:8px;margin-top:8px;">
      <button type="button" class="btn btn-primary btn-sm" id="set_save_ep">💾 Lưu endpoint</button>
      <button type="button" class="btn btn-sm" id="set_reset_ep">↺ Mặc định</button>
      <button type="button" class="btn btn-sm" id="set_reload_quota">📊 Kiểm tra Quota</button>
    </div>
    <div class="quota-box" id="set_quota">Nhấn <strong>Kiểm tra Quota</strong> để xem trạng thái Cloudflare AI &amp; ElevenLabs.</div>
  `;
  document.getElementById("set_save_ep").addEventListener("click", () => {
    saveEndpoints({
      API_BASE_URL: document.getElementById("set_api_url").value,
      AI_API_BASE_URL: document.getElementById("set_ai_url").value,
    });
    showToast("Đã lưu endpoint local");
    loadDash();
  });
  document.getElementById("set_reset_ep").addEventListener("click", () => {
    saveEndpoints(DEFAULT_ENDPOINTS);
    document.getElementById("set_api_url").value = DEFAULT_ENDPOINTS.API_BASE_URL;
    document.getElementById("set_ai_url").value = DEFAULT_ENDPOINTS.AI_API_BASE_URL;
    showToast("Đã khôi phục endpoint mặc định");
  });
  document.getElementById("set_reload_quota").addEventListener("click", loadSettings);
}

async function loadSettings() {
  state.loaded.settings = true;
  const box = document.getElementById("set_quota");
  box.textContent = "Đang kiểm tra quota...";
  const [cf, el] = await Promise.allSettled([aiApi.cfUsage(), aiApi.elevenUsage()]);
  box.innerHTML = `
    <div class="quota-row"><strong>Cloudflare Workers AI:</strong> <span>${cf.status === "fulfilled" ? esc(JSON.stringify(cf.value?.summary || cf.value?.data || "OK")) : "Lỗi: " + esc(cf.reason?.message)}</span></div>
    <div class="quota-row"><strong>ElevenLabs TTS:</strong> <span>${el.status === "fulfilled" ? esc(JSON.stringify(el.value?.summary || el.value?.data || "OK")) : "Lỗi: " + esc(el.reason?.message)}</span></div>
  `;
}

// Init
renderDashShell();
renderProductsShell();
renderVideosShell();
renderStudioShell();
renderSettingsShell();
loadDash();
