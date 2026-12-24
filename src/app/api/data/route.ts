import { getLocalProject } from "../../../server/data/project";
import { refreshLocalProperty } from "../../../server/property-data/enrichment";
import { getLocalWorkspaceContext, openLocalWorkspaceDatabase, readLocalCrmWorkspace } from "../../../server/data/workspace";
import { sameOrigin } from "../../../server/auth/request";

export const dynamic = "force-dynamic";

const config = {
  properties: {
    required: ["address", "city", "state", "zip"],
    fields: ["address", "city", "state", "zip", "property_type", "stage", "asking_price", "offer_price", "arv", "rehab_cost", "seller_id", "notes"],
    defaults: { property_type: "Single family", stage: "New lead" },
  },
  contacts: {
    required: ["name"],
    fields: ["name", "role", "phone", "email", "company", "notes"],
    defaults: { role: "Seller" },
  },
  tasks: {
    required: ["title"],
    fields: ["title", "due_date", "status", "property_id", "contact_id", "notes"],
    defaults: { status: "Open" },
  },
} as const;

type Entity = keyof typeof config;
const isEntity = (value: unknown): value is Entity => typeof value === "string" && Object.hasOwn(config, value);

function cleanValue(key: string, value: unknown): string | number | null {
  if (value === "" || value === undefined || value === null) return null;
  if (["asking_price", "offer_price", "arv", "rehab_cost"].includes(key)) {
    const number = Number(value);
    if (!Number.isFinite(number) || number < 0 || number > 1000000000) throw new Error("Enter a valid non-negative amount.");
    return Math.round(number);
  }
  if (typeof value !== "string") throw new Error("Invalid field value.");
  return (key === "state" ? value.trim().toUpperCase() : value.trim()).slice(0, key === "notes" ? 5000 : 500);
}

function bad(message: string, status = 400) {
  return Response.json({ error: message }, { status });
}

export async function GET(request: Request) {
  try {
    const result = await readLocalCrmWorkspace(request);
    if (result.status === 200) return Response.json(result.data, { headers: { "Cache-Control": "no-store" } });
    return bad("Local workspace access is unavailable.", result.status);
  } catch {
    return bad("Could not load the local workspace.", 503);
  }
}

export async function POST(request: Request) {
  if (!sameOrigin(request)) return bad("Invalid request origin.", 403);
  const access = await getLocalWorkspaceContext(request);
  if (access.status !== 200) return bad("Local workspace access is unavailable.", access.status);
  try {
    const body = await request.json() as Record<string, unknown>;
    const entity = body?.entity;
    const action = body?.action;
    if (!isEntity(entity) || (action !== "create" && action !== "update" && action !== "delete")) {
      return bad("Unknown workspace action.");
    }
    const id = action === "create" ? crypto.randomUUID() : typeof body.id === "string" ? body.id : null;
    if (!id) return bad("Record ID required.");
    const definition = config[entity];
    const values: Record<string, string | number | null> = action === "create" ? { ...definition.defaults } : {};
    const input = body.data && typeof body.data === "object" && !Array.isArray(body.data)
      ? body.data as Record<string, unknown> : {};
    for (const field of definition.fields) {
      if (field in input) values[field] = cleanValue(field, input[field]);
    }
    for (const field of definition.required) {
      if ((action === "create" || field in values) && !values[field]) return bad(`${field} is required.`);
    }
    if (entity === "properties" && values.zip && !/^\d{5}(?:-\d{4})?$/.test(String(values.zip))) return bad("Enter a valid US ZIP code.");
    if (entity === "properties" && values.state && !/^[A-Z]{2}$/.test(String(values.state))) return bad("Use a two-letter state abbreviation.");
    if (entity === "properties" && values.stage && !["New lead", "Contacted", "Analyzing", "Offer made", "Under contract", "Closed", "Lost"].includes(String(values.stage))) return bad("Invalid deal stage.");
    if (entity === "tasks" && values.status && !["Open", "Done"].includes(String(values.status))) return bad("Invalid task status.");
    if (action === "update" && !Object.keys(values).length) return bad("No changes supplied.");
    const { sql, context } = openLocalWorkspaceDatabase(access.databaseUrl, access.claims);
    const now = new Date().toISOString();
    const encoded = JSON.stringify(values);
    let mutation;
    if (entity === "properties") {
      mutation = action === "create"
        ? sql`SELECT public.gw_crm_create_property(${id}, ${crypto.randomUUID()}, ${encoded}::jsonb, ${now}) AS changed`
        : action === "update"
          ? sql`SELECT public.gw_crm_change_property(${id}, ${encoded}::jsonb, ${now}) AS changed`
          : sql`SELECT public.gw_crm_delete_property(${id}) AS changed`;
    } else if (entity === "contacts") {
      const projectId = typeof input.project_id === "string" && input.project_id ? input.project_id : null;
      mutation = action === "delete"
        ? sql`SELECT public.gw_crm_delete_contact(${id}) AS changed`
        : sql`SELECT public.gw_crm_save_contact(${id}, ${encoded}::jsonb, ${projectId}, ${now}, ${action === "update"}) AS changed`;
    } else {
      const workspace = access.claims.gw_wid;
      const fields = Object.keys(values);
      mutation = action === "create"
        ? sql.query(
          `INSERT INTO public.tasks (id,user_id,created_at,updated_at,${fields.join(",")})
            VALUES ($1,$2,$3,$3,${fields.map((_, i) => `$${i + 4}`).join(",")}) RETURNING id AS changed`,
          [id, workspace, now, ...Object.values(values)],
        )
        : action === "update"
          ? sql.query(
            `UPDATE public.tasks SET updated_at=$3,${fields.map((field, i) => `${field}=$${i + 4}`).join(",")}
              WHERE id=$1 AND user_id=$2 RETURNING id AS changed`,
            [id, workspace, now, ...Object.values(values)],
          )
          : sql`DELETE FROM public.tasks WHERE id = ${id} AND user_id = ${workspace} RETURNING id AS changed`;
    }
    const [, , changed] = await sql.transaction([...context(), mutation]);
    if (!changed[0]?.changed) return bad("Record not found or editing access is unavailable.", 404);
    if (entity === "properties" && action === "create") {
      try {
        const project = await getLocalProject(id, request);
        if (project.status === 200) {
          const result = await refreshLocalProperty(project);
          return Response.json(result.status === 200
            ? { ok: true, id, importStatus: result.data.status, importMessage: result.data.message }
            : { ok: true, id, importStatus: result.status === 409 ? "skipped" : "error", importMessage: result.error });
        }
      } catch {
        return Response.json({ ok: true, id, importStatus: "error", importMessage: "Refresh the deal to retry property lookup." });
      }
    }
    return Response.json(action === "create" ? { ok: true, id } : { ok: true });
  } catch (error) {
    if (error instanceof SyntaxError) return bad("Invalid request body.");
    const code = (error as { code?: string } | null)?.code;
    if (code === "42501") return bad("Editing access required.", 403);
    if (code === "22023") return bad("Enter a valid address, state, ZIP and stage.");
    if (error instanceof Error && ["Enter a valid non-negative amount.", "Invalid field value."].includes(error.message)) return bad(error.message);
    return bad("Could not save the local workspace record.", 503);
  }
}
