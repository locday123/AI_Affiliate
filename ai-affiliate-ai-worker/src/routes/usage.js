import { jsonOk, jsonError } from "../lib/response.js";
import { loadManagedCfAccounts } from "../lib/cfAccounts.js";
import { loadManagedElevenLabsAccounts } from "../lib/elevenlabsAccounts.js";
import { loadManagedTavilyAccounts } from "../lib/tavilyAccounts.js";

async function fetchCfAccountNeuronsToday(accountId, apiToken, dateUtc, displayName, accountLabel) {
  const cleanAccountId = String(accountId || "").trim();
  const cleanToken = String(apiToken || "").trim();

  if (!cleanAccountId || !cleanToken) {
    return {
      account_label: accountLabel,
      display_name: displayName,
      configured: false,
      ok: false,
      daily_limit: CF_DAILY_LIMIT_PER_ACCOUNT,
      used_neurons: 0,
      remaining_neurons: CF_DAILY_LIMIT_PER_ACCOUNT,
      requests_count: 0,
      models: [],
      error:
        accountLabel === "main_binding"
          ? "Chưa đặt secret CF_MAIN_ACCOUNT_ID / CF_MAIN_ANALYTICS_TOKEN"
          : "Chưa đặt secret CF_AI_ACCOUNT_ID / CF_AI_ANALYTICS_TOKEN",
    };
  }

  const query = `query ($accountTag: string!, $date: Date!) {
    viewer {
      accounts(filter: { accountTag: $accountTag }) {
        aiInferenceAdaptiveGroups(limit: 100, filter: { date: $date }) {
          count
          dimensions {
            modelId
          }
          sum {
            totalNeurons
          }
        }
      }
    }
  }`;

  try {
    const res = await fetch("https://api.cloudflare.com/client/v4/graphql", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${cleanToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        query,
        variables: {
          accountTag: cleanAccountId,
          date: dateUtc,
        },
      }),
    });

    const json = await res.json().catch(() => null);
    if (!res.ok || !json) {
      return {
        account_label: accountLabel,
        display_name: displayName,
        configured: true,
        ok: false,
        daily_limit: CF_DAILY_LIMIT_PER_ACCOUNT,
        used_neurons: 0,
        remaining_neurons: CF_DAILY_LIMIT_PER_ACCOUNT,
        requests_count: 0,
        models: [],
        error:
          res.status === 401 || res.status === 403
            ? "Token thiếu quyền Account Analytics: Read"
            : `Lỗi GraphQL HTTP ${res.status}`,
      };
    }

    if (Array.isArray(json.errors) && json.errors.length > 0) {
      const msg = String(json.errors[0]?.message || "GraphQL error");
      return {
        account_label: accountLabel,
        display_name: displayName,
        configured: true,
        ok: false,
        daily_limit: CF_DAILY_LIMIT_PER_ACCOUNT,
        used_neurons: 0,
        remaining_neurons: CF_DAILY_LIMIT_PER_ACCOUNT,
        requests_count: 0,
        models: [],
        error:
          msg.toLowerCase().includes("not authorized") || msg.toLowerCase().includes("permission")
            ? "Token thiếu quyền Account Analytics: Read"
            : msg.slice(0, 140),
      };
    }

    const groups = json?.data?.viewer?.accounts?.[0]?.aiInferenceAdaptiveGroups || [];
    let totalNeurons = 0;
    let totalCount = 0;
    const models = [];

    for (const g of groups) {
      const n = Number(g?.sum?.totalNeurons || 0);
      const c = Number(g?.count || 0);
      totalNeurons += n;
      totalCount += c;
      if (n > 0 || c > 0) {
        models.push({
          model_id: g?.dimensions?.modelId || "unknown",
          neurons: Math.round(n * 10) / 10,
          count: c,
        });
      }
    }

    models.sort((a, b) => b.neurons - a.neurons);
    const usedRounded = Math.round(totalNeurons * 10) / 10;
    const remainingRounded = Math.round(Math.max(CF_DAILY_LIMIT_PER_ACCOUNT - usedRounded, 0) * 10) / 10;

    return {
      account_label: accountLabel,
      display_name: displayName,
      configured: true,
      ok: true,
      daily_limit: CF_DAILY_LIMIT_PER_ACCOUNT,
      used_neurons: usedRounded,
      remaining_neurons: remainingRounded,
      requests_count: totalCount,
      models,
      exhausted: usedRounded >= CF_DAILY_LIMIT_PER_ACCOUNT,
      error: null,
    };
  } catch (err) {
    return {
      account_label: accountLabel,
      display_name: displayName,
      configured: true,
      ok: false,
      daily_limit: CF_DAILY_LIMIT_PER_ACCOUNT,
      used_neurons: 0,
      remaining_neurons: CF_DAILY_LIMIT_PER_ACCOUNT,
      requests_count: 0,
      models: [],
      error: String(err?.message || "Không kết nối được Cloudflare GraphQL").slice(0, 140),
    };
  }
}


export async function handleGetCfUsage(env) {
  const now = new Date();
  const dateUtc = now.toISOString().slice(0, 10);
  const resetAtUtc = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1, 0, 0, 0)
  ).toISOString();

  const { accounts: managedAccounts, error: loadAccErr } = await loadManagedCfAccounts(env);
  const tasks = managedAccounts.map((acc) =>
    fetchCfAccountNeuronsToday(
      acc.account_id,
      acc.api_token,
      dateUtc,
      acc.label,
      acc.account_label
    )
  );

  const accountsList = await Promise.all(tasks);
  const accountsMap = {};
  for (const a of accountsList) {
    accountsMap[a.account_label] = a;
  }

  const liveAccounts = accountsList.filter((a) => a.ok);
  const totalLimit = liveAccounts.length > 0
    ? liveAccounts.reduce((acc, a) => acc + a.daily_limit, 0)
    : 0;
  const totalUsed = Math.round(
    liveAccounts.reduce((acc, a) => acc + a.used_neurons, 0) * 10
  ) / 10;
  const totalRemaining = Math.round(
    liveAccounts.reduce((acc, a) => acc + a.remaining_neurons, 0) * 10
  ) / 10;

  return jsonOk({
    source: "cloudflare-graphql",
    date_utc: dateUtc,
    reset_at_utc: resetAtUtc,
    any_ok: liveAccounts.length > 0,
    total_limit: totalLimit,
    total_used_neurons: totalUsed,
    total_remaining_neurons: totalRemaining,
    load_error: loadAccErr,
    accounts_list: accountsList,
    accounts: accountsMap,
  });
}



async function fetchElevenLabsSubscription(acc) {
  if (String(acc.provider || "elevenlabs").toLowerCase() === "everai") {
    return {
      id: acc.id,
      label: acc.label,
      ok: false,
      provider: "everai",
      tier: null,
      character_count: 0,
      character_limit: 0,
      remaining: 0,
      next_reset_unix: null,
      status: null,
      error: "EverAI chưa có API kiểm tra số dư",
    };
  }
  try {
    const res = await fetch("https://api.elevenlabs.io/v1/user/subscription", {
      method: "GET",
      headers: {
        "xi-api-key": acc.api_key,
        Accept: "application/json",
      },
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data) {
      const msg = String(data?.detail?.message || data?.detail || `HTTP ${res.status}`);
      const isPerm =
        res.status === 401 ||
        res.status === 403 ||
        msg.toLowerCase().includes("permission") ||
        msg.toLowerCase().includes("user_read");
      return {
        id: acc.id,
        label: acc.label,
        ok: false,
        tier: null,
        character_count: 0,
        character_limit: 0,
        remaining: 0,
        next_reset_unix: null,
        status: null,
        error: isPerm ? "API Key thiếu quyền User → Read" : msg.slice(0, 120),
      };
    }

    const used = Number(data.character_count || 0);
    const limit = Number(data.character_limit || 0);
    const remaining = Math.max(limit - used, 0);
    return {
      id: acc.id,
      label: acc.label,
      ok: true,
      tier: data.tier || null,
      character_count: used,
      character_limit: limit,
      remaining,
      next_reset_unix: data.next_character_count_reset_unix || null,
      status: data.status || null,
      error: null,
    };
  } catch (err) {
    return {
      id: acc.id,
      label: acc.label,
      ok: false,
      tier: null,
      character_count: 0,
      character_limit: 0,
      remaining: 0,
      next_reset_unix: null,
      status: null,
      error: String(err?.message || "Lỗi kết nối ElevenLabs").slice(0, 120),
    };
  }
}

export async function handleGetElevenLabsUsage(env) {
  const { accounts } = await loadManagedElevenLabsAccounts(env);
  if (!accounts.length) {
    return jsonOk({
      any_ok: false,
      total_used: 0,
      total_limit: 0,
      total_remaining: 0,
      accounts: {},
    });
  }

  const results = await Promise.all(accounts.map((acc) => fetchElevenLabsSubscription(acc)));
  const map = {};
  let totalUsed = 0;
  let totalLimit = 0;
  let totalRemaining = 0;
  let anyOk = false;

  for (const r of results) {
    map[String(r.id)] = r;
    if (r.ok) {
      anyOk = true;
      totalUsed += r.character_count;
      totalLimit += r.character_limit;
      totalRemaining += r.remaining;
    }
  }

  return jsonOk({
    any_ok: anyOk,
    total_used: totalUsed,
    total_limit: totalLimit,
    total_remaining: totalRemaining,
    accounts: map,
  });
}


async function fetchTavilyAccountUsage(acc) {
  try {
    const res = await fetch("https://api.tavily.com/usage", {
      method: "GET",
      headers: {
        Authorization: `Bearer ${acc.api_key}`,
        Accept: "application/json",
      },
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data) {
      const msg = String(data?.detail?.error || data?.detail || data?.error || `HTTP ${res.status}`);
      return {
        id: acc.id,
        label: acc.label,
        ok: false,
        current_plan: null,
        plan_usage: 0,
        plan_limit: 0,
        remaining: 0,
        error: res.status === 401 ? "API Key Tavily không hợp lệ" : msg.slice(0, 120),
      };
    }
    const account = data.account || {};
    const keyInfo = data.key || {};
    const planLimit = Number(account.plan_limit ?? keyInfo.limit ?? 0);
    const planUsage = Number(account.plan_usage ?? keyInfo.usage ?? 0);
    const remaining = Math.max(planLimit - planUsage, 0);
    return {
      id: acc.id,
      label: acc.label,
      ok: true,
      current_plan: account.current_plan || null,
      plan_usage: planUsage,
      plan_limit: planLimit,
      paygo_usage: Number(account.paygo_usage || 0),
      remaining,
      error: null,
    };
  } catch (err) {
    return {
      id: acc.id,
      label: acc.label,
      ok: false,
      current_plan: null,
      plan_usage: 0,
      plan_limit: 0,
      remaining: 0,
      error: String(err?.message || "Lỗi kết nối Tavily").slice(0, 120),
    };
  }
}

export async function handleGetTavilyUsage(env) {
  const { accounts } = await loadManagedTavilyAccounts(env);
  if (!accounts.length) {
    return jsonOk({
      any_ok: false,
      total_used: 0,
      total_limit: 0,
      total_remaining: 0,
      accounts: {},
    });
  }

  const results = await Promise.all(accounts.map((acc) => fetchTavilyAccountUsage(acc)));
  const map = {};
  let totalUsed = 0;
  let totalLimit = 0;
  let totalRemaining = 0;
  let anyOk = false;

  for (const r of results) {
    map[String(r.id)] = r;
    if (r.ok) {
      anyOk = true;
      totalUsed += r.plan_usage;
      totalLimit += r.plan_limit;
      totalRemaining += r.remaining;
    }
  }

  return jsonOk({
    any_ok: anyOk,
    total_used: totalUsed,
    total_limit: totalLimit,
    total_remaining: totalRemaining,
    accounts: map,
  });
}

export async function handleTestTavilyAccount(env, body = {}) {
  const accountId = Number(body?.account_id);
  if (!accountId) return jsonError("Thiếu account_id cần test.", 400);

  const { accounts, error } = await loadManagedTavilyAccounts(env);
  if (error && !accounts.length) return jsonError(error, 502);

  const target = accounts.find((a) => Number(a.id) === accountId);
  if (!target) return jsonError(`Không tìm thấy tài khoản Tavily #${accountId} đang bật.`, 404);

  const result = await fetchTavilyAccountUsage(target);
  if (!result.ok) return jsonError(result.error || "API Key Tavily lỗi", 400);
  return jsonOk(result);
}
