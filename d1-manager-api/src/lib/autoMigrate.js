import { SQL_MIGRATIONS } from "./migrations.generated.js";

let migrationsRanInIsolate = false;

function isBenignIdempotentError(err) {
  const msg = String(err?.message || err || "").toLowerCase();
  return (
    msg.includes("duplicate column name") ||
    msg.includes("already exists")
  );
}

async function ensureMigrationsTable(env) {
  await env.DB.prepare(
    `CREATE TABLE IF NOT EXISTS _app_migrations (
      name TEXT PRIMARY KEY,
      status TEXT NOT NULL DEFAULT 'applied',
      applied_at TEXT NOT NULL DEFAULT (datetime('now'))
    )`
  ).run();
}

export async function runAutoMigrations(env, { force = false } = {}) {
  if (!env?.DB) return { skipped: true, applied: [], total: SQL_MIGRATIONS.length };
  if (migrationsRanInIsolate && !force) {
    return { skipped: true, cached: true, applied: [], total: SQL_MIGRATIONS.length };
  }

  await ensureMigrationsTable(env);

  const { results } = await env.DB.prepare(
    "SELECT name, status, applied_at FROM _app_migrations"
  ).all();
  const appliedSet = new Set((results || []).map((r) => r.name));

  const newlyApplied = [];
  const errors = [];

  for (const mig of SQL_MIGRATIONS) {
    if (appliedSet.has(mig.name)) continue;

    let hadError = false;
    let skippedExisting = false;

    for (const stmt of mig.statements || []) {
      const normalized = stmt.trim();
      if (!normalized || /^SELECT\s+1$/i.test(normalized)) {
        continue;
      }
      try {
        await env.DB.prepare(normalized).run();
      } catch (err) {
        if (isBenignIdempotentError(err)) {
          skippedExisting = true;
          continue;
        }
        hadError = true;
        errors.push({
          migration: mig.name,
          statement: normalized.slice(0, 140),
          error: String(err?.message || err),
        });
        break;
      }
    }

    if (!hadError) {
      const status = skippedExisting ? "applied_existing" : "applied";
      await env.DB.prepare(
        `INSERT OR REPLACE INTO _app_migrations (name, status, applied_at)
         VALUES (?, ?, datetime('now'))`
      )
        .bind(mig.name, status)
        .run();
      newlyApplied.push({ name: mig.name, status });
    }
  }

  if (errors.length === 0) {
    migrationsRanInIsolate = true;
  }

  return {
    skipped: false,
    total: SQL_MIGRATIONS.length,
    newly_applied: newlyApplied,
    errors,
  };
}

export async function getMigrationsStatus(env) {
  await ensureMigrationsTable(env);
  const { results } = await env.DB.prepare(
    "SELECT name, status, applied_at FROM _app_migrations ORDER BY name ASC"
  ).all();
  const appliedMap = new Map((results || []).map((r) => [r.name, r]));

  const items = SQL_MIGRATIONS.map((m) => {
    const row = appliedMap.get(m.name);
    return {
      name: m.name,
      statements_count: (m.statements || []).length,
      applied: Boolean(row),
      status: row?.status || "pending",
      applied_at: row?.applied_at || null,
    };
  });

  return {
    total: items.length,
    applied_count: items.filter((i) => i.applied).length,
    pending_count: items.filter((i) => !i.applied).length,
    migrations: items,
  };
}
