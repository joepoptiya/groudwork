import { canManageLocalClerkOrganization, getLocalClerkManagement } from "../../../../lib/crm-clerk-management";
import { getLocalWorkspaceContext, openLocalWorkspaceDatabase } from "../../../../lib/crm-local-workspace";
import { env } from "cloudflare:workers";
import { getWorkspaceUser, hashPassword, normalizeEmail, sameOrigin } from "../../../../lib/app-auth";
import { EmailDeliveryError, emailConfigStatus, sendInvitation } from "../../../../lib/invitation-email";

export async function POST(request: Request) {
  if (env.GROUNDWORK_LOCAL_CRM_ENABLED === "1") {
    if (!sameOrigin(request)) return Response.json({ error: "Invalid request origin." }, { status: 403 });
    const access = await getLocalWorkspaceContext(request);
    if (access.status !== 200) return Response.json({ error: "Workspace access is unavailable." }, { status: access.status });
    if (!canManageLocalClerkOrganization(access.claims.org_id)) return Response.json({ error: "Use a separate Clerk organization to send local invitations." }, { status: 409 });
    const clerk = getLocalClerkManagement();
    if (!clerk) return Response.json({ error: "Clerk invitation management is unavailable." }, { status: 503 });
    const body = await request.json().catch(() => null) as { email?: unknown; role?: unknown } | null;
    const email = normalizeEmail(body?.email);
    if (!email || body?.role !== "member") return Response.json({ error: "Enter a valid member email." }, { status: 400 });
    try {
      const { sql, context } = openLocalWorkspaceDatabase(access.databaseUrl, access.claims);
      const [, , rows] = await sql.transaction([...context(), sql`SELECT public.gw_workspace_manager() AS allowed`], { readOnly: true });
      if (!rows[0]?.allowed) return Response.json({ error: "Workspace admin access required." }, { status: 403 });
      await clerk.organizations.createOrganizationInvitation({
        organizationId: access.claims.org_id, inviterUserId: access.claims.sub,
        emailAddress: email, role: "org:member", redirectUrl: new URL(request.url).origin + "/signup",
      });
      return Response.json({ ok: true });
    } catch {
      return Response.json({ error: "Could not send the Clerk invitation." }, { status: 502 });
    }
  }
  const admin = await getWorkspaceUser();
  if (!admin || (admin.role !== "owner" && admin.role !== "admin")) return Response.json({ error: "Workspace admin access required." }, { status: 403 });
  if (!sameOrigin(request)) return Response.json({ error: "Invalid request origin." }, { status: 403 });
  if (!env.DB) return Response.json({ error: "Database unavailable." }, { status: 503 });
  const emailStatus = await emailConfigStatus();
  if (!emailStatus.configured) return Response.json({ error: "Invitation email is not configured. Ask the system administrator to add Resend settings." }, { status: 503 });
  if (emailStatus.senderIssue) return Response.json({ error: emailStatus.senderIssue }, { status: 503 });
  const body = await request.json() as Record<string, unknown>;
  const email = normalizeEmail(body.email);
  const role = body.role;
  if (!email || role !== "member") return Response.json({ error: "Enter a valid email and choose workspace member." }, { status: 400 });
  const existing = await env.DB.prepare("SELECT u.id, m.id AS member_id, m.workspace_id, m.status FROM app_users u JOIN workspace_members m ON m.user_id = u.id WHERE u.email = ?").bind(email).first<{ id: string; member_id: string; workspace_id: string; status: string }>();
  if (existing && (existing.workspace_id !== admin.userId || existing.status !== "invited")) return Response.json({ error: "This email already has a Groundwork account." }, { status: 409 });
  const userId = existing?.id || crypto.randomUUID();
  const memberId = existing?.member_id || crypto.randomUUID();
  const temporaryPassword = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(24)))).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
  const now = new Date().toISOString();
  try {
    const passwordHash = await hashPassword(temporaryPassword);
    if (existing) {
      await env.DB.batch([
        env.DB.prepare("UPDATE app_users SET password_hash = ?, must_change_password = 1, updated_at = ? WHERE id = ?").bind(passwordHash, now, userId),
        env.DB.prepare("UPDATE workspace_members SET role = ? WHERE id = ?").bind(role, memberId),
      ]);
    } else {
      await env.DB.batch([
        env.DB.prepare("INSERT INTO app_users (id, email, name, password_hash, email_verified, must_change_password, created_at, updated_at) VALUES (?, ?, ?, ?, 1, 1, ?, ?)").bind(userId, email, email.split("@")[0], passwordHash, now, now),
        env.DB.prepare("INSERT INTO workspace_members (id, workspace_id, user_id, role, status, created_at) VALUES (?, ?, ?, ?, 'invited', ?)").bind(memberId, admin.userId, userId, role, now),
      ]);
    }
    await sendInvitation(email, admin.workspaceName, role, temporaryPassword, new URL(request.url).origin, crypto.randomUUID());
    return Response.json({ ok: true });
  } catch (error) {
    const message = error instanceof EmailDeliveryError ? error.message : "Could not send the invitation.";
    return Response.json({ error: `${message} You can retry the invitation with the same email address.` }, { status: 502 });
  }
}
