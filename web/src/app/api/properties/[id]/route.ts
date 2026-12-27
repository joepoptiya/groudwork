import { refreshLocalProperty } from "../../../../server/property-data/enrichment";
import { getLocalProject } from "../../../../server/data/project";
import { sameOrigin } from "../../../../server/auth/request";
import { canProject, projectPermissions } from "../../../../server/auth/project-access";
import type { PropertyProfile } from "../../../../server/property-data/rentcast";

export const dynamic = "force-dynamic";
type Context = { params: Promise<{ id: string }> };
const json = (data: unknown, status = 200) => Response.json(data, { status, headers: { "Cache-Control": "no-store" } });

export async function GET(request: Request, { params }: Context) {
  try {
    const result = await getLocalProject((await params).id, request);
    if (result.status !== 200) return json({ error: "Property not found." }, result.status);
    const { property, access, enrichment: row } = result;
    let profile: PropertyProfile | null = null;
    if (typeof row?.data_json === "string") {
      try { profile = JSON.parse(row.data_json) as PropertyProfile; } catch { /* Reload is available. */ }
    }
    if (profile && !canProject(access, "view_analysis")) profile = { ...profile, valuation: null };
    return json({ property, permissions: projectPermissions(access), enrichment: row
      ? { status: row.status, message: row.message, fetchedAt: row.fetched_at, updatedAt: row.updated_at, profile }
      : null });
  } catch {
    return json({ error: "Could not load property details." }, 503);
  }
}

export async function POST(request: Request, { params }: Context) {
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
