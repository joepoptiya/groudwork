import assert from "node:assert/strict";
import { verifiedSystemPrincipal, verifiedWorkspacePrincipal } from "../../lib/rbac-claims.ts";

const account = { id: "u1", clerkUserId: "clerk_u1", isSystemAdmin: false, authzVersion: 1 };
const workspace = { id: "w1", clerkOrgId: "org_w1" };
const membership = { userId: "u1", workspaceId: "w1", role: "admin", status: "active", authzVersion: 1 };
const claims = { sub: "clerk_u1", org_id: "org_w1", gw_wid: "w1", gw_wr: "admin", gw_mv: 1, gw_uv: 1, gw_sa: false };

assert.deepEqual(verifiedWorkspacePrincipal(claims, account, workspace, membership), { userId: "u1", workspaceId: "w1", role: "admin" });
assert.equal(verifiedWorkspacePrincipal({ ...claims, org_id: "org_other" }, account, workspace, membership), null);
assert.equal(verifiedWorkspacePrincipal({ ...claims, gw_wid: "w2" }, account, workspace, membership), null);
assert.equal(verifiedWorkspacePrincipal({ ...claims, gw_wr: "owner" }, account, workspace, membership), null);
assert.equal(verifiedWorkspacePrincipal({ ...claims, gw_mv: "1" }, account, workspace, membership), null);
assert.equal(verifiedWorkspacePrincipal(claims, account, workspace, { ...membership, status: "revoked" }), null);
assert.equal(verifiedWorkspacePrincipal(claims, account, workspace, { ...membership, authzVersion: 2 }), null);
assert.equal(verifiedWorkspacePrincipal(claims, { ...account, authzVersion: 2 }, workspace, membership), null);
assert.equal(verifiedWorkspacePrincipal(claims, account, workspace, { ...membership, userId: "other" }), null);

const system = { ...account, isSystemAdmin: true };
const systemClaims = { sub: "clerk_u1", gw_sa: true, gw_uv: 1 };
assert.deepEqual(verifiedSystemPrincipal(systemClaims, system), { userId: "u1" });
assert.equal(verifiedSystemPrincipal({ ...systemClaims, gw_uv: 0 }, system), null);
assert.equal(verifiedSystemPrincipal(systemClaims, { ...system, isSystemAdmin: false }), null);
assert.equal(verifiedSystemPrincipal({ ...systemClaims, sub: "another_user" }, system), null);

console.log("Verified workspace/system claims reject stale roles, revoked membership, wrong tenant, and malformed versions.");
