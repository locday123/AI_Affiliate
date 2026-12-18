const enc = new TextEncoder();
const dec = new TextDecoder();

function bytesToBase64(bytes) {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBytes(b64) {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function deriveAesKey(secret) {
  const hash = await crypto.subtle.digest("SHA-256", enc.encode(String(secret)));
  return crypto.subtle.importKey("raw", hash, { name: "AES-GCM" }, false, [
    "encrypt",
    "decrypt",
  ]);
}

export async function encryptSecret(plaintext, secret) {
  if (!secret || String(secret).trim().length < 8) {
    throw new Error(
      "Chưa cấu hình secret CF_TOKEN_ENCRYPTION_KEY (tối thiểu 8 ký tự) trên d1-manager-api."
    );
  }
  const key = await deriveAesKey(secret);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cipher = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    key,
    enc.encode(String(plaintext))
  );
  return `${bytesToBase64(iv)}:${bytesToBase64(new Uint8Array(cipher))}`;
}

export async function decryptSecret(payload, secret) {
  if (!secret || String(secret).trim().length < 8) {
    throw new Error(
      "Chưa cấu hình secret CF_TOKEN_ENCRYPTION_KEY trên d1-manager-api."
    );
  }
  const [ivB64, cipherB64] = String(payload || "").split(":");
  if (!ivB64 || !cipherB64) {
    throw new Error("Dữ liệu token mã hóa không hợp lệ.");
  }
  const key = await deriveAesKey(secret);
  const iv = base64ToBytes(ivB64);
  const cipher = base64ToBytes(cipherB64);
  const plainBuf = await crypto.subtle.decrypt({ name: "AES-GCM", iv }, key, cipher);
  return dec.decode(plainBuf);
}

export function maskToken(token) {
  const clean = String(token || "").trim();
  if (clean.length <= 10) return "****";
  return `${clean.slice(0, 5)}...${clean.slice(-4)}`;
}
