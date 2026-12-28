import { jsonError, jsonOk } from "../lib/response.js";

const DEFAULT_RETENTION_DAYS = 90;
const MIN_RETENTION_DAYS = 7;
const MAX_RETENTION_DAYS = 365;

/**
 * Dọn các bản ghi log & snapshot cũ để giữ dung lượng D1 gọn nhẹ.
 * POST /api/admin/cleanup-logs
 * Body: { retention_days?: 90, dry_run?: false }
 */
export async function handleCleanupLogs(env, body = {}) {
  if (!env?.DB) {
    return jsonError("Thiếu binding D1 (DB).", 500);
  }

  const rawDays = Number(body?.retention_days ?? DEFAULT_RETENTION_DAYS);
  const retentionDays = Math.max(
    MIN_RETENTION_DAYS,
    Math.min(MAX_RETENTION_DAYS, Number.isFinite(rawDays) ? Math.floor(rawDays) : DEFAULT_RETENTION_DAYS)
  );
  const dryRun = Boolean(body?.dry_run);
  const modifier = `-${retentionDays} days`;

  const targets = [
    { table: "ai_usage_logs", col: "created_at" },
    { table: "ai_decision_logs", col: "created_at" },
    { table: "product_snapshots", col: "crawled_at" },
  ];

  const report = {};
  for (const target of targets) {
    try {
      const exists = await env.DB.prepare(
        "SELECT name FROM sqlite_master WHERE type='table' AND name = ?"
      )
        .bind(target.table)
        .first();
      if (!exists) {
        report[target.table] = { skipped: true, reason: "table_not_found" };
        continue;
      }

      const countRow = await env.DB.prepare(
        `SELECT COUNT(*) AS cnt FROM "${target.table}" WHERE "${target.col}" < datetime('now', ?)`
      )
        .bind(modifier)
        .first();
      const matched = Number(countRow?.cnt || 0);

      if (dryRun || matched === 0) {
        report[target.table] = { matched, deleted: 0, dry_run: dryRun };
        continue;
      }

      const res = await env.DB.prepare(
        `DELETE FROM "${target.table}" WHERE "${target.col}" < datetime('now', ?)`
      )
        .bind(modifier)
        .run();
      report[target.table] = {
        matched,
        deleted: Number(res?.meta?.changes ?? matched),
      };
    } catch (err) {
      report[target.table] = { error: String(err?.message || err) };
    }
  }

  return jsonOk({
    retention_days: retentionDays,
    dry_run: dryRun,
    tables: report,
  });
}
