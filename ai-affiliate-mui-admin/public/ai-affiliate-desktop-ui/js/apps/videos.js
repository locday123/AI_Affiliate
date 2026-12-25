import { d1Api } from "../core/api.js";
import { esc, norm, extractList, copyText } from "../core/utils.js";

export function mountVideos(bodyEl) {
  let items = [];
  let loaded = false;

  bodyEl.innerHTML = `
    <div class="app-toolbar">
      <input type="text" class="inp" id="vid_search" placeholder="Tìm tiêu đề hoặc nội dung kịch bản...">
      <button type="button" class="btn btn-sm" id="vid_refresh">↻ Tải lại</button>
    </div>
    <div class="list-meta" id="vid_meta">Chưa tải dữ liệu.</div>
    <div class="cards-list" id="vid_list"></div>
  `;

  function render() {
    const q = norm(bodyEl.querySelector("#vid_search").value);
    const rows = items.filter((v) => !q || norm(`${v.title || ""} ${v.script || ""}`).includes(q));
    bodyEl.querySelector("#vid_meta").textContent = `Hiển thị ${rows.length} / ${items.length} kịch bản`;
    const box = bodyEl.querySelector("#vid_list");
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
        const v = items.find((x) => String(x.id) === b.dataset.copyVid);
        if (v) copyText(String(v.script || v.voice_script || ""));
      })
    );
  }

  async function load(force = false) {
    if (loaded && !force) return;
    loaded = true;
    bodyEl.querySelector("#vid_meta").textContent = "Đang tải từ D1...";
    try {
      items = extractList(await d1Api.list("videos", 200));
      render();
    } catch (e) {
      bodyEl.querySelector("#vid_meta").textContent = "Lỗi tải kịch bản: " + e.message;
    }
  }

  bodyEl.querySelector("#vid_refresh").addEventListener("click", () => load(true));
  bodyEl.querySelector("#vid_search").addEventListener("input", render);
  return { load };
}
