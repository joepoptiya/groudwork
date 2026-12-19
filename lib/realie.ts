import type { Comparable, PropertyProfile } from "./rentcast";

type Row = Record<string, unknown>;
const row = (value: unknown): Row => value && typeof value === "object" && !Array.isArray(value) ? value as Row : {};
const array = (value: unknown): Row[] => Array.isArray(value) ? value.map(row) : [];
const num = (value: unknown): number | null => typeof value === "number" && Number.isFinite(value) ? value : null;
const str = (value: unknown): string | null => typeof value === "string" && value.trim() ? value.trim() : null;
const date = (value: unknown): string | null => {
  const text = str(value);
  if (!text) return null;
  if (/^\d{8}$/.test(text)) return `${text.slice(0, 4)}-${text.slice(4, 6)}-${text.slice(6)}`;
  return /^\d{4}-\d{2}-\d{2}/.test(text) ? text.slice(0, 10) : null;
};
const firstNumber = (...values: unknown[]) => values.map(num).find(value => value !== null) ?? null;
const firstString = (...values: unknown[]) => values.map(str).find(value => value !== null) ?? null;
const coords = (source: Row) => {
  const geo = row(source.location);
  const coordinates = Array.isArray(geo.coordinates) ? geo.coordinates : [];
  return {
    latitude: firstNumber(source.latitude, row(source.coordinates).latitude, coordinates[1]),
    longitude: firstNumber(source.longitude, row(source.coordinates).longitude, coordinates[0]),
  };
};
const miles = (a: { latitude: number | null; longitude: number | null }, b: { latitude: number | null; longitude: number | null }) => {
  if (a.latitude === null || a.longitude === null || b.latitude === null || b.longitude === null) return null;
  const rad = Math.PI / 180;
  const dLat = (b.latitude - a.latitude) * rad;
  const dLon = (b.longitude - a.longitude) * rad;
  const value = Math.sin(dLat / 2) ** 2 + Math.cos(a.latitude * rad) * Math.cos(b.latitude * rad) * Math.sin(dLon / 2) ** 2;
  return 3958.8 * 2 * Math.asin(Math.sqrt(value));
};

export function normalizeRealie(propertyResponse: unknown, compsResponse: unknown): PropertyProfile {
  const response = row(propertyResponse);
  const property = row(response.property);
  const address = row(property.propertyLocation);
  const building = array(row(property.buildingInformation).buildings)[0] || {};
  const rooms = row(property.roomInformation);
  const land = row(property.landInformation);
  const tax = row(property.taxInformation);
  const assessment = row(property.valuationInformation);
  const zoning = row(property.zoningInfo);
  const valuation = row(property.realieValuation);
  const model = row(valuation.ml);
  const sales = array(property.salesHistory).sort((a, b) => (date(b.saleDate) || "").localeCompare(date(a.saleDate) || ""));
  const latestSale = sales.find(sale => sale.multiParcel !== true && (num(sale.salePrice) ?? 0) > 0) || {};
  const point = coords(property);
  const rawComps = array(row(compsResponse).comparables);
  const comparables: Comparable[] = rawComps.map(comp => {
    const location = row(comp.propertyLocation);
    const position = coords(comp);
    const street = firstString(comp.addressLine1, comp.address, location.address);
    const city = firstString(comp.city, location.city);
    const state = firstString(comp.state, location.state);
    return {
      id: firstString(comp.realieId, comp.realieParcelId, comp.parcelId, comp.id, comp.addressFull) || crypto.randomUUID(),
      source: "Realie" as const, latitude: position.latitude, longitude: position.longitude,
      address: firstString(comp.addressFull, comp.formattedAddress, comp.addressFormal) || [street, city, state].filter(Boolean).join(", "),
      city, state,
      price: firstNumber(comp.transferPrice, comp.salePrice), priceLabel: "Recorded sale" as const,
      date: date(comp.transferDateObject) ?? date(comp.transferDate) ?? date(comp.saleDate),
      distance: miles(point, position), status: "Sold", bedrooms: firstNumber(comp.totalBedrooms, comp.bedrooms),
      bathrooms: firstNumber(comp.totalBathrooms, comp.bathrooms), squareFootage: firstNumber(comp.realieSquareFootage, comp.livingArea, comp.buildingArea),
      yearBuilt: firstNumber(comp.yearBuilt, comp.actualYearBuilt), propertyType: firstString(comp.propertyType), correlation: null,
    };
  }).filter(comp => comp.price !== null && comp.price > 0 && comp.date !== null && comp.address && comp.id !== property.realieId && comp.id !== property.parcelId);
  const features: Record<string, string | number | boolean> = {};
  if (typeof building.garage === "boolean") features.garage = building.garage;
  if (typeof building.pool === "boolean") features.pool = building.pool;
  if (num(building.stories) !== null) features.floorCount = num(building.stories)!;
  const price = firstNumber(model.value, property.modelValue, row(valuation.comp).value, property.compModelValue);
  return {
    location: point,
    property: Object.keys(property).length ? {
      latitude: point.latitude, longitude: point.longitude,
      formattedAddress: firstString(property.addressFull, property.formattedAddress, property.addressFormal, property.address, address.address),
      propertyType: firstString(property.propertyType),
      bedrooms: firstNumber(rooms.bedCount, building.totalBedrooms, property.totalBedrooms),
      bathrooms: firstNumber(rooms.bathCount, building.totalBathrooms, property.totalBathrooms),
      squareFootage: firstNumber(building.livingArea, property.realieSquareFootage, property.buildingArea),
      lotSize: firstNumber(land.landAreaUnits === "SF" ? land.totalLandArea : null, num(land.acres) !== null ? num(land.acres)! * 43560 : null, property.landArea),
      yearBuilt: firstNumber(building.actualYearBuilt, property.yearBuilt),
      county: firstString(address.county, property.county), assessorId: firstString(property.parcelId),
      zoning: firstString(zoning.zoningCode, property.zoningCode),
      lastSaleDate: date(latestSale.saleDate) ?? date(property.transferDateObject) ?? date(property.transferDate),
      lastSalePrice: firstNumber(latestSale.salePrice, property.multiParcel === true ? null : property.transferPrice),
      annualTaxes: firstNumber(tax.taxAmount, property.taxValue), taxYear: firstNumber(tax.taxYear, property.taxYear),
      assessedValue: firstNumber(assessment.totalAssessedValue, property.totalAssessedValue),
      assessmentYear: firstNumber(assessment.assessmentYear, property.assessedYear), hoaFee: null, features,
    } : null,
    listing: null,
    valuation: price !== null ? { price, low: firstNumber(model.low, property.modelValueMin), high: firstNumber(model.high, property.modelValueMax) } : null,
    comparables,
    sources: { property: Object.keys(property).length ? "available" : "unavailable", listing: "unavailable", valuation: price !== null ? "available" : "unavailable", realie: Object.keys(property).length ? "available" : "unavailable", realieComps: comparables.length ? "available" : "unavailable" },
  };
}

export class RealieError extends Error {
  status: number;
  constructor(status: number, message: string) { super(message); this.status = status; }
}

async function request(path: string, params: Record<string, string>, apiKey: string): Promise<unknown> {
  const url = new URL(`https://app.realie.ai/api/public/${path}/`);
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
  let response: Response;
  try { response = await fetch(url, { headers: { Authorization: apiKey, Accept: "application/json" }, signal: AbortSignal.timeout(12000) }); }
  catch { throw new RealieError(503, "Realie did not respond. Try again shortly."); }
  if (!response.ok) {
    if (response.status === 401 || response.status === 403) throw new RealieError(response.status, "Realie rejected this API key or account access. Check Settings.");
    if (response.status === 429) throw new RealieError(429, "Realie rate limit reached. Try again later.");
    if (response.status === 404) throw new RealieError(404, "No Realie record was found for this address.");
    throw new RealieError(response.status, `Realie lookup failed (${response.status}).`);
  }
  return response.json();
}

export async function lookupRealie(deal: { address: string; city: string; state: string; zip: string | null }, apiKey: string, settings: { compCount: number; searchRadius: number }) {
  const propertyResponse = await request("property/address", { address: deal.address, state: deal.state }, apiKey);
  const raw = row(row(propertyResponse).property);
  const location = row(raw.propertyLocation);
  const returnedZip = firstString(raw.zipCode, location.zipCode)?.slice(0, 5);
  const returnedCity = firstString(raw.city, location.city);
  if (returnedZip && deal.zip && returnedZip !== deal.zip.slice(0, 5)) throw new RealieError(409, "Realie returned a different ZIP code for this address; its record was not merged.");
  if (!returnedZip && returnedCity && returnedCity.toLowerCase() !== deal.city.toLowerCase()) throw new RealieError(409, "Realie returned a different city for this address; its record was not merged.");
  const point = coords(raw);
  const warnings: string[] = [];
  let compsResponse: unknown = null;
  if (point.latitude !== null && point.longitude !== null) {
    try {
      compsResponse = await request("premium/comparables", {
        latitude: String(point.latitude), longitude: String(point.longitude), radius: String(settings.searchRadius),
        timeFrame: "18", maxResults: String(settings.compCount),
      }, apiKey);
    } catch (error) { warnings.push(error instanceof RealieError && error.status === 404 ? "Realie found no recorded sale comps." : error instanceof Error ? error.message : "Realie comps unavailable."); }
  } else warnings.push("Realie did not return coordinates for its recorded sale comps.");
  return { profile: normalizeRealie(propertyResponse, compsResponse), warnings };
}
