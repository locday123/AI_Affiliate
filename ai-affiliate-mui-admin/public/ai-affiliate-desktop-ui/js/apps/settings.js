import { aiApi } from "../core/api.js";
import { getEndpoints, saveEndpoints, DEFAULT_ENDPOINTS } from "../core/config.js";
import { esc, showToast } from "../core/utils.js";

export function mountSettings(bodyEl, { onEndpointChange }) {
  let loaded = false;
  const ep = getEndpoints();

  bodyEl.innerHTML = `
    <div class="info-box">
      <strong>Endpoints API</strong> (lưu cục bộ trên trình duyệt — không ảnh hưởng <code>UI v57</code>)
    </div>
    <div class="form-grid" style="grid-template-columns:1fr;">
      <label>D1 Manager API URL
        <input type="url" class="inp" id="set_api_url" value="${esc(ep.API_BASE_URL)}">
      </label>
      <label>AI Worker URL
        <input type="url" class="inp" id="set_ai_url" value="${esc(ep.AI_API_BASE_URL)}">
      </label>
    </div>
    <div style="display:flex;gap:8px;flex-wrap:wrap;">
      <button type="button" class="btn btn-primary btn-sm" id="set_save_ep">💾 Lưu endpoint</button>
      <button type="button" class="btn btn-sm" id="set_reset_ep">↺ Mặc định</button>
      <button type="button" class="btn btn-sm" id="set_reload_quota">📊 Kiểm tra Quota</button>
    </div>
    <div class="quota-box" id="set_quota">Nhấn <strong>Kiểm tra Quota</strong> để xem trạng thái Cloudflare AI &amp; ElevenLabs.</div>
  `;

  async function load(force = false) {
    if (loaded && !force) return;
    loaded = true;
    const box = bodyEl.querySelector("#set_quota");
    box.textContent = "Đang kiểm tra quota...";
    const [cf, el] = await Promise.allSettled([aiApi.cfUsage(), aiApi.elevenUsage()]);
    box.innerHTML = `
      <div class="quota-row"><strong>Cloudflare Workers AI:</strong> <span>${cf.status === "fulfilled" ? esc(JSON.stringify(cf.value?.summary || cf.value?.data || "OK")) : "Lỗi: " + esc(cf.reason?.message)}</span></div>
      <div class="quota-row"><strong>ElevenLabs TTS:</strong> <span>${el.status === "fulfilled" ? esc(JSON.stringify(el.value?.summary || el.value?.data || "OK")) : "Lỗi: " + esc(el.reason?.message)}</span></div>
    `;
  }

  bodyEl.querySelector("#set_save_ep").addEventListener("click", () => {
    saveEndpoints({
      API_BASE_URL: bodyEl.querySelector("#set_api_url").value,
      AI_API_BASE_URL: bodyEl.querySelector("#set_ai_url").value,
    });
    showToast("Đã lưu endpoint local");
    if (typeof onEndpointChange === "function") onEndpointChange();
  });
  bodyEl.querySelector("#set_reset_ep").addEventListener("click", () => {
    saveEndpoints(DEFAULT_ENDPOINTS);
    bodyEl.querySelector("#set_api_url").value = DEFAULT_ENDPOINTS.API_BASE_URL;
    bodyEl.querySelector("#set_ai_url").value = DEFAULT_ENDPOINTS.AI_API_BASE_URL;
    showToast("Đã khôi phục endpoint mặc định");
  });
  bodyEl.querySelector("#set_reload_quota").addEventListener("click", () => load(true));

  return { load };
}
