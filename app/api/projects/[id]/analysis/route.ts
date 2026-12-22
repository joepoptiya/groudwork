import { getLocalProject } from "../../../../../lib/crm-local-project";
import { env } from "cloudflare:workers";
import { getWorkspaceUser, sameOrigin } from "../../../../../lib/app-auth";
import { canProject, getProjectAccess } from "../../../../../lib/project-access";

type Context = { params: Promise<{ id: string }> };
const json = (data: unknown, status = 200) => Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
const moneyFields = ["purchase_price", "arv", "closing_costs", "holding_costs", "financing_costs", "other_costs"] as const;

export async function GET(request: Request, { params }: Context) {
  if (env.GROUNDWORK_LOCAL_CRM_ENABLED === "1") {
    const { id } = await params;
    const project = await getLocalProject(id, request);
    if (project.status !== 200) return json({ error: "Project analysis is unavailable." }, project.status);
    if (!canProject(project.access, "view_analysis")) return json({ error: "Project analysis is unavailable." }, 403);
    const { sql, context } = project;
    const [, , saved, cost] = await sql.transaction([...context(),
      sql`SELECT * FROM public.project_analysis WHERE property_id = ${id}`,
      sql`SELECT count(*) FILTER (WHERE category='Renovation') AS renovation_lines,
        COALESCE(sum(quantity * unit_cost) FILTER (WHERE category='Renovation'),0) AS renovation,
        COALESCE(sum(quantity * unit_cost) FILTER (WHERE category='Acquisition'),0) AS acquisition,
        COALESCE(sum(quantity * unit_cost) FILTER (WHERE category='Holding'),0) AS holding,
        COALESCE(sum(quantity * unit_cost) FILTER (WHERE category='Selling'),0) AS selling,
        COALESCE(sum(quantity * unit_cost) FILTER (WHERE category='Other'),0) AS other
        FROM public.project_cost_items WHERE property_id = ${id}`,
    ], { readOnly: true });
    const analysis = saved[0] ? { ...saved[0] } : null;
    if (analysis) for (const field of moneyFields) if (analysis[field] !== null) analysis[field] = Number(analysis[field]);
    return json({ property: project.property, analysis,
      costing: Object.fromEntries(Object.entries(cost[0] ?? {}).map(([key, value]) => [key, Number(value)])) });
  }
  const user = await getWorkspaceUser();
  if (!user) return json({ error: "Sign in required." }, 401);
  const { id } = await params;
  const access = await getProjectAccess(user, id);
  if (!access || !canProject(access, "view_analysis")) return json({ error: "Project analysis is unavailable." }, 403);
  const db = env.DB!;
  const [property, saved, costing] = await db.batch([
    db.prepare("SELECT asking_price, offer_price, arv, rehab_cost FROM properties WHERE id = ? AND user_id = ?").bind(id, user.userId),
    db.prepare("SELECT * FROM project_analysis WHERE property_id = ?").bind(id),
    db.prepare("SELECT SUM(CASE WHEN category = 'Renovation' THEN 1 ELSE 0 END) AS renovation_lines, COALESCE(SUM(CASE WHEN category = 'Renovation' THEN quantity * unit_cost ELSE 0 END), 0) AS renovation, COALESCE(SUM(CASE WHEN category = 'Acquisition' THEN quantity * unit_cost ELSE 0 END), 0) AS acquisition, COALESCE(SUM(CASE WHEN category = 'Holding' THEN quantity * unit_cost ELSE 0 END), 0) AS holding, COALESCE(SUM(CASE WHEN category = 'Selling' THEN quantity * unit_cost ELSE 0 END), 0) AS selling, COALESCE(SUM(CASE WHEN category = 'Other' THEN quantity * unit_cost ELSE 0 END), 0) AS other FROM project_cost_items WHERE property_id = ?").bind(id),
  ]);
  return json({ property: property.results[0], analysis: saved.results[0] || null, costing: costing.results[0] });
}

export async function POST(request: Request, { params }: Context) {
  if (!sameOrigin(request)) return json({ error: "Invalid request origin." }, 403);
  const { id } = await params;
  const local = env.GROUNDWORK_LOCAL_CRM_ENABLED === "1" ? await getLocalProject(id, request) : null;
  if (local && local.status !== 200) return json({ error: "Project analysis is unavailable." }, local.status);
  const user = local ? null : await getWorkspaceUser();
  if (!local && !user) return json({ error: "Sign in required." }, 401);
  const access = local?.access ?? (user ? await getProjectAccess(user, id) : null);
  if (!access || !canProject(access, "edit_analysis")) return json({ error: "Analysis editing access required." }, 403);
  let body: Record<string, unknown>;
  try { body = await request.json() as Record<string, unknown>; } catch { return json({ error: "Invalid request body." }, 400); }
  const values: Record<string, number | null> = {};
  for (const field of moneyFields) {
    const raw = body[field];
    if (raw === "" || raw === null || raw === undefined) { values[field] = field === "purchase_price" || field === "arv" ? null : 0; continue; }
    const value = Number(raw);
    if (!Number.isFinite(value) || value < 0 || value > 1_000_000_000) return json({ error: `Enter a valid ${field.replaceAll("_", " ")}.` }, 400);
    values[field] = Math.round(value);
  }
  const sellingRate = Number(body.selling_cost_percent ?? 0);
  if (!Number.isFinite(sellingRate) || sellingRate < 0 || sellingRate > 100) return json({ error: "Selling cost percentage must be between 0 and 100." }, 400);
  const now = new Date().toISOString();
  if (local) {
    const { sql, context } = local;
    await sql.transaction([...context(),
      sql`INSERT INTO public.project_analysis (property_id, purchase_price, arv, closing_costs, holding_costs, selling_cost_percent, financing_costs, other_costs, updated_at)
        VALUES (${id}, ${values.purchase_price}, ${values.arv}, ${values.closing_costs}, ${values.holding_costs}, ${sellingRate}, ${values.financing_costs}, ${values.other_costs}, ${now})
        ON CONFLICT (property_id) DO UPDATE SET purchase_price=excluded.purchase_price, arv=excluded.arv,
          closing_costs=excluded.closing_costs, holding_costs=excluded.holding_costs, selling_cost_percent=excluded.selling_cost_percent,
          financing_costs=excluded.financing_costs, other_costs=excluded.other_costs, updated_at=excluded.updated_at`,
    ]);
    return json({ ok: true });
  }
  await env.DB!.prepare("INSERT INTO project_analysis (property_id, purchase_price, arv, closing_costs, holding_costs, selling_cost_percent, financing_costs, other_costs, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(property_id) DO UPDATE SET purchase_price = excluded.purchase_price, arv = excluded.arv, closing_costs = excluded.closing_costs, holding_costs = excluded.holding_costs, selling_cost_percent = excluded.selling_cost_percent, financing_costs = excluded.financing_costs, other_costs = excluded.other_costs, updated_at = excluded.updated_at")
    .bind(id, values.purchase_price, values.arv, values.closing_costs, values.holding_costs, sellingRate, values.financing_costs, values.other_costs, now).run();
  return json({ ok: true });
}
