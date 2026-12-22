# Run the Clerk–Neon staging slice locally

This starts only the Epic 0 proof at `/epic0`. It does not publish a Site or change the D1 CRM. Use the Groundwork **Clerk development** instance and the Neon **epic-0-staging** branch. The Neon URL must authenticate as `groundwork_runtime_staging`, not the schema owner.

## One-time setup

1. In this repository, switch to `working`: `git switch working`.
2. Use Node 22.13 or newer and pnpm 11.25.0. Run `pnpm install --frozen-lockfile` from the repository root.
3. Open the root `.dev.vars` file. It is ignored by Git. Keep `EPIC0_STAGING_ENABLED="1"`, `APP_ORIGIN="http://localhost:5173"`, and `EPIC0_DATABASE_ROLE="groundwork_runtime_staging"`.
4. In the Groundwork Clerk **development** instance, open **API Keys**. Copy the **Publishable key** into `CLERK_PUBLISHABLE_KEY`. Open **Show JWT public key → PEM Public Key** and copy it into `CLERK_JWT_KEY`. The public PEM may be entered as a quoted multiline value. See [Clerk's verification key guide](https://clerk.com/docs/reference/backend/verify-token).
5. In the Groundwork Neon project's **Connect** dialog, select branch `epic-0-staging`, database `groundwork`, and role `groundwork_runtime_staging`. Copy the connection URL into `DATABASE_URL`. See [Neon's connection guide](https://neon.com/docs/serverless/serverless-driver). Replace the empty quoted values in `.dev.vars`; do not put these values in a tracked file or shell history. The API does not use `CLERK_SECRET_KEY`.
6. In the Clerk development instance, ensure the account you will use belongs to an Organization with the Groundwork session claims described in [RBAC-JWT-CONTRACT.md](RBAC-JWT-CONTRACT.md). A new Organization owner can use the staging bootstrap path. Existing workspace claims must match the records and authorization versions in Neon.

## Start and check

1. Run `pnpm dev` from the repository root.
2. Open `http://localhost:5173/epic0` in a browser. Sign in with the Clerk development account and select its Organization.
3. Confirm that the workspace overview loads and that a workspace with no projects shows **Your workspace is ready** and **There are no projects yet**. The `/api/epic0/session` request should return `200` with `projects: []` for that account.
4. Select **Sign out** in the workspace sidebar. The Clerk sign-in screen should return at `/epic0`; reopening the route should remain signed out.
5. In a private window, `http://localhost:5173/api/epic0/session` without a bearer token should return `401`. A missing or incorrect credential should fail closed; the page will not load workspace data.
6. Stop the server with Ctrl+C. Run `pnpm build` and `node scripts/epic0/test-staging-claims.mjs` after code changes to this slice.

The local browser must use `localhost:5173`, exactly matching `APP_ORIGIN`. If the port changes, change `APP_ORIGIN` to the actual origin and restart the server. A `503` from the API with “Staging integration is not configured” means one of `APP_ORIGIN`, `CLERK_JWT_KEY`, `DATABASE_URL`, or `EPIC0_DATABASE_ROLE` is missing. A `403` after sign-in usually means the active Organization or Groundwork claims do not match the staging data. Do not use production Clerk or Neon credentials to resolve it.

The staging bootstrap can create a workspace and owner mapping in `epic-0-staging` when a signed-in Organization owner first opens it. Use an appropriate staging account; this is not a disposable local database.
