import { jsonError, jsonOk } from "../lib/response.js";

const DEFAULT_UI_MAP = {
  generated_at: "initial-scan",
  shell: "DesktopApp (Desktop OS UI + Taskbar + FloatingWindows)",
  tabs: [
    { name: "DashboardTab", path: "src/features/dashboard/DashboardTab.jsx", role: "Tổng quan chỉ số & trạng thái hệ thống" },
    { name: "ProductsTab", path: "src/features/products/ProductsTab.jsx", role: "Quản lý sản phẩm, giá, mô tả, ảnh, cờ ai_enabled / locked_by_user" },
    { name: "VideosTab", path: "src/features/videos/VideosTab.jsx", role: "Quản lý video/kịch bản, hook/body/CTA, audio, ảnh, QA, manual_override" },
    { name: "HashtagsTab", path: "src/features/hashtags/HashtagsTab.jsx", role: "Quản lý bộ hashtag sản phẩm/video" },
    { name: "PromptsTab", path: "src/features/prompts/PromptsTab.jsx", role: "Quản lý các prompt_key & lịch sử phiên bản v1, v2..." },
    { name: "LogsTab", path: "src/features/logs/LogsTab.jsx", role: "Nhật ký đăng & Quyết định AI & Tay (ai_decision_logs)" },
  ],
  settings_panels: [
    { name: "AiConfigDialog", role: "Hộp thoại cấu hình AI chính (5 tab)" },
    { name: "AiPermissionsPanel", role: "Bảng phân quyền 26 tools AI (off / propose / auto)" },
    { name: "AiLearningsPanel", role: "Bộ nhớ quy tắc tự học ai_learnings" },
    { name: "RuleCoachChat", role: "Cửa sổ chat Orchestrator AI (SSE, đề xuất & tự thực thi)" },
    { name: "LlmAccountsPanel", role: "Quản lý đa tài khoản LLM (OpenRouter, FreeModel, Cloudflare AI Gateway)" },
    { name: "TavilyAccountsPanel", role: "Quản lý đa tài khoản Tavily Search/Extract" },
    { name: "TavilyConfigSection", role: "Cấu hình tham số Tavily Search/Extract" },
    { name: "ElevenLabsAccountsPanel", role: "Quản lý đa tài khoản giọng đọc TTS (ElevenLabs / EverAI)" },
    { name: "CfAccountsPanel", role: "Quản lý đa tài khoản Cloudflare Workers AI" },
  ],
  services: [
    "src/services/d1Api.js",
    "src/services/aiApi.js",
    "src/services/productEnrich.js",
    "src/services/config.js",
  ],
};

async function ensureSnapshotsTable(db) {
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS system_map_snapshots (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        kind TEXT NOT NULL DEFAULT 'ui',
        payload_json TEXT NOT NULL,
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      )`
    )
    .run();
}

export async function handleGetSystemMap(env) {
  try {
    const db = env?.DB;
    if (!db) return jsonError("Thiếu binding D1 (DB).", 500);

    await ensureSnapshotsTable(db).catch(() => {});

    // 1. Live-scan D1 tables, columns, and row counts
    const tblRes = await db
      .prepare(
        "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' ORDER BY name ASC"
      )
      .all();
    const tableNames = (tblRes?.results || []).map((r) => r.name).filter(Boolean);

    const tables = [];
    for (const name of tableNames) {
      if (!/^[a-zA-Z0-9_]+$/.test(name)) continue;
      const [colRes, cntRes] = await Promise.all([
        db.prepare(`PRAGMA table_info("${name}")`).all().catch(() => ({ results: [] })),
        db.prepare(`SELECT COUNT(*) AS c FROM "${name}"`).first().catch(() => ({ c: 0 })),
      ]);
      const cols = (colRes?.results || []).map((c) => `${c.name}${c.type ? `:${c.type}` : ""}`);
      tables.push({
        name,
        rows: Number(cntRes?.c || 0),
        columns: cols,
      });
    }

    // 2. Active prompts summary
    const promptsRes = tableNames.includes("prompts")
      ? await db
          .prepare(
            "SELECT id, prompt_key, name, version, model_name FROM prompts WHERE is_active = 1 ORDER BY prompt_key ASC"
          )
          .all()
          .catch(() => ({ results: [] }))
      : { results: [] };

    // 3. AI permissions summary
    const permsRes = tableNames.includes("ai_permissions")
      ? await db
          .prepare("SELECT tool_name, category, mode, max_per_day FROM ai_permissions ORDER BY category, tool_name")
          .all()
          .catch(() => ({ results: [] }))
      : { results: [] };

    // 4. Safe config summary (NO secrets)
    const cfgRow = tableNames.includes("ai_config")
      ? await db
          .prepare("SELECT autopilot_mode, default_model, provider FROM ai_config ORDER BY id ASC LIMIT 1")
          .first()
          .catch(() => null)
      : null;

    // 5. Safe LLM accounts summary (NO keys)
    const llmRes = tableNames.includes("llm_accounts")
      ? await db
          .prepare(
            "SELECT id, label, provider, default_model, is_active, priority FROM llm_accounts ORDER BY priority ASC, id ASC"
          )
          .all()
          .catch(() => ({ results: [] }))
      : { results: [] };

    // 6. Latest UI map snapshot (fallback to DEFAULT_UI_MAP)
    let uiMap = DEFAULT_UI_MAP;
    const snap = await db
      .prepare("SELECT payload_json, updated_at FROM system_map_snapshots WHERE kind = 'ui' ORDER BY id DESC LIMIT 1")
      .first()
      .catch(() => null);
    if (snap?.payload_json) {
      try {
        uiMap = { ...JSON.parse(snap.payload_json), updated_at: snap.updated_at };
      } catch {}
    }

    return jsonOk({
      scanned_at: new Date().toISOString(),
      tables,
      active_prompts: promptsRes?.results || [],
      permissions: permsRes?.results || [],
      ai_config: cfgRow || null,
      llm_accounts: llmRes?.results || [],
      ui_map: uiMap,
    });
  } catch (err) {
    return jsonError(err?.message || "Không thể quét system map.", 500);
  }
}

export async function handleSaveUiSystemMap(env, body = {}) {
  try {
    const db = env?.DB;
    if (!db) return jsonError("Thiếu binding D1 (DB).", 500);
    await ensureSnapshotsTable(db);

    const payload = {
      generated_at: new Date().toISOString(),
      shell: String(body?.shell || DEFAULT_UI_MAP.shell),
      tabs: Array.isArray(body?.tabs) ? body.tabs : DEFAULT_UI_MAP.tabs,
      settings_panels: Array.isArray(body?.settings_panels)
        ? body.settings_panels
        : DEFAULT_UI_MAP.settings_panels,
      services: Array.isArray(body?.services) ? body.services : DEFAULT_UI_MAP.services,
      note: String(body?.note || "").slice(0, 200),
    };

    await db
      .prepare("INSERT INTO system_map_snapshots (kind, payload_json) VALUES ('ui', ?)")
      .bind(JSON.stringify(payload))
      .run();

    return jsonOk({ saved: true, payload });
  } catch (err) {
    return jsonError(err?.message || "Không thể lưu UI system map.", 500);
  }
}

const SECRET_COL_RE = /(api_?key|token|secret|password|encrypted|cipher|private_key)/i;

export async function handleReadTable(env, url) {
  try {
    const db = env?.DB;
    if (!db) return jsonError("Thiếu binding D1 (DB).", 500);

    const table = String(url.searchParams.get("table") || "").trim();
    if (!/^[a-zA-Z0-9_]+$/.test(table)) {
      return jsonError("Tên bảng không hợp lệ.", 400);
    }

    const exists = await db
      .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name = ?")
      .bind(table)
      .first();
    if (!exists) {
      return jsonError(`Bảng "${table}" không tồn tại trong D1.`, 404);
    }

    const colRes = await db.prepare(`PRAGMA table_info("${table}")`).all();
    const allCols = (colRes?.results || []).map((c) => c.name).filter(Boolean);
    const safeCols = allCols.filter((c) => !SECRET_COL_RE.test(c));
    if (!safeCols.length) {
      return jsonError("Không có cột an toàn để đọc.", 403);
    }

    const limitRaw = Number(url.searchParams.get("limit") || 20);
    const limit = Math.max(1, Math.min(100, Number.isFinite(limitRaw) ? Math.floor(limitRaw) : 20));
    const whereCol = String(url.searchParams.get("where_col") || "").trim();
    const whereVal = url.searchParams.get("where_val");

    const selectSql = safeCols.map((c) => `"${c}"`).join(", ");
    let rows = [];
    if (whereCol && whereVal !== null && whereVal !== undefined && String(whereVal) !== "") {
      if (!allCols.includes(whereCol) || SECRET_COL_RE.test(whereCol)) {
        return jsonError(`Cột lọc "${whereCol}" không hợp lệ.`, 400);
      }
      const orderCol = allCols.includes("id") ? ` ORDER BY "id" DESC` : "";
      const res = await db
        .prepare(`SELECT ${selectSql} FROM "${table}" WHERE "${whereCol}" = ?${orderCol} LIMIT ?`)
        .bind(whereVal, limit)
        .all();
      rows = res?.results || [];
    } else {
      const orderCol = allCols.includes("id") ? ` ORDER BY "id" DESC` : "";
      const res = await db
        .prepare(`SELECT ${selectSql} FROM "${table}"${orderCol} LIMIT ?`)
        .bind(limit)
        .all();
      rows = res?.results || [];
    }

    return jsonOk({ table, columns: safeCols, count: rows.length, rows });
  } catch (err) {
    return jsonError(err?.message || "Lỗi đọc bảng D1.", 500);
  }
}
