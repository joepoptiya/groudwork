import { getLocalProject } from "../../../../../lib/crm-local-project";
import { env } from "cloudflare:workers";
import { getWorkspaceUser, sameOrigin } from "../../../../../lib/app-auth";
import { canProject, getProjectAccess } from "../../../../../lib/project-access";

type Context = { params: Promise<{ id: string }> };
const json = (data: unknown, status = 200) => Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
const categories = new Set(["Renovation", "Acquisition", "Holding", "Selling", "Other"]);

export async function GET(request: Request, { params }: Context) {
  if (env.GROUNDWORK_LOCAL_CRM_ENABLED === "1") {
    const { id } = await params;
    const project = await getLocalProject(id, request);
    if (project.status !== 200) return json({ error: "Project costing is unavailable." }, project.status);
    if (!canProject(project.access, "view_costing")) return json({ error: "Project costing is unavailable." }, 403);
    const { sql, context } = project;
    const [, , items] = await sql.transaction([...context(),
      sql`SELECT id, category, description, quantity, unit_cost, created_at, updated_at
        FROM public.project_cost_items WHERE property_id = ${id} ORDER BY category, created_at`,
    ], { readOnly: true });
    return json({ items: items.map(row => ({ ...row, unit_cost: Number(row.unit_cost) })) });
  }
  const user = await getWorkspaceUser();
  if (!user) return json({ error: "Sign in required." }, 401);
  const { id } = await params;
  const access = await getProjectAccess(user, id);
  if (!access || !canProject(access, "view_costing")) return json({ error: "Project costing is unavailable." }, 403);
  const items = await env.DB!.prepare("SELECT id, category, description, quantity, unit_cost, created_at, updated_at FROM project_cost_items WHERE property_id = ? ORDER BY category, created_at")
    .bind(id).all();
  return json({ items: items.results });
}

export async function POST(request: Request, { params }: Context) {
  if (!sameOrigin(request)) return json({ error: "Invalid request origin." }, 403);
  const { id } = await params;
  const local = env.GROUNDWORK_LOCAL_CRM_ENABLED === "1" ? await getLocalProject(id, request) : null;
  if (local && local.status !== 200) return json({ error: "Project costing is unavailable." }, local.status);
  const user = local ? null : await getWorkspaceUser();
  if (!local && !user) return json({ error: "Sign in required." }, 401);
  const access = local?.access ?? (user ? await getProjectAccess(user, id) : null);
  if (!access || !canProject(access, "edit_costing")) return json({ error: "Costing editing access required." }, 403);
  let body: Record<string, unknown>;
  try { body = await request.json() as Record<string, unknown>; } catch { return json({ error: "Invalid request body." }, 400); }
  const action = body.action;
  const itemId = typeof body.itemId === "string" ? body.itemId.slice(0, 128) : "";
  const db = env.DB!;
  if (action === "delete") {
    if (!itemId) return json({ error: "Cost item ID required." }, 400);
    if (local) {
      const { sql, context } = local;
      const [, , changed] = await sql.transaction([...context(),
        sql`DELETE FROM public.project_cost_items WHERE id = ${itemId} AND property_id = ${id} RETURNING id`,
      ]);
      return changed.length ? json({ ok: true }) : json({ error: "Cost item not found." }, 404);
    }
    const result = await db.prepare("DELETE FROM project_cost_items WHERE id = ? AND property_id = ?").bind(itemId, id).run();
    return result.meta.changes ? json({ ok: true }) : json({ error: "Cost item not found." }, 404);
  }
  if (action !== "create" && action !== "update") return json({ error: "Unknown costing action." }, 400);
  const category = typeof body.category === "string" ? body.category : "";
  const description = typeof body.description === "string" ? body.description.trim().slice(0, 240) : "";
  const quantity = Number(body.quantity);
  const unitCost = Number(body.unitCost);
  if (!categories.has(category) || !description || !Number.isFinite(quantity) || quantity <= 0 || quantity > 100_000 || !Number.isFinite(unitCost) || unitCost < 0 || unitCost > 1_000_000_000) return json({ error: "Enter a category, description, quantity, and unit cost." }, 400);
  const now = new Date().toISOString();
  if (action === "create") {
    const newId = crypto.randomUUID();
    if (local) {
      const { sql, context } = local;
      await sql.transaction([...context(),
        sql`INSERT INTO public.project_cost_items (id, property_id, category, description, quantity, unit_cost, created_at, updated_at)
          VALUES (${newId}, ${id}, ${category}, ${description}, ${quantity}, ${Math.round(unitCost)}, ${now}, ${now})`,
      ]);
      return json({ ok: true, id: newId });
    }
    await db.prepare("INSERT INTO project_cost_items (id, property_id, category, description, quantity, unit_cost, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
      .bind(newId, id, category, description, quantity, Math.round(unitCost), now, now).run();
    return json({ ok: true, id: newId });
  }
  if (!itemId) return json({ error: "Cost item ID required." }, 400);
  if (local) {
    const { sql, context } = local;
    const [, , changed] = await sql.transaction([...context(),
      sql`UPDATE public.project_cost_items SET category = ${category}, description = ${description},
        quantity = ${quantity}, unit_cost = ${Math.round(unitCost)}, updated_at = ${now}
        WHERE id = ${itemId} AND property_id = ${id} RETURNING id`,
    ]);
    return changed.length ? json({ ok: true }) : json({ error: "Cost item not found." }, 404);
  }
  const result = await db.prepare("UPDATE project_cost_items SET category = ?, description = ?, quantity = ?, unit_cost = ?, updated_at = ? WHERE id = ? AND property_id = ?")
    .bind(category, description, quantity, Math.round(unitCost), now, itemId, id).run();
  return result.meta.changes ? json({ ok: true }) : json({ error: "Cost item not found." }, 404);
}
