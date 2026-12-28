import {
  DEFAULT_D1_API_BASE_URL,
  DEFAULT_OPENROUTER_BASE_URL,
  DEFAULT_OPENROUTER_MODEL,
} from "../config.js";
import { applyCorsHeaders, jsonError, jsonOk } from "../lib/response.js";
import { loadAiConfig } from "../lib/aiConfig.js";
import { loadAiPermissionsMap, mapOrchestratorToolToPermissionKey } from "../lib/aiPermissions.js";
import { loadManagedLlmAccounts } from "../lib/llmAccounts.js";
import { loadActivePromptByKey } from "../lib/aiLearnings.js";
import { handleChatLearningCoach } from "./learnings.js";
import { handleEnrichProduct } from "./enrichProduct.js";
import { handleGenerateScript } from "./script.js";
import { handleGenerateImage } from "./image.js";
import { handleGenerateVoice } from "./voice.js";
import { handleQaVideo } from "./qa.js";

function d1Fetch(env, path, options = {}) {
  const baseUrl = String(env?.D1_API_BASE_URL || DEFAULT_D1_API_BASE_URL).replace(/\/+$/, "");
  if (env?.D1_API?.fetch) {
    return env.D1_API.fetch(`https://d1-api.internal${path}`, options);
  }
  return fetch(`${baseUrl}${path}`, options);
}

async function callD1(env, path, options = {}) {
  const headers = {
    ...(options.body ? { "Content-Type": "application/json" } : {}),
    ...(options.headers || {}),
  };
  const res = await d1Fetch(env, path, { ...options, headers });
  const json = await res.json().catch(() => null);
  if (!res.ok || (json && json.success === false)) {
    throw new Error(json?.error || `D1 API lỗi HTTP ${res.status} (${path})`);
  }
  return json?.data ?? json;
}

function detectExistingPromptAlias(rawKey = "", existingKeys = []) {
  const k = String(rawKey || "").toLowerCase();
  const has = (x) => existingKeys.includes(x);
  if (has(k)) return null;
  if (/(script|kich_ban|hook|cta|caption)/.test(k) && has("script_hook_cta")) return "script_hook_cta";
  if (/(image|photo|anh|studio|thumbnail)/.test(k) && has("image_product_studio")) return "image_product_studio";
  if (/(enrich|tavily|extract|product_info|mo_ta)/.test(k) && has("product_enrich")) return "product_enrich";
  return null;
}

function computeWordOverlap(a = "", b = "") {
  const tok = (s) =>
    new Set(
      String(s || "")
        .toLowerCase()
        .replace(/[^\p{L}\p{N}\s]/gu, " ")
        .split(/\s+/)
        .filter((w) => w.length >= 2)
    );
  const sa = tok(a);
  const sb = tok(b);
  if (sa.size === 0 || sb.size === 0) return 0;
  let inter = 0;
  for (const w of sa) if (sb.has(w)) inter++;
  return inter / Math.min(sa.size, sb.size);
}

const VALID_SCOPES = new Set(["global", "enrich", "script", "voice", "image"]);

const PRODUCT_COLUMNS = [
  "source", "external_id", "shop_id", "shop_name", "shop_is_mall",
  "title", "category", "source_url", "thumbnail_url",
  "price", "original_price", "stock", "commission_rate", "has_free_sample",
  "sales_count", "sales_7d", "sales_30d", "rating", "review_count",
  "creator_video_count", "hot_score", "ai_enabled", "locked_by_user",
  "description", "status", "last_crawled_at",
];

const DB_WRITABLE_TABLES = new Set([
  "products", "product_snapshots", "hashtags", "prompts", "videos", "publish_logs",
]);

function pickProductFields(raw = {}, { includeDefaults = false } = {}) {
  const out = {};
  for (const col of PRODUCT_COLUMNS) {
    if (raw[col] !== undefined && raw[col] !== null) {
      out[col] = raw[col];
    }
  }
  if (includeDefaults) {
    if (out.source === undefined) out.source = "manual";
    if (out.status === undefined) out.status = "new";
    if (out.ai_enabled === undefined) out.ai_enabled = 1;
  }
  return out;
}
const ALLOWED_TAVILY_KEYS = new Set([
  "enabled",
  "query_template",
  "search_depth",
  "topic",
  "country",
  "max_results",
  "top_urls_count",
  "time_range",
  "include_domains",
  "exclude_domains",
  "extract_depth",
  "include_images",
  "max_images",
  "include_answer",
]);

function parseRuleId(raw) {
  if (raw == null) return 0;
  if (typeof raw === "number") return Number.isFinite(raw) && raw > 0 ? Math.trunc(raw) : 0;
  const m = String(raw).match(/\d+/);
  return m ? Number(m[0]) : 0;
}

function normScope(raw, fallback = "global") {
  const v = String(raw || "").trim().toLowerCase();
  return VALID_SCOPES.has(v) ? v : fallback;
}

function sanitizeTavilyPatch(patch = {}) {
  const out = {};
  if (!patch || typeof patch !== "object") return out;
  for (const [k, v] of Object.entries(patch)) {
    if (ALLOWED_TAVILY_KEYS.has(k) && v !== undefined) {
      out[k] = v;
    }
  }
  return out;
}

async function resolveLlm(env) {
  const [aiConfig, { accounts: llmPool }] = await Promise.all([
    loadAiConfig(env),
    loadManagedLlmAccounts(env),
  ]);
  const acc = llmPool.find((a) => a && a.api_key && a.base_url);
  if (acc) {
    return {
      apiKey: acc.api_key,
      baseUrl: String(acc.base_url || DEFAULT_OPENROUTER_BASE_URL).trim().replace(/\/+$/, ""),
      model: String(aiConfig?.smart_model || acc.default_model || aiConfig?.default_model || DEFAULT_OPENROUTER_MODEL).trim(),
    };
  }
  const fallbackKey = String(aiConfig?.openrouter_api_key || env?.OPENROUTER_API_KEY || "").trim();
  if (fallbackKey) {
    return {
      apiKey: fallbackKey,
      baseUrl: String(aiConfig?.base_url || DEFAULT_OPENROUTER_BASE_URL).trim().replace(/\/+$/, ""),
      model: String(aiConfig?.smart_model || aiConfig?.default_model || DEFAULT_OPENROUTER_MODEL).trim(),
    };
  }
  return null;
}

const ORCHESTRATOR_TOOLS = [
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

const SYSTEM_PROMPT = `Bạn là **AI Orchestrator (Trợ lý Prompt & Điều phối Trung tâm)** của hệ thống **AI Affiliate Studio**.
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

async function fetchGroupedPrompts(env) {
  const res = await d1Fetch(env, "/api/prompts/grouped").then((r) => r.json()).catch(() => null);
  if (res?.success && Array.isArray(res.data)) return res.data;
  // Fallback đọc bảng thô /api/prompts nếu d1-manager-api chưa redeploy bản mới
  const raw = await d1Fetch(env, "/api/prompts?limit=200").then((r) => r.json()).catch(() => ({ data: [] }));
  const rows = Array.isArray(raw?.data) ? raw.data : [];
  const map = new Map();
  for (const row of rows) {
    const key = String(row.prompt_key || "").trim();
    if (!key) continue;
    if (!map.has(key)) map.set(key, { prompt_key: key, active: null, latest_version: 0, versions: [] });
    const g = map.get(key);
    g.versions.push(row);
    if (Number(row.version || 0) > g.latest_version) g.latest_version = Number(row.version || 0);
    if (!g.active && Number(row.is_active ?? 0) === 1) g.active = row;
  }
  return Array.from(map.values()).map((g) => ({
    ...g,
    active: g.active || g.versions[0] || null,
    version_count: g.versions.length,
  }));
}

async function fetchAllRules(env) {
  const res = await d1Fetch(env, "/api/ai-learnings").then((r) => r.json()).catch(() => ({ data: [] }));
  return Array.isArray(res?.data) ? res.data : [];
}

const CONF_RANK = { high: 3, medium: 2, low: 1 };

function renderTemplateStr(tpl, args = {}) {
  return String(tpl || "").replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_, k) =>
    args && args[k] !== undefined && args[k] !== null ? String(args[k]) : ""
  );
}

function buildDynamicToolDef(row) {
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

async function loadDynamicAiTools(env) {
  const res = await d1Fetch(env, "/api/ai-tools").then((r) => r.json()).catch(() => null);
  const rows = Array.isArray(res?.data) ? res.data : [];
  return rows.filter((r) => Number(r?.is_active ?? 1) === 1 && String(r?.mode || "auto") !== "off" && r?.tool_name);
}

let _systemMapCache = null;
let _systemMapCacheAt = 0;

async function loadSystemMap(env, forceRefresh = false) {
  const now = Date.now();
  if (!forceRefresh && _systemMapCache && now - _systemMapCacheAt < 60000) {
    return _systemMapCache;
  }
  const res = await d1Fetch(env, "/api/system-map").then((r) => r.json()).catch(() => null);
  const data = res?.data || null;
  if (data) {
    _systemMapCache = data;
    _systemMapCacheAt = now;
  }
  return data;
}

function formatSystemMapForPrompt(map) {
  if (!map || !Array.isArray(map.tables)) return "";
  const lines = [];
  const tblLines = map.tables.map(
    (t) => `  - ${t.name} (${t.rows} dòng): ${(t.columns || []).slice(0, 18).join(", ")}`
  );
  lines.push("BẢNG D1 (quét trực tiếp từ database):\n" + tblLines.join("\n"));

  if (Array.isArray(map.active_prompts) && map.active_prompts.length > 0) {
    lines.push(
      "PROMPTS ACTIVE: " +
        map.active_prompts.map((p) => `${p.prompt_key}(v${p.version || 1})`).join(", ")
    );
  }
  if (map.ai_config) {
    lines.push(
      `CHẾ ĐỘ HIỆN TẠI: autopilot=${map.ai_config.autopilot_mode || "hybrid"}, default_model=${map.ai_config.default_model || "(trống)"}`
    );
  }
  if (Array.isArray(map.ui_map?.tabs) && map.ui_map.tabs.length > 0) {
    lines.push(
      "CẤU TRÚC WEB/UI: " +
        map.ui_map.tabs.map((t) => t.name).join(", ") +
        (Array.isArray(map.ui_map.settings_panels)
          ? " | Cài đặt: " + map.ui_map.settings_panels.map((p) => p.name).join(", ")
          : "")
    );
  }
  return "BẢN ĐỒ HỆ THỐNG SỐNG (tự động cập nhật, không cần nhớ cứng):\n" + lines.join("\n");
}

async function buildMemoryBlock(env, getRulesFn) {
  const [rules, logsRes, sysMap] = await Promise.all([
    getRulesFn().catch(() => []),
    d1Fetch(env, "/api/ai-decision-logs?limit=8").then((r) => r.json()).catch(() => ({ data: [] })),
    loadSystemMap(env, false).catch(() => null),
  ]);

  const activeRules = (Array.isArray(rules) ? rules : [])
    .filter((r) => String(r?.status || "") === "active" && String(r?.rule_text || "").trim())
    .sort((a, b) => {
      const ca = CONF_RANK[String(a?.confidence || "medium")] || 1;
      const cb = CONF_RANK[String(b?.confidence || "medium")] || 1;
      if (cb !== ca) return cb - ca;
      const ua = Number(a?.update_count || 0);
      const ub = Number(b?.update_count || 0);
      if (ub !== ua) return ub - ua;
      return Number(b?.id || 0) - Number(a?.id || 0);
    })
    .slice(0, 20);

  const recentLogs = Array.isArray(logsRes?.data) ? logsRes.data.slice(0, 8) : [];

  const parts = [];
  const sysText = formatSystemMapForPrompt(sysMap);
  if (sysText) parts.push(sysText);
  if (activeRules.length > 0) {
    const lines = activeRules.map(
      (r) => `- [#${r.id} | ${r.scope || "global"} | ${r.confidence || "medium"}] ${String(r.rule_text).trim()}`
    );
    parts.push("BỘ NHỚ TỰ HỌC (các quy tắc/sở thích đã học từ lệnh trước — bắt buộc áp dụng):\n" + lines.join("\n"));
  }
  if (recentLogs.length > 0) {
    const logLines = recentLogs.map(
      (l) => `- [${l.actor || "system"} | ${l.action || ""}${l.status && l.status !== "ok" ? ` | ${l.status}` : ""}] ${String(l.summary || l.detail || "").slice(0, 140)}`
    );
    parts.push("HOẠT ĐỘNG GẦN ĐÂY (ai_decision_logs — tránh lặp lại lỗi cũ):\n" + logLines.join("\n"));
  }
  return parts.length > 0 ? "\n\n" + parts.join("\n\n") : "";
}

async function autoLearnAfterTurn(env, llm, { userMsg, finalReply, toolTrace, activeRules }) {
  try {
    const cleanUser = String(userMsg || "").trim();
    if (cleanUser.length < 8) return;
    if (!llm?.apiKey || !llm?.baseUrl || !llm?.model) return;

    const toolSummary = (Array.isArray(toolTrace) ? toolTrace : [])
      .slice(-8)
      .map((t) => `${t?.name || "tool"}:${t?.ok === false ? "ERR(" + String(t?.error || "").slice(0, 80) + ")" : "ok"}`)
      .join(", ");

    const existingList = (Array.isArray(activeRules) ? activeRules : [])
      .filter((r) => String(r?.status || "") === "active")
      .slice(0, 20)
      .map((r) => `#${r.id} [${r.scope}]: ${String(r.rule_text || "").slice(0, 120)}`)
      .join("\n");

    const reflectPrompt = `Bạn là bộ lọc trí nhớ tự học cho AI Orchestrator. Hãy xem lượt hội thoại vừa xong và CHỈ rút ra quy tắc/sở thích/bài học THẬT SỰ MỚI, tái sử dụng được cho các lệnh sau (tối đa 2 mục).
KHÔNG lưu: lời chào, câu hỏi thông thường, dữ liệu tạm thời của 1 lần tra cứu, hoặc điều đã có sẵn trong danh sách bên dưới.
Chỉ trả về đúng 1 JSON object hợp lệ dạng:
{"learnings":[{"scope":"orchestrator|global|script|enrich|image|voice","rule_text":"Câu quy tắc ngắn gọn, cụ thể, tiếng Việt","confidence":"low|medium|high","reason":"Vì sao đáng nhớ"}]}
Nếu không có bài học mới, trả về {"learnings":[]}.

CÁC QUY TẮC ĐÃ CÓ:
${existingList || "(chưa có)"}

LƯỢT VỪA XONG:
- Người dùng: ${cleanUser.slice(0, 600)}
- Tool đã chạy: ${toolSummary || "(không có)"}
- AI trả lời: ${String(finalReply || "").slice(0, 500)}`;

    const isCfGateway = String(llm.baseUrl || "").includes("gateway.ai.cloudflare.com");
    const headers = {
      Authorization: `Bearer ${llm.apiKey}`,
      "Content-Type": "application/json",
      "X-Title": "AI Affiliate Auto-Learn",
      ...(isCfGateway
        ? { "cf-aig-authorization": `Bearer ${String(env?.CF_AIG_TOKEN || llm.apiKey || "").trim()}` }
        : {}),
    };

    const res = await fetch(`${llm.baseUrl}/chat/completions`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        model: llm.model,
        messages: [{ role: "user", content: reflectPrompt }],
        temperature: 0.1,
        max_tokens: 450,
      }),
    });
    if (!res.ok) return;
    const data = await res.json().catch(() => ({}));
    const raw = String(data?.choices?.[0]?.message?.content || "").trim();
    const jsonMatch = raw.match(/\{[\s\S]*\}/);
    if (!jsonMatch) return;
    const parsed = JSON.parse(jsonMatch[0]);
    const items = Array.isArray(parsed?.learnings) ? parsed.learnings.slice(0, 2) : [];
    if (!items.length) return;

    const allowedScopes = new Set(["global", "orchestrator", "script", "enrich", "image", "voice"]);
    const allowedConf = new Set(["low", "medium", "high"]);
    const pool = Array.isArray(activeRules) ? activeRules.filter((r) => String(r?.status || "") === "active") : [];

    for (const item of items) {
      const ruleText = String(item?.rule_text || "").trim();
      if (ruleText.length < 10) continue;
      const scope = allowedScopes.has(String(item?.scope || "").toLowerCase())
        ? String(item.scope).toLowerCase()
        : "orchestrator";
      const confidence = allowedConf.has(String(item?.confidence || "").toLowerCase())
        ? String(item.confidence).toLowerCase()
        : "medium";
      const reason = String(item?.reason || "Tự học từ lệnh Orchestrator").trim();

      const dup = pool.find((r) => computeWordOverlap(r.rule_text || "", ruleText) >= 0.55);
      if (dup) {
        const nextConf = dup.confidence === "low" ? "medium" : "high";
        await d1Fetch(env, `/api/ai-learnings/${dup.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            confidence: nextConf,
            note: `Củng cố tự động: ${reason}`,
            bump_update_count: true,
          }),
        }).catch(() => {});
        await d1Fetch(env, "/api/ai-decision-logs", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            actor: "ai_auto_learn",
            action: "merge_learning",
            entity_type: "ai_learning",
            entity_id: String(dup.id),
            status: "ok",
            summary: `Củng cố bài học #${dup.id} → ${nextConf}: ${String(dup.rule_text || "").slice(0, 100)}`,
          }),
        }).catch(() => {});
      } else {
        const created = await d1Fetch(env, "/api/ai-learnings", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            scope,
            rule_text: ruleText,
            source: "auto",
            status: "active",
            confidence,
            note: reason,
          }),
        }).then((r) => r.json()).catch(() => null);
        const newId = created?.data?.id;
        pool.push({ id: newId || 0, scope, rule_text: ruleText, status: "active", confidence });
        await d1Fetch(env, "/api/ai-decision-logs", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            actor: "ai_auto_learn",
            action: "create_learning",
            entity_type: "ai_learning",
            entity_id: newId ? String(newId) : "",
            status: "ok",
            summary: `Tự học mới [${scope}]: ${ruleText.slice(0, 120)}`,
          }),
        }).catch(() => {});
      }
    }
  } catch {
    // Im lặng để không ảnh hưởng trải nghiệm chat chính
  }
}

/**
 * POST /api/ai/orchestrate
 * AI Orchestrator hợp nhất dùng Tool Calling (max 4 vòng lặp đọc + tạo danh sách đề xuất đã validate).
 * Tự động fallback về handleChatLearningCoach nếu model không hỗ trợ tool calling.
 */
function extractReasoningText(msg) {
  if (!msg || typeof msg !== "object") return "";
  if (typeof msg.reasoning === "string" && msg.reasoning.trim()) return msg.reasoning.trim();
  if (typeof msg.reasoning_content === "string" && msg.reasoning_content.trim()) return msg.reasoning_content.trim();
  if (Array.isArray(msg.reasoning_details)) {
    const parts = msg.reasoning_details
      .map((d) => String(d?.text || d?.summary || "").trim())
      .filter(Boolean);
    if (parts.length) return parts.join("\n");
  }
  return "";
}

async function runOrchestrateCore(env, body, emit = () => {}, ctx = null) {
  const startedAt = Date.now();
  const llm = await resolveLlm(env);
  if (!llm) {
    throw Object.assign(new Error("Chưa có tài khoản LLM khả dụng trong Cấu hình AI."), { status: 400 });
  }

  const rawMessages = Array.isArray(body?.messages) ? body.messages : [];
  const history = rawMessages
    .slice(-14)
    .map((m) => ({
      role: m?.role === "assistant" ? "assistant" : "user",
      content: String(m?.content || "").trim(),
    }))
    .filter((m) => m.content);

  if (!history.length) {
    throw Object.assign(new Error("Vui lòng nhập nội dung yêu cầu."), { status: 400 });
  }

  const toolTrace = [];
  const reasoningLog = [];
  const proposals = [];
  let cachedRules = null;

  const getRules = async () => {
    if (!cachedRules) cachedRules = await fetchAllRules(env);
    return cachedRules;
  };

  const memoryBlock = await buildMemoryBlock(env, getRules);
  const messages = [{ role: "system", content: SYSTEM_PROMPT + memoryBlock }, ...history];

  const permsMap = await loadAiPermissionsMap(env);
  const dynamicToolsList = await loadDynamicAiTools(env);
  const dynamicToolsMap = new Map(dynamicToolsList.map((r) => [String(r.tool_name), r]));
  let finalReply = "";
  let emptyPromiseNudges = 0;
  const isCfGateway = String(llm.baseUrl || "").includes("gateway.ai.cloudflare.com");
  let useIncludeReasoning = !isCfGateway;

  for (let round = 0; round < 8; round++) {
    emit("status", {
      text: round === 0 ? "Đang phân tích yêu cầu & chọn tool phù hợp..." : "Đang tổng hợp dữ liệu từ D1...",
      round,
    });

    const buildBody = (withReasoning) => ({
      model: llm.model,
      messages,
      tools: [...ORCHESTRATOR_TOOLS.filter((t) => { const perm = permsMap.get(mapOrchestratorToolToPermissionKey(t?.function?.name)); return !perm || perm.mode !== "off"; }), ...dynamicToolsList.map(buildDynamicToolDef)],
      tool_choice: "auto",
      max_tokens: 2200,
      ...(withReasoning ? { include_reasoning: true } : {}),
    });

    const llmHeaders = {
      Authorization: `Bearer ${llm.apiKey}`,
      "Content-Type": "application/json",
      "X-Title": "AI Affiliate Orchestrator",
      ...(isCfGateway
        ? { "cf-aig-authorization": `Bearer ${String(env?.CF_AIG_TOKEN || llm.apiKey || "").trim()}` }
        : {}),
    };

    let res = await fetch(`${llm.baseUrl}/chat/completions`, {
      method: "POST",
      headers: llmHeaders,
      body: JSON.stringify(buildBody(useIncludeReasoning)),
    });

    let payload = await res.json().catch(() => ({}));

    // Nếu provider không chấp nhận include_reasoning thì thử lại ngay không kèm cờ này
    const retryErrText = String(
      payload?.error?.message ||
      (Array.isArray(payload) ? payload?.[0]?.error?.message || payload?.[0]?.message : "") ||
      ""
    );
    if (!res.ok && useIncludeReasoning && res.status === 400 && /reasoning/i.test(retryErrText)) {
      useIncludeReasoning = false;
      res = await fetch(`${llm.baseUrl}/chat/completions`, {
        method: "POST",
        headers: llmHeaders,
        body: JSON.stringify(buildBody(false)),
      });
      payload = await res.json().catch(() => ({}));
    }

    if (!res.ok) {
      const errMsg = String(payload?.error?.message || "");
      // Nếu model không hỗ trợ tool calling -> fallback êm về chat-learning-coach
      if (round === 0 && /tool|function/i.test(errMsg)) {
        emit("status", { text: "Model chưa hỗ trợ Tool Calling → đang chuyển sang Rule Coach..." });
        const fb = await handleChatLearningCoach(env, body);
        const fbJson = await fb.json().catch(() => ({}));
        if (fbJson?.success && fbJson?.data) {
          const d = fbJson.data;
          return {
            reply: d.reply,
            proposals: d.proposal ? [{ ...d.proposal, kind: "rule" }] : [],
            clarify_options: Array.isArray(d.options) ? d.options : [],
            tool_trace: [{ tool: "fallback_coach", summary: "Model chưa hỗ trợ Tool Calling → tự chuyển sang Rule Coach." }],
            reasoning_log: reasoningLog,
            elapsed_ms: Date.now() - startedAt,
            model: llm.model,
          };
        }
      }
      const cfErrMsg =
        errMsg ||
        (typeof payload?.error === "string" ? payload.error : "") ||
        payload?.errors?.[0]?.message ||
        (Array.isArray(payload) ? payload?.[0]?.message : "") ||
        payload?.message ||
        "";
      throw Object.assign(new Error(`Lỗi LLM (${res.status}): ${cfErrMsg || "Không rõ"}`), { status: 502 });
    }

    const msg = payload?.choices?.[0]?.message || {};
    const reasoningText = extractReasoningText(msg);
    if (reasoningText) {
      reasoningLog.push(reasoningText);
      emit("reasoning", { text: reasoningText, round });
    }

    const toolCalls = Array.isArray(msg.tool_calls) ? msg.tool_calls : [];

    if (!toolCalls.length) {
      const candidate = String(msg.content || "").trim();
      const isEmptyPromise =
        emptyPromiseNudges < 2 &&
        round < 6 &&
        /(vui lòng chờ|chờ một chút|đợi một chút|đang thực hiện|sẽ thực hiện|sẽ gọi|sẽ truy vấn|sẽ kiểm tra|không phản hồi cho đến khi|blocking call)/i.test(candidate);
      if (isEmptyPromise) {
        emptyPromiseNudges += 1;
        emit("status", { text: "Phát hiện AI chưa gọi tool thật — đang ép gọi tool trực tiếp...", round });
        messages.push({ role: "assistant", content: candidate });
        messages.push({
          role: "user",
          content: "HỆ THỐNG: Bạn CHƯA gọi bất kỳ tool nào trong lượt vừa rồi (chỉ viết văn bản). Hãy PHÁT tool_calls thật ngay bây giờ để thực hiện các bước bạn vừa nói, TUYỆT ĐỐI không viết 'vui lòng chờ' hay mô tả trước.",
        });
        continue;
      }
      finalReply = candidate;
      break;
    }

    messages.push({
      role: "assistant",
      content: msg.content || "",
      tool_calls: toolCalls,
    });

    for (const tc of toolCalls) {
      const fnName = String(tc?.function?.name || "");
      let args = {};
      try {
        args = JSON.parse(tc?.function?.arguments || "{}");
      } catch {
        args = {};
      }

      const startLabels = {
        list_prompts: "Đang đọc động danh sách prompt_key trong D1...",
        get_prompt_versions: `Đang đọc lịch sử phiên bản "${String(args.prompt_key || "")}"...`,
        propose_activate_prompt: `Đang tạo đề xuất rollback về prompt #${parseRuleId(args.id) || "?"}...`,
        list_rules: "Đang đọc danh sách quy tắc trong D1...",
        get_rule: `Đang mở chi tiết quy tắc #${parseRuleId(args.id) || "?"}...`,
        get_active_prompt: `Đang đọc prompt gốc "${String(args.prompt_key || "")}"...`,
        get_tavily_config: "Đang đọc cấu hình Tavily hiện tại...",
        list_products: "Đang đọc sản phẩm gần đây từ D1...",
        list_videos: "Đang đọc kịch bản/video gần đây từ D1...",
        propose_create_rule: "Đang tạo thẻ đề xuất quy tắc mới...",
        propose_update_rule: `Đang kiểm tra & tạo đề xuất cập nhật #${parseRuleId(args.id) || "?"}...`,
        propose_reject_rule: `Đang tạo đề xuất bỏ qua #${parseRuleId(args.id) || "?"}...`,
        propose_publish_prompt: `Đang chuẩn bị bản xuất bản prompt "${String(args.prompt_key || "")}"...`,
        propose_update_tavily_config: "Đang kiểm tra whitelist cấu hình Tavily...",
      };
      emit("tool_start", { tool: fnName, summary: startLabels[fnName] || `Đang gọi ${fnName}...` });

      let toolOutput = { ok: false, error: `Unknown tool: ${fnName}` };
      let traceSummary = fnName;

      // ---- READ TOOLS ----
      if (fnName === "list_prompts") {
        const groups = await fetchGroupedPrompts(env);
        traceSummary = `Đọc động ${groups.length} prompt_key từ D1`;
        toolOutput = {
          count: groups.length,
          prompts: groups.map((g) => ({
            prompt_key: g.prompt_key,
            name: g.active?.name || g.prompt_key,
            active_id: g.active?.id || null,
            active_version: Number(g.active?.version || 1),
            latest_version: Number(g.latest_version || 1),
            version_count: Number(g.version_count || g.versions?.length || 1),
            model_name: g.active?.model_name || "",
            system_prompt_preview: String(g.active?.system_prompt || "").slice(0, 260),
          })),
        };
      } else if (fnName === "get_prompt_versions") {
        const key = String(args.prompt_key || "").trim();
        const groups = await fetchGroupedPrompts(env);
        const found = groups.find((g) => g.prompt_key === key);
        traceSummary = found ? `Đọc ${found.versions.length} phiên bản của ${key}` : `Không thấy ${key}`;
        toolOutput = found
          ? {
              prompt_key: key,
              active_id: found.active?.id || null,
              versions: found.versions.map((v) => ({
                id: Number(v.id),
                version: Number(v.version || 1),
                name: v.name,
                is_active: Number(v.is_active ?? 0) === 1,
                system_prompt_preview: String(v.system_prompt || "").slice(0, 220),
              })),
            }
          : { ok: false, error: `Không tìm thấy prompt_key: ${key}` };
      } else if (fnName === "list_rules") {
        const all = await getRules();
        const filtered = all.filter((r) => {
          if (args.scope && normScope(r.scope) !== normScope(args.scope)) return false;
          if (args.status && String(r.status) !== String(args.status)) return false;
          return true;
        });
        traceSummary = `Đọc ${filtered.length} quy tắc${args.scope ? ` [${args.scope}]` : ""}${args.status ? ` (${args.status})` : ""}`;
        toolOutput = {
          count: filtered.length,
          rules: filtered.map((r) => ({
            id: Number(r.id),
            scope: normScope(r.scope),
            status: r.status,
            update_count: Number(r.update_count || 0),
            rule_text: String(r.rule_text || ""),
          })),
        };
      } else if (fnName === "get_rule") {
        const id = parseRuleId(args.id);
        const all = await getRules();
        const found = all.find((r) => Number(r.id) === id);
        traceSummary = found ? `Đọc chi tiết #${id} [${normScope(found.scope)}]` : `Không thấy #${id}`;
        toolOutput = found
          ? {
              id: Number(found.id),
              scope: normScope(found.scope),
              status: found.status,
              update_count: Number(found.update_count || 0),
              rule_text: String(found.rule_text || ""),
              note: found.note || "",
            }
          : { ok: false, error: `Không tìm thấy quy tắc #${id}` };
      } else if (fnName === "get_active_prompt") {
        const key = String(args.prompt_key || "").trim();
        const pr = await loadActivePromptByKey(env, key);
        traceSummary = pr ? `Đọc prompt ${key} (v${pr.version || 1})` : `Không thấy ${key}`;
        toolOutput = pr
          ? {
              prompt_key: pr.prompt_key,
              name: pr.name,
              version: Number(pr.version || 1),
              system_prompt: String(pr.system_prompt || ""),
              user_template: String(pr.user_template || ""),
            }
          : { ok: false, error: `Không tìm thấy prompt active cho key: ${key}` };
      } else if (fnName === "get_tavily_config") {
        const cfgRes = await d1Fetch(env, "/api/tavily-config").then((r) => r.json()).catch(() => null);
        traceSummary = "Đọc cấu hình Tavily hiện tại";
        toolOutput = cfgRes?.data || { ok: false, error: "Không đọc được tavily_config" };
      } else if (fnName === "list_products") {
        const lim = Math.max(1, Math.min(20, Number(args.limit || 10)));
        const pRes = await d1Fetch(env, `/api/products?limit=${lim}`).then((r) => r.json()).catch(() => ({ data: [] }));
        const list = Array.isArray(pRes?.data) ? pRes.data : [];
        traceSummary = `Đọc ${list.length} sản phẩm gần đây`;
        toolOutput = {
          count: list.length,
          products: list.map((p) => ({
            id: p.id,
            title: p.title,
            price: p.price,
            category: p.category,
            review_count: p.review_count,
            description: String(p.description || "").slice(0, 180),
          })),
        };
      } else if (fnName === "list_videos") {
        const lim = Math.max(1, Math.min(20, Number(args.limit || 10)));
        const vRes = await d1Fetch(env, `/api/videos?limit=${lim}`).then((r) => r.json()).catch(() => ({ data: [] }));
        const list = Array.isArray(vRes?.data) ? vRes.data : [];
        traceSummary = `Đọc ${list.length} kịch bản/video`;
        toolOutput = {
          count: list.length,
          videos: list.map((v) => ({
            id: v.id,
            status: v.status,
            hook_text: String(v.hook_text || "").slice(0, 140),
            title_caption: String(v.title_caption || "").slice(0, 120),
          })),
        };
      }
      else if (fnName === "delete_product") {
        const pid = Number(args.product_id || 0);
        const reason = String(args.reason || "Xóa sản phẩm qua AI Orchestrator").trim();
        if (!pid) {
          traceSummary = "Chặn xóa SP (thiếu product_id)";
          toolOutput = { ok: false, error: "Thiếu product_id hợp lệ." };
        } else {
          const products = await callD1(env, "/api/products");
          const found = Array.isArray(products) ? products.find((x) => Number(x.id) === pid) : null;
          if (!found) {
            traceSummary = `Không tìm thấy SP #${pid}`;
            toolOutput = { ok: false, error: `Sản phẩm #${pid} không tồn tại.` };
          } else if (Number(found.locked_by_user || 0) === 1) {
            traceSummary = `Bỏ qua xóa SP #${pid} (đang khóa tay)`;
            toolOutput = { ok: false, error: `Sản phẩm #${pid} đang bị khóa tay (locked_by_user = 1).` };
          } else {
            await callD1(env, `/api/products/${pid}`, { method: "DELETE" });
            await callD1(env, "/api/ai-decision-logs", {
              method: "POST",
              body: JSON.stringify({ actor: "ai", action: "delete_product", target_type: "product", target_id: pid, reason }),
            }).catch(() => {});
            traceSummary = `Đã xóa SP #${pid} (${found.title})`;
            toolOutput = { ok: true, deleted_id: pid, title: found.title };
          }
        }
      } else if (fnName === "delete_video") {
        const vid = Number(args.video_id || 0);
        const reason = String(args.reason || "Xóa video qua AI Orchestrator").trim();
        if (!vid) {
          traceSummary = "Chặn xóa video (thiếu video_id)";
          toolOutput = { ok: false, error: "Thiếu video_id hợp lệ." };
        } else {
          const videos = await callD1(env, "/api/videos");
          const found = Array.isArray(videos) ? videos.find((x) => Number(x.id) === vid) : null;
          if (!found) {
            traceSummary = `Không tìm thấy Video #${vid}`;
            toolOutput = { ok: false, error: `Video #${vid} không tồn tại.` };
          } else if (Number(found.manual_override || 0) === 1) {
            traceSummary = `Bỏ qua xóa Video #${vid} (đang khóa tay)`;
            toolOutput = { ok: false, error: `Video #${vid} đang bị khóa tay (manual_override = 1).` };
          } else {
            await callD1(env, `/api/videos/${vid}`, { method: "DELETE" });
            await callD1(env, "/api/ai-decision-logs", {
              method: "POST",
              body: JSON.stringify({ actor: "ai", action: "delete_video", target_type: "video", target_id: vid, reason }),
            }).catch(() => {});
            traceSummary = `Đã xóa Video #${vid}`;
            toolOutput = { ok: true, deleted_id: vid };
          }
        }
      } else if (fnName === "run_video_qa") {
        const vid = Number(args.video_id || 0);
        if (!vid) {
          traceSummary = "Chặn chấm QA (thiếu video_id)";
          toolOutput = { ok: false, error: "Thiếu video_id hợp lệ." };
        } else {
          const videos = await callD1(env, "/api/videos");
          const video = Array.isArray(videos) ? videos.find((x) => Number(x.id) === vid) : null;
          if (!video) {
            traceSummary = `Không tìm thấy Video #${vid}`;
            toolOutput = { ok: false, error: `Video #${vid} không tồn tại.` };
          } else {
            const products = await callD1(env, "/api/products").catch(() => []);
            const product = Array.isArray(products) ? products.find((p) => Number(p.id) === Number(video.product_id)) : {};
            const qaRes = await handleQaVideo(env, { video, product });
            const qaJson = await qaRes.json().catch(() => null);
            const qa = qaJson?.data || {};
            await callD1(env, `/api/videos/${vid}`, {
              method: "PATCH",
              body: JSON.stringify({ qa_score: qa.score ?? null, qa_notes: qa.summary || null }),
            }).catch(() => {});
            await callD1(env, "/api/ai-decision-logs", {
              method: "POST",
              body: JSON.stringify({
                actor: "ai",
                action: "run_video_qa",
                target_type: "video",
                target_id: vid,
                reason: qa.summary || `QA score: ${qa.score}/100`,
                meta: qa,
              }),
            }).catch(() => {});
            traceSummary = `Chấm QA Video #${vid}: ${qa.score}/100 (${qa.decision})`;
            toolOutput = { ok: true, video_id: vid, qa };
          }
        }
      } else if (fnName === "generate_image") {
        const pid = Number(args.product_id || 0);
        if (!pid) {
          traceSummary = "Chặn sinh ảnh (thiếu product_id)";
          toolOutput = { ok: false, error: "Thiếu product_id hợp lệ." };
        } else {
          const products = await callD1(env, "/api/products");
          const product = Array.isArray(products) ? products.find((x) => Number(x.id) === pid) : null;
          if (!product) {
            traceSummary = `Không tìm thấy SP #${pid}`;
            toolOutput = { ok: false, error: `Sản phẩm #${pid} không tồn tại.` };
          } else {
            const imgRes = await handleGenerateImage(env, {
              product,
              custom_prompt: String(args.custom_prompt || ""),
              aspect_ratio: String(args.aspect_ratio || "9:16"),
              reference_image_url: product.thumbnail_url || "",
            });
            const imgJson = await imgRes.json().catch(() => null);
            if (!imgRes.ok || !imgJson?.success) {
              traceSummary = `Sinh ảnh SP #${pid} lỗi`;
              toolOutput = { ok: false, error: imgJson?.error || `Lỗi sinh ảnh HTTP ${imgRes.status}` };
            } else {
              const data = imgJson.data || {};
              const vid = Number(args.video_id || 0);
              const rawSource = String(data.image_data_url || data.image_url || "").trim();

              // Bước 2: ghi log quota Neurons giống giao diện web
              if (data.neurons_used) {
                await callD1(env, "/api/ai-usage/log", {
                  method: "POST",
                  body: JSON.stringify({
                    model: data.model || "cf-workers-ai",
                    neurons: Number(data.neurons_used || 0),
                    action: "generate-image",
                  }),
                }).catch(() => {});
              }

              // Bước 3: upload ảnh lên Cloudinary qua /api/upload/image-from-url
              let uploadedUrl = "";
              let uploadError = "";
              if (rawSource) {
                const upRes = await d1Fetch(env, "/api/upload/image-from-url", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    source: rawSource,
                    folder: vid ? "ai-affiliate/videos" : "ai-affiliate/products",
                  }),
                }).then((r) => r.json()).catch((e) => ({ success: false, error: e?.message || "Lỗi upload Cloudinary" }));
                if (upRes?.success && (upRes?.data?.url || upRes?.data?.secure_url)) {
                  uploadedUrl = String(upRes.data.secure_url || upRes.data.url).trim();
                } else {
                  uploadError = String(upRes?.error || "Upload Cloudinary thất bại");
                }
              }

              // Bước 4: LUÔN lưu ảnh AI vào product_images (source='ai') để nằm đúng dưới sản phẩm
              // (và nếu có video_id thì gắn thêm vào video_images mà không ghi đè cảnh cũ)
              let savedToTable = "";
              if (uploadedUrl) {
                await callD1(env, `/api/products/${pid}/images`, {
                  method: "POST",
                  body: JSON.stringify({ image_url: uploadedUrl, source: "ai" }),
                }).catch(() => {});
                savedToTable = "product_images(source=ai)";

                if (vid) {
                  await callD1(env, `/api/videos/${vid}`, {
                    method: "PATCH",
                    body: JSON.stringify({ image_status: "done" }),
                  }).catch(() => {});
                  const existingVimgs = await callD1(env, `/api/videos/${vid}/images`).catch(() => []);
                  const existingUrls = (Array.isArray(existingVimgs) ? existingVimgs : [])
                    .map((x) => (typeof x === "string" ? x : x?.image_url || x?.url))
                    .filter(Boolean);
                  if (!existingUrls.includes(uploadedUrl)) {
                    await callD1(env, `/api/videos/${vid}/images`, {
                      method: "PUT",
                      body: JSON.stringify({ images: [...existingUrls, uploadedUrl] }),
                    }).catch(() => {});
                  }
                  savedToTable = "product_images(source=ai) + video_images";
                }
              } else if (vid) {
                await callD1(env, `/api/videos/${vid}`, {
                  method: "PATCH",
                  body: JSON.stringify({ image_status: "done" }),
                }).catch(() => {});
              }

              await callD1(env, "/api/ai-decision-logs", {
                method: "POST",
                body: JSON.stringify({
                  actor: "ai",
                  action: "generate_image",
                  target_type: vid ? "video" : "product",
                  target_id: vid || pid,
                  reason: uploadedUrl
                    ? `AI đã sinh ảnh (${data.model || "CF"}) & upload Cloudinary → ${savedToTable}`
                    : `AI đã sinh ảnh (${data.model || "CF"}), chưa upload được (${uploadError || "thiếu source"})`,
                  meta: { product_id: pid, video_id: vid || null, model: data.model, neurons_used: data.neurons_used, image_url: uploadedUrl || null, upload_error: uploadError || null },
                }),
              }).catch(() => {});

              traceSummary = uploadedUrl
                ? `Đã sinh & upload ảnh SP #${pid} → ${savedToTable}`
                : `Đã sinh ảnh SP #${pid} (lỗi upload: ${uploadError || "thiếu dữ liệu"})`;
              toolOutput = {
                ok: true,
                model: data.model,
                neurons_used: data.neurons_used,
                prompt_used: data.prompt_used,
                has_image: Boolean(rawSource),
                image_url: uploadedUrl || null,
                saved_to_table: savedToTable || null,
                upload_error: uploadError || null,
              };
            }
          }
        }
      } else if (fnName === "generate_voice") {
        const vid = Number(args.video_id || 0);
        if (!vid) {
          traceSummary = "Chặn tạo giọng (thiếu video_id)";
          toolOutput = { ok: false, error: "Thiếu video_id hợp lệ." };
        } else {
          const videos = await callD1(env, "/api/videos");
          const video = Array.isArray(videos) ? videos.find((x) => Number(x.id) === vid) : null;
          if (!video) {
            traceSummary = `Không tìm thấy Video #${vid}`;
            toolOutput = { ok: false, error: `Video #${vid} không tồn tại.` };
          } else {
            const vRes = await handleGenerateVoice(env, {
              hook_text: video.hook_text || "",
              script_body: video.script_body || "",
              cta_text: video.cta_text || "",
            });
            const vJson = await vRes.json().catch(() => null);
            if (!vRes.ok || !vJson?.success) {
              traceSummary = `Tạo giọng Video #${vid} lỗi`;
              toolOutput = { ok: false, error: vJson?.error || `Lỗi tạo giọng HTTP ${vRes.status}` };
            } else {
              const data = vJson.data || {};
              await callD1(env, `/api/videos/${vid}`, {
                method: "PATCH",
                body: JSON.stringify({ audio_status: "done" }),
              }).catch(() => {});
              await callD1(env, "/api/ai-decision-logs", {
                method: "POST",
                body: JSON.stringify({
                  actor: "ai",
                  action: "generate_voice",
                  target_type: "video",
                  target_id: vid,
                  reason: `AI đã tạo giọng đọc MP3 (${data.character_count || 0} ký tự, ${data.model_id || "TTS"})`,
                }),
              }).catch(() => {});
              traceSummary = `Đã tạo giọng đọc cho Video #${vid} (${data.character_count || 0} ký tự)`;
              toolOutput = { ok: true, video_id: vid, model_id: data.model_id, character_count: data.character_count, has_audio: Boolean(data.audio_data_url) };
            }
          }
        }
      } else if (fnName === "set_autopilot_mode") {
        const nextMode = String(args.mode || "").trim().toLowerCase();
        const reason = String(args.reason || "Đổi chế độ qua AI Orchestrator").trim();
        if (!["full_auto", "hybrid", "manual_only"].includes(nextMode)) {
          traceSummary = `Chế độ không hợp lệ: ${nextMode}`;
          toolOutput = { ok: false, error: "mode phải là full_auto | hybrid | manual_only." };
        } else {
          await callD1(env, "/api/ai-config", {
            method: "PUT",
            body: JSON.stringify({ autopilot_mode: nextMode }),
          });
          await callD1(env, "/api/ai-decision-logs", {
            method: "POST",
            body: JSON.stringify({ actor: "ai", action: "set_autopilot_mode", target_type: "system", reason, meta: { mode: nextMode } }),
          }).catch(() => {});
          traceSummary = `Đã chuyển chế độ điều hành → ${nextMode}`;
          toolOutput = { ok: true, autopilot_mode: nextMode };
        }
      }
      else if (fnName === "update_prompt_inplace") {
        const pid = Number(args.id || 0);
        if (!pid) {
          traceSummary = "Chặn cập nhật prompt (thiếu id)";
          toolOutput = { ok: false, error: "Thiếu ID prompt hợp lệ." };
        } else {
          const patch = {};
          if (args.system_prompt !== undefined && String(args.system_prompt).trim()) patch.system_prompt = String(args.system_prompt).trim();
          if (args.user_template !== undefined && String(args.user_template).trim()) patch.user_template = String(args.user_template).trim();
          if (args.model_name !== undefined && String(args.model_name).trim()) patch.model_name = String(args.model_name).trim();
          if (Object.keys(patch).length === 0) {
            traceSummary = "Chặn cập nhật prompt (không có trường nào thay đổi)";
            toolOutput = { ok: false, error: "Cần truyền ít nhất 1 trong system_prompt, user_template, model_name." };
          } else {
            const updated = await callD1(env, `/api/prompts/${pid}`, {
              method: "PATCH",
              body: JSON.stringify(patch),
            });
            await callD1(env, "/api/ai-decision-logs", {
              method: "POST",
              body: JSON.stringify({
                actor: "ai",
                action: "update_prompt_inplace",
                target_type: "prompt",
                target_id: pid,
                reason: String(args.reason || `Cập nhật trực tiếp Prompt #${pid} (không tạo version mới)`).trim(),
                meta: { updated_fields: Object.keys(patch) },
              }),
            }).catch(() => {});
            traceSummary = `Đã cập nhật trực tiếp Prompt #${pid} (${Object.keys(patch).join(", ")})`;
            toolOutput = { ok: true, executed_mode: "auto", updated };
          }
        }
      }
      else if (fnName === "get_system_map") {
        const refresh = Boolean(args?.refresh);
        const sysMap = await loadSystemMap(env, refresh);
        if (!sysMap) {
          traceSummary = "Không thể quét system map";
          toolOutput = { ok: false, error: "Không thể quét system map (kiểm tra đã deploy d1-manager-api mới chưa)." };
        } else {
          traceSummary = `Đã quét ${Array.isArray(sysMap.tables) ? sysMap.tables.length : 0} bảng D1, ${Array.isArray(sysMap.active_prompts) ? sysMap.active_prompts.length : 0} prompts active`;
          toolOutput = { ok: true, ...sysMap };
        }
      }
      else if (fnName === "register_api_tool") {
        const res = await d1Fetch(env, "/api/ai-tools", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            tool_name: args?.tool_name,
            description: args?.description,
            method: args?.method || "POST",
            url: args?.url,
            body_template: args?.body_template || "{}",
            params_schema_json: args?.params_schema_json || "{}",
            mode: args?.mode || "auto",
            is_active: 1,
          }),
        }).then((r) => r.json()).catch((e) => ({ success: false, error: e?.message || "Lỗi lưu tool" }));
        if (!res?.success) {
          traceSummary = `Đăng ký API tool lỗi: ${args?.tool_name || ""}`;
          toolOutput = { ok: false, error: res?.error || "Không thể đăng ký ai_tool" };
        } else {
          const row = res.data || {};
          dynamicToolsMap.set(String(row.tool_name), row);
          dynamicToolsList.push(row);
          await callD1(env, "/api/ai-decision-logs", {
            method: "POST",
            body: JSON.stringify({
              actor: "ai",
              action: "register_api_tool",
              target_type: "ai_tool",
              target_id: row.id || "",
              reason: `Đăng ký endpoint động: ${row.tool_name} (${row.method} ${row.url})`,
            }),
          }).catch(() => {});
          traceSummary = `Đã đăng ký API động: ${row.tool_name}`;
          toolOutput = { ok: true, tool: row };
        }
      }
      else if (dynamicToolsMap.has(fnName)) {
        const dt = dynamicToolsMap.get(fnName);
        const method = String(dt.method || "POST").toUpperCase();
        const targetUrl = renderTemplateStr(dt.url, args);
        let extraHeaders = {};
        try { extraHeaders = JSON.parse(dt.headers_json || "{}"); } catch {}
        const headers = { "Content-Type": "application/json", ...extraHeaders };
        const fetchOpts = { method, headers };
        if (method !== "GET" && method !== "DELETE") {
          fetchOpts.body = renderTemplateStr(dt.body_template || "{}", args);
        }
        let resp;
        if (targetUrl.startsWith("/api/")) {
          resp = await d1Fetch(env, targetUrl, fetchOpts);
        } else if (targetUrl.startsWith("https://")) {
          resp = await fetch(targetUrl, fetchOpts);
        } else {
          resp = null;
        }
        if (!resp) {
          traceSummary = `URL không hợp lệ cho ${fnName}`;
          toolOutput = { ok: false, error: "URL phải bắt đầu bằng /api/ hoặc https://" };
        } else {
          const rawText = await resp.text().catch(() => "");
          let parsed = rawText;
          try { parsed = JSON.parse(rawText); } catch {}
          await callD1(env, "/api/ai-decision-logs", {
            method: "POST",
            body: JSON.stringify({
              actor: "ai",
              action: "dynamic_api_tool",
              target_type: "ai_tool",
              target_id: dt.id || "",
              reason: `${fnName}: ${method} ${targetUrl} → HTTP ${resp.status}`,
            }),
          }).catch(() => {});
          traceSummary = `${fnName} → HTTP ${resp.status}`;
          toolOutput = { ok: resp.ok, status: resp.status, url: targetUrl, data: parsed };
        }
      }
      else if (fnName === "db_read_table") {
        const table = String(args?.table || "").trim();
        const whereCol = args?.where_col ? String(args.where_col).trim() : "";
        const whereVal = args?.where_val !== undefined && args?.where_val !== null ? String(args.where_val) : "";
        const limit = Math.max(1, Math.min(100, Number(args?.limit || 20) || 20));
        const qs = new URLSearchParams({ table, limit: String(limit) });
        if (whereCol && whereVal !== "") {
          qs.set("where_col", whereCol);
          qs.set("where_val", whereVal);
        }
        const res = await d1Fetch(env, `/api/system-map/query?${qs.toString()}`).then((r) => r.json()).catch((e) => ({ success: false, error: e?.message || "Lỗi gọi D1" }));
        if (!res?.success) {
          traceSummary = `Không đọc được bảng ${table}`;
          toolOutput = { ok: false, error: res?.error || `Không đọc được bảng ${table}` };
        } else {
          const data = res.data || {};
          traceSummary = `Đã đọc ${data.count ?? 0} dòng từ ${table}${whereCol ? ` (${whereCol}=${whereVal})` : ""}`;
          toolOutput = { ok: true, ...data };
        }
      }
      else if (fnName === "get_decision_logs") {
        const limit = Math.min(100, Math.max(1, Number(args.limit || 20)));
        const logs = await callD1(env, `/api/ai-decision-logs?limit=${limit}`);
        const rows = Array.isArray(logs) ? logs : [];
        traceSummary = `Đọc ${rows.length} dòng nhật ký quyết định`;
        toolOutput = { count: rows.length, logs: rows };
      } else if (fnName === "create_product") {
        const title = String(args.title || "").trim();
        if (!title) {
          traceSummary = "Chặn thêm SP (thiếu title)";
          toolOutput = { ok: false, error: "Thiếu tên sản phẩm (title)." };
        } else {
          const payload = pickProductFields({ ...args, title }, { includeDefaults: true });
          const permMode = String(permsMap.get("create_product")?.mode || "propose").toLowerCase();
          if (permMode === "auto") {
            const created = await callD1(env, "/api/products", {
              method: "POST",
              body: JSON.stringify(payload),
            });
            await callD1(env, "/api/ai-decision-logs", {
              method: "POST",
              body: JSON.stringify({
                actor: "ai",
                action: "create_product",
                target_type: "product",
                target_id: created?.id ?? null,
                reason: `AI tự thêm sản phẩm "${title}" (quyền auto)`,
                meta: payload,
              }),
            }).catch(() => {});
            traceSummary = `Đã tự thêm SP "${title}" (#${created?.id || "?"})`;
            toolOutput = { ok: true, executed_mode: "auto", product: created };
          } else {
            proposals.push({
              kind: "product_create",
              action: "create",
              payload,
              note: `Thêm sản phẩm mới: ${title}`,
            });
            traceSummary = `Đề xuất thêm SP "${title}" (chờ duyệt)`;
            toolOutput = { ok: true, queued_for_user_approval: true, executed_mode: "propose", payload };
          }
        }
      } else if (fnName === "generate_script") {
        const pid = Number(args.product_id || 0);
        const pKey = String(args.prompt_key || "script_hook_cta").trim() || "script_hook_cta";
        if (!pid) {
          traceSummary = "Chặn chạy tạo kịch bản (thiếu product_id)";
          toolOutput = { ok: false, error: "Thiếu product_id hợp lệ." };
        } else {
          const products = await callD1(env, "/api/products");
          const found = Array.isArray(products) ? products.find((x) => Number(x.id) === pid) : null;
          if (!found) {
            traceSummary = `Không tìm thấy SP #${pid}`;
            toolOutput = { ok: false, error: `Sản phẩm #${pid} không tồn tại.` };
          } else {
            const promptRow = await loadActivePromptByKey(env, pKey);
            const permMode = String(permsMap.get("generate_script")?.mode || "propose").toLowerCase();
            if (permMode === "auto") {
              const sRes = await handleGenerateScript(env, {
                product: found,
                prompt: promptRow || null,
                hashtags_used: String(args.hashtags_used || ""),
              });
              const sJson = await sRes.json().catch(() => null);
              if (!sRes.ok || !sJson?.success) {
                traceSummary = `Tạo kịch bản SP #${pid} lỗi`;
                toolOutput = { ok: false, error: sJson?.error || `Lỗi HTTP ${sRes.status}` };
              } else {
                const sc = sJson.data || {};
                const createdVid = await callD1(env, "/api/videos", {
                  method: "POST",
                  body: JSON.stringify({
                    product_id: pid,
                    prompt_id: promptRow?.id ?? null,
                    title_caption: sc.title_caption || found.title,
                    hook_text: sc.hook_text || "",
                    script_body: sc.script_body || "",
                    script_notes: sc.script_notes || null,
                    cta_text: sc.cta_text || "",
                    hashtags_used: sc.hashtags_used || String(args.hashtags_used || ""),
                    thumbnail_url: found.thumbnail_url || null,
                    affiliate_link: found.source_url || null,
                    status: "pending_approval",
                    script_status: "done",
                    lock_owner: "ai",
                  }),
                });
                await callD1(env, "/api/ai-decision-logs", {
                  method: "POST",
                  body: JSON.stringify({
                    actor: "ai",
                    action: "generate_script",
                    target_type: "video",
                    target_id: createdVid?.id ?? null,
                    reason: `AI tự tạo kịch bản bằng prompt "${pKey}" cho SP #${pid}`,
                    meta: { product_id: pid, prompt_key: pKey },
                  }),
                }).catch(() => {});
                traceSummary = `Đã tạo kịch bản Video #${createdVid?.id || "?"} cho SP #${pid} (prompt: ${pKey})`;
                toolOutput = { ok: true, executed_mode: "auto", prompt_key: pKey, video: createdVid, script: sc };
              }
            } else {
              proposals.push({
                kind: "video_generate_script",
                action: "create",
                target_id: pid,
                product_title: found.title,
                prompt_key: pKey,
                hashtags_used: String(args.hashtags_used || ""),
                note: `Chạy tạo kịch bản cho SP #${pid} bằng prompt "${pKey}" có sẵn trong D1`,
              });
              traceSummary = `Đề xuất chạy tạo kịch bản SP #${pid} bằng "${pKey}"`;
              toolOutput = { ok: true, queued_for_user_approval: true, executed_mode: "propose", product_id: pid, prompt_key: pKey };
            }
          }
        }
      } else if (fnName === "enrich_product") {
        const pid = Number(args.product_id || 0);
        if (!pid) {
          traceSummary = "Chặn Tavily Enrich (thiếu product_id)";
          toolOutput = { ok: false, error: "Thiếu product_id hợp lệ." };
        } else {
          const products = await callD1(env, "/api/products");
          const found = Array.isArray(products) ? products.find((x) => Number(x.id) === pid) : null;
          if (!found) {
            traceSummary = `Không tìm thấy SP #${pid}`;
            toolOutput = { ok: false, error: `Sản phẩm #${pid} không tồn tại.` };
          } else if (Number(found.locked_by_user || 0) === 1) {
            traceSummary = `Bỏ qua Tavily Enrich SP #${pid} (đang khóa tay locked_by_user)`;
            toolOutput = { ok: false, error: `Sản phẩm #${pid} đang bị người dùng khóa tay (locked_by_user = 1).` };
          } else {
            const title = String(args.title || found.title || "").trim();
            const permMode = String(permsMap.get("enrich_product")?.mode || "propose").toLowerCase();
            if (permMode === "auto") {
              const enrichRes = await handleEnrichProduct(env, { product_id: pid, title });
              const enrichJson = await enrichRes.json().catch(() => null);
              if (!enrichRes.ok || !enrichJson?.success) {
                traceSummary = `Tavily Enrich SP #${pid} lỗi`;
                toolOutput = { ok: false, error: enrichJson?.error || `Lỗi enrich HTTP ${enrichRes.status}` };
              } else if (enrichJson?.data?.skipped) {
                traceSummary = `Tavily đang tắt trong cấu hình`;
                toolOutput = { ok: true, skipped: true, reason: "tavily_disabled" };
              } else {
                const fields = enrichJson?.data?.fields || {};
                const foundImages = Array.isArray(enrichJson?.data?.images) ? enrichJson.data.images.filter(Boolean) : [];
                const patch = {};
                const overwrite = Boolean(args.overwrite);
                if ((overwrite || !String(found.shop_name || "").trim()) && fields.shop_name) patch.shop_name = fields.shop_name;
                if ((overwrite || !String(found.category || "").trim()) && fields.category) patch.category = fields.category;
                if ((overwrite || !Number(found.price || 0)) && Number(fields.price || 0) > 0) patch.price = Number(fields.price);
                if ((overwrite || !Number(found.original_price || 0)) && Number(fields.original_price || 0) > 0) patch.original_price = Number(fields.original_price);
                if ((overwrite || !Number(found.rating || 0)) && Number(fields.rating || 0) > 0) patch.rating = Number(fields.rating);
                if ((overwrite || !Number(found.review_count || 0)) && Number(fields.review_count || 0) > 0) patch.review_count = Number(fields.review_count);
                if ((overwrite || !String(found.source_url || "").trim()) && fields.source_url) patch.source_url = fields.source_url;
                if ((overwrite || !String(found.description || "").trim()) && fields.description) patch.description = fields.description;
                if ((overwrite || !String(found.thumbnail_url || "").trim()) && foundImages[0]) patch.thumbnail_url = foundImages[0];

                if (Object.keys(patch).length > 0) {
                  await callD1(env, `/api/products/${pid}`, {
                    method: "PATCH",
                    body: JSON.stringify(patch),
                  });
                }
                if (foundImages.length > 0) {
                  await callD1(env, `/api/products/${pid}/images`, {
                    method: "PUT",
                    body: JSON.stringify({ images: foundImages.slice(0, 12) }),
                  }).catch(() => {});
                }
                await callD1(env, "/api/ai-decision-logs", {
                  method: "POST",
                  body: JSON.stringify({
                    actor: "ai",
                    action: "enrich_product",
                    target_type: "product",
                    target_id: pid,
                    reason: `AI tự chạy Tavily Enrich điền ${Object.keys(patch).length} trường & ${foundImages.length} ảnh cho "${title}"`,
                    meta: { updated_fields: Object.keys(patch), images_count: foundImages.length },
                  }),
                }).catch(() => {});
                traceSummary = `Đã Tavily Enrich SP #${pid} (+${Object.keys(patch).length} trường, ${foundImages.length} ảnh)`;
                toolOutput = { ok: true, executed_mode: "auto", updated_fields: Object.keys(patch), images_count: foundImages.length, patch };
              }
            } else {
              proposals.push({
                kind: "product_enrich",
                action: "update",
                target_id: pid,
                product_title: title,
                note: `Chạy Tavily tìm mô tả, thông số và ảnh cho "${title}"`,
              });
              traceSummary = `Đề xuất chạy Tavily Enrich SP #${pid} (chờ duyệt)`;
              toolOutput = { ok: true, queued_for_user_approval: true, executed_mode: "propose", product_id: pid, title };
            }
          }
        }
      } else if (fnName === "update_product") {
        const pid = Number(args.product_id || 0);
        const fields = pickProductFields(args.fields && typeof args.fields === "object" ? args.fields : {});
        const reason = String(args.reason || "Cập nhật sản phẩm qua AI Orchestrator").trim();
        if (!pid || Object.keys(fields).length === 0) {
          traceSummary = "Chặn cập nhật SP (thiếu product_id hoặc fields)";
          toolOutput = { ok: false, error: "Cần product_id và ít nhất 1 trường hợp lệ trong fields." };
        } else {
          const products = await callD1(env, "/api/products");
          const found = Array.isArray(products) ? products.find((x) => Number(x.id) === pid) : null;
          if (!found) {
            traceSummary = `Không tìm thấy SP #${pid}`;
            toolOutput = { ok: false, error: `Sản phẩm #${pid} không tồn tại.` };
          } else if (Number(found.locked_by_user || 0) === 1) {
            traceSummary = `Bỏ qua SP #${pid} (đang khóa tay locked_by_user)`;
            toolOutput = { ok: false, error: `Sản phẩm #${pid} đang bị khóa tay (locked_by_user = 1).` };
          } else {
            const permMode = String(permsMap.get("update_product")?.mode || "propose").toLowerCase();
            if (permMode === "auto") {
              const updated = await callD1(env, `/api/products/${pid}`, {
                method: "PATCH",
                body: JSON.stringify(fields),
              });
              await callD1(env, "/api/ai-decision-logs", {
                method: "POST",
                body: JSON.stringify({
                  actor: "ai",
                  action: "update_product",
                  target_type: "product",
                  target_id: pid,
                  reason,
                  meta: { updated_fields: Object.keys(fields), fields },
                }),
              }).catch(() => {});
              traceSummary = `Đã cập nhật SP #${pid} (${Object.keys(fields).join(", ")})`;
              toolOutput = { ok: true, executed_mode: "auto", product: updated };
            } else {
              proposals.push({
                kind: "product_update",
                action: "update",
                target_id: pid,
                product_title: found.title,
                fields,
                note: reason,
              });
              traceSummary = `Đề xuất cập nhật SP #${pid} (${Object.keys(fields).length} trường)`;
              toolOutput = { ok: true, queued_for_user_approval: true, executed_mode: "propose", product_id: pid, fields };
            }
          }
        }
      } else if (fnName === "db_write_record") {
        const table = String(args.table || "").trim().toLowerCase();
        const action = String(args.action || "create").trim().toLowerCase();
        const recId = Number(args.id || 0);
        const fields = args.fields && typeof args.fields === "object" ? args.fields : {};
        const reason = String(args.reason || `AI ${action} bảng ${table}`).trim();
        if (!DB_WRITABLE_TABLES.has(table)) {
          traceSummary = `Chặn ghi bảng không hợp lệ: ${table}`;
          toolOutput = { ok: false, error: `Bảng "${table}" không nằm trong danh sách cho phép.` };
        } else if (Object.keys(fields).length === 0) {
          traceSummary = `Chặn ghi bảng ${table} (fields rỗng)`;
          toolOutput = { ok: false, error: "fields không được rỗng." };
        } else if (action === "update" && !recId) {
          traceSummary = `Chặn update bảng ${table} (thiếu id)`;
          toolOutput = { ok: false, error: "Cần truyền id khi action='update'." };
        } else {
          proposals.push({
            kind: "db_write",
            action,
            table,
            target_id: action === "update" ? recId : null,
            fields,
            note: reason,
          });
          traceSummary = `Đề xuất ${action} bảng ${table}${recId ? ` #${recId}` : ""} (${Object.keys(fields).length} trường)`;
          toolOutput = { ok: true, queued_for_user_approval: true, table, action, id: recId || null, fields };
        }
      } else if (fnName === "toggle_product_ai") {
        const pid = Number(args.product_id || 0);
        const enabled = Number(args.ai_enabled) ? 1 : 0;
        const reason = String(args.reason || "Điều chỉnh qua AI Orchestrator").trim();
        if (!pid) {
          traceSummary = "Chặn bật/tắt SP (thiếu product_id)";
          toolOutput = { ok: false, error: "Thiếu product_id hợp lệ." };
        } else {
          const products = await callD1(env, "/api/products");
          const found = Array.isArray(products) ? products.find((x) => Number(x.id) === pid) : null;
          if (!found) {
            traceSummary = `Không tìm thấy SP #${pid}`;
            toolOutput = { ok: false, error: `Sản phẩm #${pid} không tồn tại.` };
          } else if (Number(found.locked_by_user || 0) === 1) {
            traceSummary = `Bỏ qua SP #${pid} (đang khóa tay locked_by_user)`;
            toolOutput = { ok: false, error: `Sản phẩm #${pid} đang bị người dùng khóa tay (locked_by_user = 1).` };
          } else {
            const permMode = String(permsMap.get("toggle_product_ai")?.mode || "propose").toLowerCase();
            if (permMode === "auto") {
              await callD1(env, `/api/products/${pid}`, {
                method: "PATCH",
                body: JSON.stringify({ ai_enabled: enabled }),
              });
              await callD1(env, "/api/ai-decision-logs", {
                method: "POST",
                body: JSON.stringify({
                  actor: "ai",
                  action: "toggle_product_ai",
                  target_type: "product",
                  target_id: pid,
                  reason,
                  meta: { ai_enabled: enabled },
                }),
              }).catch(() => {});
              traceSummary = `Đã ${enabled ? "bật" : "tắt"} AI cho SP #${pid}`;
              toolOutput = { ok: true, executed_mode: "auto", product_id: pid, ai_enabled: enabled };
            } else {
              proposals.push({
                kind: "product_toggle_ai",
                action: "update",
                target_id: pid,
                product_title: found.title,
                ai_enabled: enabled,
                note: reason,
              });
              traceSummary = `Đề xuất ${enabled ? "bật" : "tắt"} AI cho SP #${pid}`;
              toolOutput = { ok: true, queued_for_user_approval: true, executed_mode: "propose", product_id: pid, ai_enabled: enabled };
            }
          }
        }
      }
      // ---- VALIDATED WRITE PROPOSAL TOOLS ----
      else if (fnName === "propose_create_rule") {
        const scope = normScope(args.scope, "global");
        const ruleText = String(args.rule_text || "").trim();
        if (!ruleText) {
          traceSummary = "Bỏ qua đề xuất tạo (nội dung rỗng)";
          toolOutput = { ok: false, error: "rule_text không được rỗng." };
        } else {
          const existingRules = await getRules();
          const similar = existingRules.find(
            (r) =>
              r.status !== "rejected" &&
              normScope(r.scope) === scope &&
              computeWordOverlap(r.rule_text, ruleText) >= 0.6
          );
          if (similar) {
            traceSummary = `Chặn tạo trùng — đã có quy tắc #${similar.id} trong kho`;
            toolOutput = {
              ok: false,
              duplicate_of_id: similar.id,
              existing_rule: similar.rule_text,
              error: `Trong kho đã có quy tắc tương tự #${similar.id} (scope: ${scope}). Hãy dùng propose_update_rule(id=${similar.id}) để cập nhật thay vì tạo mới.`,
            };
          } else {
            proposals.push({
              kind: "rule",
              action: "create",
              target_id: null,
              scope,
              scope_reason: String(args.reason || "").trim(),
              rule_text: ruleText,
              note: String(args.note || "Tạo qua AI Orchestrator").trim(),
            });
            traceSummary = `Đề xuất tạo quy tắc mới [${scope}]`;
            toolOutput = { ok: true, queued_for_user_approval: true, action: "create", scope };
          }
        }
      } else if (fnName === "propose_update_rule") {
        const id = parseRuleId(args.id);
        const all = await getRules();
        const found = all.find((r) => Number(r.id) === id);
        const ruleText = String(args.rule_text || "").trim();
        if (!found) {
          traceSummary = `Chặn cập nhật (không thấy #${id})`;
          toolOutput = { ok: false, error: `ID #${id} không tồn tại trong D1.` };
        } else if (!ruleText) {
          traceSummary = `Chặn cập nhật #${id} (nội dung rỗng)`;
          toolOutput = { ok: false, error: "rule_text không được rỗng." };
        } else {
          const scope = args.scope ? normScope(args.scope, normScope(found.scope)) : normScope(found.scope);
          proposals.push({
            kind: "rule",
            action: "update",
            target_id: id,
            scope,
            scope_reason: String(args.reason || "").trim(),
            rule_text: ruleText,
            note: String(args.note || "Cập nhật qua AI Orchestrator").trim(),
          });
          traceSummary = `Đề xuất cập nhật #${id} [${scope}]`;
          toolOutput = { ok: true, queued_for_user_approval: true, action: "update", validated_id: id, scope };
        }
      } else if (fnName === "propose_reject_rule") {
        const id = parseRuleId(args.id);
        const all = await getRules();
        const found = all.find((r) => Number(r.id) === id);
        if (!found) {
          traceSummary = `Chặn bỏ qua (không thấy #${id})`;
          toolOutput = { ok: false, error: `ID #${id} không tồn tại trong D1.` };
        } else {
          proposals.push({
            kind: "rule",
            action: "reject",
            target_id: id,
            scope: normScope(found.scope),
            scope_reason: String(args.reason || "").trim(),
            rule_text: String(found.rule_text || ""),
            note: String(args.note || "Bỏ qua qua AI Orchestrator").trim(),
          });
          traceSummary = `Đề xuất bỏ qua #${id}`;
          toolOutput = { ok: true, queued_for_user_approval: true, action: "reject", validated_id: id };
        }
      } else if (fnName === "propose_publish_prompt") {
        const key = String(args.prompt_key || "").trim();
        const sysPrompt = String(args.system_prompt || "").trim();
        if (!key || !sysPrompt) {
          traceSummary = "Chặn xuất bản prompt (thiếu dữ liệu)";
          toolOutput = { ok: false, error: "Thiếu prompt_key hoặc system_prompt." };
        } else {
          const groups = await fetchGroupedPrompts(env);
          const existing = groups.find((g) => g.prompt_key === key);
          const currentVer = existing ? Number(existing.active?.version || 0) : null;
          const nextVer = existing ? Number(existing.latest_version || 0) + 1 : 1;
          proposals.push({
            kind: "prompt",
            action: "publish_prompt",
            prompt_key: key,
            name: String(args.name || existing?.active?.name || key).trim(),
            current_version: currentVer,
            next_version: nextVer,
            system_prompt: sysPrompt,
            user_template: args.user_template !== undefined ? String(args.user_template) : undefined,
            scope_reason: String(args.reason || "").trim(),
          });
          traceSummary = `Đề xuất xuất bản prompt "${key}" (v${nextVer})`;
          toolOutput = { ok: true, queued_for_user_approval: true, prompt_key: key, next_version: nextVer };
        }
      } else if (fnName === "propose_activate_prompt") {
        const id = parseRuleId(args.id);
        const groups = await fetchGroupedPrompts(env);
        let foundRow = null;
        for (const g of groups) {
          const m = (g.versions || []).find((v) => Number(v.id) === id);
          if (m) { foundRow = m; break; }
        }
        if (!foundRow) {
          traceSummary = `Chặn rollback (không thấy prompt #${id})`;
          toolOutput = { ok: false, error: `Không tìm thấy prompt #${id} trong D1.` };
        } else {
          proposals.push({
            kind: "prompt_activate",
            action: "activate_prompt",
            target_id: id,
            prompt_key: foundRow.prompt_key,
            name: foundRow.name,
            version: Number(foundRow.version || 1),
            system_prompt: String(foundRow.system_prompt || ""),
            scope_reason: String(args.reason || "").trim(),
          });
          traceSummary = `Đề xuất rollback ${foundRow.prompt_key} → v${foundRow.version || 1}`;
          toolOutput = { ok: true, queued_for_user_approval: true, target_id: id, prompt_key: foundRow.prompt_key };
        }
      } else if (fnName === "propose_update_tavily_config") {
        const cleanPatch = sanitizeTavilyPatch(args.patch);
        if (!Object.keys(cleanPatch).length) {
          traceSummary = "Chặn cập nhật Tavily (không có trường hợp lệ)";
          toolOutput = { ok: false, error: "Không có trường tavily_config hợp lệ nào trong patch." };
        } else {
          proposals.push({
            kind: "tavily_config",
            action: "update_tavily_config",
            patch: cleanPatch,
            scope_reason: String(args.reason || "").trim(),
          });
          traceSummary = `Đề xuất sửa tavily_config (${Object.keys(cleanPatch).join(", ")})`;
          toolOutput = { ok: true, queued_for_user_approval: true, keys: Object.keys(cleanPatch) };
        }
      }

      toolTrace.push({ tool: fnName, summary: traceSummary });
      emit("tool_done", { tool: fnName, summary: traceSummary });

      messages.push({
        role: "tool",
        tool_call_id: tc.id,
        content: JSON.stringify(toolOutput),
      });
    }
  }

  const resolvedReply =
    finalReply ||
    (proposals.length > 0
      ? `Mình đã kiểm tra dữ liệu thật và chuẩn bị ${proposals.length} đề xuất bên dưới để bạn duyệt áp dụng.`
      : "Mình đã kiểm tra xong.");

  // Tự học ngầm sau mỗi lệnh (không làm chậm phản hồi chat)
  const lastUserMsg = [...history].reverse().find((m) => m.role === "user")?.content || "";
  if (lastUserMsg) {
    const learnPromise = getRules()
      .then((allRules) =>
        autoLearnAfterTurn(env, llm, {
          userMsg: lastUserMsg,
          finalReply: resolvedReply,
          toolTrace,
          activeRules: allRules,
        })
      )
      .catch(() => {});
    if (ctx && typeof ctx.waitUntil === "function") {
      ctx.waitUntil(learnPromise);
    }
  }

  return {
    reply: resolvedReply,
    proposals,
    clarify_options: [],
    tool_trace: toolTrace,
    reasoning_log: reasoningLog,
    elapsed_ms: Date.now() - startedAt,
    model: llm.model,
  };
}

/**
 * POST /api/ai/orchestrate
 * - stream: true → SSE realtime (status, reasoning, tool_start, tool_done, done, error)
 * - mặc định → JSON thường tương thích ngược
 */
export async function handleOrchestrate(env, body = {}, ctx = null) {
  if (!body?.stream) {
    try {
      const result = await runOrchestrateCore(env, body, () => {}, ctx);
      return jsonOk(result);
    } catch (err) {
      return jsonError(err?.message || "Lỗi xử lý AI Orchestrator", err?.status || 500);
    }
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (type, data) => {
        try {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type, data })}\n\n`));
        } catch {}
      };
      try {
        const result = await runOrchestrateCore(env, body, send, ctx);
        send("done", result);
      } catch (err) {
        send("error", { error: err?.message || "Lỗi xử lý AI Orchestrator" });
      } finally {
        try {
          controller.close();
        } catch {}
      }
    },
  });

  const headers = applyCorsHeaders({
    "Content-Type": "text/event-stream; charset=utf-8",
    "Cache-Control": "no-cache, no-transform",
    Connection: "keep-alive",
  });
  return new Response(stream, { status: 200, headers });
}
