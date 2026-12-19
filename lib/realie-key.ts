import { env } from "cloudflare:workers";

function encryptionKeyBytes(): Uint8Array<ArrayBuffer> {
  const hex = env.RENTCAST_ENCRYPTION_KEY;
  if (!hex || !/^[0-9a-f]{64}$/i.test(hex)) throw new Error("Key storage is not configured.");
  const bytes = new Uint8Array(new ArrayBuffer(32));
  hex.match(/.{2}/g)!.forEach((pair, index) => { bytes[index] = parseInt(pair, 16); });
  return bytes;
}
const cryptoKey = () => crypto.subtle.importKey("raw", encryptionKeyBytes(), "AES-GCM", false, ["encrypt", "decrypt"]);
const encode = (value: Uint8Array) => btoa(String.fromCharCode(...value));
const decode = (value: string) => Uint8Array.from(atob(value), char => char.charCodeAt(0));

export async function saveRealieKey(userId: string, apiKey: string) {
  if (!env.DB) throw new Error("Database unavailable.");
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ciphertext = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await cryptoKey(), new TextEncoder().encode(apiKey)));
  await env.DB.prepare("INSERT INTO realie_integrations (user_id, ciphertext, iv, last_four, updated_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET ciphertext = excluded.ciphertext, iv = excluded.iv, last_four = excluded.last_four, updated_at = excluded.updated_at")
    .bind(userId, encode(ciphertext), encode(iv), apiKey.slice(-4), new Date().toISOString()).run();
}

export async function getRealieKey(userId: string): Promise<string | null> {
  if (!env.DB) throw new Error("Database unavailable.");
  const row = await env.DB.prepare("SELECT ciphertext, iv FROM realie_integrations WHERE user_id = ?").bind(userId).first<{ ciphertext: string; iv: string }>();
  if (!row) return null;
  const bytes = await crypto.subtle.decrypt({ name: "AES-GCM", iv: decode(row.iv) }, await cryptoKey(), decode(row.ciphertext));
  return new TextDecoder().decode(bytes);
}

export async function realieKeyStatus(userId: string) {
  if (!env.DB) throw new Error("Database unavailable.");
  const row = await env.DB.prepare("SELECT last_four, updated_at FROM realie_integrations WHERE user_id = ?").bind(userId).first<{ last_four: string; updated_at: string }>();
  return row ? { configured: true, lastFour: row.last_four, updatedAt: row.updated_at } : { configured: false, lastFour: null, updatedAt: null };
}

export async function removeRealieKey(userId: string) {
  if (!env.DB) throw new Error("Database unavailable.");
  await env.DB.prepare("DELETE FROM realie_integrations WHERE user_id = ?").bind(userId).run();
}
