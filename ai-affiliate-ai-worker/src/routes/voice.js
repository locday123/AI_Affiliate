import { jsonOk, jsonError, arrayBufferToBase64 } from "../lib/response.js";

export async function handleGenerateVoice(env, body) {
  const apiKey = env?.ELEVENLABS_API_KEY;
  if (!apiKey) {
    return jsonError(
      "Chưa cấu hình ELEVENLABS_API_KEY trên ai-affiliate-ai-worker (chạy: npx wrangler secret put ELEVENLABS_API_KEY)",
      400
    );
  }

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

  const voiceId = String(
    body?.voice_id || env?.ELEVENLABS_VOICE_ID || "EXAVITQu4vr4xnSDxMaL"
  ).trim();
  const modelId = String(
    body?.model_id || env?.ELEVENLABS_MODEL_ID || "eleven_multilingual_v2"
  ).trim();

  const ttsUrl = `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}`;
  const ttsRes = await fetch(ttsUrl, {
    method: "POST",
    headers: {
      "xi-api-key": apiKey,
      "Content-Type": "application/json",
      Accept: "audio/mpeg",
    },
    body: JSON.stringify({
      text: combinedText,
      model_id: modelId,
      voice_settings: {
        stability: Number(body?.stability ?? 0.45),
        similarity_boost: Number(body?.similarity_boost ?? 0.78),
      },
    }),
  });

  if (!ttsRes.ok) {
    const errText = await ttsRes.text();
    return jsonError(`Lỗi ElevenLabs API (${ttsRes.status}): ${errText.slice(0, 300)}`, 502);
  }

  const audioBuffer = await ttsRes.arrayBuffer();
  const base64Audio = arrayBufferToBase64(audioBuffer);

  return jsonOk({
    voice_id: voiceId,
    model_id: modelId,
    character_count: combinedText.length,
    mime_type: "audio/mpeg",
    audio_data_url: `data:audio/mpeg;base64,${base64Audio}`,
  });
}


