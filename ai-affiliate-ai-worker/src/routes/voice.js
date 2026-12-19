import { DEFAULT_ELEVENLABS_MODEL_ID, DEFAULT_ELEVENLABS_VOICE_ID } from "../config.js";
import { jsonOk, jsonError, arrayBufferToBase64 } from "../lib/response.js";
import { loadManagedElevenLabsAccounts } from "../lib/elevenlabsAccounts.js";
import { generateEverAiVoice } from "../providers/everai.js";

function isFailoverStatus(status, errText = "") {
  if (status === 401 || status === 402 || status === 429) return true;
  const lower = String(errText || "").toLowerCase();
  return lower.includes("quota") || lower.includes("insufficient") || lower.includes("exceeds");
}

export async function handleGenerateVoice(env, body) {
  const combinedText = [
    body?.text,
    body?.hook_text,
    body?.script_body,
    body?.cta_text,
  ]
    .map((part) => String(part || "").trim())
    .filter(Boolean)
    .join(". ");

  if (!combinedText) {
    return jsonError("Thiếu nội dung lời thoại để chuyển thành giọng nói", 400);
  }

  const { accounts: managedAccounts } = await loadManagedElevenLabsAccounts(env);
  const requestedAccountId = body?.account_id ? Number(body.account_id) : null;

  let candidates = [];
  if (requestedAccountId) {
    const picked = managedAccounts.find((a) => Number(a.id) === requestedAccountId);
    if (!picked) {
      return jsonError(`Không tìm thấy hoặc tài khoản ElevenLabs #${requestedAccountId} đang tắt.`, 400);
    }
    candidates = [
      {
        source: "d1",
        account_id: picked.id,
        account_label: picked.label,
        provider: String(picked.provider || "elevenlabs").toLowerCase(),
        api_key: picked.api_key,
        voice_id: String(body?.voice_id || picked.voice_id).trim(),
        model_id: String(body?.model_id || picked.model_id || DEFAULT_ELEVENLABS_MODEL_ID).trim(),
      },
    ];
  } else {
    candidates = managedAccounts.map((acc) => ({
      source: "d1",
      account_id: acc.id,
      account_label: acc.label,
      provider: String(acc.provider || "elevenlabs").toLowerCase(),
      api_key: acc.api_key,
      voice_id: String(body?.voice_id || acc.voice_id).trim(),
      model_id: String(body?.model_id || acc.model_id || DEFAULT_ELEVENLABS_MODEL_ID).trim(),
    }));
  }

  // Fallback về env secret nếu D1 chưa có tài khoản nào
  if (candidates.length === 0 && env?.ELEVENLABS_API_KEY) {
    candidates.push({
      source: "env",
      account_id: null,
      account_label: "ENV",
      provider: "elevenlabs",
      api_key: String(env.ELEVENLABS_API_KEY).trim(),
      voice_id: String(body?.voice_id || env?.ELEVENLABS_VOICE_ID || DEFAULT_ELEVENLABS_VOICE_ID).trim(),
      model_id: String(body?.model_id || env?.ELEVENLABS_MODEL_ID || DEFAULT_ELEVENLABS_MODEL_ID).trim(),
    });
  }

  if (candidates.length === 0) {
    return jsonError(
      "Chưa có tài khoản ElevenLabs nào trong D1 (mở Cấu hình AI → tab ElevenLabs để thêm tài khoản).",
      400
    );
  }

  const errors = [];
  for (let i = 0; i < candidates.length; i++) {
    const acc = candidates[i];

    if (acc.provider === "everai") {
      const evRes = await generateEverAiVoice({
        apiKey: acc.api_key,
        text: combinedText,
        voiceCode: acc.voice_id,
        modelId: acc.model_id || "everai-v1.6",
        speedRate: Number(body?.speed_rate ?? 1.0),
        pitchRate: Number(body?.pitch_rate ?? 1.0),
        volume: Number(body?.volume ?? 100),
      });
      if (evRes.ok) {
        return jsonOk({
          provider: "everai",
          voice_id: evRes.voice_id,
          model_id: evRes.model_id,
          character_count: evRes.characters,
          request_id: evRes.request_id,
          account_label: acc.account_label,
          account_id: acc.account_id,
          audio_data_url: evRes.audio_data_url,
          failover_errors: errors,
        });
      }
      errors.push(`[${acc.account_label}] ${evRes.error}`);
      if (i < candidates.length - 1) continue;
      return jsonError(errors.join(" | "), evRes.status || 502);
    }

    const ttsUrl = `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(acc.voice_id)}`;
    const ttsRes = await fetch(ttsUrl, {
      method: "POST",
      headers: {
        "xi-api-key": acc.api_key,
        "Content-Type": "application/json",
        Accept: "audio/mpeg",
      },
      body: JSON.stringify({
        text: combinedText,
        model_id: acc.model_id,
        voice_settings:
          acc.model_id === "eleven_v3"
            ? {
                stability: [0, 0.5, 1].reduce((best, cur) =>
                  Math.abs(cur - Number(body?.stability ?? 0.5)) <
                  Math.abs(best - Number(body?.stability ?? 0.5))
                    ? cur
                    : best
                ),
                similarity_boost: Number(body?.similarity_boost ?? 0.78),
              }
            : {
                stability: Number(body?.stability ?? 0.45),
                similarity_boost: Number(body?.similarity_boost ?? 0.78),
              },
      }),
    });

    if (ttsRes.ok) {
      const audioBuffer = await ttsRes.arrayBuffer();
      const base64Audio = arrayBufferToBase64(audioBuffer);
      return jsonOk({
        voice_id: acc.voice_id,
        model_id: acc.model_id,
        account_label: acc.account_label,
        account_source: acc.source,
        character_count: combinedText.length,
        mime_type: "audio/mpeg",
        audio_data_url: `data:audio/mpeg;base64,${base64Audio}`,
      });
    }

    const errText = await ttsRes.text().catch(() => "");
    errors.push(`[${acc.account_label}] HTTP ${ttsRes.status}: ${errText.slice(0, 180)}`);

    // Tự chuyển sang tài khoản kế tiếp nếu hết quota / sai key / rate-limit
    if (i < candidates.length - 1 && isFailoverStatus(ttsRes.status, errText)) {
      continue;
    }
    break;
  }

  return jsonError(`Lỗi ElevenLabs API: ${errors.join(" | ")}`, 502);
}
