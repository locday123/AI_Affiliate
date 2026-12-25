import { d1Api } from "../core/api.js";
import { esc, norm, extractList, showToast } from "../core/utils.js";

export function mountProducts(bodyEl, { openWin }) {
  let items = [];
  let loaded = false;

  bodyEl.innerHTML = `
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
        <thead><tr><th>ID</th><th>Tên sản phẩm</th><th>Danh mục</th><th>AI</th><th></th></tr></thead>
        <tbody id="prod_tbody"></tbody>
      </table>
    </div>
  `;

  function render() {
    const q = norm(bodyEl.querySelector("#prod_search").value);
    const rows = items.filter((p) => !q || norm(`${p.name || ""} ${p.category || ""}`).includes(q));
    bodyEl.querySelector("#prod_meta").textContent = `Hiển thị ${rows.length} / ${items.length} sản phẩm`;
    const tb = bodyEl.querySelector("#prod_tbody");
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
        openWin("win_studio");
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
          load(true);
        } catch (e) {
          showToast("Lỗi xoá: " + e.message, "err");
        }
      })
    );
  }

  async function load(force = false) {
    if (loaded && !force) return;
    loaded = true;
    bodyEl.querySelector("#prod_meta").textContent = "Đang tải từ D1...";
    try {
      items = extractList(await d1Api.list("products", 200));
      render();
    } catch (e) {
      bodyEl.querySelector("#prod_meta").textContent = "Lỗi tải sản phẩm: " + e.message;
    }
  }

  bodyEl.querySelector("#prod_refresh").addEventListener("click", () => load(true));
  bodyEl.querySelector("#prod_search").addEventListener("input", render);
  bodyEl.querySelector("#prod_toggle_add").addEventListener("click", () => {
    const f = bodyEl.querySelector("#prod_add_form");
    f.style.display = f.style.display === "none" ? "flex" : "none";
  });
  bodyEl.querySelector("#prod_save_btn").addEventListener("click", async () => {
    const name = bodyEl.querySelector("#prod_new_name").value.trim();
    if (!name) return showToast("Nhập tên sản phẩm trước", "err");
    try {
      await d1Api.create("products", {
        name,
        category: bodyEl.querySelector("#prod_new_cat").value.trim() || null,
        affiliate_link: bodyEl.querySelector("#prod_new_link").value.trim() || null,
      });
      bodyEl.querySelector("#prod_new_name").value = "";
      bodyEl.querySelector("#prod_new_cat").value = "";
      bodyEl.querySelector("#prod_new_link").value = "";
      showToast("Đã thêm sản phẩm lên D1");
      load(true);
    } catch (e) {
      showToast("Lỗi: " + e.message, "err");
    }
  });

  return { load };
}
