// Staging-only Clerk -> Neon proof. Do not use the D1 session or owner DB role.
import { createClerkClient } from "@clerk/backend";
import { neon } from "@neondatabase/serverless";
import { verifiedWorkspacePrincipal, type WorkspaceRole } from "./rbac-claims";

type StagingConfig = {
  origin: string;
  publishableKey: string;
  jwtKey: string;
  databaseUrl: string;
  databaseRole: string;
};

type WorkspaceClaims = {
  sub: string;
  org_id: string;
  gw_wid: string;
  gw_wr: WorkspaceRole;
  gw_uv: number;
  gw_mv: number;
};

const positiveVersion = (value: unknown): value is number =>
  typeof value === "number" && Number.isSafeInteger(value) && value > 0;

// This only validates shape. The caller must first authenticate the JWT with Clerk.
export function parseWorkspaceClaims(value: unknown): WorkspaceClaims | null {
  if (!value || typeof value !== "object") return null;
  const claims = value as Record<string, unknown>;
  if (typeof claims.sub !== "string" || !claims.sub) return null;
  if (typeof claims.org_id !== "string" || !claims.org_id) return null;
  if (typeof claims.gw_wid !== "string" || !claims.gw_wid) return null;
  if (claims.gw_wr !== "owner" && claims.gw_wr !== "admin" && claims.gw_wr !== "member") return null;
  if (!positiveVersion(claims.gw_uv) || !positiveVersion(claims.gw_mv)) return null;
  return claims as WorkspaceClaims;
}

function reply(body: Record<string, unknown>, status: number): Response {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

export async function readStagingWorkspace(request: Request, config: StagingConfig): Promise<Response> {
  let claims: WorkspaceClaims;
  try {
    const clerk = createClerkClient({ publishableKey: config.publishableKey });
    const state = await clerk.authenticateRequest(request, {
      authorizedParties: [config.origin],
      jwtKey: config.jwtKey,
    });
    if (!state.isAuthenticated) return reply({ error: "Sign in with Clerk." }, 401);
    const auth = state.toAuth();
    const parsed = auth.sessionId ? parseWorkspaceClaims(auth.sessionClaims) : null;
    if (!parsed) return reply({ error: "Choose an active workspace." }, 403);
    claims = parsed;
  } catch {
    return reply({ error: "Could not verify the session." }, 401);
  }

  try {
    const sql = neon(config.databaseUrl);
    const [_, roleRows, principalRows, projectRows] = await sql.transaction([
      sql`SELECT
        set_config('request.jwt.claim.sub', ${claims.sub}, true),
        set_config('request.jwt.claim.org_id', ${claims.org_id}, true),
        set_config('request.jwt.claim.gw_wid', ${claims.gw_wid}, true),
        set_config('request.jwt.claim.gw_wr', ${claims.gw_wr}, true),
        set_config('request.jwt.claim.gw_uv', ${String(claims.gw_uv)}, true),
        set_config('request.jwt.claim.gw_mv', ${String(claims.gw_mv)}, true)`,
      sql`SELECT current_user AS db_role, rolbypassrls AS bypass_rls
          FROM pg_roles WHERE rolname = current_user`,
      sql`SELECT u.id AS user_id, u.clerk_user_id, u.authz_version AS user_version,
                 u.is_system_admin, w.id AS workspace_id, w.clerk_org_id,
                 m.role, m.status, m.authz_version AS member_version
          FROM app_users u
          JOIN workspace_members m ON m.user_id = u.id
          JOIN workspaces w ON w.id = m.workspace_id
          WHERE u.clerk_user_id = ${claims.sub} AND w.id = ${claims.gw_wid}
          LIMIT 1`,
      sql`SELECT p.id, p.address, p.city, p.state, p.stage, p.updated_at
          FROM properties p ORDER BY p.updated_at DESC LIMIT 50`,
    ], { readOnly: true });

    const dbRole = roleRows[0] as { db_role?: unknown; bypass_rls?: unknown } | undefined;
    if (dbRole?.db_role !== config.databaseRole || dbRole.bypass_rls !== false) {
      return reply({ error: "Staging database role is misconfigured." }, 503);
    }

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
      role: principal.role,
      projects: projectRows,
    }, 200);
  } catch {
    return reply({ error: "Could not load the staging workspace." }, 503);
  }
}
