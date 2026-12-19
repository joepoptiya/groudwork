import { env } from "cloudflare:workers";
import { getRentcastKey, rentcastKeyStatus } from "./rentcast-key";
import { getRealieKey } from "./realie-key";
import { lookupProperty } from "./rentcast";
import { lookupRealie } from "./realie";
import { mergeProfiles } from "./profile-merge";

export type DealAddress = { address: string; city: string; state: string; zip: string | null };

export async function importPropertyData(id: string, userId: string, deal: DealAddress) {
  if (!env.DB) throw new Error("Database unavailable.");
  const [rentcastKeyResult, realieKeyResult] = await Promise.allSettled([getRentcastKey(userId), getRealieKey(userId)]);
  const rentcastKey = rentcastKeyResult.status === "fulfilled" ? rentcastKeyResult.value : null;
  const realieKey = realieKeyResult.status === "fulfilled" ? realieKeyResult.value : null;
  if (!rentcastKey && !realieKey) return { status: "skipped", message: "Connect RentCast or Realie in Settings to import property data.", comparableCount: 0 };
  const now = new Date().toISOString();
  await env.DB.prepare("INSERT INTO property_enrichment (property_id, user_id, status, updated_at) VALUES (?, ?, 'loading', ?) ON CONFLICT(property_id) DO UPDATE SET status = 'loading', message = NULL, updated_at = excluded.updated_at")
    .bind(id, userId, now).run();
  const preferences = await rentcastKeyStatus(userId);
  const settings = { compCount: preferences.compCount, searchRadius: preferences.searchRadius };
  const fullAddress = [deal.address, deal.city, deal.state, deal.zip].filter(Boolean).join(", ");
  const [rentcastResult, realieResult] = await Promise.allSettled([
    rentcastKey ? lookupProperty(fullAddress, rentcastKey, settings) : Promise.resolve(null),
    realieKey ? lookupRealie(deal, realieKey, settings) : Promise.resolve(null),
  ]);
  const rentcast = rentcastResult.status === "fulfilled" ? rentcastResult.value : null;
  const realie = realieResult.status === "fulfilled" ? realieResult.value : null;
  const warnings = [
    ...(rentcastKeyResult.status === "rejected" ? ["RentCast key could not be read. Check Settings."] : []),
    ...(realieKeyResult.status === "rejected" ? ["Realie key could not be read. Check Settings."] : []),
    ...(rentcast?.warnings || []), ...(realie?.warnings || []),
    ...(rentcastResult.status === "rejected" ? [rentcastResult.reason instanceof Error ? `RentCast: ${rentcastResult.reason.message}` : "RentCast unavailable."] : []),
    ...(realieResult.status === "rejected" ? [realieResult.reason instanceof Error ? `Realie: ${realieResult.reason.message}` : "Realie unavailable."] : []),
  ];
  if (!rentcast && !realie) {
    const message = warnings.join(" ") || "Property data is unavailable right now.";
    await env.DB.prepare("UPDATE property_enrichment SET status = 'error', message = ?, updated_at = ? WHERE property_id = ? AND user_id = ?")
      .bind(message, new Date().toISOString(), id, userId).run();
    return { status: "error", message, comparableCount: 0 };
  }
  const profile = mergeProfiles(rentcast?.profile || null, realie?.profile || null);
  const fetchedAt = new Date().toISOString();
  const status = warnings.length ? "partial" : "complete";
  await env.DB.batch([
    env.DB.prepare("UPDATE property_enrichment SET data_json = ?, status = ?, message = ?, fetched_at = ?, updated_at = ? WHERE property_id = ? AND user_id = ?")
      .bind(JSON.stringify(profile), status, warnings.join(" ") || null, fetchedAt, fetchedAt, id, userId),
    env.DB.prepare("UPDATE properties SET asking_price = COALESCE(asking_price, ?), arv = COALESCE(arv, ?), updated_at = ? WHERE id = ? AND user_id = ?")
      .bind(profile.listing?.status === "Active" ? profile.listing.price : null, profile.valuation?.price ?? null, fetchedAt, id, userId),
  ]);
  return { status, message: warnings.join(" ") || null, comparableCount: profile.comparables.length };
}
