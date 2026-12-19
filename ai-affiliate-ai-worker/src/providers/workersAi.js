export function isFlux2Model(modelId) {
  const m = String(modelId || "").toLowerCase();
  return (
    m.includes("flux-2-dev") ||
    m.includes("flux-2-klein-4b") ||
    m.includes("flux-2-klein-9b")
  );
}


export async function runCfWorkersAiRest(accountId, apiToken, modelId, payload, options = {}) {
  const endpoint = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(
    accountId
  )}/ai/run/${modelId}`;
  const isMultipart = options.isMultipart === true && payload instanceof FormData;
  const headers = {
    Authorization: `Bearer ${apiToken}`,
  };
  if (!isMultipart) {
    headers["Content-Type"] = "application/json";
  }

  const res = await fetch(endpoint, {
    method: "POST",
    headers,
    body: isMultipart ? payload : JSON.stringify(payload),
  });

  const contentType = String(res.headers.get("content-type") || "").toLowerCase();
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`HTTP ${res.status}: ${errText.slice(0, 350)}`);
  }

  if (contentType.includes("application/json")) {
    const json = await res.json();
    if (json?.success === false) {
      const msg = json?.errors?.[0]?.message || JSON.stringify(json?.errors || json);
      throw new Error(msg);
    }
    return json?.result || json;
  }

  // Trường hợp model trả raw bytes ảnh
  return await res.arrayBuffer();
}


export function estimateCfNeurons(modelId, steps = 4) {
  const s = Math.min(Math.max(Math.round(Number(steps || 4)), 1), 8);
  const m = String(modelId || "").toLowerCase();
  if (m.includes("flux-2-klein-9b")) {
    return 1364; // ~$0.015/MP (~1,364 Neurons) trên Cloudflare Workers AI
  }
  if (m.includes("flux-2-klein-4b")) {
    return 500;
  }
  if (m.includes("flux-2-dev")) {
    return 2500;
  }
  return Math.round((19.2 + 4 * s * 9.6) * 10) / 10;
}


export function isCfQuotaError(err) {
  const rawMsg = String(err?.message || err || "").toLowerCase();
  return (
    rawMsg.includes("4006") ||
    rawMsg.includes("10,000 neurons") ||
    rawMsg.includes("daily free allocation")
  );
}

