import { canManageLocalClerkOrganization, getLocalClerkManagement } from "../../../../server/auth/clerk-management";
import { getLocalWorkspaceContext, openLocalWorkspaceDatabase } from "../../../../server/data/workspace";
import { normalizeEmail, sameOrigin } from "../../../../server/auth/request";

export async function POST(request: Request) {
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
