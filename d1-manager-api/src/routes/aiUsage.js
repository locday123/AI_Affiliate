import { jsonError, jsonOk } from "../lib/response.js";

const DAILY_LIMIT_PER_ACCOUNT = 10000;

async function ensureAiUsageTable(env) {
  await env.DB.prepare(
    `CREATE TABLE IF NOT EXISTS ai_usage_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      date_utc TEXT NOT NULL,
      account_label TEXT NOT NULL,
      model_id TEXT NOT NULL,
      steps INTEGER NOT NULL DEFAULT 4,
      neurons REAL NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'success',
      video_id INTEGER,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    )`
  ).run();
  await env.DB.prepare(
    `CREATE INDEX IF NOT EXISTS idx_ai_usage_date_utc
      ON ai_usage_logs(date_utc)`
  ).run();
  await env.DB.prepare(
    `CREATE INDEX IF NOT EXISTS idx_ai_usage_date_account
      ON ai_usage_logs(date_utc, account_label)`
  ).run();
}

function isMissingAiUsageTable(err) {
  const msg = String(err?.message || err || "").toLowerCase();
  return msg.includes("no such table") && msg.includes("ai_usage_logs");
}

function getTodayUtcDate() {
  return new Date().toISOString().slice(0, 10);
}

function getNextResetUtcIso() {
  const now = new Date();
  const next = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1, 0, 0, 0)
  );
  return next.toISOString();
}

function round1(value) {
  return Math.round(Number(value || 0) * 10) / 10;
}

function estimateFluxSchnellNeurons(steps = 4) {
  const clamped = Math.min(Math.max(Math.round(Number(steps || 4)), 1), 4);
  return round1(19.2 + 4 * clamped * 9.6);
}

function normalizeAccountLabel(raw) {
  const v = String(raw || "").trim().toLowerCase();
  if (v.startsWith("d1_") || v.startsWith("d1:")) {
    return v.replace(":", "_");
  }
  if (
    v === "secondary_rest" ||
    v.includes("secondary") ||
    v.includes("rest")
  ) {
    return "secondary_rest";
  }
  return "main_binding";
}

async function buildTodaySummary(env, hasSecondary = true) {
  const dateUtc = getTodayUtcDate();
  const query = async () => {
    const aggRes = await env.DB.prepare(
      `SELECT
         account_label,
         SUM(CASE WHEN status = 'success' THEN neurons ELSE 0 END) AS used_neurons,
         SUM(CASE WHEN status = 'success' THEN 1 ELSE 0 END) AS images_count,
         SUM(CASE WHEN status = 'quota_exceeded' THEN 1 ELSE 0 END) AS quota_hits,
         MAX(created_at) AS last_used_at
       FROM ai_usage_logs
       WHERE date_utc = ?
       GROUP BY account_label`
    )
      .bind(dateUtc)
      .all();

    const recentRes = await env.DB.prepare(
      `SELECT id, date_utc, account_label, model_id, steps, neurons, status, video_id, created_at
       FROM ai_usage_logs
       WHERE date_utc = ?
       ORDER BY id DESC
       LIMIT 15`
    )
      .bind(dateUtc)
      .all();

    return {
      rows: aggRes?.results || [],
      recent: recentRes?.results || [],
    };
  };

  let data;
  try {
    data = await query();
  } catch (err) {
    if (isMissingAiUsageTable(err)) {
      await ensureAiUsageTable(env);
      data = await query();
    } else {
      throw err;
    }
  }

  const byAccount = new Map();
  for (const row of data.rows) {
    byAccount.set(normalizeAccountLabel(row.account_label), row);
  }

  const buildAccountStats = (label, displayName) => {
    const row = byAccount.get(label) || {};
    const used = round1(row.used_neurons || 0);
    const images = Number(row.images_count || 0);
    const quotaHits = Number(row.quota_hits || 0);
    const exhausted = quotaHits > 0 || used >= DAILY_LIMIT_PER_ACCOUNT;
    const remaining = exhausted
      ? 0
      : round1(Math.max(DAILY_LIMIT_PER_ACCOUNT - used, 0));

    return {
      account_label: label,
      display_name: displayName,
      daily_limit: DAILY_LIMIT_PER_ACCOUNT,
      used_neurons: used,
      remaining_neurons: remaining,
      images_count: images,
      exhausted,
      quota_hits: quotaHits,
      last_used_at: row.last_used_at || null,
    };
  };

  let activeCfRows = [];
  try {
    const cfRes = await env.DB.prepare(
      `SELECT id, label FROM cf_accounts WHERE is_active = 1 ORDER BY priority ASC, id ASC`
    ).all();
    activeCfRows = cfRes?.results || [];
  } catch {
    activeCfRows = [];
  }

  const secondary = buildAccountStats("secondary_rest", "TK Phụ (REST)");
  const main = buildAccountStats("main_binding", "TK Chính (Binding)");

  const d1AccountsMap = {};
  for (const row of activeCfRows) {
    const key = `d1_${row.id}`;
    d1AccountsMap[key] = buildAccountStats(key, row.label || key.toUpperCase());
  }
  for (const [k] of byAccount.entries()) {
    if (k.startsWith("d1_") && !d1AccountsMap[k]) {
      d1AccountsMap[k] = buildAccountStats(k, k.toUpperCase());
    }
  }

  const activeAccounts =
    activeCfRows.length > 0
      ? activeCfRows.map((row) => d1AccountsMap[`d1_${row.id}`])
      : hasSecondary
      ? [secondary, main]
      : [main];

  const totalLimit = activeAccounts.reduce((acc, a) => acc + a.daily_limit, 0);
  const totalUsed = round1(activeAccounts.reduce((acc, a) => acc + a.used_neurons, 0));
  const totalRemaining = round1(
    activeAccounts.reduce((acc, a) => acc + a.remaining_neurons, 0)
  );
  const totalImages = activeAccounts.reduce((acc, a) => acc + a.images_count, 0);

  return {
    date_utc: dateUtc,
    reset_at_utc: getNextResetUtcIso(),
    total_limit: totalLimit,
    total_used_neurons: totalUsed,
    total_remaining_neurons: totalRemaining,
    total_images_count: totalImages,
    accounts: {
      secondary_rest: secondary,
      main_binding: main,
      ...d1AccountsMap,
    },
    recent_logs: data.recent,
  };
}

export async function handleGetAiUsageToday(env, url) {
  const hasSecondaryParam = url?.searchParams?.get("has_secondary");
  const hasSecondary = hasSecondaryParam === "0" || hasSecondaryParam === "false" ? false : true;
  const summary = await buildTodaySummary(env, hasSecondary);
  return jsonOk(summary);
}

export async function handleLogAiUsage(env, body) {
  const status = String(body?.status || "success").trim() === "quota_exceeded"
    ? "quota_exceeded"
    : "success";
  const accountLabel = normalizeAccountLabel(body?.account_label || body?.provider);
  const modelId = String(body?.model_id || body?.model || "@cf/black-forest-labs/flux-1-schnell").trim();
  const steps = Math.min(Math.max(Math.round(Number(body?.steps || 4)), 1), 8);
  const neurons =
    status === "success"
      ? round1(
          Number.isFinite(Number(body?.neurons)) && Number(body?.neurons) > 0
            ? Number(body.neurons)
            : estimateFluxSchnellNeurons(steps)
        )
      : 0;
  const videoId =
    body?.video_id !== undefined && body?.video_id !== null && body?.video_id !== ""
      ? Number(body.video_id)
      : null;
  const dateUtc = getTodayUtcDate();

  const insert = () =>
    env.DB.prepare(
      `INSERT INTO ai_usage_logs (date_utc, account_label, model_id, steps, neurons, status, video_id)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
      .bind(dateUtc, accountLabel, modelId, steps, neurons, status, videoId)
      .run();

  try {
    await insert();
  } catch (err) {
    if (isMissingAiUsageTable(err)) {
      await ensureAiUsageTable(env);
      await insert();
    } else {
      throw err;
    }
  }

  const hasSecondary = body?.has_secondary === false ? false : true;
  const summary = await buildTodaySummary(env, hasSecondary);
  return jsonOk(summary, 201);
}
