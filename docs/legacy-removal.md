# Legacy removal inventory

The starting branch was `main` at `b3bcd7d167da3136a446e5d6c0344102f8147267`, tracking `origin/main` with a clean working tree. Work continues on `codex/remove-legacy`. There was nothing to snapshot.

References below use starting-commit line numbers. The reference search covered tracked source, configuration, documentation, test scripts, generated URL patterns, and dependency metadata. No webhook or scheduled-job handler was found in the checkout. Hosted settings and traffic were outside this audit.

## Baseline checks

| Check | Result |
| --- | --- |
| TypeScript | Passed with `pnpm --config.verify-deps-before-run=ignore exec tsc --noEmit`. No package script. |
| ESLint | Passed with `pnpm --config.verify-deps-before-run=ignore lint --max-warnings=0`. |
| Clerk session | `node scripts/crm/test-clerk-session.mjs` passed using signed test sessions. No package test script. |
| Workspace claims | `node scripts/crm/test-workspace-claims.mjs` passed. |
| Postgres migration, RLS isolation, workspace bootstrap | Skipped. Each test executes checked-in migrations in an in-memory PGlite database. |
| Production build | Default Turbopack build failed because its CSS worker could not bind a local port in the sandbox. |
| Webpack production build | Passed with `pnpm --config.verify-deps-before-run=ignore build --webpack`. |
| pnpm dependency preflight | Plain `pnpm exec` and `pnpm lint` stopped at an attempted automatic reinstall. Registry fetch failed and pnpm refused the noninteractive modules-directory purge. The command-line `verify-deps-before-run=ignore` setting runs checks with the existing modules. |
| Migration execution and generation | Skipped under task constraints. |

## Candidates

| Path | Why it looks legacy | References found (file:line) | External callers possible? | Enforces access? | Holds data? | REMOVE or KEEP | Reason |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `drizzle/` | Retired database history | `drizzle/meta/_journal.json:3`; `scripts/crm/verify-schema-mirror.py:8`; `README.md:38`; `docs/PROJECT-STATUS.md:30` | Historical checkout users | No active enforcement | SQL and schema snapshots | REMOVE | Journal declares SQLite. Only the retired comparison and historical docs reference it. Both active Drizzle configs target Postgres. |
| `scripts/crm/inventory-d1.py` | D1 export inventory | `scripts/crm/inventory-d1.py:2,42,62` | Manual historical use possible | No | Reads a supplied export | REMOVE | Standalone retired SQLite report with no remaining workflow or caller. |
| `scripts/crm/verify-schema-mirror.py` | Compares retired snapshots with Postgres | `scripts/crm/verify-schema-mirror.py:8–12`; `docs/PROJECT-STATUS.md:17` (historical check) | Manual historical use possible | No | Reads schema snapshots | REMOVE | Depends on retired SQLite history. |
| `.gitignore` retired runtime entries | Vinext, Wrangler and Sites state | `.gitignore:15,34–36` | No | No | No | REMOVE | No corresponding tracked tooling or local artifacts. Keep local environment and key ignores. |
| `eslint.config.mjs` retired runtime ignores | Vinext, Wrangler and Sites | `eslint.config.mjs:10–12` | No | No | No | REMOVE | Obsolete tool exclusions. |
| `tsconfig.json` retired runtime exclusions | Removed examples and runtime directories | `tsconfig.json:44,46–48` | No | No | No | REMOVE | Retired D1 examples and obsolete tool exclusions have no matching sources. |
| `README.md` database history paragraph | Advertises retired migration files | `README.md:38` | Readers | No | No | REMOVE | Retain the active Postgres command and history location. |
| `docs/PROJECT-STATUS.md` retired migration notes | Describes a superseded copy plan and references deleted evidence | `docs/PROJECT-STATUS.md:7,17,28–30,52` | Readers | No | Historical notes | REMOVE | Remove retired database guidance and stale references. Preserve the Site retirement and active Postgres status. |
| `docs/CRM-MIGRATION-EVIDENCE.md` | Retired migration rehearsal and provider details | `README.md:38`; `docs/PROJECT-STATUS.md:30` | Readers | No | Aggregate reconciliation and retirement evidence | REMOVE | Fresh start superseded the data copy. Full evidence remains in Git history and Site retirement remains in project status. |
| `app/w/[slug]/page.tsx` | Redirect-only organization landing page | `app/w/[slug]/page.tsx:7`; Clerk switcher already targets `/` at `app/local-crm.tsx:68,78` | Old bookmarks or external links | No | No | REMOVE | No internal caller. Redirects every slug to `/`. |
| `app/properties/[id]/page.tsx` | Redirect-only property page | `app/properties/[id]/page.tsx:5`; direct navigation in `app/workspace.tsx:133,173` and `app/property-details.tsx:105` | Old bookmarks or external links | No | No | REMOVE | No internal caller. Redirects to `/projects/[id]`. The separate property API has callers. |
| `next.config.ts` account redirects | Compatibility URLs for retired account screens | `next.config.ts:3–15`; no internal links | No. Both former Sites are deleted, had no reported custom domains, and the app runs only on localhost | Compatibility only | No | REMOVE | Initially kept for possible external links. Removed in the follow-up review because no hosted URL remains. |
| `app/api/admin/delete/route.ts` | Destructive admin endpoint | `app/admin/delete-button.tsx:43`; `app/api/admin/delete/route.ts:10–22`; `lib/crm-local-admin.ts:3–9`; `drizzle-postgres/0015_crm_system_admin.sql:36` | Same-origin, authorized callers | Yes | Deletes records and audits in Postgres | KEEP | Admin UI calls it. Requires a verified system-admin session and matching current database grant and version. No workspace membership is required. |
| `app/api/data/route.ts` | Broad workspace API | `app/local-crm.tsx:29–32`; `app/workspace.tsx:71,89` | Authorized callers | Yes | Workspace reads and writes in Postgres | KEEP | CRM bootstrap, reads and mutations. |
| `app/api/projects/[id]/analysis/route.ts` | Standalone module URL | `app/project-analysis.tsx:30–32,53` | Authorized callers | Yes | Postgres analysis | KEEP | GET and POST used by Analysis. |
| `app/api/projects/[id]/costing/route.ts` | Standalone module URL | `app/project-costing.tsx:20–22,41` | Authorized callers | Yes | Postgres costing | KEEP | GET and POST used by Costing. |
| `app/api/projects/[id]/tasks/route.ts` | Standalone module URL | `app/project-tasks.tsx:15–17,36` | Authorized callers | Yes | Postgres tasks | KEEP | GET and POST used by Tasks. |
| `app/api/projects/[id]/team/route.ts` | Overlaps workspace team features | `app/project-team.tsx:18,50,61` | Authorized callers | Yes | Postgres project grants | KEEP | Project roster, assignment and removal. |
| `app/api/properties/[id]/route.ts` | Property URL resembles retired page | `app/property-details.tsx:49,70` | Authorized callers | Yes | Postgres property/enrichment | KEEP | Property Details reads and refreshes through it. |
| `app/api/settings/realie/route.ts` | Standalone provider URL | `app/settings-panel.tsx:30,63,75`; `app/property-details.tsx:58` | Authorized callers | Yes | Encrypted workspace settings in Postgres | KEEP | Settings and enrichment UI use it. |
| `app/api/settings/rentcast/route.ts` | Standalone provider URL | `app/settings-panel.tsx:24,40,52`; `app/property-details.tsx:57` | Authorized callers | Yes | Encrypted workspace settings in Postgres | KEEP | Settings and enrichment UI use it. |
| `app/api/team/invite/route.ts` | Clerk also offers Organization invitations | `app/team/invite-form.tsx:13`; `app/team/page.tsx:19–22` | Authorized callers | Yes | Creates Clerk invitations | KEEP | Applies Groundwork workspace manager and protected-Organization checks. |
| `app/api/team/members/route.ts` | Clerk also offers membership management | `app/team/member-controls.tsx:13`; `docs/RBAC-JWT-CONTRACT.md:46` | Authorized callers | Yes | Updates Postgres membership, audit and Clerk projection | KEEP | Enforces current Groundwork roles and project-creation access. |
| `app/api/team/session/route.ts` | Clerk also refreshes sessions | `app/local-crm.tsx:30–32`; `docs/RBAC-JWT-CONTRACT.md:46` | Authorized callers | Yes | May synchronize membership and Clerk claims | KEEP | Repairs the Groundwork role projection before a fresh token is requested. |
| `lib/app-auth.ts` | Name predates Clerk-only flow | `app/api/admin/delete/route.ts:2,11`; `app/api/team/invite/route.ts:3,5` | No | Yes | No | KEEP | Shared same-origin guard and invitation email normalization are active. |
| `lib/clerk-session.ts` | Repository wrapper around Clerk | `lib/crm-local-workspace.ts:4,26`; `scripts/crm/test-clerk-session.mjs:3` | No | Yes | No | KEEP | Verifies sessions using Clerk with application checks. |
| `lib/workspace-claims.ts` | Groundwork roles overlap Clerk roles | `lib/crm-local-workspace.ts:5,50`; `scripts/crm/test-workspace-claims.mjs:2` | No | Yes | No | KEEP | Parses verified tenant and authorization versions and bootstrap claims. |
| `lib/crm-clerk-management.ts` | Clerk SDK wrapper | `app/api/team/invite/route.ts:1`; `app/api/team/members/route.ts:1`; `app/api/team/session/route.ts:2` | No | Yes | Publishes Clerk role metadata | KEEP | Protected Organization checks and Groundwork role projection. |
| `lib/crm-local-workspace.ts` | Local naming | `app/api/data/route.ts:3`; `app/team/page.tsx:3` | No | Yes | Reads and provisions Postgres workspace context | KEEP | Bridges verified Clerk session and transaction-local Postgres authorization. |
| `lib/crm-local-admin.ts` | Local naming | `app/admin/page.tsx:1`; `app/api/admin/delete/route.ts:1` | No | Yes | No | KEEP | Establishes platform authorization context. |
| `lib/crm-local-project.ts` | Local naming | `app/projects/[id]/page.tsx:2`; `app/api/properties/[id]/route.ts:2` | No | Yes | Reads Postgres project data | KEEP | Resolves current project visibility and grants. |
| `lib/project-access.ts#isProjectManager` | Export used only within module | `lib/project-access.ts:6,10–11` | No | Yes | No | KEEP | Preserve permission code and its exports as requested. |
| `lib/crm-local-integrations.ts#encryptLocalIntegration` | Export used only within module | `lib/crm-local-integrations.ts:13,71` | No | No | Produces ciphertext saved by caller | REMOVE export | Keep active encryption and its call unchanged. |
| `lib/realie.ts#normalizeRealie` | Export used only within module | `lib/realie.ts:33,137` | No | No | No | REMOVE export | Keep normalization used by the provider lookup. |
| `lib/realie.ts#RealieError` | Export used only within module | `lib/realie.ts:98,108–113,135` | No | No | No | REMOVE export | Keep the error class used by the provider lookup. |
| `lib/rentcast.ts#normalizeRentcast` | Export used only within module | `lib/rentcast.ts:62,138,150` | No | No | No | REMOVE export | Keep normalization used by the provider lookup. |
| `lib/rentcast.ts#RentcastError` | Export used only within module | `lib/rentcast.ts:104,114–118,131,136,154` | No | No | No | REMOVE export | Keep the error class used by the provider lookup. |
| `eslint.config.mjs` shadcn overrides | Exceptions for deleted vendored source | `eslint.config.mjs:16–25` | No | No | No | REMOVE | No targets after fefb93c. |
| `app/globals.css` retired auth selectors | Classes from retired custom account screens | `app/globals.css:241–265`; Clerk renders current auth at `app/local-crm.tsx:71–85` | No | No | No | REMOVE | No exact class producer for `auth-brand`, `auth-icon`, `auth-notice`, `auth-password-field`, `auth-password-input`, `auth-password-toggle`, `auth-hint`, `auth-fixed-email`, `auth-error`, `auth-footer`, or `auth-help`. Keep shared styles and Clerk descendant rules. |
| `app/globals.css` management count | No rendered class | `app/globals.css:254` only | No | No | No | REMOVE | No exact class producer. |
| `app/globals.css` stage and map selectors | Class names absent as literals | `app/workspace.tsx:17–18,193,201,240`; `app/globals.css:194–198`; `app/comp-map.tsx` | No | No | No | KEEP | Stage classes are computed and Leaflet emits its own map classes. |
| `app/local-crm.tsx` | Local naming | `app/page.tsx:1,10`; `app/signup/page.tsx:2,8`; `app/local-crm.tsx:15–32,37–42` | No | Yes, client session and Organization flow | Transient React state | KEEP | Active sign-in and signup entry point. Stores workspace ID/name/role or load error in React state. Workspace records persist in Neon through APIs. Browser theme and pipeline preferences are stored by other components. |
| `public/favicon.svg` | Static asset with no JavaScript import | `app/layout.tsx:9–10` | Yes, public asset URL | No | No | KEEP | Used in Next.js metadata. |
| `components.json` | Aliases for removed shadcn scaffolding | `components.json:2,6–18` | CLI tooling | No | No | KEEP | shadcn configuration requested for future use. |
| `postcss.config.mjs`, Tailwind dependencies and CSS import | UI scaffold previously removed | `postcss.config.mjs:3`; `package.json:32,39`; `app/globals.css:3` | Build tooling | No | No | KEEP | Active Tailwind setup. |
| `scripts/run-local.mjs` and `.dev.vars` references | Environment filename inherited from Wrangler | `scripts/run-local.mjs:1–8`; `package.json:11,13`; `README.md:16`; `.gitignore:31` | Local operator | No | Ignored local credentials | KEEP | Current dev/start load the file using Node. Removing the reference would break setup. |
| `scripts/crm/migrate-postgres-from-stdin.mjs` | Manual script with no in-repo caller | `scripts/crm/migrate-postgres-from-stdin.mjs:1,17–18` | Operator or external deployment automation possible | No | Applies active migrations | KEEP | Current Postgres migration helper. Off-repo use is unverified. |
| `drizzle.pg.migrate.config.ts` | Second Drizzle config | `scripts/crm/migrate-postgres-from-stdin.mjs:17` | Operator tooling | No | Targets active Postgres | KEEP | Used by the stdin migration helper. |
| `scripts/crm/test-clerk-session.mjs` | No package script | `README.md:33`; `scripts/crm/test-clerk-session.mjs:3` | Local QA | Tests authentication | No | KEEP | Documented Clerk regression. |
| `scripts/crm/test-workspace-claims.mjs` | No package script | `README.md:33`; `scripts/crm/test-workspace-claims.mjs:2` | Local QA | Tests claims | No | KEEP | Documented claim regression. |
| `scripts/crm/test-postgres-migration.mjs` | No package script | `README.md:33`; `scripts/crm/test-postgres-migration.mjs:7–12` | Local QA | Tests RBAC and schema | In-memory fixtures | KEEP | Exercises current Postgres migration chain. |
| `scripts/crm/test-rls-isolation.mjs` | No package script | `docs/RBAC-JWT-CONTRACT.md:67`; `scripts/crm/test-rls-isolation.mjs:20–22` | Local QA | Tests RLS | In-memory fixtures | KEEP | Documented tenant, project and admin regression. |
| `scripts/crm/test-workspace-bootstrap.mjs` | No package script | `README.md:33`; `scripts/crm/test-workspace-bootstrap.mjs:26–29` | Local QA | Tests bootstrap | In-memory fixtures | KEEP | Exercises Clerk-to-Postgres provisioning. |
| `drizzle-postgres/` | Parallel migration history | `drizzle.pg.config.ts:4`; `scripts/crm/test-postgres-migration.mjs:7–12` | Migration tooling | Yes, RLS and authorization functions | Schema and data migrations | KEEP | Active Postgres migration chain. |
| `db/pg-schema.ts` | Still models retired auth tables | `drizzle.pg.config.ts:5`; `db/pg-schema.ts:39,47,137,145,152` | Migration tooling | Schema | Models persisted tables | KEEP | Active schema. Table or column removal would require a separate migration decision. |
| `package.json#dependencies.zod` | Direct package with no source caller | `package.json:28`; `pnpm-lock.yaml:41,4144–4145` | ESLint uses its own transitive dependency | No | No | REMOVE direct dependency | No direct import, config or script. Keep transitively required lock entries. |
| Optional provider peers in `pnpm-lock.yaml` | Cloudflare and SQLite names | `pnpm-lock.yaml:1487–1577,3828` | Dependency resolver | No | No | KEEP | Drizzle's optional peer metadata. No matching provider package is installed by this lockfile. |

## NOT FOUND

- Wrangler, Worker bindings and types, D1 runtime or Drizzle config, Sites hosting manifest, and old Sites/connector build scripts from `9fab446` are absent.
- `components/ui/`, `components/connector-error.tsx`, `hooks/use-mobile.ts`, the vendored shadcn CSS and license, and connector helper modules from `fefb93c` are absent. No broken runtime import or CSS import pointed to them. The stale ESLint override is inventoried above.
- No unused API route, webhook, or scheduled handler was found. No API deletion commit is needed.

## Removal verification

| Commit | TypeScript | Lint | Clerk session | Workspace claims | Turbopack | Webpack |
| --- | --- | --- | --- | --- | --- | --- |
| `2c35e5f` inventory | Pass | Pass | Pass | Pass | Baseline port error | Pass |
| `5325d18` retired runtime and database artifacts | Pass | Pass | Pass | Pass | Baseline port error | Pass |
| `64c6a5b` redirect pages | Pass after regenerating Next.js types | Pass | Pass | Pass | Baseline port error | Pass |
| `615bc97` styles and exports | Pass | Pass | Pass | Pass | Baseline port error | Pass |
| `beaf030` direct dependency | Pass | Pass | Pass | Pass | Baseline port error | Pass |

The first TypeScript run after redirect removal picked up stale generated files in `.next/types` that still imported the deleted pages. The Webpack build regenerated route types. TypeScript and the full check sequence passed on the rerun with the original baseline build exception. No tracked type or lint settings were relaxed.

The offline, frozen lockfile check passed. The lockfile diff removes only the direct `zod` importer entry. ESLint still resolves its existing transitive copy.

The repeat search found no remaining callers for the retired pages and no retired runtime or schema references in active code or setup documentation. It confirmed all 12 API caller mappings, including template URLs and the same-origin admin action. The active schema and Postgres migration history match the starting commit. Git detected no file moves or renames.

## Follow-up review

A second pass removed the seven account redirects in `next.config.ts` and stale guidance about the deleted Sites and the D1 copy in `AGENTS.md`, `CHANGELOG.md`, and `db/pg-schema.ts`. The schema change is a comment only.
