import { refreshLocalProperty } from "../../../../lib/crm-local-enrichment";
import { getLocalProject } from "../../../../lib/crm-local-project";
import { env } from "cloudflare:workers";
import { getWorkspaceUser, sameOrigin } from "../../../../lib/app-auth";
import { canProject, getProjectAccess } from "../../../../lib/project-access";
import type { PropertyProfile } from "../../../../lib/rentcast";
import { importPropertyData } from "../../../../lib/property-import";

export const dynamic = "force-dynamic";
type Context = { params: Promise<{ id: string }> };
type PropertyRow = { id: string; address: string; city: string; state: string; zip: string | null; asking_price: number | null; arv: number | null; [key: string]: unknown };
type EnrichmentRow = { status: string; message: string | null; data_json: string | null; fetched_at: string | null; updated_at: string };
const json = (data: unknown, status = 200) => Response.json(data, { status, headers: { "Cache-Control": "no-store" } });

async function ownedProperty(id: string, userId: string): Promise<PropertyRow | null> {
  if (!env.DB) throw new Error("Database unavailable.");
  return env.DB.prepare("SELECT p.*, c.name AS seller_name, c.email AS seller_email, c.phone AS seller_phone FROM properties p LEFT JOIN contacts c ON c.id = p.seller_id AND c.user_id = p.user_id WHERE p.id = ? AND p.user_id = ?")
    .bind(id, userId).first<PropertyRow>();
}

export async function GET(request: Request, { params }: Context) {
  if (env.GROUNDWORK_LOCAL_CRM_ENABLED === "1") {
    try {
      const result = await getLocalProject((await params).id, request);
      if (result.status !== 200) return json({ error: "Property not found." }, result.status);
      const { property, access, enrichment: row } = result;
      let profile: PropertyProfile | null = null;
      if (typeof row?.data_json === "string") {
        try { profile = JSON.parse(row.data_json) as PropertyProfile; } catch { /* Reload is available. */ }
      }
      if (profile && !canProject(access, "view_analysis")) profile = { ...profile, valuation: null };
      return json({ property, access, enrichment: row
        ? { status: row.status, message: row.message, fetchedAt: row.fetched_at, updatedAt: row.updated_at, profile }
        : null });
    } catch {
      return json({ error: "Could not load property details." }, 503);
    }
  }
  const user = await getWorkspaceUser();
  if (!user) return json({ error: "Sign in required." }, 401);
  const { id } = await params;
  try {
    const property = await ownedProperty(id, user.userId);
    const access = await getProjectAccess(user, id);
    if (!property || !access) return json({ error: "Property not found." }, 404);
    const row = await env.DB!.prepare("SELECT status, message, data_json, fetched_at, updated_at FROM property_enrichment WHERE property_id = ? AND user_id = ?")
      .bind(id, user.userId).first<EnrichmentRow>();
    let profile: PropertyProfile | null = null;
    if (row?.data_json) { try { profile = JSON.parse(row.data_json) as PropertyProfile; } catch { /* Show a recoverable empty state. */ } }
    const visibleProperty = { ...property, offer_price: canProject(access, "view_analysis") ? property.offer_price : null, arv: canProject(access, "view_analysis") ? property.arv : null, rehab_cost: canProject(access, "view_costing") ? property.rehab_cost : null, seller_id: canProject(access, "view_contacts") ? property.seller_id : null, seller_name: canProject(access, "view_contacts") ? property.seller_name : null, seller_email: canProject(access, "view_contacts") ? property.seller_email : null, seller_phone: canProject(access, "view_contacts") ? property.seller_phone : null };
    const visibleProfile = profile && !canProject(access, "view_analysis") ? { ...profile, valuation: null } : profile;
    return json({ property: visibleProperty, access, enrichment: row ? { status: row.status, message: row.message, fetchedAt: row.fetched_at, updatedAt: row.updated_at, profile: visibleProfile } : null });
  } catch { return json({ error: "Could not load property details." }, 500); }
}

export async function POST(request: Request, { params }: Context) {
  if (env.GROUNDWORK_LOCAL_CRM_ENABLED === "1") {
    if (!sameOrigin(request)) return json({ error: "Invalid request origin." }, 403);
    try {
      const project = await getLocalProject((await params).id, request);
      if (project.status !== 200) return json({ error: "Property not found." }, project.status);
      if (!canProject(project.access, "refresh")) return json({ error: "Project admin access required." }, 403);
      const result = await refreshLocalProperty(project);
      return result.status === 200 ? json(result.data) : json(result, result.status);
    } catch {
      return json({ error: "Property lookup failed. Try again shortly." }, 502);
    }
  }
  const user = await getWorkspaceUser();
  if (!user) return json({ error: "Sign in required." }, 401);
  if (!sameOrigin(request)) return json({ error: "Invalid request origin." }, 403);
  const { id } = await params;
  let property: PropertyRow | null;
  try { property = await ownedProperty(id, user.userId); }
  catch { return json({ error: "Database unavailable." }, 503); }
  if (!property) return json({ error: "Property not found." }, 404);
  const access = await getProjectAccess(user, id);
  if (!access || !canProject(access, "refresh")) return json({ error: "Project admin access required to refresh property data." }, 403);
  try {
    const result = await importPropertyData(id, user.userId, property);
    if (result.status === "skipped") return json({ error: result.message, code: "key_missing" }, 409);
    if (result.status === "error") return json({ error: result.message }, 502);
    return json({ ok: true, ...result });
  } catch { return json({ error: "Property lookup failed. Try again shortly." }, 502); }
}
