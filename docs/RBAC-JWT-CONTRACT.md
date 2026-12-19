# Groundwork RBAC and JWT claim contract

Status: **Epic 0 design and staging schema**. The published D1 app still uses its existing authentication. This contract becomes active only with the Clerk and Neon staging app.

## Existing application reference

The user supplied the `multi-tenant-document-analysis` prototype as a reference. Its live `neondb` database uses a restricted `app_user` role and transaction-local verified Clerk claims, but direct `projects` reads bypass tenant filtering because that table lacks RLS. Groundwork adds RLS to every tenant-owned table and tests direct reads of project child tables. The prototype itself was not modified.

## Identity and tenant model

- One Clerk user represents one global Groundwork account. `app_users.clerk_user_id` maps it to a stable Groundwork user ID.
- One Clerk Organization represents one Groundwork workspace. `workspaces.clerk_org_id` is unique and maps the active Organization to the stable workspace ID.
- A system admin is a global user and needs no workspace. Workspace routes require an active Organization.
- Workspace membership and project access are Groundwork records in Postgres. Clerk membership metadata is a compact projection used to mint claims, not an independent permission editor.

## Session claims

Use Clerk's **session JWT**, not a separate custom JWT template. Clerk supplies signed `sub`, `sid`, and the active Organization's `org_id` and `org_role` claims. Groundwork adds only these small claims in the session token configuration:

```json
{
  "gw_wid": "{{org.public_metadata.gw_workspace_id}}",
  "gw_wr": "{{org_membership.public_metadata.gw_role}}",
  "gw_mv": "{{org_membership.public_metadata.gw_version}}",
  "gw_sa": "{{user.public_metadata.gw_system_admin}}",
  "gw_uv": "{{user.public_metadata.gw_version}}"
}
```

`gw_wid` and `gw_wr` must be present for an active workspace; absent values deny workspace access. The app accepts only expected role values and positive integer versions; missing or malformed claims deny access. The backend alone writes the public metadata. The values are visible to the signed-in user, so no secrets, API keys, customer data, or detailed project grants belong in them. Clerk recommends keeping custom claims small because its cookie has limited space. [Session claims](https://clerk.com/docs/guides/sessions/session-tokens), [customization](https://clerk.com/docs/guides/sessions/customize-session-tokens), [available shortcodes](https://clerk.com/docs/guides/sessions/jwt-templates)

`org_role` controls Clerk Organization management. Groundwork uses `gw_wr` for application RBAC. In the initial mapping, workspace `owner` is Clerk `org:admin`; other workspace members can be Clerk `org:member` while Groundwork distinguishes `admin` and `member` with `gw_wr`. The existing project roles (`owner`, `admin`, `contributor`, `viewer`) and specialties (`agent`, `contractor`, `financing`, `analyst`) remain on `project_members`. Expanded role keys will follow the agreed permission matrix.

## Server authorization sequence

1. Verify the Clerk session JWT with Clerk's backend SDK and the configured origin. Never trust a decoded but unverified token or browser-supplied role.
2. Resolve `sub` to `app_users.clerk_user_id`. Deny if the account is missing. Compare `gw_uv` and `gw_sa` with `app_users.authz_version` and `is_system_admin` before platform-admin actions.
3. For `/app/:tenantId/*`, require `org_id`, `gw_wid`, and `gw_wr`. Load the workspace by stable ID or slug. Require its `clerk_org_id` to equal `org_id` and its ID to equal `gw_wid`.
4. Load that user's active `workspace_members` row. Require its role and `authz_version` to match `gw_wr` and `gw_mv`. Then evaluate the action against the server-side workspace permission matrix.
5. For a project resource, require its workspace ID to match the resolved workspace. Apply the server-side project permission matrix to the current `project_members` row and grants. Workspace override follows the agreed matrix.
6. Audit sensitive decisions and mutations. UI visibility may use claims as a hint; every API and server-rendered data read applies the same server authorization sequence.

The version comparison is deliberate. Clerk says updated custom claims may lag until the session token refreshes. When a role, membership, or system-admin grant changes, Groundwork increments the relevant Postgres `authz_version`, updates the matching Clerk metadata, and asks the client to refresh its token. A token with the old version is rejected immediately. If metadata synchronization fails, access stays denied until it is repaired. [Claim freshness](https://clerk.com/docs/guides/sessions/customize-session-tokens), [force refresh](https://clerk.com/docs/guides/sessions/force-token-refresh)

Onboarding and invitation acceptance must create the Postgres membership, map the Clerk Organization, and publish the initial role/version metadata before the user's first protected request. Provisioning stays pending until those steps reconcile. Role changes and removals write an audit event in the same Postgres transaction as the version change, then synchronize Clerk metadata through a retryable job.

## Scope of claims

Do not put a list of projects or per-project permissions in the JWT. A user can belong to many projects, and project grants can change independently of a workspace role. The token identifies the active workspace and its role; Postgres checks the requested project's current access. This also keeps the claim payload small and supports immediate project revocation.

## Required staging checks

- Missing, expired, invalid-signature, wrong-origin, or wrong-Organization token is denied.
- A workspace role downgrade, member removal, and system-admin revocation deny an already-issued token before it refreshes.
- Switching organizations changes the active workspace claim; an old workspace URL cannot read another workspace's data.
- A project member sees only assigned projects; changing or removing a project grant takes effect on the next request.
- A user in two workspaces can switch between them without duplicating the account.
- A system admin can reach platform routes without belonging to a workspace and cannot enter a tenant route without a valid tenant context.

## Database isolation layer

The staging migration `0002_groundwork_rls.sql` enables RLS on all 19 tables. `groundwork_app` is a NOLOGIN, NOBYPASSRLS role; the eventual runtime login must inherit it and must not own tables or have BYPASSRLS. Security-definer helpers verify the current Clerk user mapping, authorization versions, active Organization mapping, and workspace membership against Postgres before tenant rows become visible. Project child policies call the project-visibility helper directly; foreign keys do not propagate RLS. Legacy password/session tables have no app-role grants. The app role has SELECT only; writes require a later migration with action-specific policies after the server RBAC routes exist. Platform-admin reads across workspaces also require a separate, audited service path; a system-admin claim alone does not bypass tenant RLS on workspace tables. Set claim values with `set_config(..., true)` inside the same transaction as queries, only after verifying the Clerk JWT.

Run `node scripts/epic0/test-rls-isolation.mjs` to test direct reads as the restricted role. This is defense in depth: route handlers must still enforce the permission matrix for each action.

The follow-up migration `0003_project_read_permissions.sql` narrows direct table grants. The runtime role cannot select `password_hash`, offer/underwriting columns on `properties`, or integration ciphertext. Contacts, tasks, team rows, analysis, and costing each require the relevant project read grant; a project viewer without those grants sees only the basic project row. Full financial and property detail reads will need dedicated, permission-aware server queries before the app data layer moves to Neon.
