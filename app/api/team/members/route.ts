import { env } from "cloudflare:workers";
import { getWorkspaceUser, sameOrigin } from "../../../../lib/app-auth";
import { isWorkspaceManager } from "../../../../lib/project-access";

const fail = (error: string, status: number) => Response.json({ error }, { status });

export async function POST(request: Request) {
  const actor = await getWorkspaceUser();
  if (!actor || !isWorkspaceManager(actor)) return fail("Workspace admin access required.", 403);
  if (!sameOrigin(request)) return fail("Invalid request origin.", 403);
  const body = await request.json() as { userId?: string; role?: string; canCreateProjects?: boolean };
  if (!body.userId || !["owner", "admin", "member"].includes(body.role || "")) return fail("Choose a valid workspace member and role.", 400);
  const db = env.DB!;
  const target = await db.prepare("SELECT role, status FROM workspace_members WHERE workspace_id = ? AND user_id = ?").bind(actor.userId, body.userId).first<{ role: string; status: string }>();
  if (!target) return fail("Workspace member not found.", 404);
  if (body.role === "owner" && target.status !== "active") return fail("The new owner must complete their first login before ownership transfers.", 409);
  if (actor.role !== "owner" && (target.role !== "member" || body.role !== "member")) return fail("Only the workspace owner can change admin roles.", 403);
  if (target.role === "owner" && body.role !== "owner") return fail("Transfer ownership before changing the owner's role.", 409);
  if (body.role === "owner" && actor.role !== "owner") return fail("Workspace owner access required.", 403);
  try {
    if (body.role === "owner" && target.role !== "owner") await db.batch([
      db.prepare("UPDATE workspace_members SET role = 'admin' WHERE workspace_id = ? AND role = 'owner'").bind(actor.userId),
      db.prepare("UPDATE workspace_members SET role = 'owner', can_create_projects = 1 WHERE workspace_id = ? AND user_id = ?").bind(actor.userId, body.userId),
    ]);
    else await db.prepare("UPDATE workspace_members SET role = ?, can_create_projects = ? WHERE workspace_id = ? AND user_id = ?")
      .bind(body.role, body.canCreateProjects ? 1 : 0, actor.userId, body.userId).run();
    return Response.json({ ok: true });
  } catch { return fail("Could not update workspace access.", 500); }
}

export async function DELETE(request: Request) {
  const actor = await getWorkspaceUser();
  if (!actor || !isWorkspaceManager(actor)) return fail("Workspace admin access required.", 403);
  if (!sameOrigin(request)) return fail("Invalid request origin.", 403);
  const body = await request.json() as { userId?: string };
  if (!body.userId || body.userId === actor.id) return fail("Choose another member.", 400);
  const db = env.DB!;
  const target = await db.prepare("SELECT m.role, u.email FROM workspace_members m JOIN app_users u ON u.id = m.user_id WHERE m.workspace_id = ? AND m.user_id = ?")
    .bind(actor.userId, body.userId).first<{ role: string; email: string }>();
  if (!target) return fail("Workspace member not found.", 404);
  if (target.role === "owner" || (target.role === "admin" && actor.role !== "owner")) return fail("Transfer ownership or ask the workspace owner to remove this admin.", 403);
  const ownership = await db.prepare("SELECT COUNT(*) AS count FROM project_members WHERE user_id = ? AND role = 'owner'").bind(body.userId).first<{ count: number }>();
  if (ownership?.count) return fail("Transfer this member's project ownership before removing them.", 409);
  await db.batch([
    db.prepare("DELETE FROM project_members WHERE user_id = ?").bind(body.userId),
    db.prepare("DELETE FROM app_sessions WHERE user_id = ?").bind(body.userId),
    db.prepare("DELETE FROM email_verifications WHERE user_id = ?").bind(body.userId),
    db.prepare("DELETE FROM password_reset_tokens WHERE user_id = ?").bind(body.userId),
    db.prepare("DELETE FROM workspace_members WHERE workspace_id = ? AND user_id = ?").bind(actor.userId, body.userId),
    db.prepare("DELETE FROM app_users WHERE id = ? AND is_system_admin = 0").bind(body.userId),
  ]);
  return Response.json({ ok: true });
}
