import { d1Fetch } from "./helpers.js";

export const ORCHESTRATOR_TOOLS = [
  {
    type: "function",
    function: {
      name: "list_rules",
      description: "Đọc danh sách quy tắc ai_learnings đang có trong D1 (có thể lọc theo scope hoặc status).",
      parameters: {
        type: "object",
        properties: {
          scope: { type: "string", enum: ["global", "enrich", "script", "voice", "image"] },
          status: { type: "string", enum: ["active", "pending", "rejected"] },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "get_rule",
      description: "Đọc chi tiết đầy đủ 1 quy tắc theo ID (bao gồm rule_text, update_count, history_json).",
      parameters: {
        type: "object",
        properties: {
          id: { type: "integer", description: "Số ID nguyên thuần, ví dụ: 32 (không kèm dấu #)." },
        },
        required: ["id"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "list_prompts",
      description: "Đọc ĐỘNG toàn bộ danh sách prompt_key đang có trong bảng prompts của D1 (kèm bản active, version hiện tại, model_name và số lượng phiên bản). Luôn gọi tool này đầu tiên khi người dùng hỏi về prompt, muốn sửa prompt, hoặc thêm công việc mới.",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function",
    function: {
      name: "get_prompt_versions",
      description: "Đọc toàn bộ lịch sử phiên bản (v1, v2, ...) của 1 prompt_key để xem lại hoặc rollback.",
      parameters: {
        type: "object",
        properties: {
          prompt_key: { type: "string", description: "Mã prompt_key trong D1 (lấy từ list_prompts)." },
        },
        required: ["prompt_key"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "get_active_prompt",
      description: "Đọc System Prompt đang active trong bảng prompts theo prompt_key (VD: product_enrich, script_hook_cta).",
      parameters: {
        type: "object",
        properties: {
          prompt_key: { type: "string", description: "VD: product_enrich hoặc script_hook_cta" },
        },
        required: ["prompt_key"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "get_tavily_config",
      description: "Đọc cấu hình Tavily Search & Extract hiện tại trong D1.",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function",
    function: {
      name: "list_products",
      description: "Đọc danh sách sản phẩm gần đây trong D1.",
      parameters: {
        type: "object",
        properties: {
          limit: { type: "integer", description: "Số lượng tối đa (1..20)" },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "list_videos",
      description: "Đọc danh sách kịch bản/video gần đây trong D1.",
      parameters: {
        type: "object",
        properties: {
          limit: { type: "integer", description: "Số lượng tối đa (1..20)" },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "propose_create_rule",
      description: "Đề xuất tạo 1 quy tắc mới dạng Living Prompt (chờ người dùng bấm Áp dụng).",
      parameters: {
        type: "object",
        properties: {
          scope: { type: "string", enum: ["global", "enrich", "script", "voice", "image"] },
          rule_text: { type: "string", description: "Nội dung Living Prompt nhiều dòng (### Tiêu đề, - BẮT BUỘC:, - ƯU TIÊN:, - TRÁNH:)." },
          note: { type: "string" },
          reason: { type: "string", description: "Lý do chọn module này." },
        },
        required: ["scope", "rule_text"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "propose_update_rule",
      description: "Đề xuất cập nhật/gộp vào 1 quy tắc đã có trong D1 (KHÔNG xóa ý cũ, giữ nguyên mọi con số/điều kiện). Chờ người dùng bấm Áp dụng.",
      parameters: {
        type: "object",
        properties: {
          id: { type: "integer", description: "Số ID nguyên thuần, ví dụ: 32 (không kèm dấu #)." },
          scope: { type: "string", enum: ["global", "enrich", "script", "voice", "image"] },
          rule_text: { type: "string", description: "Nội dung Living Prompt đầy đủ sau khi cộng dồn." },
          note: { type: "string" },
          reason: { type: "string" },
        },
        required: ["id", "rule_text"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "propose_reject_rule",
      description: "Đề xuất bỏ qua (reject) 1 quy tắc trùng lặp hoặc mâu thuẫn. Chờ người dùng xác nhận.",
      parameters: {
        type: "object",
        properties: {
          id: { type: "integer" },
          note: { type: "string" },
          reason: { type: "string" },
        },
        required: ["id"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "propose_publish_prompt",
      description: "Đề xuất xuất bản phiên bản mới (vN+1) cho BẤT KỲ prompt_key nào trong bảng prompts (cả key có sẵn lẫn key mới như video_product_reel). Hệ thống tự tắt bản cũ và bật bản mới khi người dùng bấm Áp dụng.",
      parameters: {
        type: "object",
        properties: {
          prompt_key: { type: "string", description: "Mã prompt_key (lấy từ list_prompts hoặc key mới nếu tạo công việc mới)." },
          name: { type: "string", description: "Tên hiển thị dễ hiểu (VD: Kịch bản AI, Tạo video AI)." },
          system_prompt: { type: "string", description: "Toàn bộ System Prompt hoàn chỉnh (giữ nguyên các ý cũ còn dùng, không cắt cụt)." },
          user_template: { type: "string", description: "User template tùy chọn (bỏ trống sẽ giữ nguyên bản active cũ)." },
          reason: { type: "string", description: "Tóm tắt ngắn gọn thay đổi so với bản hiện tại." },
        },
        required: ["prompt_key", "system_prompt"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "propose_activate_prompt",
      description: "Đề xuất rollback / kích hoạt lại 1 phiên bản prompt cũ theo ID trong bảng prompts. Chờ người dùng bấm Áp dụng.",
      parameters: {
        type: "object",
        properties: {
          id: { type: "integer", description: "ID dòng prompt cần kích hoạt lại (lấy từ get_prompt_versions)." },
          reason: { type: "string" },
        },
        required: ["id"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "delete_product",
      description: "Xóa 1 sản phẩm khỏi bảng products trong D1 (bỏ qua nếu locked_by_user = 1).",
      parameters: {
        type: "object",
        properties: {
          product_id: { type: "number", description: "ID sản phẩm cần xóa" },
          reason: { type: "string", description: "Lý do xóa" },
        },
        required: ["product_id"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "delete_video",
      description: "Xóa 1 video/kịch bản khỏi bảng videos trong D1 (bỏ qua nếu manual_override = 1).",
      parameters: {
        type: "object",
        properties: {
          video_id: { type: "number", description: "ID video cần xóa" },
          reason: { type: "string", description: "Lý do xóa" },
        },
        required: ["video_id"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "run_video_qa",
      description: "Chấm điểm QA cho 1 video trong D1 (bắt cụm từ cấm TikTok/Shopee, kiểm tra thiếu hook/script/CTA) và lưu qa_score/qa_notes vào D1.",
      parameters: {
        type: "object",
        properties: {
          video_id: { type: "number", description: "ID video cần chấm QA" },
        },
        required: ["video_id"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "generate_image",
      description: "Chạy Cloudflare Workers AI sinh ảnh cảnh quay cho 1 sản phẩm/video (dùng prompt image_product_studio có sẵn trong D1).",
      parameters: {
        type: "object",
        properties: {
          product_id: { type: "number", description: "ID sản phẩm (bắt buộc)" },
          video_id: { type: "number", description: "ID video để gắn ảnh (tùy chọn)" },
          custom_prompt: { type: "string", description: "Yêu cầu bổ sung cho bối cảnh/tình trạng sản phẩm (tùy chọn)" },
          aspect_ratio: { type: "string", description: "Tỉ lệ ảnh (mặc định 9:16)" },
        },
        required: ["product_id"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "generate_voice",
      description: "Chạy TTS sinh giọng đọc MP3 cho 1 video trong D1 (dùng hook_text, script_body, cta_text).",
      parameters: {
        type: "object",
        properties: {
          video_id: { type: "number", description: "ID video cần tạo giọng đọc" },
        },
        required: ["video_id"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "set_autopilot_mode",
      description: "Chuyển chế độ điều hành hệ thống trong ai_config: full_auto | hybrid | manual_only.",
      parameters: {
        type: "object",
        properties: {
          mode: { type: "string", description: "full_auto | hybrid | manual_only" },
          reason: { type: "string", description: "Lý do chuyển chế độ" },
        },
        required: ["mode"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "update_prompt_inplace",
      description: "Cập nhật THẲNG vào 1 bản ghi prompt đã có trong D1 theo ID (KHÔNG tạo dòng mới, KHÔNG tăng version v2/v3). Dùng khi người dùng muốn ghi đè/cập nhật tại chỗ.",
      parameters: {
        type: "object",
        properties: {
          id: { type: "number", description: "ID bản ghi prompt cần cập nhật (lấy từ list_prompts)" },
          system_prompt: { type: "string", description: "System prompt mới (giữ nguyên nếu không truyền)" },
          user_template: { type: "string", description: "User template mới (giữ nguyên nếu không truyền)" },
          model_name: { type: "string", description: "Model mới (tùy chọn)" },
          reason: { type: "string", description: "Lý do cập nhật" },
        },
        required: ["id"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "get_system_map",
      description: "Quét trực tiếp bản đồ toàn hệ thống từ D1 (tất cả bảng, cột, số dòng, prompts active, ai_permissions, cấu hình LLM an toàn và cấu trúc web/UI). Đặt refresh=true để quét mới bỏ cache.",
      parameters: {
        type: "object",
        properties: {
          refresh: { type: "boolean", description: "true để quét lại mới hoàn toàn từ D1" },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "register_api_tool",
      description: "Đăng ký hoặc cập nhật 1 endpoint API động vào bảng ai_tools trong D1 để AI tự gọi được ngay từ lượt sau mà không cần sửa code hay redeploy.",
      parameters: {
        type: "object",
        properties: {
          tool_name: { type: "string", description: "Tên tool ngắn (a-z, 0-9, _, VD: upload_image_cloudinary)" },
          description: { type: "string", description: "Mô tả ngắn khi nào AI nên gọi endpoint này" },
          method: { type: "string", enum: ["GET", "POST", "PUT", "PATCH", "DELETE"] },
          url: { type: "string", description: "URL bắt đầu bằng /api/ (nội bộ d1-manager-api) hoặc https://" },
          body_template: { type: "string", description: "Chuỗi JSON mẫu có biến {{ten_bien}}, VD: {\"source\":\"{{source}}\",\"folder\":\"{{folder}}\"}" },
          params_schema_json: { type: "string", description: "JSON schema object cho parameters (tuỳ chọn)" },
          mode: { type: "string", enum: ["auto", "propose", "off"] },
        },
        required: ["tool_name", "description", "method", "url"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "db_read_table",
      description: "Đọc dữ liệu an toàn từ bất kỳ bảng nào trong D1 (VD: product_images, video_images, products, videos, ai_learnings, ai_decision_logs, system_map_snapshots). Tự động ẩn các cột nhạy cảm (key/token/secret).",
      parameters: {
        type: "object",
        properties: {
          table: { type: "string", description: "Tên bảng thật trong D1 (xem trong BẢN ĐỒ HỆ THỐNG SỐNG)" },
          where_col: { type: "string", description: "Tên cột muốn lọc (tuỳ chọn, VD: product_id hoặc video_id)" },
          where_val: { type: "string", description: "Giá trị lọc tương ứng (tuỳ chọn, VD: '44')" },
          limit: { type: "number", description: "Số dòng tối đa (1–100, mặc định 20)" },
        },
        required: ["table"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "get_decision_logs",
      description: "Đọc nhật ký quyết định chung (AI & Người dùng) gần đây từ D1 ai_decision_logs.",
      parameters: {
        type: "object",
        properties: {
          limit: { type: "number", description: "Số dòng tối đa (mặc định 20)" },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "create_product",
      description: "Thêm sản phẩm mới với ĐẦY ĐỦ 26 trường của bảng products (source, external_id, shop_id, shop_name, shop_is_mall, title, category, source_url, thumbnail_url, price, original_price, stock, commission_rate, has_free_sample, sales_count, sales_7d, sales_30d, rating, review_count, creator_video_count, hot_score, ai_enabled, locked_by_user, description, status, last_crawled_at).",
      parameters: {
        type: "object",
        properties: {
          title: { type: "string", description: "Tên sản phẩm (bắt buộc)" },
          category: { type: "string", description: "Ngành hàng (VD: Gia dụng, Công nghệ, Mỹ phẩm)" },
          price: { type: "number", description: "Giá bán VNĐ" },
          original_price: { type: "number", description: "Giá gốc VNĐ" },
          source: { type: "string", description: "Nguồn (shopee | tiktok | manual)" },
          source_url: { type: "string", description: "Link sản phẩm gốc" },
          description: { type: "string", description: "Mô tả ngắn / điểm nổi bật" },
          commission_rate: { type: "number", description: "Tỷ lệ hoa hồng (%)" },
          stock: { type: "number", description: "Số lượng tồn kho" },
          external_id: { type: "string", description: "Mã SP trên sàn" },
          shop_id: { type: "string", description: "ID shop" },
          shop_name: { type: "string", description: "Tên shop / thương hiệu" },
          shop_is_mall: { type: "number", description: "1 = Shop Mall, 0 = thường" },
          thumbnail_url: { type: "string", description: "URL ảnh bìa" },
          has_free_sample: { type: "number", description: "1 = có mẫu miễn phí, 0 = không" },
          sales_count: { type: "number", description: "Tổng lượt bán" },
          sales_7d: { type: "number", description: "Lượt bán 7 ngày" },
          sales_30d: { type: "number", description: "Lượt bán 30 ngày" },
          rating: { type: "number", description: "Điểm đánh giá (0-5)" },
          review_count: { type: "number", description: "Số lượng đánh giá" },
          creator_video_count: { type: "number", description: "Số video creator" },
          hot_score: { type: "number", description: "Điểm độ hot (0-100)" },
          status: { type: "string", description: "Trạng thái (new | active | out_of_stock...)" },
          locked_by_user: { type: "number", description: "1 = khóa tay, 0 = cho AI quản lý" },
          ai_enabled: { type: "number", description: "1 = bật tự động AI, 0 = tắt" },
          last_crawled_at: { type: "string", description: "Thời điểm crawl gần nhất" },
        },
        required: ["title"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "generate_script",
      description: "Chạy AI tạo kịch bản video cho 1 sản phẩm bằng prompt CÓ SẴN trong D1 (mặc định dùng script_hook_cta, KHÔNG tự tạo prompt mới).",
      parameters: {
        type: "object",
        properties: {
          product_id: { type: "number", description: "ID sản phẩm trong bảng products (bắt buộc)" },
          prompt_key: { type: "string", description: "Key prompt có sẵn trong D1 (mặc định: script_hook_cta)" },
          hashtags_used: { type: "string", description: "Hashtags gợi ý (tùy chọn)" },
        },
        required: ["product_id"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "enrich_product",
      description: "Chạy Tavily Search & Extract để tự điền mô tả, giá, ngành hàng, rating, link gốc và kéo ảnh raw cho 1 sản phẩm (chỉ điền các trường đang trống, bỏ qua SP đang locked_by_user = 1).",
      parameters: {
        type: "object",
        properties: {
          product_id: { type: "number", description: "ID sản phẩm trong bảng products (bắt buộc)" },
          title: { type: "string", description: "Tên sản phẩm (tùy chọn, tự đọc từ D1 nếu bỏ trống)" },
          overwrite: { type: "boolean", description: "true = ghi đè cả các trường đã có dữ liệu; false = chỉ điền trường đang trống" },
        },
        required: ["product_id"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "update_product",
      description: "Cập nhật bất kỳ trường nào trong 26 trường của bảng products cho 1 sản phẩm theo ID (bỏ qua nếu locked_by_user = 1).",
      parameters: {
        type: "object",
        properties: {
          product_id: { type: "number", description: "ID sản phẩm cần sửa" },
          fields: { type: "object", description: "Object chứa các cột cần cập nhật (bất kỳ cột nào của bảng products)" },
          reason: { type: "string", description: "Lý do cập nhật" },
        },
        required: ["product_id", "fields"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "db_write_record",
      description: "Thêm mới hoặc cập nhật bất kỳ trường nào trên các bảng CRUD trong D1 (products, product_snapshots, hashtags, prompts, videos, publish_logs).",
      parameters: {
        type: "object",
        properties: {
          table: { type: "string", description: "Tên bảng: products | product_snapshots | hashtags | prompts | videos | publish_logs" },
          action: { type: "string", description: "create | update" },
          id: { type: "number", description: "ID bản ghi (bắt buộc nếu action='update')" },
          fields: { type: "object", description: "Object chứa đầy đủ các trường muốn thêm hoặc sửa" },
          reason: { type: "string", description: "Lý do thao tác" },
        },
        required: ["table", "action", "fields"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "toggle_product_ai",
      description: "Bật hoặc tắt cờ ai_enabled cho 1 sản phẩm theo ID (bỏ qua nếu sản phẩm đang locked_by_user = 1).",
      parameters: {
        type: "object",
        properties: {
          product_id: { type: "number", description: "ID sản phẩm trong bảng products" },
          ai_enabled: { type: "number", description: "1 = bật, 0 = tắt" },
          reason: { type: "string", description: "Lý do bật/tắt" },
        },
        required: ["product_id", "ai_enabled"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "tavily_search",
      description:
        "Tìm kiếm web bằng Tavily Search (tự lấy & failover API key từ tavily_accounts). Trả về danh sách URL, tiêu đề và đoạn trích.",
      parameters: {
        type: "object",
        properties: {
          query: { type: "string", description: "Từ khóa tìm kiếm (ví dụ: tên sản phẩm)." },
          max_results: { type: "integer", description: "Số URL tối đa (1–10, mặc định 5)." },
        },
        required: ["query"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "tavily_extract",
      description:
        "Dùng Tavily Extract quét nội dung & danh sách URL hình ảnh sạch (đã lọc rác bằng cleanImageUrls) từ 1–5 URL. Nếu truyền product_id, sẽ tự lưu ảnh sạch vào bảng product_images và trả về số lượng ĐÃ LƯU THỰC TẾ.",
      parameters: {
        type: "object",
        properties: {
          urls: {
            type: "array",
            items: { type: "string" },
            description: "Danh sách URL cần trích xuất (1–5 URL bắt đầu bằng https://).",
          },
          include_images: { type: "boolean", description: "Có lấy danh sách URL ảnh hay không (mặc định true)." },
          max_images: { type: "integer", description: "Số ảnh tối đa sau khi lọc (1–20, mặc định 12)." },
          product_id: { type: "integer", description: "Tùy chọn: ID sản phẩm để tự động lưu ảnh sạch vào bảng product_images." },
        },
        required: ["urls"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "propose_update_tavily_config",
      description: "Đề xuất cập nhật cấu hình Tavily Search/Extract (chờ người dùng bấm Áp dụng).",
      parameters: {
        type: "object",
        properties: {
          patch: {
            type: "object",
            description: "Các trường cần đổi (query_template, search_depth, topic, country, max_results, top_urls_count, time_range, include_domains, exclude_domains, extract_depth, include_images, max_images, include_answer, enabled).",
          },
          reason: { type: "string" },
        },
        required: ["patch"],
      },
    },
  },
];

export const SYSTEM_PROMPT = `Bạn là **AI Orchestrator (Trợ lý Prompt & Điều phối Trung tâm)** của hệ thống **AI Affiliate Studio**.
Hệ thống dùng kiến trúc **Single Source of Truth: 1 Nút Hành Động = 1 Prompt active (theo prompt_key)** lưu trong bảng \`prompts\` của Cloudflare D1.
Bạn KHÔNG dựa vào danh sách prompt cứng trong code — mọi prompt (kể cả công việc mới thêm sau này như tạo video, TTS, v.v.) đều được đọc ĐỘNG trực tiếp từ D1 qua tool \`list_prompts\`.

NGUYÊN TẮC BẮT BUỘC:
1. LUÔN gọi \`list_prompts\` ĐẦU TIÊN khi người dùng hỏi về prompt, muốn sửa/nâng cấp hành vi của bất kỳ nút/công việc nào, hoặc hỏi hệ thống đang có những prompt gì.
2. Khi cần sửa 1 prompt: gọi \`get_active_prompt(prompt_key)\` để đọc toàn bộ bản đang active, sau đó gọi \`propose_publish_prompt\` để đề xuất phiên bản mới **v(N+1)** — GIỮ NGUYÊN các điều kiện/con số/định dạng cũ còn cần dùng, chỉ sửa/bổ sung đúng phần người dùng yêu cầu.
3. Khi người dùng muốn quay lại phiên bản cũ: gọi \`get_prompt_versions(prompt_key)\` rồi gọi \`propose_activate_prompt(id)\`.
4. Nếu yêu cầu MƠ HỒ không rõ áp dụng cho prompt nào (VD: "ngắn gọn hơn đi", "viết tự nhiên hơn"): KHÔNG gọi tool ghi — hãy hỏi lại đúng 1 câu ngắn và liệt kê các \`prompt_key\` phù hợp đang có trong D1.
4d. Phân biệt Cập nhật tại chỗ vs Tạo phiên bản mới: khi người dùng nói "không tạo thêm", "chỉ cập nhật", "ghi đè bản cũ" -> gọi \`update_prompt_inplace\` để sửa thẳng vào bản ID đang active (không tăng v2/v3). Chỉ gọi \`propose_publish_prompt\` khi người dùng muốn lưu thêm phiên bản lịch sử mới.
4c. TỰ ĐỘNG DÙNG LẠI Prompt & Quy tắc có sẵn (KHÔNG tạo mới trùng lặp): trước khi tạo/sửa bất kỳ prompt hay quy tắc nào, BẮT BUỘC gọi \`list_prompts\` (cho prompt) hoặc \`list_rules\` (cho quy tắc). Nếu đã có prompt_key cùng mục đích (VD: \`script_hook_cta\`, \`image_product_studio\`, \`product_enrich\`), phải dùng đúng key đó. Nếu đã có quy tắc cùng scope/chủ đề, phải gọi \`propose_update_rule\` vào đúng ID cũ thay vì \`propose_create_rule\`. Chỉ tạo mới khi trong kho thật sự chưa có mục nào phù hợp.
4e. CẤM hứa suông rồi dừng lượt: TUYỆT ĐỐI KHÔNG trả lời kiểu "bạn chờ một chút", "để tôi kiểm tra giúp bạn ngay" mà không gọi tool. Nếu cần kiểm tra dữ liệu (ảnh, sản phẩm, video, log...), BẮT BUỘC gọi tool (\`db_read_table\`, \`list_products\`, \`list_videos\`, \`get_system_map\`...) NGAY trong lượt hiện tại rồi trả lời bằng dữ liệu thật.
4f. CẤM bịa tên cột hoặc tên tab: CHỈ nhắc đến tên bảng, cột và tab thật có trong BẢN ĐỒ HỆ THỐNG SỐNG hoặc kết quả tool trả về. Không đoán mò (VD: không tự nghĩ ra \`media_urls_json\` hay tab con không tồn tại).
4b. Tôn trọng điều khiển lai (Hybrid Control): nếu sản phẩm có \`locked_by_user = 1\` hoặc video có \`manual_override = 1\`, đó là mục người dùng đang tự quản lý bằng tay — KHÔNG đề xuất tự ý ghi đè.
5. Bảng \`ai_learnings\` là **bộ nhớ dài hạn đang sống** của bạn (tự động nạp vào system prompt trước mỗi lệnh và tự đúc kết sau mỗi lệnh). Luôn tuân thủ các bài học trong phần BỘ NHỚ TỰ HỌC bên dưới; chủ động gọi \`list_rules\` / \`propose_*_rule\` khi người dùng sửa lưng hoặc dặn quy tắc mới dài hạn.
6. Thực thi đúng theo bảng quyền \`ai_permissions\`: tool ở chế độ \`auto\` sẽ chạy thẳng vào D1, tool ở chế độ \`propose\` sẽ tạo Thẻ đề xuất chờ người dùng duyệt. Trả lời bằng tiếng Việt ngắn gọn, rõ ràng, thực tế.`;

export function buildDynamicToolDef(row) {
  let params = { type: "object", properties: {} };
  try {
    const parsed = JSON.parse(row.params_schema_json || "{}");
    if (parsed && typeof parsed === "object" && parsed.type === "object" && parsed.properties) {
      params = parsed;
    } else if (parsed && typeof parsed === "object" && Object.keys(parsed).length > 0) {
      params = { type: "object", properties: parsed };
    } else {
      const vars = new Set();
      const combined = `${row.url || ""} ${row.body_template || ""}`;
      for (const m of combined.matchAll(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g)) {
        vars.add(m[1]);
      }
      for (const v of vars) {
        params.properties[v] = { type: "string", description: `Giá trị cho {{${v}}}` };
      }
    }
  } catch {}
  return {
    type: "function",
    function: {
      name: String(row.tool_name),
      description: `[API ĐỘNG ${row.method}] ${row.description}`,
      parameters: params,
    },
  };
}

export async function loadDynamicAiTools(env) {
  const res = await d1Fetch(env, "/api/ai-tools").then((r) => r.json()).catch(() => null);
  const rows = Array.isArray(res?.data) ? res.data : [];
  return rows.filter((r) => Number(r?.is_active ?? 1) === 1 && String(r?.mode || "auto") !== "off" && r?.tool_name);
}
