import type { PropertyProfile } from "./rentcast";

type PropertyFacts = NonNullable<PropertyProfile["property"]>;

export function mergeProfiles(rentcast: PropertyProfile | null, realie: PropertyProfile | null): PropertyProfile {
  if (!rentcast && !realie) throw new Error("No property data was returned.");
  const a = rentcast?.property ?? null;
  const b = realie?.property ?? null;
  const fieldSources: Record<string, "RentCast" | "Realie"> = {};
  let property: PropertyFacts | null = null;
  if (a || b) {
    const merged: Record<string, unknown> = {};
    for (const key of new Set([...Object.keys(b || {}), ...Object.keys(a || {})])) {
      if (key === "features") continue;
      const rentcastValue = a?.[key as keyof PropertyFacts];
      const realieValue = b?.[key as keyof PropertyFacts];
      merged[key] = rentcastValue ?? realieValue ?? null;
      if (rentcastValue !== null && rentcastValue !== undefined) fieldSources[key] = "RentCast";
      else if (realieValue !== null && realieValue !== undefined) fieldSources[key] = "Realie";
    }
    merged.features = { ...b?.features, ...a?.features };
    property = merged as PropertyFacts;
  }
  const location = rentcast?.location?.latitude != null && rentcast.location.longitude != null
    ? rentcast.location : realie?.location || { latitude: null, longitude: null };
  const valuation = rentcast?.valuation?.price != null ? rentcast.valuation : realie?.valuation || rentcast?.valuation || null;
  if (valuation?.price != null) fieldSources.valuation = rentcast?.valuation?.price != null ? "RentCast" : "Realie";
  const seen = new Set<string>();
  const comparables = [...(realie?.comparables || []), ...(rentcast?.comparables || [])].filter(comp => {
    const address = comp.address.toLowerCase().replace(/[^a-z0-9]/g, "");
    const key = `${address}|${comp.priceLabel}|${comp.date || ""}`;
    if (!address || seen.has(key)) return false;
    seen.add(key); return true;
  }).slice(0, 20);
  return {
    location, property, fieldSources,
    listing: rentcast?.listing || null, valuation, comparables,
    sources: {
      property: property ? "available" : "unavailable",
      listing: rentcast?.listing ? "available" : "unavailable",
      valuation: valuation ? "available" : "unavailable",
      realie: realie?.property ? "available" : "unavailable",
      realieComps: realie?.comparables.length ? "available" : "unavailable",
    },
  };
}

