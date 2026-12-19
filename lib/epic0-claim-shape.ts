// Structural claim check only; call after Clerk verifies the JWT.
type WorkspaceRole = "owner" | "admin" | "member";
export type WorkspaceClaims = {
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


// Staging bootstrap for a new Clerk Organization before metadata publishing is
// implemented. Native org_id/org_role remain signed JWT claims; Postgres must
// contain the matching active membership at authorization version 1.
export function parseBootstrapClaims(value: unknown): WorkspaceClaims | null {
  if (!value || typeof value !== "object") return null;
  const claims = value as Record<string, unknown>;
  const customKeys = ["gw_wid", "gw_wr", "gw_uv", "gw_mv"];
  if (customKeys.some(key => claims[key] !== undefined && claims[key] !== null && claims[key] !== "")) return null;
  if (typeof claims.sub !== "string" || !claims.sub) return null;
  if (typeof claims.org_id !== "string" || !claims.org_id) return null;
  const role = claims.org_role === "org:admin" ? "owner" : claims.org_role === "org:member" ? "member" : null;
  if (!role) return null;
  return { sub: claims.sub, org_id: claims.org_id, gw_wid: claims.org_id,
    gw_wr: role, gw_uv: 1, gw_mv: 1 };
}
