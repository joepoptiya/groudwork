// Staging-only Clerk -> Neon proof. Do not use the D1 session or owner DB role.
import { verifyToken } from "@clerk/backend";
import { neon } from "@neondatabase/serverless";
import { verifiedWorkspacePrincipal, type WorkspaceRole } from "./rbac-claims";
import { parseWorkspaceClaims, parseBootstrapClaims, type WorkspaceClaims } from "./epic0-claim-shape";

type StagingConfig = {
  origin: string;
  jwtKey: string;
  databaseUrl: string;
  databaseRole: string;
};

function reply(body: Record<string, unknown>, status: number): Response {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

export async function readStagingWorkspace(request: Request, config: StagingConfig): Promise<Response> {
  let claims: WorkspaceClaims;
  let bootstrapName = "New workspace";
  let shouldProvision = false;
  const authorization = request.headers.get("Authorization");
  const token = authorization?.startsWith("Bearer ") ? authorization.slice(7).trim() : null;
  if (!token) return reply({ error: "Sign in with Clerk." }, 401);
  try {
    const verified = await verifyToken(token, {
      jwtKey: config.jwtKey,
      authorizedParties: [config.origin],
    });
    const published = verified.sid ? parseWorkspaceClaims(verified) : null;
    const bootstrap = verified.sid ? parseBootstrapClaims(verified) : null;
    const parsed = published ?? bootstrap;
    if (!parsed) {
      const compact = verified.o && typeof verified.o === "object" ? verified.o as Record<string, unknown> : null;
      const hasOrg = typeof verified.org_id === "string" || typeof compact?.id === "string";
      const role = typeof verified.org_role === "string" ? verified.org_role
        : typeof compact?.rol === "string" ? compact.rol : null;
      console.error("Staging Clerk workspace claims unavailable", {
        hasSession: Boolean(verified.sid), hasOrg, orgRole: role ?? "missing",
      });
      const error = !verified.sid ? "Sign in again to refresh your session."
        : !hasOrg ? "The selected organization is missing from your session. Select it again."
        : !role ? "Your organization role is missing from your session."
        : "Workspace setup is not complete.";
      return reply({ error }, 403);
    }
    claims = parsed;
    shouldProvision = !published && bootstrap?.gw_wr === "owner";
    const compact = verified.o && typeof verified.o === "object" ? verified.o as Record<string, unknown> : null;
    const slug = typeof verified.org_slug === "string" ? verified.org_slug
      : typeof compact?.slg === "string" ? compact.slg : null;
    if (slug) bootstrapName = slug.replace(/[-_]+/g, " ").replace(/\b\w/g, letter => letter.toUpperCase());
  } catch (error) {
    const details = error && typeof error === "object" ? error as { name?: unknown; reason?: unknown; code?: unknown; message?: unknown } : {};
    const message = typeof details.message === "string" && !/eyJ|Bearer|-----BEGIN/i.test(details.message)
      ? details.message.slice(0, 160) : "redacted";
    console.error("Staging Clerk token verification failed", { name: details.name, reason: details.reason, code: details.code, message });
    return reply({ error: "Could not verify the session." }, 401);
  }

  try {
    const sql = neon(config.databaseUrl);
    const roleRows = await sql`SELECT current_user AS db_role, rolbypassrls AS bypass_rls
          FROM pg_roles WHERE rolname = current_user`;
    const dbRole = roleRows[0] as { db_role?: unknown; bypass_rls?: unknown } | undefined;
    if (dbRole?.db_role !== config.databaseRole || dbRole.bypass_rls !== false) {
      return reply({ error: "Staging database role is misconfigured." }, 503);
    }

    if (shouldProvision) await sql.transaction([
      sql`SELECT
        set_config('request.jwt.claim.sub', ${claims.sub}, true),
        set_config('request.jwt.claim.org_id', ${claims.org_id}, true),
        set_config('request.jwt.claim.gw_wid', ${claims.gw_wid}, true),
        set_config('request.jwt.claim.gw_wr', ${claims.gw_wr}, true),
        set_config('request.jwt.claim.gw_uv', ${String(claims.gw_uv)}, true),
        set_config('request.jwt.claim.gw_mv', ${String(claims.gw_mv)}, true)`,
      sql`SELECT public.gw_bootstrap_clerk_workspace(${bootstrapName}) AS created`,
    ]);

    const [_, principalRows, projectRows] = await sql.transaction([
      sql`SELECT
        set_config('request.jwt.claim.sub', ${claims.sub}, true),
        set_config('request.jwt.claim.org_id', ${claims.org_id}, true),
        set_config('request.jwt.claim.gw_wid', ${claims.gw_wid}, true),
        set_config('request.jwt.claim.gw_wr', ${claims.gw_wr}, true),
        set_config('request.jwt.claim.gw_uv', ${String(claims.gw_uv)}, true),
        set_config('request.jwt.claim.gw_mv', ${String(claims.gw_mv)}, true)`,
      sql`SELECT u.id AS user_id, u.clerk_user_id, u.authz_version AS user_version,
                 u.is_system_admin, w.id AS workspace_id, w.name AS workspace_name, w.clerk_org_id,
                 m.role, m.status, m.authz_version AS member_version
          FROM app_users u
          JOIN workspace_members m ON m.user_id = u.id
          JOIN workspaces w ON w.id = m.workspace_id
          WHERE u.clerk_user_id = ${claims.sub} AND w.id = ${claims.gw_wid}
          LIMIT 1`,
      sql`SELECT p.id, p.address, p.city, p.state, p.stage, p.updated_at
          FROM properties p ORDER BY p.updated_at DESC LIMIT 50`,
    ], { readOnly: true });

    const row = principalRows[0] as Record<string, unknown> | undefined;
    if (!row) return reply({ error: "Workspace access is unavailable." }, 403);
    const principal = verifiedWorkspacePrincipal(
      claims,
      { id: String(row.user_id), clerkUserId: String(row.clerk_user_id), isSystemAdmin: row.is_system_admin === 1, authzVersion: Number(row.user_version) },
      { id: String(row.workspace_id), clerkOrgId: String(row.clerk_org_id) },
      { userId: String(row.user_id), workspaceId: String(row.workspace_id), role: String(row.role) as WorkspaceRole, status: String(row.status), authzVersion: Number(row.member_version) },
    );
    if (!principal) return reply({ error: "Workspace access is unavailable." }, 403);

    return reply({
      userId: principal.userId,
      workspaceId: principal.workspaceId,
      workspaceName: String(row.workspace_name),
      role: principal.role,
      projects: projectRows,
    }, 200);
  } catch {
    return reply({ error: "Could not load the staging workspace." }, 503);
  }
}
