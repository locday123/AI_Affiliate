import { arrayBufferToBase64 } from "../lib/response.js";

const EVERAI_TTS_URL = "https://www.everai.vn/api/v1/tts";
const MAX_POLL_ATTEMPTS = 15;
const POLL_INTERVAL_MS = 2000;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function generateEverAiVoice({
  apiKey,
  text,
  voiceCode = "vi_male_lehoang_mb",
  modelId = "everai-v1.6",
  bitrate = 128,
  speedRate = 1.0,
  pitchRate = 1.0,
  volume = 100,
}) {
  const createRes = await fetch(EVERAI_TTS_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      response_type: "indirect",
      input_text: text,
      voice_code: voiceCode,
      model_id: modelId || "everai-v1.6",
      audio_type: "mp3",
      bitrate: Number(bitrate || 128),
      speed_rate: Number(speedRate || 1.0),
      pitch_rate: Number(pitchRate || 1.0),
      volume: Math.round(Number(volume || 100)),
      generate_srt: false,
    }),
  });

  const createJson = await createRes.json().catch(() => null);
  if (!createRes.ok || !createJson || Number(createJson.status) !== 1 || !createJson?.result?.request_id) {
    const errMsg =
      createJson?.error_message ||
      createJson?.message ||
      createJson?.detail ||
      `HTTP ${createRes.status}`;
    return {
      ok: false,
      status: createRes.status,
      error: `EverAI tạo yêu cầu thất bại: ${String(errMsg).slice(0, 220)}`,
    };
  }

  const requestId = createJson.result.request_id;
  const pollUrl = `${EVERAI_TTS_URL}/${encodeURIComponent(requestId)}`;

  for (let attempt = 0; attempt < MAX_POLL_ATTEMPTS; attempt++) {
    await sleep(POLL_INTERVAL_MS);
    const pollRes = await fetch(pollUrl, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        Accept: "application/json",
      },
    });
    const pollJson = await pollRes.json().catch(() => null);
    if (!pollRes.ok || !pollJson || Number(pollJson.status) !== 1) {
      continue;
    }

    const r = pollJson.result || {};
    const reqStatus = String(r.status || "").toLowerCase();

    if ((reqStatus === "done" || reqStatus === "success") && r.audio_link) {
      const audioRes = await fetch(r.audio_link);
      if (!audioRes.ok) {
        return {
          ok: false,
          status: audioRes.status,
          error: `EverAI tải file MP3 thất bại (HTTP ${audioRes.status})`,
        };
      }
      const audioBuf = await audioRes.arrayBuffer();
      return {
        ok: true,
        audio_data_url: `data:audio/mpeg;base64,${arrayBufferToBase64(audioBuf)}`,
        characters: Number(r.characters || text.length),
        request_id: requestId,
        voice_id: voiceCode,
        model_id: modelId,
      };
    }

    if (reqStatus === "failed" || reqStatus === "failure" || reqStatus === "error") {
      return {
        ok: false,
        status: 502,
        error: `EverAI xử lý audio thất bại (request_id: ${requestId})`,
      };
    }
  }

  return {
    ok: false,
    status: 504,
    error: `EverAI xử lý quá thời gian chờ (${MAX_POLL_ATTEMPTS * (POLL_INTERVAL_MS / 1000)}s, request_id: ${requestId})`,
  };
}
