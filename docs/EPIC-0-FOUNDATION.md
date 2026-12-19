# Epic 0 — architecture and migration foundation

Status: **Private Clerk/Neon staging Site deployed; the user has loaded a signed-in empty workspace; full authorization checks and app data migration remain pending**. The published Groundwork CRM still uses D1 and custom authentication. See `PROJECT-STATUS.md` for the current handoff.

## Decisions recorded

- Create a dedicated Groundwork project in the user's Neon subscription.
- Create a dedicated Groundwork application in the user's Clerk subscription.
- Use RBAC with Clerk session JWT claims for the active workspace role and a Postgres version check for immediate revocation. Project grants remain in Postgres. The exact claim and server-check sequence is in `RBAC-JWT-CONTRACT.md`.
- Clerk supplies identity and sessions; a Clerk user ID maps to one stable Groundwork user ID, and a Clerk Organization maps to one Groundwork workspace.
- A lead becomes an acquisition deal; a closed acquisition creates a rehab project. One property record carries from deal to project.
- Preserve the current Site and D1 database while developing and validating a separate staging version.

## Verified constraints in today's application

| Area | Current state | Epic 0 response |
| --- | --- | --- |
| Sites audience | Owner-only custom access. Customers cannot sign up through this audience. | Prove protected Clerk routes on staging, then choose public Sites access or another host for launch. Do not open the current app before guards pass. |
| Data store | 18 D1 tables and roughly 25 application modules that query D1 directly. | Use a parallel Postgres schema; move queries only after a connected staging database is available. |
| Tenancy | `workspace_members` uniquely limits each user to one workspace. Several `user_id` columns actually contain a workspace ID. | Postgres membership is unique by `(workspace_id, user_id)`; retain legacy column names during the first copy, then rename with the product-model migration. |
| Deal/project model | A `properties` row currently acts as both deal and project. | Copy every row intact first. Later split deals from projects; `Closed` rows are candidates for projects but require confirmation because no acquisition close date is stored. |
| Passwords | Groundwork stores a custom peppered PBKDF2 hash. | Preserve local account records and IDs. Use verified account activation/password reset when linking existing users to Clerk; this custom digest is not equivalent to [Clerk's supported plain PBKDF2 import format](https://clerk.com/docs/reference/backend/user/create-user). |
| Encrypted settings | RentCast, Realie, and Resend keys are encrypted in D1 using the same runtime encryption secret. | Preserve ciphertext and the encryption secret through the copy; validate decryption in staging without exposing values. |
| Audit | No append-only audit table exists yet. | The Postgres staging schema adds `audit_events`; sensitive writes will use a server-only writer that omits passwords, tokens, and API keys. |

The query conversion is material: 25 modules use D1, 20 calls rely on D1 batches, and seven checks read D1's `meta.changes`. The central data route also uses SQLite's `json_each`, `group_concat`, and `INSERT OR IGNORE`. These are tracked conversion points, not syntax that can be copied into Postgres unchanged.

## Staging artifacts prepared

- `db/pg-schema.ts`: mirror of all 18 D1 tables, plus nullable Clerk user and Organization IDs, nullable workspace slug, multi-workspace membership constraint, authorization versions, and audit events. Monetary integers use Postgres `bigint` with JavaScript `bigint` values to preserve D1's 64-bit range. The application data layer will need explicit formatting/serialization at its boundaries.
- `drizzle.pg.config.ts` and `drizzle-postgres/`: generated PostgreSQL migration, separate from live D1 migrations. An audit trigger rejects updates and deletes.
- `scripts/epic0/verify-schema-mirror.py`: confirms every current D1 column has a Postgres destination.
- `scripts/epic0/test-postgres-migration.mjs`: applies all migrations to in-memory Postgres and checks multi-workspace membership, 64-bit money, Clerk Organization uniqueness, authorization versions, and audit immutability.
- `drizzle-postgres/0002_groundwork_rls.sql` and `scripts/epic0/test-rls-isolation.mjs`: enable RLS on all 19 tables, grant a restricted NOLOGIN role read access only where policies allow, and test direct-query isolation for projects and child rows. The `groundwork_runtime_staging` login inherits the restricted role for the staging read path. Writes remain denied until the Clerk-backed mutation layer is implemented and tested.
- `scripts/epic0/migrate-postgres-from-stdin.mjs`: runs migrations using a connection string passed via hidden stdin rather than a repository file or shell argument.
- `docs/RBAC-JWT-CONTRACT.md`: claim names, role mapping, server authorization order, and revocation tests.
- `lib/rbac-claims.ts` and `scripts/epic0/test-rbac-claims.mjs`: pure server claim checks and tests for wrong tenant, stale role, revoked membership, and platform-admin version changes. The helper must only receive claims from a Clerk-verified session.
- `scripts/epic0/inventory-d1.py`: read-only aggregate counts and relationship checks for a local SQLite export; it prints no personal or secret field values.
- `scripts/epic0/clerk-neon-worker.ts` and `clerk-react-smoke.tsx`: isolated SDK bundle probes. These are not imported into the live app.

## Migration sequence

1. **Create staging services.** The dedicated Neon project, isolated branch, Clerk development application, and private staging Site are ready. Their hosted runtime values are configured in the staging Site, outside Git.
2. **Run the Postgres migration.** The initial migration is installed on the isolated Neon staging branch. Sites' D1 migration pipeline does not run Postgres migrations.
3. **Inventory D1.** A read-only inventory and 15 relationship checks passed on 2026-12-18. Repeat immediately before cutover. The current Sites tool exposes 25-row pages with an offset ceiling of 10,000, so a larger final dataset may require a different bulk-export method.
4. **Copy data without changing IDs.** A rehearsal copy of all 20 current rows into the isolated Neon branch passed. Parent tables were inserted before children; encrypted settings and legacy password hashes were copied as stored. Every source column of every row matched after the copy. Repeat after a controlled write freeze and preserve a stable local-to-Clerk user ID mapping.
5. **Prove authentication.** The user reported a successful browser sign-in, Organization setup, and empty workspace load. Record automated backend token validation, verified-email account linking, workspace switching, role revocation, and denied cross-tenant access before replacing legacy password use.
6. **Move the app data layer.** Convert parameter placeholders and SQLite-only SQL (`json_each`, `group_concat`, `INSERT OR IGNORE`); verify transaction behavior, project permissions, imports, deletion cascades, and error paths on staging.
7. **Rehearse cutover.** Freeze writes in a controlled window, take a final export, replay it to Neon, reconcile again, then switch a staging deployment. Keep D1 intact for rollback and account for any writes made after cutover.
8. **Product-model migration.** After the data-store and identity cutover, create explicit lead/deal/project records and map legacy rows by stage. Preserve all tasks, analysis, costing, team assignments, and property enrichment.

## Acceptance gates

- Schema mirror and migrations apply cleanly to Neon staging. **Passed:** 19 public tables, the append-only audit trigger, the Clerk Organization mapping, and authorization-version columns were verified on the staging branch; the main branch remains empty. The generated SQL also passes an in-memory Postgres test. A direct-query RLS test checks a restricted app role, no-context denial, project child isolation, wrong tenant, stale authorization versions, and denied writes.
- Every source table count matches the imported table count, and orphan checks are zero or have reviewed remediations. **Rehearsal passed:** 20 of 20 rows matched across 18 tables, with zero source orphan or duplicate checks.
- Existing users can activate Clerk accounts without losing workspaces, roles, or projects.
- Role downgrades and member removals deny existing tokens immediately through the Postgres authorization-version check.
- A user in multiple workspaces can switch safely; a user outside a workspace cannot read or mutate its data.
- Project permissions, imports, costing, analysis, and admin deletions pass staging integration checks.
- The public entry path is indexable, while authenticated data routes fail closed for anonymous visitors.
- Cutover and rollback are rehearsed using a copy of production data before a live switch.

## Staging service record

- Neon project: `Groundwork` (`raspy-pine-10318153`), database `groundwork`, Oregon region.
- Staging branch: `epic-0-staging` (`br-raspy-sound-af9drmmm`). It has 19 public tables (18 legacy destinations plus `audit_events`), the `audit_events_append_only` trigger, RBAC mapping/version columns, and the RLS migration. All 19 tables have RLS enabled; 14 have explicit read policies. The second RLS migration narrows column grants and project action reads. The five legacy authentication/configuration tables have no app-role policy. `groundwork_app` is NOLOGIN/NOBYPASSRLS; `groundwork_runtime_staging` is a separate read-only login that inherits it and is also NOBYPASSRLS. Direct queries with that login and no claims returned zero workspace, property, task, analysis, costing, and audit rows. `email_settings` is denied at the privilege layer. Neon's automatic current/future `SELECT` grants on the read-only login were revoked, so it inherits only the explicit `groundwork_app` grants.
- Main branch: `main` (`br-twilight-rain-afdwhgel`). It has zero public tables. The published Site still uses D1.
- Credentials are not stored in this repository. Apply later Postgres migrations only after selecting the intended branch and verifying its target. The RLS migration was applied as one Neon staging transaction and entered in the Drizzle migration journal with its source hash; the local Drizzle CLI could not reach Neon over its WebSocket connection in this sandbox, even when there were no unapplied migrations. The SQL itself passed PGlite and applied successfully through Neon.

## Live D1 inventory snapshot

On 2026-12-18, a read-only paged scan of the published Site found 18 tables, 20 total rows, and no truncated values. It found three users, one workspace, two workspace memberships, one property in `New lead`, one task, and two project memberships. The remaining rows are one session, six rate-limit records, one email setting, one RentCast setting, and one Realie setting. Fifteen relationship checks found zero orphan or duplicate records. This is a point-in-time count; it must be repeated before any final copy or cutover. The scan did not print personal data or secret fields.

The 20 rows were copied through a single transaction into `epic-0-staging`, with no intermediate export file. A second read compared every original D1 column against its Neon counterpart and found zero differences. The legacy session and rate-limit rows are retained for reconciliation, but the Clerk-backed app must not authenticate with them. Neon `main` and the published Site were not changed by this copy.

## Remaining blockers

- A real signed-in workspace has loaded in the user's browser, but the full negative authorization, role-change, multi-user, and account-linking acceptance checks have not been recorded. The RLS functions trust only transaction-local values set after server verification; arbitrary SQL access to the runtime login must never be exposed.
- The paged Sites read path worked for today's 20-row dataset. Before final cutover, verify table sizes remain within its pagination limit or obtain a bulk-export path, then repeat the copy after the write freeze.
- The existing CRM has restricted Site access and still uses D1 and custom authentication. Multi-user access, the full data-layer migration, and a pre-production hosting plan remain pending.

Epic 0 has deployed only to its separate private staging Site. It has not cut over or redeployed the existing Groundwork CRM.

## Service setup needed for the connected proof

- The Neon project and staging branch are ready. The staging runtime must use a separate NOBYPASSRLS login granted `groundwork_app`, never the schema owner. Keep its connection string in secret storage. Every request must set the verified Clerk claim values within the same transaction as its data queries; pooled connections must not use session-persistent claim settings.
- The dedicated Groundwork Clerk development application is connected. The staging read route uses `CLERK_PUBLISHABLE_KEY`, the public PEM `CLERK_JWT_KEY`, an exact `APP_ORIGIN`, and the restricted `DATABASE_URL`. Its isolated older bundle probe still mentions `CLERK_SECRET_KEY`; the deployed read route does not require that secret. Keep credentials in hosted secret storage, never Git.
- The staging URL is known, and the user has reported a working browser session and empty workspace. Record repeatable signed-in and denied-access tests before treating the integration as complete.

## Runtime role provisioning rule

Create a dedicated NOBYPASSRLS login for the staging or production runtime, then grant it membership in `groundwork_app`. If created with Neon `read_only` access, immediately run the following as the schema owner with the correct runtime role and owner names:

```sql
REVOKE SELECT ON ALL TABLES IN SCHEMA public FROM <runtime_role>;
ALTER DEFAULT PRIVILEGES FOR ROLE <schema_owner> IN SCHEMA public
  REVOKE SELECT ON TABLES FROM <runtime_role>;
GRANT groundwork_app TO <runtime_role>;
```

The live staging login is `groundwork_runtime_staging`; the direct and default grants above were removed on `epic-0-staging`. Future migrations must enable RLS and add a deliberate policy before granting table access. The runtime role has no direct grant on integration secret tables and no column grant for legacy password hashes or financial property fields. The migration test compares the count of all public tables to RLS-enabled tables so a new unprotected table fails the gate.

## First Clerk/Neon staging slice

- Private Site: `Groundwork Epic 0 Staging` (`appgprj_6b2653a1b390819186f7dfb3ad9aaff3`), [staging sign-in](https://groundwork-epic0-staging-2026.flutedsequoia4.chatgpt.site/epic0). Its live version 13 uses source commit `079e1adf9413776e01f7a04c7e95adc29d829042`; the active local checkout has since moved to this repository. The published D1 CRM remains a separate Site.
- `EPIC0_STAGING_ENABLED=1` gates `/epic0` and `/api/epic0/session`. Clerk's public verification key, publishable key, exact origin, and a secret Neon URL for `groundwork_runtime_staging` are configured only on this private Site.
- The API verifies the Clerk session and active Organization, then sets claims with transaction-local `set_config` in one read-only Neon transaction. It checks the database role and the current Postgres authorization versions before returning basic project rows. It never uses the D1 session.
- TypeScript and the Sites build passed. The project-claim parser and RLS isolation tests passed. A read-only Neon transaction confirmed that transaction-local settings reach subsequent queries.
- The user reported signing in with Google, creating an Organization, and loading a workspace with no projects; the page permits that empty state. These results were not independently repeated with an automated browser test. Organization switching, revocation, and complete onboarding/Clerk-to-Neon provisioning remain acceptance work.
