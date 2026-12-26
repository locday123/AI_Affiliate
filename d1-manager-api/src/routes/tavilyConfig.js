import { jsonError, jsonOk } from "../lib/response.js";

export const DEFAULT_TAVILY_CONFIG = {
  id: 1,
  enabled: 1,
  query_template: "{title}",
  search_depth: "basic",
  topic: "general",
  country: "vietnam",
  max_results: 5,
  top_urls_count: 3,
  time_range: "",
  include_domains: "",
  exclude_domains: "",
  extract_depth: "basic",
  include_images: 1,
  max_images: 12,
  include_answer: 0,
};

const ALLOWED_SEARCH_DEPTHS = new Set(["basic", "fast", "ultra-fast", "advanced", "account"]);
const ALLOWED_TOPICS = new Set(["general", "news", "finance"]);
const ALLOWED_TIME_RANGES = new Set(["", "day", "week", "month", "year"]);
const ALLOWED_EXTRACT_DEPTHS = new Set(["basic", "advanced"]);

function clampInt(val, min, max, fallback) {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n)));
}

function normBoolInt(val, fallback = 1) {
  if (val === undefined || val === null) return fallback;
  return val === true || val === 1 || val === "1" || val === "true" ? 1 : 0;
}

function normDomainListText(raw) {
  return String(raw || "")
    .split(/[\n,;]+/)
    .map((s) => s.trim().replace(/^https?:\/\//i, "").replace(/\/.*$/, "").toLowerCase())
    .filter(Boolean)
    .join(", ");
}

export async function ensureTavilyConfigTable(env) {
  await env.DB.prepare(
    `CREATE TABLE IF NOT EXISTS tavily_config (
      id INTEGER PRIMARY KEY,
      enabled INTEGER NOT NULL DEFAULT 1,
      query_template TEXT NOT NULL DEFAULT '{title}',
      search_depth TEXT NOT NULL DEFAULT 'basic',
      topic TEXT NOT NULL DEFAULT 'general',
      country TEXT NOT NULL DEFAULT 'vietnam',
      max_results INTEGER NOT NULL DEFAULT 5,
      top_urls_count INTEGER NOT NULL DEFAULT 3,
      time_range TEXT NOT NULL DEFAULT '',
      include_domains TEXT NOT NULL DEFAULT '',
      exclude_domains TEXT NOT NULL DEFAULT '',
      extract_depth TEXT NOT NULL DEFAULT 'basic',
      include_images INTEGER NOT NULL DEFAULT 1,
      max_images INTEGER NOT NULL DEFAULT 12,
      include_answer INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    )`
  ).run();

  try {
    const { results } = await env.DB.prepare("PRAGMA table_info(tavily_config)").all();
    const cols = new Set((results || []).map((c) => c.name));
    if (!cols.has("country")) {
      await env.DB.prepare("ALTER TABLE tavily_config ADD COLUMN country TEXT NOT NULL DEFAULT 'vietnam'").run();
    }
  } catch {
    // Bỏ qua nếu cột vừa được tạo đồng thời
  }

  await env.DB.prepare(
    `INSERT OR IGNORE INTO tavily_config (
      id, enabled, query_template, search_depth, topic, country, max_results, top_urls_count,
      time_range, include_domains, exclude_domains, extract_depth, include_images,
      max_images, include_answer
    ) VALUES (1, 1, '{title}', 'basic', 'general', 'vietnam', 5, 3, '', '', '', 'basic', 1, 12, 0)`
  ).run();
}

function sanitizeConfig(row) {
  const src = row || DEFAULT_TAVILY_CONFIG;
  return {
    id: 1,
    enabled: normBoolInt(src.enabled, 1),
    query_template: String(src.query_template || DEFAULT_TAVILY_CONFIG.query_template).trim(),
    search_depth: ALLOWED_SEARCH_DEPTHS.has(String(src.search_depth || "").toLowerCase())
      ? String(src.search_depth).toLowerCase()
      : "basic",
    topic: ALLOWED_TOPICS.has(String(src.topic || "").toLowerCase())
      ? String(src.topic).toLowerCase()
      : "general",
    country: String(src.country ?? "vietnam").trim().toLowerCase(),
    max_results: clampInt(src.max_results, 1, 20, 5),
    top_urls_count: clampInt(src.top_urls_count, 1, 5, 3),
    time_range: ALLOWED_TIME_RANGES.has(String(src.time_range || "").toLowerCase())
      ? String(src.time_range).toLowerCase()
      : "",
    include_domains: normDomainListText(src.include_domains),
    exclude_domains: normDomainListText(src.exclude_domains),
    extract_depth: ALLOWED_EXTRACT_DEPTHS.has(String(src.extract_depth || "").toLowerCase())
      ? String(src.extract_depth).toLowerCase()
      : "basic",
    include_images: normBoolInt(src.include_images, 1),
    max_images: clampInt(src.max_images, 1, 20, 12),
    include_answer: normBoolInt(src.include_answer, 0),
    updated_at: src.updated_at || null,
  };
}

export async function handleGetTavilyConfig(env) {
  await ensureTavilyConfigTable(env);
  const row = await env.DB.prepare("SELECT * FROM tavily_config WHERE id = 1").first();
  return jsonOk(sanitizeConfig(row));
}

export async function handleUpdateTavilyConfig(env, body = {}) {
  await ensureTavilyConfigTable(env);
  const current =
    (await env.DB.prepare("SELECT * FROM tavily_config WHERE id = 1").first()) ||
    DEFAULT_TAVILY_CONFIG;

  const next = sanitizeConfig({
    enabled: body.enabled !== undefined ? body.enabled : current.enabled,
    query_template: body.query_template !== undefined ? body.query_template : current.query_template,
    search_depth: body.search_depth !== undefined ? body.search_depth : current.search_depth,
    topic: body.topic !== undefined ? body.topic : current.topic,
    country: body.country !== undefined ? body.country : current.country,
    max_results: body.max_results !== undefined ? body.max_results : current.max_results,
    top_urls_count: body.top_urls_count !== undefined ? body.top_urls_count : current.top_urls_count,
    time_range: body.time_range !== undefined ? body.time_range : current.time_range,
    include_domains: body.include_domains !== undefined ? body.include_domains : current.include_domains,
    exclude_domains: body.exclude_domains !== undefined ? body.exclude_domains : current.exclude_domains,
    extract_depth: body.extract_depth !== undefined ? body.extract_depth : current.extract_depth,
    include_images: body.include_images !== undefined ? body.include_images : current.include_images,
    max_images: body.max_images !== undefined ? body.max_images : current.max_images,
    include_answer: body.include_answer !== undefined ? body.include_answer : current.include_answer,
  });

  if (!next.query_template) {
    return jsonError("Mẫu từ khóa tìm kiếm (query_template) không được để trống.", 400);
  }

  await env.DB.prepare(
    `INSERT INTO tavily_config (
      id, enabled, query_template, search_depth, topic, country, max_results, top_urls_count,
      time_range, include_domains, exclude_domains, extract_depth, include_images,
      max_images, include_answer, updated_at
    ) VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
    ON CONFLICT(id) DO UPDATE SET
      enabled = excluded.enabled,
      query_template = excluded.query_template,
      search_depth = excluded.search_depth,
      topic = excluded.topic,
      country = excluded.country,
      max_results = excluded.max_results,
      top_urls_count = excluded.top_urls_count,
      time_range = excluded.time_range,
      include_domains = excluded.include_domains,
      exclude_domains = excluded.exclude_domains,
      extract_depth = excluded.extract_depth,
      include_images = excluded.include_images,
      max_images = excluded.max_images,
      include_answer = excluded.include_answer,
      updated_at = datetime('now')`
  )
    .bind(
      next.enabled,
      next.query_template,
      next.search_depth,
      next.topic,
      next.country,
      next.max_results,
      next.top_urls_count,
      next.time_range,
      next.include_domains,
      next.exclude_domains,
      next.extract_depth,
      next.include_images,
      next.max_images,
      next.include_answer
    )
    .run();

  const updated = await env.DB.prepare("SELECT * FROM tavily_config WHERE id = 1").first();
  return jsonOk(sanitizeConfig(updated));
}
