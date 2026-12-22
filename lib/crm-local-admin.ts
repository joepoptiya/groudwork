import { getLocalSession, openLocalWorkspaceDatabase } from "./crm-local-workspace";

export async function getLocalAdminDatabase(request?: Request) {
  const session = await getLocalSession(request);
  if (session.status !== 200) return { status: session.status } as const;
  const { sub, gw_sa, gw_uv } = session.verified;
  if (typeof sub !== "string" || gw_sa !== true || typeof gw_uv !== "number" ||
      !Number.isSafeInteger(gw_uv) || gw_uv < 1) return { status: 403 } as const;
  return { status: 200, ...openLocalWorkspaceDatabase(session.databaseUrl, { sub, gw_uv, gw_sa }) } as const;
}
