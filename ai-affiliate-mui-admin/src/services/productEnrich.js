import { aiApi } from "./aiApi.js";
import { d1Api } from "./d1Api.js";

/**
 * Tự động chạy sau khi thêm sản phẩm mới:
 * 1) Gọi /api/ai/enrich-product (áp dụng cấu hình trong tavily_config)
 * 2) Nếu cấu hình đang tắt thì bỏ qua nhẹ nhàng
 * 3) Chỉ điền vào các cột còn trống / bằng 0 (không ghi đè dữ liệu user tự nhập)
 * 4) Gộp URL ảnh trích xuất được vào product_images (Image Raw) và đặt ảnh bìa nếu chưa có
 */
export async function autoEnrichProductAfterCreate({
  productId,
  productPayload,
  existingImages = [],
  onNotify,
  onRefresh,
}) {
  const title = String(productPayload?.title || "").trim();
  if (!productId || !title) return;

  onNotify?.(`Đã thêm "${title}". Đang chạy Tavily tìm thông tin & ảnh...`, "info");

  try {
    const res = await aiApi.enrichProduct({ title, product_id: productId });
    const data = res?.data || {};
    if (data.skipped) {
      onNotify?.(`Đã thêm "${title}" (tự động Tavily đang tắt trong cấu hình).`, "success");
      return;
    }

    const fields = data.fields || {};
    const foundImages = Array.isArray(data.images) ? data.images.filter(Boolean) : [];
    const maxImgs = Math.max(1, Math.min(20, Number(data?.config_used?.max_images || 12)));

    // Gộp ảnh: giữ ảnh user upload trước, nối thêm ảnh từ Tavily (loại trùng, tối đa maxImgs)
    const mergedImages = [];
    const seen = new Set();
    for (const url of [...existingImages, ...foundImages]) {
      const clean = String(url || "").trim();
      if (!clean || seen.has(clean)) continue;
      seen.add(clean);
      mergedImages.push(clean);
      if (mergedImages.length >= maxImgs) break;
    }

    const patch = {};
    if (!String(productPayload?.shop_name || "").trim() && fields.shop_name) {
      patch.shop_name = fields.shop_name;
    }
    if (!String(productPayload?.category || "").trim() && fields.category) {
      patch.category = fields.category;
    }
    if (!Number(productPayload?.price || 0) && Number(fields.price || 0) > 0) {
      patch.price = Number(fields.price);
    }
    if (!Number(productPayload?.original_price || 0) && Number(fields.original_price || 0) > 0) {
      patch.original_price = Number(fields.original_price);
    }
    if (
      (!Number(productPayload?.rating || 0) || Number(productPayload?.rating) === 4.9) &&
      Number(fields.rating || 0) > 0
    ) {
      patch.rating = Number(fields.rating);
    }
    if (!Number(productPayload?.review_count || 0) && Number(fields.review_count || 0) > 0) {
      patch.review_count = Number(fields.review_count);
    }
    if (!String(productPayload?.source_url || "").trim() && fields.source_url) {
      patch.source_url = fields.source_url;
    }
    if (!String(productPayload?.description || "").trim() && fields.description) {
      patch.description = fields.description;
    }
    if (!String(productPayload?.thumbnail_url || "").trim() && mergedImages[0]) {
      patch.thumbnail_url = mergedImages[0];
    }

    const tasks = [];
    if (Object.keys(patch).length > 0) {
      tasks.push(d1Api.update("products", productId, patch));
    }
    if (mergedImages.length > existingImages.length) {
      tasks.push(d1Api.syncProductImages(productId, mergedImages));
    }
    if (tasks.length > 0) {
      await Promise.all(tasks);
    }

    const addedImgCount = Math.max(0, mergedImages.length - existingImages.length);
    const updatedFieldsCount = Object.keys(patch).length;
    onNotify?.(
      `Tavily xong: đã điền ${updatedFieldsCount} thông tin & lưu ${addedImgCount} ảnh vào Image Raw (${data.sources?.length || 0} nguồn).`,
      "success"
    );
    await onRefresh?.();
  } catch (err) {
    onNotify?.(
      `Đã lưu sản phẩm nhưng Tavily tự điền gặp lỗi: ${String(err?.message || err).slice(0, 140)}`,
      "warning"
    );
  }
}
