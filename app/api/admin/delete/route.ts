import { getLocalAdminDatabase } from "../../../../lib/crm-local-admin";
import { env } from "cloudflare:workers";
import { getAppUser, sameOrigin } from "../../../../lib/app-auth";

type Kind = "workspace" | "user" | "property" | "contact" | "task" | "import" | "analysis" | "cost_item";
type DeleteRequest = { kind?: unknown; id?: unknown; confirmation?: unknown };
type Member = { id: string; email: string; is_system_admin: number };

const kinds = new Set<Kind>(["workspace", "user", "property", "contact", "task", "import", "analysis", "cost_item"]);
const reply = (error: string, status: number) => Response.json({ error }, { status });
const placeholders = (count: number) => Array(count).fill("?").join(", ");

export async function POST(request: Request) {
  if (env.GROUNDWORK_LOCAL_CRM_ENABLED === "1") {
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
  const actor = await getAppUser();
  if (!actor?.isSystemAdmin || actor.mustChangePassword) return reply("System admin access required.", 403);
  if (!sameOrigin(request)) return reply("Invalid request origin.", 403);
  if (!env.DB) return reply("Database unavailable.", 503);

  let body: DeleteRequest;
  try { body = await request.json() as DeleteRequest; }
  catch { return reply("Invalid request body.", 400); }
  if (!body || typeof body !== "object") return reply("Invalid request body.", 400);
  const kind = body.kind;
  const id = typeof body.id === "string" ? body.id.trim() : "";
  if (!kinds.has(kind as Kind) || !id || id.length > 128) return reply("Invalid record type or ID.", 400);
  const db = env.DB;

  try {
    if (kind === "workspace") {
      const workspace = await db.prepare("SELECT name FROM workspaces WHERE id = ?").bind(id).first<{ name: string }>();
      if (!workspace) return reply("Workspace not found.", 404);
      if (body.confirmation !== workspace.name) return reply("Type the workspace name exactly to confirm deletion.", 400);
      const members = (await db.prepare("SELECT u.id, u.email, u.is_system_admin FROM workspace_members m JOIN app_users u ON u.id = m.user_id WHERE m.workspace_id = ?")
        .bind(id).all<Member>()).results;
      const memberIds = members.filter(member => !member.is_system_admin).map(member => member.id);
      const memberEmails = members.filter(member => !member.is_system_admin).map(member => member.email);
      const statements = [
        db.prepare("DELETE FROM property_enrichment WHERE user_id = ? OR property_id IN (SELECT id FROM properties WHERE user_id = ?)").bind(id, id),
        db.prepare("DELETE FROM project_analysis WHERE property_id IN (SELECT id FROM properties WHERE user_id = ?)").bind(id),
        db.prepare("DELETE FROM project_cost_items WHERE property_id IN (SELECT id FROM properties WHERE user_id = ?)").bind(id),
        db.prepare("DELETE FROM tasks WHERE user_id = ?").bind(id),
        db.prepare("DELETE FROM project_contacts WHERE property_id IN (SELECT id FROM properties WHERE user_id = ?)").bind(id),
        db.prepare("DELETE FROM project_members WHERE property_id IN (SELECT id FROM properties WHERE user_id = ?)").bind(id),
        db.prepare("DELETE FROM properties WHERE user_id = ?").bind(id),
        db.prepare("DELETE FROM contacts WHERE user_id = ?").bind(id),
        db.prepare("DELETE FROM user_integrations WHERE user_id = ?").bind(id),
        db.prepare("DELETE FROM realie_integrations WHERE user_id = ?").bind(id),
        db.prepare("DELETE FROM app_sessions WHERE workspace_id = ?").bind(id),
      ];
      if (memberIds.length) {
        statements.push(db.prepare(`DELETE FROM app_sessions WHERE user_id IN (${placeholders(memberIds.length)})`).bind(...memberIds));
        statements.push(db.prepare(`DELETE FROM email_verifications WHERE user_id IN (${placeholders(memberIds.length)})`).bind(...memberIds));
        statements.push(db.prepare(`DELETE FROM password_reset_tokens WHERE user_id IN (${placeholders(memberIds.length)})`).bind(...memberIds));
      }
      statements.push(db.prepare("DELETE FROM workspace_members WHERE workspace_id = ?").bind(id));
      if (memberIds.length) statements.push(db.prepare(`DELETE FROM app_users WHERE id IN (${placeholders(memberIds.length)}) AND is_system_admin = 0`).bind(...memberIds));
      if (memberEmails.length) {
        const keys = memberEmails.flatMap(email => [`email:${email}`, `signup:${email}`, `reset-email:${email}`]);
        statements.push(db.prepare(`DELETE FROM auth_rate_limits WHERE key IN (${placeholders(keys.length)})`).bind(...keys));
      }
      statements.push(db.prepare("DELETE FROM workspaces WHERE id = ?").bind(id));
      await db.batch(statements);
      return Response.json({ ok: true });
    }

    if (kind === "user") {
      const account = await db.prepare("SELECT u.email, u.is_system_admin, m.workspace_id, m.role FROM app_users u LEFT JOIN workspace_members m ON m.user_id = u.id WHERE u.id = ?")
        .bind(id).first<{ email: string; is_system_admin: number; workspace_id: string | null; role: string | null }>();
      if (!account) return reply("User not found.", 404);
      if (account.is_system_admin) return reply("The system admin account cannot be deleted.", 403);
      if (account.role === "owner") return reply("Transfer workspace ownership before deleting this user.", 409);
      const ownedProjects = await db.prepare("SELECT COUNT(*) AS count FROM project_members WHERE user_id = ? AND role = 'owner'").bind(id).first<{ count: number }>();
      if (ownedProjects?.count) return reply("Transfer this user's project ownership before deleting them.", 409);
      if (account.role === "admin" && account.workspace_id) {
        const otherAdmins = await db.prepare("SELECT COUNT(*) AS count FROM workspace_members WHERE workspace_id = ? AND role IN ('owner', 'admin') AND status = 'active' AND user_id <> ?")
          .bind(account.workspace_id, id).first<{ count: number }>();
        if (!otherAdmins?.count) return reply("This is the last workspace admin. Delete the workspace to remove it and all its data.", 409);
      }
      await db.batch([
        db.prepare("DELETE FROM project_members WHERE user_id = ?").bind(id),
        db.prepare("DELETE FROM app_sessions WHERE user_id = ?").bind(id),
        db.prepare("DELETE FROM email_verifications WHERE user_id = ?").bind(id),
        db.prepare("DELETE FROM password_reset_tokens WHERE user_id = ?").bind(id),
        db.prepare("DELETE FROM workspace_members WHERE user_id = ?").bind(id),
        db.prepare("DELETE FROM app_users WHERE id = ? AND is_system_admin = 0").bind(id),
        db.prepare("DELETE FROM auth_rate_limits WHERE key IN (?, ?, ?)").bind(`email:${account.email}`, `signup:${account.email}`, `reset-email:${account.email}`),
      ]);
      return Response.json({ ok: true });
    }

    if (kind === "property") {
      const property = await db.prepare("SELECT id FROM properties WHERE id = ?").bind(id).first();
      if (!property) return reply("Deal not found.", 404);
      await db.batch([
        db.prepare("DELETE FROM property_enrichment WHERE property_id = ?").bind(id),
        db.prepare("DELETE FROM project_analysis WHERE property_id = ?").bind(id),
        db.prepare("DELETE FROM project_cost_items WHERE property_id = ?").bind(id),
        db.prepare("DELETE FROM tasks WHERE property_id = ?").bind(id),
        db.prepare("DELETE FROM project_contacts WHERE property_id = ?").bind(id),
        db.prepare("DELETE FROM project_members WHERE property_id = ?").bind(id),
        db.prepare("DELETE FROM properties WHERE id = ?").bind(id),
      ]);
      return Response.json({ ok: true });
    }

    if (kind === "contact") {
      const contact = await db.prepare("SELECT id FROM contacts WHERE id = ?").bind(id).first();
      if (!contact) return reply("Contact not found.", 404);
      const now = new Date().toISOString();
      await db.batch([
        db.prepare("DELETE FROM project_contacts WHERE contact_id = ?").bind(id),
        db.prepare("UPDATE properties SET seller_id = NULL, updated_at = ? WHERE seller_id = ?").bind(now, id),
        db.prepare("UPDATE tasks SET contact_id = NULL, updated_at = ? WHERE contact_id = ?").bind(now, id),
        db.prepare("DELETE FROM contacts WHERE id = ?").bind(id),
      ]);
      return Response.json({ ok: true });
    }

    const table = kind === "task" ? "tasks" : kind === "analysis" ? "project_analysis" : kind === "cost_item" ? "project_cost_items" : "property_enrichment";
    const column = kind === "task" || kind === "cost_item" ? "id" : "property_id";
    const result = await db.prepare(`DELETE FROM ${table} WHERE ${column} = ?`).bind(id).run();
    if (!result.meta.changes) return reply("Record not found.", 404);
    return Response.json({ ok: true });
  } catch (error) {
    console.error("System admin deletion failed", error instanceof Error ? error.name : "Unknown error");
    return reply("Could not delete the record. No changes were saved.", 500);
  }
}
