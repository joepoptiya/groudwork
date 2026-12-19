// Call these helpers only after Clerk has verified the session JWT. The rows
// passed here must be loaded from Postgres for the resource being requested.
export type VerifiedClaims = Record<string, unknown>;
export type WorkspaceRole = "owner" | "admin" | "member";

export type AccountGrant = {
  id: string;
  clerkUserId: string;
  isSystemAdmin: boolean;
  authzVersion: number;
};

export type WorkspaceGrant = {
  id: string;
  clerkOrgId: string;
};

export type MembershipGrant = {
  userId: string;
  workspaceId: string;
  role: WorkspaceRole;
  status: string;
  authzVersion: number;
};

const positiveVersion = (value: unknown): value is number =>
  typeof value === "number" && Number.isSafeInteger(value) && value > 0;

export function verifiedSystemPrincipal(
  claims: VerifiedClaims,
  account: AccountGrant,
): { userId: string } | null {
  if (claims.sub !== account.clerkUserId) return null;
  if (!account.isSystemAdmin || claims.gw_sa !== true) return null;
  if (!positiveVersion(claims.gw_uv) || claims.gw_uv !== account.authzVersion) return null;
  return { userId: account.id };
}

export function verifiedWorkspacePrincipal(
  claims: VerifiedClaims,
  account: AccountGrant,
  workspace: WorkspaceGrant,
  membership: MembershipGrant,
): { userId: string; workspaceId: string; role: WorkspaceRole } | null {
  if (claims.sub !== account.clerkUserId) return null;
  if (claims.org_id !== workspace.clerkOrgId || claims.gw_wid !== workspace.id) return null;
  if (membership.userId !== account.id || membership.workspaceId !== workspace.id || membership.status !== "active") return null;
  if (claims.gw_wr !== membership.role) return null;
  if (!positiveVersion(claims.gw_uv) || claims.gw_uv !== account.authzVersion) return null;
  if (!positiveVersion(claims.gw_mv) || claims.gw_mv !== membership.authzVersion) return null;
  return { userId: account.id, workspaceId: workspace.id, role: membership.role };
}
