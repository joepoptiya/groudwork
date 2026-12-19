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

