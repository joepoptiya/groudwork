type UnknownRecord = Record<string, unknown>;
const record = (value: unknown): UnknownRecord => value && typeof value === "object" && !Array.isArray(value) ? value as UnknownRecord : {};
const number = (value: unknown): number | null => typeof value === "number" && Number.isFinite(value) ? value : null;
const string = (value: unknown): string | null => typeof value === "string" && value.trim() ? value.trim() : null;
const list = (value: unknown): UnknownRecord[] => Array.isArray(value) ? value.map(record) : [];
const latestYear = (value: unknown): UnknownRecord => {
  const entries = Object.entries(record(value)).filter(([year]) => /^\d{4}$/.test(year)).sort(([a], [b]) => Number(b) - Number(a));
  return entries.length ? { ...record(entries[0][1]), year: Number(entries[0][0]) } : {};
};
const dateOnly = (value: unknown) => string(value)?.slice(0, 10) ?? null;

export type Comparable = {
  id: string;
  source?: "RentCast" | "Realie";
  latitude: number | null;
  longitude: number | null;
  address: string;
  city: string | null;
  state: string | null;
  price: number | null;
  priceLabel: "Listing price" | "Recorded sale";
  date: string | null;
  distance: number | null;
  status: string | null;
  bedrooms: number | null;
  bathrooms: number | null;
  squareFootage: number | null;
  yearBuilt: number | null;
  propertyType: string | null;
  correlation: number | null;
};

export type PropertyProfile = {
  location: { latitude: number | null; longitude: number | null };
  fieldSources?: Record<string, "RentCast" | "Realie">;
  property: {
    latitude: number | null; longitude: number | null;
    formattedAddress: string | null; propertyType: string | null; bedrooms: number | null; bathrooms: number | null;
    squareFootage: number | null; lotSize: number | null; yearBuilt: number | null; county: string | null;
    assessorId: string | null; zoning: string | null; lastSaleDate: string | null; lastSalePrice: number | null;
    annualTaxes: number | null; taxYear: number | null; assessedValue: number | null; assessmentYear: number | null;
    hoaFee: number | null; features: Record<string, string | number | boolean>;
  } | null;
  listing: { status: string | null; price: number | null; listedDate: string | null; daysOnMarket: number | null; mlsNumber: string | null } | null;
  valuation: { price: number | null; low: number | null; high: number | null } | null;
  comparables: Comparable[];
  sources: { property: "available" | "unavailable"; listing: "available" | "unavailable"; valuation: "available" | "unavailable"; realie?: "available" | "unavailable"; realieComps?: "available" | "unavailable" };
};

function comparable(raw: UnknownRecord, priceLabel: Comparable["priceLabel"]): Comparable {
  const id = string(raw.id) || string(raw.formattedAddress) || crypto.randomUUID();
  return {
    id, source: "RentCast", address: string(raw.formattedAddress) || [string(raw.addressLine1), string(raw.city), string(raw.state)].filter(Boolean).join(", "),
    city: string(raw.city), state: string(raw.state), latitude: number(raw.latitude), longitude: number(raw.longitude),
    price: number(priceLabel === "Recorded sale" ? raw.lastSalePrice : raw.price),
    priceLabel, date: dateOnly(priceLabel === "Recorded sale" ? raw.lastSaleDate : raw.listedDate),
    distance: number(raw.distance), status: string(raw.status), bedrooms: number(raw.bedrooms), bathrooms: number(raw.bathrooms),
    squareFootage: number(raw.squareFootage), yearBuilt: number(raw.yearBuilt), propertyType: string(raw.propertyType), correlation: number(raw.correlation),
  };
}

export function normalizeRentcast(propertyResponse: unknown, listingsResponse: unknown, valueResponse: unknown, fallbackResponse: unknown = null): PropertyProfile {
  const property = list(propertyResponse)[0] || null;
  const listings = list(listingsResponse);
  const listing = listings.find(item => item.status === "Active") || listings[0] || null;
  const valuation = Object.keys(record(valueResponse)).length ? record(valueResponse) : null;
  const subjectProperty = record(valuation?.subjectProperty);
  const tax = latestYear(property?.propertyTaxes);
  const assessment = latestYear(property?.taxAssessments);
  const rawFeatures = record(property?.features);
  const featureKeys = ["architectureType", "coolingType", "exteriorType", "floorCount", "foundationType", "garage", "garageSpaces", "heatingType", "pool", "poolType", "roofType", "unitCount", "viewType"];
  const features: Record<string, string | number | boolean> = {};
  for (const key of featureKeys) {
    const value = rawFeatures[key];
    if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") features[key] = value;
  }
  const subjectId = string(property?.id) || string(record(valuation?.subjectProperty).id);
  const combined = [
    ...list(valuation?.comparables).map(item => comparable(item, "Listing price")),
    ...list(fallbackResponse).map(item => comparable(item, "Recorded sale")),
  ];
  const seen = new Set<string>();
  const comparables = combined.filter(item => {
    if (!item.price || !item.address || item.id === subjectId || seen.has(item.id)) return false;
    seen.add(item.id); return true;
  }).slice(0, 8);
  return {
    location: { latitude: number(property?.latitude) ?? number(subjectProperty.latitude), longitude: number(property?.longitude) ?? number(subjectProperty.longitude) },
    property: property ? {
      latitude: number(property.latitude) ?? number(subjectProperty.latitude), longitude: number(property.longitude) ?? number(subjectProperty.longitude),
      formattedAddress: string(property.formattedAddress), propertyType: string(property.propertyType), bedrooms: number(property.bedrooms),
      bathrooms: number(property.bathrooms), squareFootage: number(property.squareFootage), lotSize: number(property.lotSize),
      yearBuilt: number(property.yearBuilt), county: string(property.county), assessorId: string(property.assessorID), zoning: string(property.zoning),
      lastSaleDate: dateOnly(property.lastSaleDate), lastSalePrice: number(property.lastSalePrice), annualTaxes: number(tax.total), taxYear: number(tax.year),
      assessedValue: number(assessment.value), assessmentYear: number(assessment.year), hoaFee: number(record(property.hoa).fee), features,
    } : null,
    listing: listing ? { status: string(listing.status), price: number(listing.price), listedDate: dateOnly(listing.listedDate), daysOnMarket: number(listing.daysOnMarket), mlsNumber: string(listing.mlsNumber) } : null,
    valuation: valuation ? { price: number(valuation.price), low: number(valuation.priceRangeLow), high: number(valuation.priceRangeHigh) } : null,
    comparables,
    sources: { property: property ? "available" : "unavailable", listing: listing ? "available" : "unavailable", valuation: valuation ? "available" : "unavailable" },
  };
}

export class RentcastError extends Error {
  status: number;
  constructor(status: number, message: string) { super(message); this.status = status; }
}

async function requestRentcast(path: string, params: Record<string, string>, apiKey: string): Promise<unknown> {
  const url = new URL(`https://api.rentcast.io/v1/${path}`);
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
  let response: Response;
  try { response = await fetch(url, { headers: { Accept: "application/json", "X-Api-Key": apiKey }, signal: AbortSignal.timeout(15000) }); }
  catch { throw new RentcastError(503, "RentCast did not respond. Try again shortly."); }
  if (!response.ok) {
    if (response.status === 401 || response.status === 403) throw new RentcastError(response.status, "RentCast rejected this API key. Check it in Settings.");
    if (response.status === 429) throw new RentcastError(429, "RentCast rate limit reached. Try again later.");
    throw new RentcastError(response.status, `RentCast lookup failed (${response.status}).`);
  }
  return response.json();
}

export async function lookupProperty(address: string, apiKey: string, settings: { compCount: number; searchRadius: number }): Promise<{ profile: PropertyProfile; warnings: string[] }> {
  const params = { address };
  const [propertyResult, listingResult, valueResult] = await Promise.allSettled([
    requestRentcast("properties", params, apiKey),
    requestRentcast("listings/sale", params, apiKey),
    requestRentcast("avm/value", { ...params, compCount: String(settings.compCount), maxRadius: String(settings.searchRadius) }, apiKey),
  ]);
  const results = [propertyResult, listingResult, valueResult];
  const authError = results.find(result => result.status === "rejected" && result.reason instanceof RentcastError && [401, 403].includes(result.reason.status));
  if (authError?.status === "rejected") throw authError.reason;
  const values = results.map(result => result.status === "fulfilled" ? result.value : null);
  if (values.every(value => value === null)) {
    const first = results[0];
    throw first.status === "rejected" && first.reason instanceof RentcastError ? first.reason : new RentcastError(503, "Property data is unavailable right now.");
  }
  let profile = normalizeRentcast(values[0], values[1], values[2]);
  const warnings = results.flatMap((result, index) => result.status === "rejected" ? [`${["Property record", "Sale listing", "Valuation and comps"][index]} unavailable.`] : []);
  if (!profile.property) warnings.push("No matching property record found.");
  if (!profile.listing) warnings.push("No sale listing found for this address.");
  if (!profile.valuation) warnings.push("No value estimate was returned.");
  if (profile.comparables.length < 3) {
    try {
      const subject = profile.property;
      const fallback = await requestRentcast("properties", {
        address, radius: String(settings.searchRadius), saleDateRange: "365", limit: "15",
        ...(subject?.propertyType ? { propertyType: subject.propertyType } : {}),
      }, apiKey);
      profile = normalizeRentcast(values[0], values[1], values[2], fallback);
    } catch { warnings.push("Additional sold comps unavailable."); }
  }
  if (profile.comparables.length < 3) warnings.push(`Only ${profile.comparables.length} comparable properties were available for this address.`);
  if (!profile.property && !profile.listing && !profile.valuation && profile.comparables.length === 0) throw new RentcastError(404, "No RentCast property data was found for this address. Check the address and ZIP code.");
  return { profile, warnings };
}
