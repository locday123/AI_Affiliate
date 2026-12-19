let schemaEnsured = false;

const REQUIRED_VIDEO_COLUMNS = [
  { name: "prompt_id", definition: "INTEGER" },
  { name: "title_caption", definition: "TEXT" },
  { name: "hook_text", definition: "TEXT" },
  { name: "script_body", definition: "TEXT" },
  { name: "script_notes", definition: "TEXT" },
  { name: "cta_text", definition: "TEXT" },
  { name: "hashtags_used", definition: "TEXT" },
  { name: "video_url", definition: "TEXT" },
  { name: "thumbnail_url", definition: "TEXT" },
  { name: "affiliate_link", definition: "TEXT" },
  { name: "scheduled_at", definition: "TEXT" },
  { name: "status", definition: "TEXT NOT NULL DEFAULT 'draft'" },
  { name: "created_at", definition: "TEXT NOT NULL DEFAULT (datetime('now'))" },
  { name: "updated_at", definition: "TEXT NOT NULL DEFAULT (datetime('now'))" },
];

export async function ensureSchema(env) {
  if (schemaEnsured || !env?.DB) return;

  await env.DB.prepare(
    `CREATE TABLE IF NOT EXISTS ai_schedules (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      prompt_key TEXT NOT NULL DEFAULT 'script_hook_cta',
      cron_expr TEXT NOT NULL DEFAULT '0 */2 * * *',
      min_hot_score REAL NOT NULL DEFAULT 0,
      batch_size INTEGER NOT NULL DEFAULT 3,
      target_status TEXT NOT NULL DEFAULT 'pending_approval',
      is_active INTEGER NOT NULL DEFAULT 1,
      last_run_at TEXT,
      last_run_status TEXT,
      last_run_summary TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    )`
  ).run();

  await env.DB.prepare(
    `CREATE INDEX IF NOT EXISTS idx_ai_schedules_active
      ON ai_schedules(is_active, id DESC)`
  ).run();

  await env.DB.prepare(
    `INSERT OR IGNORE INTO ai_schedules (
      id, name, prompt_key, cron_expr, min_hot_score, batch_size, target_status, is_active, last_run_status, last_run_summary
    ) VALUES (
      1,
      'Tự động tạo kịch bản SP nổi bật mỗi 2 giờ',
      'script_hook_cta',
      '0 */2 * * *',
      0,
      3,
      'pending_approval',
      1,
      'idle',
      'Chờ lịch chạy tự động hoặc chạy thủ công'
    )`
  ).run();

  await env.DB.prepare(
    `CREATE TABLE IF NOT EXISTS auto_24h_config (
      id INTEGER PRIMARY KEY,
      enabled INTEGER NOT NULL DEFAULT 1,
      daily_video_limit INTEGER NOT NULL DEFAULT 6,
      slots_text TEXT NOT NULL DEFAULT '08:30,11:30,14:30,17:30,20:00,21:30',
      min_gap_minutes INTEGER NOT NULL DEFAULT 90,
      prompt_id INTEGER,
      model_name TEXT,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    )`
  ).run();

  try {
    await env.DB.prepare(`ALTER TABLE auto_24h_config ADD COLUMN prompt_id INTEGER`).run();
  } catch {
    // Cột đã tồn tại
  }
  try {
    await env.DB.prepare(`ALTER TABLE auto_24h_config ADD COLUMN model_name TEXT`).run();
  } catch {
    // Cột đã tồn tại
  }

  await env.DB.prepare(
    `INSERT OR IGNORE INTO auto_24h_config (
      id, enabled, daily_video_limit, slots_text, min_gap_minutes
    ) VALUES (
      1,
      1,
      6,
      '08:30,11:30,14:30,17:30,20:00,21:30',
      90
    )`
  ).run();

  // Đảm bảo bảng prompts tồn tại đầy đủ cột & có sẵn prompt mẫu nếu trống
  try {
    await env.DB.prepare(
      `CREATE TABLE IF NOT EXISTS prompts (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        prompt_key TEXT NOT NULL DEFAULT 'script_hook_cta',
        name TEXT NOT NULL DEFAULT 'Prompt mặc định',
        model_name TEXT NOT NULL DEFAULT 'google/gemini-4-hydrogen',
        version INTEGER NOT NULL DEFAULT 1,
        system_prompt TEXT NOT NULL DEFAULT '',
        user_template TEXT NOT NULL DEFAULT '',
        is_active INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      )`
    ).run();

    const { results: prCols } = await env.DB.prepare("PRAGMA table_info(prompts)").all();
    const existingPrCols = new Set((prCols || []).map((c) => c.name));
    const requiredPromptCols = [
      { name: "prompt_key", def: "TEXT NOT NULL DEFAULT 'script_hook_cta'" },
      { name: "name", def: "TEXT NOT NULL DEFAULT 'Prompt mặc định'" },
      { name: "model_name", def: "TEXT NOT NULL DEFAULT 'google/gemini-4-hydrogen'" },
      { name: "version", def: "INTEGER NOT NULL DEFAULT 1" },
      { name: "system_prompt", def: "TEXT NOT NULL DEFAULT ''" },
      { name: "user_template", def: "TEXT NOT NULL DEFAULT ''" },
      { name: "is_active", def: "INTEGER NOT NULL DEFAULT 1" },
      { name: "created_at", def: "TEXT NOT NULL DEFAULT (datetime('now'))" },
      { name: "updated_at", def: "TEXT NOT NULL DEFAULT (datetime('now'))" },
    ];
    for (const col of requiredPromptCols) {
      if (!existingPrCols.has(col.name)) {
        await env.DB.prepare(`ALTER TABLE prompts ADD COLUMN ${col.name} ${col.def}`).run();
      }
    }

    // Nếu bảng prompts cũ có cột NOT NULL lạ không nằm trong schema chuẩn và không có default, kiểm tra và cảnh báo/xử lý an toàn
    const knownCols = new Set(["id", ...requiredPromptCols.map((c) => c.name)]);
    for (const c of prCols || []) {
      if (!knownCols.has(c.name) && Number(c.notnull) === 1 && c.dflt_value === null) {
        // Không thể drop/alter constraint trực tiếp trên mọi phiên bản SQLite D1, để handleCrudCreate fallback nếu cần
      }
    }

    await env.DB.prepare(
      `INSERT OR IGNORE INTO prompts (
        id, prompt_key, name, model_name, version, system_prompt, user_template, is_active
      ) VALUES (
        1,
        'script_hook_cta',
        'Kịch bản Review ngắn 30s chuẩn chuyển đổi',
        'google/gemini-4-hydrogen',
        1,
        'Bạn là chuyên gia viết kịch bản video ngắn TikTok/Shopee Video chuyển đổi cao, ngôn ngữ tự nhiên, đánh trúng nỗi đau người dùng trong 3 giây đầu.',
        'Sản phẩm: {{title}}\nNgành hàng: {{category}}\nGiá bán: {{price}} VND\nĐiểm nổi bật: {{highlights}}\nHashtags gợi ý: {{hashtags}}\nHãy trả về DUY NHẤT JSON hợp lệ gồm: title_caption, hook_text, script_body, cta_text, hashtags_used.',
        1
      )`
    ).run();
  } catch {
    // Bỏ qua nếu bảng prompts đang khởi tạo đồng thời
  }

  // Tự kiểm tra cột thực tế của bảng videos trên D1 (tránh lỗi thiếu cột khi bảng tạo từ phiên bản cũ)
  try {
    const { results: cols } = await env.DB.prepare("PRAGMA table_info(videos)").all();
    const existingNames = new Set((cols || []).map((c) => c.name));

    for (const col of REQUIRED_VIDEO_COLUMNS) {
      if (!existingNames.has(col.name)) {
        await env.DB.prepare(
          `ALTER TABLE videos ADD COLUMN ${col.name} ${col.definition}`
        ).run();
      }
    }
  } catch {
    // Bỏ qua nếu bảng videos chưa tồn tại hoặc cột đã được thêm đồng thời
  }

  // Tự kiểm tra và thêm cột ai_enabled trên bảng products (0 = tắt AI, 1 = bật AI)
  try {
    const { results: pCols } = await env.DB.prepare("PRAGMA table_info(products)").all();
    const existingPCols = new Set((pCols || []).map((c) => c.name));
    if (!existingPCols.has("ai_enabled")) {
      await env.DB.prepare(
        "ALTER TABLE products ADD COLUMN ai_enabled INTEGER NOT NULL DEFAULT 0"
      ).run();
    }
  } catch {
    // Bỏ qua nếu bảng chưa tồn tại hoặc cột đã được thêm đồng thời
  }

  await env.DB.prepare(
    `CREATE TABLE IF NOT EXISTS ai_config (
      id INTEGER PRIMARY KEY,
      provider TEXT NOT NULL DEFAULT 'requesty',
      base_url TEXT NOT NULL DEFAULT 'https://router.us.requesty.ai/v1',
      default_model TEXT NOT NULL DEFAULT 'google/gemini-4-hydrogen',
      image_enhance_model TEXT NOT NULL DEFAULT 'google/gemini-3.1-flash-lite',
      image_model TEXT NOT NULL DEFAULT '@cf/black-forest-labs/flux-1-schnell',
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    )`
  ).run();

  await env.DB.prepare(
    `INSERT OR IGNORE INTO ai_config (
      id, provider, base_url, default_model, image_enhance_model, image_model
    ) VALUES (
      1,
      'requesty',
      'https://router.us.requesty.ai/v1',
      'google/gemini-4-hydrogen',
      'google/gemini-3.1-flash-lite',
      '@cf/black-forest-labs/flux-1-schnell'
    )`
  ).run();

  schemaEnsured = true;
}
