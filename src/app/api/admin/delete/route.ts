import { getLocalAdminDatabase } from "../../../../server/data/admin";
import { sameOrigin } from "../../../../server/auth/request";

type Kind = "workspace" | "user" | "property" | "contact" | "task" | "import" | "analysis" | "cost_item";
type DeleteRequest = { kind?: unknown; id?: unknown; confirmation?: unknown };

const kinds = new Set<Kind>(["workspace", "user", "property", "contact", "task", "import", "analysis", "cost_item"]);
const reply = (error: string, status: number) => Response.json({ error }, { status });

export async function POST(request: Request) {
  if (!sameOrigin(request)) return reply("Invalid request origin.", 403);
  const local = await getLocalAdminDatabase(request);
  if (local.status !== 200) return reply("System admin access required.", local.status);
  const body = await request.json().catch(() => null) as DeleteRequest | null;
  const id = typeof body?.id === "string" ? body.id.trim() : "";
  const kind = body?.kind as Kind;
  if (!kinds.has(kind) || !id || id.length > 128) return reply("Invalid record type or ID.", 400);
  try {
    const confirmation = typeof body?.confirmation === "string" ? body.confirmation : null;
    const { sql, context } = local;
    const [, , rows] = await sql.transaction([...context(),
      sql`SELECT public.gw_crm_admin_delete(${kind}, ${id}, ${confirmation}, ${crypto.randomUUID()}, ${new Date().toISOString()}) AS changed`,
    ]);
    return rows[0]?.changed ? Response.json({ ok: true }) : reply("Record not found or protected.", 404);
  } catch (error) {
    const code = (error as { code?: string } | null)?.code;
    if (code === "42501") return reply("System admin access required.", 403);
    if (code === "22023") return reply("Type the workspace name exactly to confirm deletion.", 400);
    if (code === "23514") return reply("Transfer ownership before removing this account.", 409);
    return reply("Could not delete the record.", 503);
  }
}
