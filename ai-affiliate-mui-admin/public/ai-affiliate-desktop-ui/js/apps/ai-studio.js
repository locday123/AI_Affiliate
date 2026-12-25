import { aiApi } from "../core/api.js";
import { copyText, showToast } from "../core/utils.js";

export function mountAiStudio(bodyEl) {
  bodyEl.innerHTML = `
    <div class="form-grid">
      <label>Tên sản phẩm
        <input type="text" class="inp" id="st_product" placeholder="VD: Quạt cầm tay mini sạc Type-C">
      </label>
      <label>Ghi chú / USP nổi bật
        <input type="text" class="inp" id="st_notes" placeholder="VD: Pin 4000mAh, gió mạnh 5 cấp, gọn nhẹ">
      </label>
    </div>
    <div style="display:flex;gap:8px;align-items:center;">
      <button type="button" class="btn btn-primary" id="st_gen_btn">✨ Tạo kịch bản AI</button>
      <button type="button" class="btn btn-sm" id="st_copy_btn">📋 Copy kết quả</button>
      <span class="muted" id="st_status"></span>
    </div>
    <textarea class="inp studio-out" id="st_output" placeholder="Kết quả kịch bản sẽ hiện ở đây..."></textarea>
  `;

  bodyEl.querySelector("#st_gen_btn").addEventListener("click", async () => {
    const productName = bodyEl.querySelector("#st_product").value.trim();
    const notes = bodyEl.querySelector("#st_notes").value.trim();
    if (!productName) return showToast("Nhập tên sản phẩm trước", "err");
    const btn = bodyEl.querySelector("#st_gen_btn");
    const status = bodyEl.querySelector("#st_status");
    btn.disabled = true;
    status.textContent = "Đang gọi AI Worker...";
    try {
      const res = await aiApi.generateScript({
        product_name: productName,
        productName,
        notes,
        description: notes,
      });
      bodyEl.querySelector("#st_output").value =
        res.script || res.content || res.data?.script || JSON.stringify(res, null, 2);
      status.textContent = "Hoàn tất!";
      showToast("Đã tạo kịch bản thành công");
    } catch (e) {
      status.textContent = "Lỗi: " + e.message;
      showToast("AI lỗi: " + e.message, "err");
    } finally {
      btn.disabled = false;
    }
  });

  bodyEl.querySelector("#st_copy_btn").addEventListener("click", () => {
    const v = bodyEl.querySelector("#st_output").value;
    if (v) copyText(v);
  });

  return {};
}
