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

function organizationClaims(claims: Record<string, unknown>): { id: string; role: string | null } | null {
  const compact = claims.o && typeof claims.o === "object" ? claims.o as Record<string, unknown> : null;
  const id = typeof claims.org_id === "string" ? claims.org_id : compact?.id;
  const role = typeof claims.org_role === "string" ? claims.org_role : compact?.rol;
  return typeof id === "string" && id
    ? { id, role: typeof role === "string" ? role : null }
    : null;
}

// This only validates shape. The caller must first authenticate the JWT with Clerk.
export function parseWorkspaceClaims(value: unknown): WorkspaceClaims | null {
  if (!value || typeof value !== "object") return null;
  const claims = value as Record<string, unknown>;
  if (typeof claims.sub !== "string" || !claims.sub) return null;
  const organization = organizationClaims(claims);
  if (!organization) return null;
  if (typeof claims.gw_wid !== "string" || !claims.gw_wid) return null;
  if (claims.gw_wr !== "owner" && claims.gw_wr !== "admin" && claims.gw_wr !== "member") return null;
  if (!positiveVersion(claims.gw_uv) || !positiveVersion(claims.gw_mv)) return null;
  return { sub: claims.sub, org_id: organization.id, gw_wid: claims.gw_wid,
    gw_wr: claims.gw_wr, gw_uv: claims.gw_uv, gw_mv: claims.gw_mv } as WorkspaceClaims;
}


// Staging bootstrap for a new Clerk Organization before metadata publishing is
// implemented. Native organization claims remain signed JWT claims; Postgres must
// contain the matching active membership at authorization version 1.
export function parseBootstrapClaims(value: unknown): WorkspaceClaims | null {
  if (!value || typeof value !== "object") return null;
  const claims = value as Record<string, unknown>;
  if (typeof claims.sub !== "string" || !claims.sub) return null;
  const organization = organizationClaims(claims);
  if (!organization) return null;
  // Clerk's compact v2 `o.rol` omits the `org:` prefix used by v1 `org_role`.
  const role = organization.role === "org:admin" || organization.role === "admin" ? "owner"
    : organization.role === "org:member" || organization.role === "member" ? "member" : null;
  if (!role) return null;
  return { sub: claims.sub, org_id: organization.id, gw_wid: organization.id,
    gw_wr: role, gw_uv: 1, gw_mv: 1 };
}
