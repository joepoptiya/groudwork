import { env } from "cloudflare:workers";

function encryptionKeyBytes(): Uint8Array<ArrayBuffer> {
  const hex = env.RENTCAST_ENCRYPTION_KEY;
  if (!hex || !/^[0-9a-f]{64}$/i.test(hex)) throw new Error("Key storage is not configured.");
  const bytes = new Uint8Array(new ArrayBuffer(32));
  hex.match(/.{2}/g)!.forEach((pair, index) => { bytes[index] = parseInt(pair, 16); });
  return bytes;
}

async function key(): Promise<CryptoKey> {
  return crypto.subtle.importKey("raw", encryptionKeyBytes(), "AES-GCM", false, ["encrypt", "decrypt"]);
}

const encode = (value: Uint8Array) => btoa(String.fromCharCode(...value));
const decode = (value: string) => Uint8Array.from(atob(value), char => char.charCodeAt(0));

export async function saveRentcastKey(userId: string, apiKey: string, compCount: number, searchRadius: number) {
  if (!env.DB) throw new Error("Database unavailable.");
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await key(), new TextEncoder().encode(apiKey)));
  const now = new Date().toISOString();
  await env.DB.prepare("INSERT INTO user_integrations (user_id, rentcast_ciphertext, rentcast_iv, rentcast_last_four, comp_count, search_radius, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET rentcast_ciphertext = excluded.rentcast_ciphertext, rentcast_iv = excluded.rentcast_iv, rentcast_last_four = excluded.rentcast_last_four, comp_count = excluded.comp_count, search_radius = excluded.search_radius, updated_at = excluded.updated_at")
    .bind(userId, encode(encrypted), encode(iv), apiKey.slice(-4), compCount, searchRadius, now).run();
}

export async function updateRentcastPreferences(userId: string, compCount: number, searchRadius: number) {
  if (!env.DB) throw new Error("Database unavailable.");
  await env.DB.prepare("UPDATE user_integrations SET comp_count = ?, search_radius = ?, updated_at = ? WHERE user_id = ?")
    .bind(compCount, searchRadius, new Date().toISOString(), userId).run();
}

export async function getRentcastKey(userId: string): Promise<string | null> {
  if (!env.DB) throw new Error("Database unavailable.");
  const row = await env.DB.prepare("SELECT rentcast_ciphertext, rentcast_iv FROM user_integrations WHERE user_id = ?").bind(userId).first<{ rentcast_ciphertext: string; rentcast_iv: string }>();
  if (!row) return null;
  const bytes = await crypto.subtle.decrypt({ name: "AES-GCM", iv: decode(row.rentcast_iv) }, await key(), decode(row.rentcast_ciphertext));
  return new TextDecoder().decode(bytes);
}

export async function rentcastKeyStatus(userId: string) {
  if (!env.DB) throw new Error("Database unavailable.");
  const row = await env.DB.prepare("SELECT rentcast_last_four, comp_count, search_radius, updated_at FROM user_integrations WHERE user_id = ?").bind(userId).first<{ rentcast_last_four: string; comp_count: number; search_radius: number; updated_at: string }>();
  return row ? { configured: true, lastFour: row.rentcast_last_four, compCount: row.comp_count, searchRadius: row.search_radius, updatedAt: row.updated_at } : { configured: false, lastFour: null, compCount: 5, searchRadius: 3, updatedAt: null };
}

export async function removeRentcastKey(userId: string) {
  if (!env.DB) throw new Error("Database unavailable.");
  await env.DB.prepare("DELETE FROM user_integrations WHERE user_id = ?").bind(userId).run();
}
