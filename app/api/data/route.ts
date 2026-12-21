import { env } from "cloudflare:workers";
import { getLocalProject } from "../../../lib/crm-local-project";
import { refreshLocalProperty } from "../../../lib/crm-local-enrichment";
import { getLocalWorkspaceContext, openLocalWorkspaceDatabase, readLocalCrmWorkspace } from "../../../lib/crm-local-workspace";
import { getWorkspaceUser, sameOrigin } from "../../../lib/app-auth";
import { importPropertyData } from "../../../lib/property-import";
import { canProject, getProjectAccess, isWorkspaceManager, mayCreateProject, mayDeleteProject, type ProjectAccess, type ProjectRole, type ProjectSpecialty, type ProjectGrant } from "../../../lib/project-access";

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
  if (env.GROUNDWORK_LOCAL_CRM_ENABLED === "1") {
    try {
      const result = await readLocalCrmWorkspace(request);
      if (result.status === 200) return Response.json(result.data, { headers: { "Cache-Control": "no-store" } });
      return bad("Local workspace access is unavailable.", result.status);
    } catch {
      return bad("Could not load the local workspace.", 503);
    }
  }
  const user = await getWorkspaceUser();
  if (!user) return bad("Sign in to view your workspace.", 401);
  try {
    const db = env.DB;
    if (!db) return bad("Database unavailable.", 503);
    const manager = isWorkspaceManager(user) ? 1 : 0;
    const results = await db.batch([
      db.prepare("SELECT p.*, pm.role AS project_role, pm.specialty AS project_specialty, pm.grants_json AS project_grants FROM properties p LEFT JOIN project_members pm ON pm.property_id = p.id AND pm.user_id = ? WHERE p.user_id = ? AND (? = 1 OR pm.id IS NOT NULL) ORDER BY p.updated_at DESC").bind(user.id, user.userId, manager),
      db.prepare("SELECT c.*, (SELECT group_concat(property_id) FROM project_contacts WHERE contact_id = c.id) AS project_ids FROM contacts c WHERE c.user_id = ? AND (? = 1 OR EXISTS (SELECT 1 FROM project_contacts pc JOIN properties p ON p.id = pc.property_id JOIN project_members pm ON pm.property_id = p.id AND pm.user_id = ? WHERE pc.contact_id = c.id AND p.user_id = c.user_id AND (pm.role <> 'viewer' OR EXISTS (SELECT 1 FROM json_each(pm.grants_json) WHERE value = 'view_contacts'))) OR EXISTS (SELECT 1 FROM properties p JOIN project_members pm ON pm.property_id = p.id AND pm.user_id = ? WHERE p.seller_id = c.id AND p.user_id = c.user_id AND (pm.role <> 'viewer' OR EXISTS (SELECT 1 FROM json_each(pm.grants_json) WHERE value = 'view_contacts')))) ORDER BY c.updated_at DESC").bind(user.userId, manager, user.id, user.id),
      db.prepare("SELECT t.* FROM tasks t WHERE t.user_id = ? AND (? = 1 OR EXISTS (SELECT 1 FROM project_members pm WHERE pm.property_id = t.property_id AND pm.user_id = ? AND (pm.role <> 'viewer' OR EXISTS (SELECT 1 FROM json_each(pm.grants_json) WHERE value = 'view_tasks')))) ORDER BY CASE WHEN t.status = 'Done' THEN 1 ELSE 0 END, t.due_date IS NULL, t.due_date ASC, t.created_at DESC").bind(user.userId, manager, user.id),
    ]);
    const properties = results[0].results.map(row => {
      const record = row as Record<string, unknown>;
      let grants: ProjectGrant[] = [];
      try { grants = JSON.parse(String(record.project_grants || "[]")) as ProjectGrant[]; } catch { /* Empty grants. */ }
      const access: ProjectAccess = { propertyId: String(record.id), role: (record.project_role || "admin") as ProjectRole, specialty: record.project_specialty as ProjectSpecialty | null, grants, workspaceOverride: !!manager };
      return { ...record, offer_price: canProject(access, "view_analysis") ? record.offer_price : null, arv: canProject(access, "view_analysis") ? record.arv : null, rehab_cost: canProject(access, "view_costing") ? record.rehab_cost : null, seller_id: canProject(access, "view_contacts") ? record.seller_id : null };
    });
    return Response.json({ properties, contacts: results[1].results, tasks: results[2].results, canCreateProject: await mayCreateProject(user), workspaceManager: !!manager }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("CRM read failed", error);
    return bad("Could not load workspace data.", 500);
  }
}

async function mutateLocalWorkspace(request: Request) {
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

export async function POST(request: Request) {
  if (env.GROUNDWORK_LOCAL_CRM_ENABLED === "1") return mutateLocalWorkspace(request);
  const user = await getWorkspaceUser();
  if (!user) return bad("Sign in to save changes.", 401);
  if (!sameOrigin(request)) return bad("Invalid request origin.", 403);
  try {
    const body = await request.json() as Record<string, unknown>;
    const entity = body.entity;
    if (!isEntity(entity)) return bad("Unknown record type.");
    const db = env.DB;
    if (!db) return bad("Database unavailable.", 503);
    const definition = config[entity];
    const action = body.action;
    const id = typeof body.id === "string" ? body.id : null;
    const input = (body.data && typeof body.data === "object" && !Array.isArray(body.data) ? body.data : {}) as Record<string, unknown>;
    const existing = id && action !== "create" ? await db.prepare(`SELECT * FROM ${entity} WHERE id = ? AND user_id = ?`).bind(id, user.userId).first<Record<string, unknown>>() : null;
    if (action !== "create" && !existing) return bad("Record not found.", 404);
    const propertyId = entity === "properties" ? id : entity === "tasks" ? String(input.property_id || existing?.property_id || "") : String(input.project_id || "");
    const access = propertyId ? await getProjectAccess(user, propertyId) : null;
    if (entity === "properties") {
      if (action === "create" && !await mayCreateProject(user)) return bad("You cannot create projects.", 403);
      if (action === "delete" && !mayDeleteProject(user)) return bad("Workspace admin access required to delete a project.", 403);
      if (action === "update") {
        if (!access) return bad("Project editing access required.", 403);
        const changed = (field: string) => field in input && String(input[field] ?? "") !== String(existing?.[field] ?? "");
        if (changed("stage") && !canProject(access, "stage")) return bad("Project admin access required to change the deal stage.", 403);
        if ((changed("offer_price") || changed("arv")) && !canProject(access, "edit_analysis")) return bad("Analysis editing access required.", 403);
        if (changed("rehab_cost") && !canProject(access, "edit_costing")) return bad("Costing editing access required.", 403);
        if (["address", "city", "state", "zip", "property_type", "seller_id", "notes", "asking_price"].some(changed) && !canProject(access, "edit_property")) return bad("Property editing access required.", 403);
      }
    }
    if (entity === "tasks") {
      if (!propertyId && !isWorkspaceManager(user)) return bad("Assign the task to a project you can edit.", 403);
      if (action === "update" && "property_id" in input && !input.property_id && !isWorkspaceManager(user)) return bad("Project tasks must remain linked to a project.", 403);
      if (!access && !isWorkspaceManager(user)) return bad("Assign the task to a project you can edit.", 403);
      if (access && !canProject(access, "tasks_write")) return bad("Project task editing access required.", 403);
      if (action === "delete" && !isWorkspaceManager(user) && (!access || !canProject(access, "manage"))) return bad("Project admin access required to delete a task.", 403);
      if (action !== "create" && existing?.property_id && String(existing.property_id) !== propertyId) {
        const original = await getProjectAccess(user, String(existing.property_id));
        if (!original || !canProject(original, "tasks_write")) return bad("Project task editing access required.", 403);
      }
    }
    if (entity === "contacts") {
      if (action === "delete" && !isWorkspaceManager(user)) return bad("Workspace admin access required to delete a contact.", 403);
      if (action === "create" && !isWorkspaceManager(user) && (!access || !canProject(access, "contacts_write"))) return bad("Choose a project where you can edit contacts.", 403);
      if (action === "update" && !isWorkspaceManager(user)) {
        const linked = await db.prepare("SELECT pc.property_id FROM project_contacts pc JOIN project_members pm ON pm.property_id = pc.property_id AND pm.user_id = ? WHERE pc.contact_id = ? LIMIT 1").bind(user.id, id).first<{ property_id: string }>();
        const linkedAccess = linked && await getProjectAccess(user, linked.property_id);
        if (!linkedAccess || !canProject(linkedAccess, "contacts_write")) return bad("Project contact editing access required.", 403);
      }
    }

    if (action === "delete") {
      if (!id) return bad("Record ID required.");
      if (entity === "properties") await db.batch([
        db.prepare("DELETE FROM property_enrichment WHERE property_id = ? AND user_id = ?").bind(id, user.userId),
        db.prepare("DELETE FROM project_analysis WHERE property_id = ?").bind(id),
        db.prepare("DELETE FROM project_cost_items WHERE property_id = ?").bind(id),
        db.prepare("DELETE FROM tasks WHERE property_id = ? AND user_id = ?").bind(id, user.userId),
        db.prepare("DELETE FROM project_contacts WHERE property_id = ?").bind(id),
        db.prepare("DELETE FROM project_members WHERE property_id = ?").bind(id),
        db.prepare("DELETE FROM properties WHERE id = ? AND user_id = ?").bind(id, user.userId),
      ]);
      else if (entity === "contacts") await db.batch([
        db.prepare("DELETE FROM project_contacts WHERE contact_id = ?").bind(id),
        db.prepare("UPDATE properties SET seller_id = NULL WHERE seller_id = ? AND user_id = ?").bind(id, user.userId),
        db.prepare("UPDATE tasks SET contact_id = NULL WHERE contact_id = ? AND user_id = ?").bind(id, user.userId),
        db.prepare("DELETE FROM contacts WHERE id = ? AND user_id = ?").bind(id, user.userId),
      ]);
      else await db.prepare("DELETE FROM tasks WHERE id = ? AND user_id = ?").bind(id, user.userId).run();
      return Response.json({ ok: true });
    }
    if (action !== "create" && action !== "update") return bad("Unknown action.");
    if (action === "update" && !id) return bad("Record ID required.");

    const values: Record<string, string | number | null> = {};
    for (const field of definition.fields) {
      if (field in input) values[field] = cleanValue(field, input[field]);
    }
    if (action === "create") {
      for (const [field, value] of Object.entries(definition.defaults)) {
        if (!(field in values)) values[field] = value;
      }
    }
    for (const field of definition.required) {
      if (action === "create" && !values[field]) return bad(`${field.replaceAll("_", " ")} is required.`);
      if (action === "update" && field in values && !values[field]) return bad(`${field.replaceAll("_", " ")} is required.`);
    }
    if (entity === "properties" && values.zip && !/^\d{5}(?:-\d{4})?$/.test(String(values.zip))) return bad("Enter a valid US ZIP code.");
    if (entity === "properties" && values.state && !/^[A-Z]{2}$/.test(String(values.state))) return bad("Use a two-letter state abbreviation.");
    if (entity === "properties" && values.stage && !["New lead", "Contacted", "Analyzing", "Offer made", "Under contract", "Closed", "Lost"].includes(String(values.stage))) return bad("Invalid deal stage.");
    if (entity === "tasks" && values.status && !["Open", "Done"].includes(String(values.status))) return bad("Invalid task status.");
    if (entity === "properties" && values.seller_id) {
      const seller = await db.prepare("SELECT id FROM contacts WHERE id = ? AND user_id = ?").bind(values.seller_id, user.userId).first();
      if (!seller) return bad("Selected contact was not found.");
      if (!isWorkspaceManager(user)) {
        const link = await db.prepare("SELECT 1 FROM project_contacts pc JOIN project_members pm ON pm.property_id = pc.property_id AND pm.user_id = ? WHERE pc.contact_id = ? LIMIT 1").bind(user.id, values.seller_id).first();
        if (!link) return bad("Choose a contact from a project you can access.", 403);
      }
    }
    if (entity === "tasks") {
      if (values.property_id) {
        const property = await db.prepare("SELECT id FROM properties WHERE id = ? AND user_id = ?").bind(values.property_id, user.userId).first();
        if (!property) return bad("Selected property was not found.");
      }
      if (values.contact_id) {
        const contact = await db.prepare("SELECT id FROM contacts WHERE id = ? AND user_id = ?").bind(values.contact_id, user.userId).first();
        if (!contact) return bad("Selected contact was not found.");
      }
    }
    const now = new Date().toISOString();
    if (action === "create") {
      const recordId = crypto.randomUUID();
      const fields = ["id", "user_id", ...Object.keys(values), "created_at", "updated_at"];
      const params = [recordId, user.userId, ...Object.values(values), now, now];
      const inserts = [db.prepare(`INSERT INTO ${entity} (${fields.join(", ")}) VALUES (${fields.map(() => "?").join(", ")})`).bind(...params)];
      if (entity === "properties") inserts.push(db.prepare("INSERT INTO project_members (id, property_id, user_id, role, specialty, grants_json, created_at) VALUES (?, ?, ?, 'owner', NULL, '[]', ?)").bind(crypto.randomUUID(), recordId, user.id, now));
      if (entity === "contacts" && access) inserts.push(db.prepare("INSERT INTO project_contacts (property_id, contact_id) VALUES (?, ?)").bind(access.propertyId, recordId));
      if (entity === "properties" && values.seller_id) inserts.push(db.prepare("INSERT OR IGNORE INTO project_contacts (property_id, contact_id) VALUES (?, ?)").bind(recordId, values.seller_id));
      await db.batch(inserts);
      if (entity === "properties") {
        try {
          const result = await importPropertyData(recordId, user.userId, { address: String(values.address), city: String(values.city), state: String(values.state), zip: values.zip === null ? null : String(values.zip) });
          return Response.json({ ok: true, id: recordId, importStatus: result.status, importMessage: result.message });
        } catch (error) {
          console.error("New deal import failed", error instanceof Error ? error.message : "unknown");
          return Response.json({ ok: true, id: recordId, importStatus: "error", importMessage: "Property data could not be imported. Refresh the deal to retry." });
        }
      }
      return Response.json({ ok: true, id: recordId });
    }
    if (Object.keys(values).length === 0) return bad("No changes supplied.");
    const fields = Object.keys(values);
    const result = await db.prepare(`UPDATE ${entity} SET ${fields.map(field => `${field} = ?`).join(", ")}, updated_at = ? WHERE id = ? AND user_id = ?`).bind(...Object.values(values), now, id, user.userId).run();
    if (!result.meta.changes) return bad("Record not found.", 404);
    if (entity === "properties" && values.seller_id) await db.prepare("INSERT OR IGNORE INTO project_contacts (property_id, contact_id) VALUES (?, ?)").bind(id, values.seller_id).run();
    return Response.json({ ok: true });
  } catch (error) {
    if (error instanceof SyntaxError) return bad("Invalid request body.");
    if (error instanceof Error && ["Enter a valid non-negative amount.", "Invalid field value."].includes(error.message)) return bad(error.message);
    console.error("CRM write failed", error);
    return bad("Could not save changes.", 500);
  }
}
