import { getLocalWorkspaceContext, openLocalWorkspaceDatabase } from "./crm-local-workspace";
import type { ProjectAccess } from "./project-access";

export async function getLocalProject(id: string, request?: Request) {
  const authorization = await getLocalWorkspaceContext(request);
  if (authorization.status !== 200) return { status: authorization.status } as const;
  const { sql, context } = openLocalWorkspaceDatabase(authorization.databaseUrl, authorization.claims);
  const [, , rows, enrichment] = await sql.transaction([
    ...context(),
    sql`SELECT p.*, m.can_manage, c.name AS seller_name, c.email AS seller_email, c.phone AS seller_phone
      FROM public.gw_crm_workspace_properties() p
      CROSS JOIN LATERAL (SELECT public.gw_workspace_manager() AS can_manage) m
      LEFT JOIN public.contacts c ON c.id = p.seller_id
      WHERE p.id = ${id}`,
    sql`SELECT status, message, data_json, fetched_at, updated_at FROM public.property_enrichment
      WHERE property_id = ${id} AND user_id = public.gw_active_workspace_id()`,
  ], { readOnly: true, isolationLevel: "RepeatableRead" });
  const row = rows[0];
  if (!row) return { status: 404 } as const;
  let grants: ProjectAccess["grants"] = [];
  try {
    const parsed = JSON.parse(typeof row.project_grants === "string" ? row.project_grants : "[]");
    if (Array.isArray(parsed)) grants = parsed;
  } catch { /* A malformed grant list gives no explicit grants. */ }
  const access: ProjectAccess = {
    propertyId: id,
    role: (row.project_role || "admin") as ProjectAccess["role"],
    specialty: (row.project_specialty ?? null) as ProjectAccess["specialty"],
    grants,
    workspaceOverride: row.can_manage === true,
  };
  for (const field of ["asking_price", "offer_price", "arv", "rehab_cost"]) {
    if (row[field] !== null) row[field] = Number(row[field]);
  }
  return { status: 200, access, property: row, enrichment: enrichment[0], sql, context } as const;
}
