import { cookies, headers } from "next/headers";
import { neon } from "@neondatabase/serverless";
import { getLocalClerkManagement } from "../auth/clerk-management";
import { verifyClerkSession } from "../auth/clerk-session";
import { parseBootstrapClaims, parseWorkspaceClaims, type WorkspaceClaims } from "../auth/workspace-claims";

function localDatabase(origin: string) {
  if (!process.env.APP_ORIGIN) return null;
  const configured = new URL(process.env.APP_ORIGIN);
  const requested = new URL(origin);
  const local = (host: string) => host === "localhost" || host === "127.0.0.1";
  if (!local(configured.hostname) || !local(requested.hostname) ||
      requested.protocol !== configured.protocol || requested.port !== configured.port) return null;
  const url = process.env.GROUNDWORK_LOCAL_DATABASE_URL;
  if (!process.env.CLERK_PUBLISHABLE_KEY?.startsWith("pk_test_") || !process.env.CLERK_JWT_KEY || !url) return null;
  try {
    const db = new URL(url);
    if (!["postgres:", "postgresql:"].includes(db.protocol) || db.pathname !== "/groundwork" ||
        db.username !== "groundwork_runtime_local") return null;
    return url;
  } catch {
    return null;
  }
}

export async function getLocalSession(request?: Request) {
  const configured = process.env.APP_ORIGIN;
  if (!configured) return { status: 503 } as const;
  const host = request ? null : (await headers()).get("host");
  let origin;
  try {
    origin = request ? new URL(request.url).origin :
      host ? new URL(new URL(configured).protocol + "//" + host).origin : configured;
  } catch {
    return { status: 503 } as const;
  }
  if (!origin) return { status: 503 } as const;
  const databaseUrl = localDatabase(origin);
  if (!databaseUrl || !process.env.CLERK_JWT_KEY) return { status: 503 } as const;
  const authorization = request?.headers.get("Authorization");
  const token = authorization
    ? (authorization.startsWith("Bearer ") ? authorization.slice(7).trim() : null)
    : (await cookies()).get("__session")?.value;
  const verified = token ? await verifyClerkSession(token, { origin, jwtKey: process.env.CLERK_JWT_KEY }) : null;
  if (!verified) return { status: 401 } as const;

  return { status: 200, databaseUrl, verified } as const;
}

export async function getLocalWorkspaceContext(request?: Request) {
  const session = await getLocalSession(request);
  if (session.status !== 200) return session;
  const { verified, databaseUrl } = session;
  const userVersion = verified.gw_uv;
  const published = parseWorkspaceClaims({
    ...verified, gw_uv: userVersion === undefined || userVersion === null || userVersion === "" ? 1 : userVersion,
  });
  const bootstrap = parseBootstrapClaims(verified);
  const claims = published ?? bootstrap;
  if (!claims) return { status: 403 } as const;
  return { status: 200, databaseUrl, claims, bootstrap: !published ? bootstrap?.gw_wr : undefined } as const;
}

export function openLocalWorkspaceDatabase(databaseUrl: string, claims: Pick<WorkspaceClaims, "sub" | "gw_uv"> &
  Partial<WorkspaceClaims> & { gw_sa?: boolean }) {
  const sql = neon(databaseUrl);
  const context = () => [
    sql`SELECT 1 / CASE WHEN current_user = 'groundwork_runtime_local'
      AND pg_catalog.row_security_active('public.workspaces')
      AND pg_catalog.row_security_active('public.tasks')
      AND pg_catalog.pg_has_role(current_user, 'groundwork_crm_app', 'USAGE')
      THEN 1 ELSE 0 END`,
    sql`SELECT
      set_config('request.jwt.claim.sub', ${claims.sub}, true),
      set_config('request.jwt.claim.org_id', ${claims.org_id ?? ""}, true),
      set_config('request.jwt.claim.gw_wid', ${claims.gw_wid ?? ""}, true),
      set_config('request.jwt.claim.gw_wr', ${claims.gw_wr ?? ""}, true),
      set_config('request.jwt.claim.gw_uv', ${String(claims.gw_uv)}, true),
      set_config('request.jwt.claim.gw_mv', ${claims.gw_mv === undefined ? '' : String(claims.gw_mv)}, true),
      set_config('request.jwt.claim.gw_sa', ${claims.gw_sa === true ? 'true' : ''}, true)`,
  ];
  return { sql, context };
}

export async function readLocalCrmWorkspace(request: Request) {
  const access = await getLocalWorkspaceContext(request);
  if (access.status !== 200) return { status: access.status } as const;
  const { sql, context } = openLocalWorkspaceDatabase(access.databaseUrl, access.claims);
  if (access.bootstrap === "owner") {
    await sql.transaction([...context(), sql`SELECT public.gw_crm_bootstrap_organization('New workspace')`]);
  }
  if (access.bootstrap === "member") {
    await sql.transaction([...context(), sql`SELECT public.gw_crm_join_organization()`]);
  }
  const [, , workspaces, properties, contacts, tasks] = await sql.transaction([
    ...context(),
    sql`SELECT w.id, w.name, m.role, u.email AS account_email,
        public.gw_workspace_manager() AS manager,
        public.gw_workspace_manager() OR m.can_create_projects = 1 AS can_create_project
      FROM public.workspaces w
      JOIN public.workspace_members m ON m.workspace_id = w.id
      JOIN public.app_users u ON u.id = m.user_id
      WHERE w.id = public.gw_active_workspace_id() AND m.user_id = public.gw_actor_user_id()`,
    sql`SELECT * FROM public.gw_crm_workspace_properties()`,
    sql`SELECT c.*, (
        SELECT string_agg(pc.property_id, ',' ORDER BY pc.property_id)
        FROM public.project_contacts pc WHERE pc.contact_id = c.id
      ) AS project_ids
      FROM public.contacts c
      WHERE c.user_id = public.gw_active_workspace_id()
      ORDER BY c.updated_at DESC, c.id`,
    sql`SELECT * FROM public.tasks
      WHERE user_id = public.gw_active_workspace_id()
      ORDER BY CASE WHEN status = 'Done' THEN 1 ELSE 0 END, due_date ASC NULLS LAST, created_at DESC`,
  ], { readOnly: true, isolationLevel: "RepeatableRead" });
  const workspace = workspaces[0];
  if (!workspace) return { status: 403 } as const;
  if (workspace.name === "New workspace" && workspace.manager === true) {
    const clerk = getLocalClerkManagement();
    if (clerk) {
      try {
        const organization = await clerk.organizations.getOrganization({ organizationId: access.claims.org_id });
        const [, , updated] = await sql.transaction([...context(),
          sql`SELECT public.gw_crm_sync_workspace_name(${organization.name}) AS changed`,
        ]);
        if (updated[0]?.changed) workspace.name = organization.name.trim().slice(0, 120);
      } catch { /* Workspace access is independent of the organization label. */ }
    }
  }
  if (typeof workspace.account_email === "string" && workspace.account_email.endsWith("@accounts.groundwork.invalid")) {
    await syncVerifiedProfile(access.databaseUrl, access.claims).catch(() => {});
  }
  const money = (amount: unknown) => {
    if (amount === null) return null;
    const value = Number(amount);
    if (!Number.isSafeInteger(value)) throw new Error("Monetary value exceeds the workspace UI range.");
    return value;
  };
  return { status: 200, data: {
    properties: properties.map(row => ({
      ...row, asking_price: money(row.asking_price), offer_price: money(row.offer_price),
      arv: money(row.arv), rehab_cost: money(row.rehab_cost),
    })),
    workspace: { id: workspace.id, name: workspace.name, role: workspace.role },
    contacts, tasks, workspaceManager: workspace.manager, canCreateProject: workspace.can_create_project,
  } } as const;
}


async function syncVerifiedProfile(databaseUrl: string, claims: WorkspaceClaims) {
  const clerk = getLocalClerkManagement();
  if (!clerk) return;
  const user = await clerk.users.getUser(claims.sub);
  const primary = user.emailAddresses.find(email => email.id === user.primaryEmailAddressId);
  if (!primary || primary.verification?.status !== "verified") return;
  const name = [user.firstName, user.lastName].filter(Boolean).join(" ");
  const { sql, context } = openLocalWorkspaceDatabase(databaseUrl, claims);
  await sql.transaction([...context(),
    sql`SELECT public.gw_crm_save_verified_profile(${name}, ${primary.emailAddress}, ${new Date().toISOString()})`,
  ]);
}
