import { d1Api, aiApi } from "../core/api.js";
import { extractList } from "../core/utils.js";
import { DESKTOP_UI_VERSION } from "../core/config.js";

export function mountDashboard(bodyEl, { openWin }) {
  bodyEl.innerHTML = `
    <div class="app-toolbar">
      <strong>AI Affiliate Studio <span class="muted">${DESKTOP_UI_VERSION}</span></strong>
      <button type="button" class="btn btn-sm" id="dash_refresh">↻ Làm mới</button>
    </div>
    <div class="kpi-grid">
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
      Cấu trúc mới <code>core/ + apps/</code> chạy song song với <code>UI v57</code> tại <code>/ai-affiliate-desktop-ui/</code>. Mỗi cửa sổ là 1 file riêng dễ mở rộng dần.
    </div>
  `;

  async function load() {
    bodyEl.querySelector("#kpi_prod").textContent = "...";
    bodyEl.querySelector("#kpi_vid").textContent = "...";
    bodyEl.querySelector("#kpi_aud").textContent = "...";
    bodyEl.querySelector("#kpi_ai").textContent = "...";

    const [pRes, vRes, hRes] = await Promise.allSettled([
      d1Api.list("products", 200),
      d1Api.list("videos", 200),
      aiApi.health(),
    ]);

    bodyEl.querySelector("#kpi_prod").textContent = pRes.status === "fulfilled" ? String(extractList(pRes.value).length) : "Lỗi";
    if (vRes.status === "fulfilled") {
      const vids = extractList(vRes.value);
      bodyEl.querySelector("#kpi_vid").textContent = String(vids.length);
      bodyEl.querySelector("#kpi_aud").textContent = String(vids.filter((v) => v.audio_url || v.audioUrl).length);
    } else {
      bodyEl.querySelector("#kpi_vid").textContent = "Lỗi";
      bodyEl.querySelector("#kpi_aud").textContent = "—";
    }
    bodyEl.querySelector("#kpi_ai").textContent =
      hRes.status === "fulfilled" ? `Online (${hRes.value?.version || hRes.value?.worker_version || "OK"})` : "Offline";
  }

  bodyEl.querySelector("#dash_refresh").addEventListener("click", load);
  bodyEl.querySelectorAll("[data-go]").forEach((b) => b.addEventListener("click", () => openWin(b.dataset.go)));
  return { load };
}
