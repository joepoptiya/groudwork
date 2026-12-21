import type { getLocalProject } from "./crm-local-project";
import { decryptLocalIntegration } from "./crm-local-integrations";
import { lookupProperty } from "./rentcast";
import { lookupRealie } from "./realie";
import { mergeProfiles } from "./profile-merge";

export async function refreshLocalProperty(project: Extract<Awaited<ReturnType<typeof getLocalProject>>, { status: 200 }>) {
  const { sql, context, access, property } = project;
  const [, , rows] = await sql.transaction([...context(),
    sql`SELECT * FROM public.gw_crm_enrichment_settings(${access.propertyId})`,
  ], { readOnly: true });
  const settings = rows[0];
  if (!settings) return { status: 403, error: "Project admin access required to refresh property data." } as const;
  if (!settings.rentcast_ciphertext && !settings.realie_ciphertext) {
    return { status: 409, code: "key_missing", error: "Connect RentCast or Realie in Settings to import property data." } as const;
  }
  const address = { address: String(property.address), city: String(property.city),
    state: String(property.state), zip: typeof property.zip === "string" ? property.zip : null };
  const fullAddress = [address.address, address.city, address.state, address.zip].filter(Boolean).join(", ");
  const options = { compCount: Number(settings.comp_count), searchRadius: Number(settings.search_radius) };
  const [rentcast, realie] = await Promise.allSettled([
    settings.rentcast_ciphertext
      ? decryptLocalIntegration(settings.rentcast_iv, settings.rentcast_ciphertext).then(key => lookupProperty(fullAddress, key, options))
      : Promise.resolve(null),
    settings.realie_ciphertext
      ? decryptLocalIntegration(settings.realie_iv, settings.realie_ciphertext).then(key => lookupRealie(address, key, options))
      : Promise.resolve(null),
  ]);
  const profile = rentcast.status === "fulfilled" && rentcast.value || realie.status === "fulfilled" && realie.value
    ? mergeProfiles(rentcast.status === "fulfilled" ? rentcast.value?.profile ?? null : null,
      realie.status === "fulfilled" ? realie.value?.profile ?? null : null)
    : null;
  const warnings = [
    ...(rentcast.status === "fulfilled" ? rentcast.value?.warnings ?? [] : ["RentCast lookup failed."]),
    ...(realie.status === "fulfilled" ? realie.value?.warnings ?? [] : ["Realie lookup failed."]),
  ];
  const outcome = !profile ? "error" : warnings.length ? "partial" : "complete";
  const message = warnings.join(" ") || null;
  const [, , written] = await sql.transaction([...context(),
    sql`SELECT public.gw_crm_store_enrichment(${access.propertyId}, ${profile ? JSON.stringify(profile) : null},
      ${outcome}, ${message}, ${profile?.listing?.status === "Active" ? profile.listing.price : null},
      ${profile?.valuation?.price ?? null}, ${new Date().toISOString()}) AS saved`,
  ]);
  if (written[0]?.saved !== true) return { status: 403, error: "Property refresh access expired." } as const;
  if (!profile) return { status: 502, error: message || "Property lookup failed." } as const;
  return { status: 200, data: { ok: true, status: outcome, message, comparableCount: profile.comparables.length } } as const;
}
