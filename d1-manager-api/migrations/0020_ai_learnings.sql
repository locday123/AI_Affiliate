-- Migration 0020: Bảng ai_learnings (AI tự rút quy tắc lưu vào D1) + seed prompt product_enrich
CREATE TABLE IF NOT EXISTS ai_learnings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  scope TEXT NOT NULL DEFAULT 'global',
  product_id INTEGER,
  rule_text TEXT NOT NULL,
  source TEXT NOT NULL DEFAULT 'manual',
  status TEXT NOT NULL DEFAULT 'pending',
  confidence TEXT NOT NULL DEFAULT 'medium',
  note TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_ai_learnings_status_scope
  ON ai_learnings(status, scope, id DESC);

INSERT INTO prompts (prompt_key, name, model_name, version, system_prompt, user_template, is_active)
SELECT
  'product_enrich',
  'Bóc tách thông tin sản phẩm (Tavily Enrich)',
  'google/gemini-3.1-flash-lite',
  1,
  'Bạn là trợ lý trích xuất dữ liệu sản phẩm thương mại điện tử tại Việt Nam. Chỉ trả về đúng 1 JSON object hợp lệ dựa trên dữ liệu đã trích xuất. Không bịa số liệu nếu không có trong dữ liệu.',
  'Tôi vừa thêm sản phẩm mới: "{{title}}".
Từ kết quả tìm kiếm Tavily với từ khóa "{{query}}" và nội dung trích xuất từ các website sau:
{{top_urls}}
{{tavily_answer}}

--- DỮ LIỆU TỪ TAVILY ---
{{context}}
--- HẾT ---

Yêu cầu:
- Chỉ trả về duy nhất 1 JSON object hợp lệ (không thêm văn bản ngoài JSON).
- Nếu không thấy số liệu thì để chuỗi rỗng "" hoặc 0.
- "price" và "original_price" là số nguyên VNĐ (ví dụ 28990000).
- "description" viết gọn gàng, thực tế, dễ đọc (khoảng 3-6 dòng): nêu tóm tắt điểm nổi bật, thông số chính, mức giá tham khảo tại VN và lưu ý nếu có.

Cấu trúc JSON:
{
  "shop_name": "Tên cửa hàng/hãng/website chính",
  "category": "Danh mục sản phẩm ngắn gọn",
  "price": 0,
  "original_price": 0,
  "rating": 0,
  "review_count": 0,
  "source_url": "URL phù hợp nhất trong các URL trên",
  "description": "Mô tả chi tiết & thông số chính sản phẩm"
}',
  1
WHERE NOT EXISTS (
  SELECT 1 FROM prompts WHERE prompt_key = 'product_enrich'
);
