# Groundwork RBAC and JWT claim contract

The local CRM verifies Clerk sessions on the server and uses Postgres row-level security (RLS) and current database grants to authorize requests. The workspace claim parser lives in [`web/src/server/auth/workspace-claims.ts`](../web/src/server/auth/workspace-claims.ts).

## Historical application reference

The `multi-tenant-document-analysis` prototype informed the original design. The earlier review found a restricted `app_user` role and transaction-local verified Clerk claims, with RLS absent from its `projects` table at the time. Groundwork tests direct reads of tenant-owned tables and project child tables.

## Identity and tenant model

- One Clerk user represents one global Groundwork account. `app_users.clerk_user_id` maps it to a stable Groundwork user ID.
- One Clerk Organization represents one Groundwork workspace. `workspaces.clerk_org_id` is unique and maps the active Organization to the stable workspace ID.
- A system admin is a global user and needs no workspace. Workspace routes require an active Organization.
- Postgres holds the authoritative workspace memberships and project grants. Clerk membership metadata carries the Groundwork role and version used in the session claims.

## Session claims

The server accepts Clerk **session JWTs**. It uses the signed `sub` and `sid` and reads the active Organization from either `org_id` and `org_role` or the compact `o.id` and `o.rol` fields. Groundwork's session token configuration adds these custom claims.

```json
{
  "gw_wid": "{{org.public_metadata.gw_workspace_id}}",
  "gw_wr": "{{org_membership.public_metadata.gw_role}}",
  "gw_mv": "{{org_membership.public_metadata.gw_version}}",
  "gw_sa": "{{user.public_metadata.gw_system_admin}}",
  "gw_uv": "{{user.public_metadata.gw_version}}"
}
```

The normal workspace path requires `gw_wid`, a recognized `gw_wr`, and positive integer versions. The local workspace path treats a missing, null, or empty `gw_uv` as version 1 and still checks it against Postgres. When workspace claims cannot be parsed, the local CRM can use the bootstrap path below. Platform routes require an explicit positive integer `gw_uv` and boolean `gw_sa: true`. Groundwork publishes role metadata from the backend. Keep secrets, customer data, and detailed project grants out of the session claims. [Session claims](https://clerk.com/docs/guides/sessions/session-tokens), [customization](https://clerk.com/docs/guides/sessions/customize-session-tokens), [available shortcodes](https://clerk.com/docs/guides/sessions/jwt-templates)

Clerk's Organization role governs Clerk Organization permissions. Groundwork evaluates `gw_wr` against the database membership for its `owner`, `admin`, and `member` roles. Project roles (`owner`, `admin`, `contributor`, `viewer`), specialties (`agent`, `contractor`, `financing`, `analyst`), and grants live in Postgres.

## Server authorization sequence

1. Verify the Clerk session JWT on the server with the configured origin. The local CRM reads a bearer token from API requests or the Clerk session cookie. Token claims can inform authorization only after verification.
2. Pass the verified claims to Postgres as transaction-local settings. `gw_actor_user_id()` resolves `sub` through `app_users.clerk_user_id` and checks the current user authorization version.
3. For workspace data and actions, including `/api/data`, `/team`, and `/api/team/*`, require an active Organization. Postgres matches the workspace ID and Clerk Organization ID, then checks the actor's active membership, role, and membership version.
4. For project pages under `/projects/[id]` and the project and property APIs, check visibility in the resolved workspace. Apply the current project role and grants or the workspace-manager override for the requested action.
5. For `/admin` and `/api/admin/delete`, use the dedicated platform path. Postgres checks the signed admin claim against the current user record and authorization version. The audited dashboard and deletion functions can run for a system admin without workspace membership.

## Workspace bootstrap and role synchronization

On the bootstrap path, the CRM derives initial version-1 workspace claims from the verified Clerk Organization role. A Clerk Organization admin can bootstrap a new owner workspace. A Clerk Organization member can join an existing matching workspace. The database functions constrain provisioning and normal workspace access still requires a matching active membership. A removed member can return through the session recovery path after the server verifies a fresh Clerk membership created after the recorded removal.

Workspace role changes and removals update Postgres and record an audit event in the same transaction. The request handler then publishes changed role metadata to Clerk or attempts to remove the Clerk membership. Organizations listed in `GROUNDWORK_LOCAL_PROTECTED_CLERK_ORGS` are protected from these Clerk-side changes. Postgres rejects stale role/version claims or removed memberships even if a Clerk update failed. When the workspace load returns 403, the client can call `POST /api/team/session` to republish the eligible membership projection and retry with a fresh token. [Force refresh](https://clerk.com/docs/guides/sessions/force-token-refresh)

## Scope of claims

Do not put a list of projects or per-project permissions in the JWT. A user can belong to many projects, and project grants can change independently of a workspace role. The token identifies the active workspace and its role; Postgres checks the requested project's current access. This also keeps the claim payload small and supports immediate project revocation.

## Authorization regression checks

- Missing, expired, invalid-signature, wrong-origin, or wrong-Organization token is denied.
- A workspace role downgrade, member removal, and system-admin revocation deny an already-issued token before it refreshes.
- Switching organizations changes the active workspace claim; an old workspace URL cannot read another workspace's data.
- A project member sees only assigned projects; changing or removing a project grant takes effect on the next request.
- A user in two workspaces can switch between them without duplicating the account.
- A system admin can reach platform routes without belonging to a workspace and cannot enter a tenant route without a valid tenant context.

## Database isolation layer

Migration `0002_groundwork_rls.sql` introduced RLS and the restricted `groundwork_app` group. Migration `0005_crm_task_writes.sql` added `groundwork_crm_app`, which inherits `groundwork_app`. The local connection uses `groundwork_runtime_local` and checks that it can use the CRM group and that RLS is active. Keep the login separate from table ownership and roles with `BYPASSRLS`. The server sets verified claim values using `set_config(..., true)` in the same transaction as the queries.

Project child tables have their own policies. Migration `0003_project_read_permissions.sql` narrowed direct reads of sensitive columns and project child rows. Later migrations added action-specific policies, grants, and database functions for CRM writes and permission-aware property and financial reads. Migration `0015_crm_system_admin.sql` added the audited cross-workspace functions `gw_crm_admin_snapshot` and `gw_crm_admin_delete`.

From `web/`, run `node tests/test-rls-isolation.mjs` to check isolation and permitted actions under the restricted database roles. The [README](../README.md#checks) lists the full local regression command.
