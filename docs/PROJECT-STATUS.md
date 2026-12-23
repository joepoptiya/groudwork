# Groundwork project status

Updated: 2026-12-22 UTC. This file is the handoff for new Codex chats; verify live state before acting on it.

## Source and environments

- The active source checkout is the repository containing this file. Older `~/Documents/Codex` checkouts are historical copies. The Epic 0 and Clerk/Neon local CRM work was merged into `main`. Local runtime cleanup is on `codex/remove-cloudflare-d1`.
- The former Groundwork CRM at `groundwork-investor-crm-2026.flutedsequoia4.chatgpt.site` (version 18) was permanently deleted from ChatGPT Sites on 2026-12-22 with explicit owner approval. The old URL returns **Site not found**, and Sites no longer resolves its project or managed D1 binding.
- The separate private **Groundwork Epic 0 Staging** Site (version 13, source commit `079e1adf9413776e01f7a04c7e95adc29d829042`) was also permanently deleted from ChatGPT Sites on 2026-12-22 with explicit owner approval. Its former URL was `groundwork-epic0-staging-2026.flutedsequoia4.chatgpt.site/epic0`.
- Neither Groundwork Site is deployed on ChatGPT Sites. No Vercel pre-production or production deployment is configured. Vercel is the current hosting proposal.

## Verified and reported progress

- `pnpm lint` passes with zero errors or warnings. The cleanup updated query-driven navigation, fetch cleanup for project and workspace loads, and the remaining isolated lint findings. The production build, TypeScript check, and six regression scripts passed. The browser rerun covered Clerk authentication, project tab links, deal edit and return navigation, pipeline layout persistence, contact links, permissions, and the comparable-property map with mocked data. The Epic 0 browser check used mocked workspace responses to verify Organization switching.
- A local acceptance run covered dev and production startup, Clerk signup with a development email code, password sign-in and sign-out, deal and contact mutations, workspace and project tasks, flip analysis, costing, project grants, workspace role changes and removal, a reserved-address invitation, and platform-admin access and deletion. The frozen install, build, TypeScript, and six regression scripts passed.
- The contact editor now displays the saved project names from the workspace response. Browser checks verified reopening a linked contact, saving other edits without losing its link, the workspace-contact label for unlinked contacts, the project picker on creation, and the display of multiple or unavailable links.
- The RentCast and Realie settings lifecycle passed. Mocked provider responses exercised rejection, recovery, merging, and persistence into Neon. Live provider calls and a signed-in Epic 0 staging workspace remain outside this run. Neon returned zero test workspaces, memberships, business rows, and integration keys after cleanup. Historical audit rows and inactive identity mappings were retained. The temporary Clerk users and Organizations were removed.

- The full local CRM now runs on Next.js with Clerk development and the existing isolated Neon `crm-local` branch. The active package graph, runtime, and routes no longer require Cloudflare, Wrangler, Miniflare, D1, or the custom password flow. `pnpm dev` and `pnpm start` retain port 5173 and load the existing ignored `.dev.vars`. The optional `/epic0` proof retains its separate Neon connection.
- A frozen install, build, TypeScript check, and all six Epic 0 test scripts passed. The built app returned HTTP 401 to anonymous data reads and 403 to a wrong-origin write.
- A signed-in browser check in Groundwork Local QA verified project creation and stage updates, seller assignment, task completion, flip analysis, costing totals, project and workspace team views, and the masked settings lifecycle for both property-data providers. Switching Organizations blocked the QA project URL, and the workspace owner was denied platform-admin access. Neon confirmed removal of the synthetic project, tasks, analysis, costing, contact, and dummy keys. The fixture suite exercised authorized platform-admin access and audited deletion.
- The owner approved permanent deletion of the published Site after reviewing the dependency inventory and the absence of a tested current restore. Sites exposed no custom domains or linked schedules for that project. Provider-side storage reclamation and final billing are not visible through the Site controls. The historical D1 SQL, schema snapshots, and [retirement record](CRM-MIGRATION-EVIDENCE.md#published-site-retirement) remain available.

- A December 20 read-only comparison verified that all 20 live D1 rows match the earlier Neon rehearsal across every legacy column. Staging also contains six extra rows and has no Clerk identifiers mapped to the legacy users or workspace. The historical per-table comparison is in [CRM-MIGRATION-EVIDENCE.md](CRM-MIGRATION-EVIDENCE.md).
- The separate Neon `crm-preproduction` branch (`br-rapid-credit-afggwwqp`) now has the five repository Postgres migrations and 19 RLS-enabled public tables. It has no CRM deployment or source data. The live relationship scan found that the RentCast and Realie setting rows share an owner ID absent from both current D1 workspaces and accounts. The fresh Neon CRM will create its own workspace-scoped settings.

- The `working` branch uses pnpm 11.25.0 with a committed pnpm lockfile and exact dependency build-script approvals. The npm lockfile and npm installer path were removed. A frozen pnpm install, build, TypeScript check, and staging claim-shape test pass locally.
- The local Epic 0 workspace now has a Clerk sign-out button. A browser check loaded the signed-in empty workspace, clicked **Sign out**, saw the Clerk sign-in screen, and reopened `/epic0` still signed out. No Site was deployed.

- The staging route verifies a Clerk session and active Organization, then performs a read-only Neon transaction using transaction-local claims and the restricted `groundwork_runtime_staging` role. See `app/api/epic0/session/route.ts`, `lib/epic0-staging-session.ts`, and `docs/RBAC-JWT-CONTRACT.md`.
- The user reported completing Google sign-up, creating an Organization, getting past workspace setup, and loading an empty workspace. The staging UI allows a workspace with zero projects. This confirms that flow from the user's session; no automated browser acceptance run or multi-user authorization test has been recorded.
- The Neon `epic-0-staging` branch has a Postgres schema, RLS policies, and a restricted read role. A 2026-12-18 rehearsal copied and reconciled 20 legacy D1 rows. These counts are a snapshot, not a final migration or live synchronization.
- The former staging Site used `APP_ORIGIN`, `CLERK_PUBLISHABLE_KEY`, `CLERK_JWT_KEY`, `DATABASE_URL`, `EPIC0_DATABASE_ROLE`, and `EPIC0_STAGING_ENABLED`. The Clerk JWT key and Neon URL are marked secret in Sites. No values belong in this repository.

## Product decisions

- A workspace has members, deals, and projects. A project has one property, assigned users, tasks, flip analysis, and costing. A deal becomes a rehab project after acquisition closes.
- A system admin is global and needs no workspace. Workspace and project access follow verified Clerk JWT claims plus current Postgres membership, project grants, and RLS; see `docs/RBAC-JWT-CONTRACT.md`.
- Tasks are simple rows with ID, title, description, and status for now. Rental analysis and task items are future work.
- Development is intended to run locally; pre-production and production are proposed for Vercel with separate credentials and data. This deployment design is not implemented or finalized.

## Next work and release gates

The full CRM runs on macOS with Clerk development and the isolated Neon `crm-local` branch (`br-blue-bar-afkbg2z1`). The local database started empty. A replacement hosted CRM remains a separate milestone. Integration keys belong to individual workspaces.

The ignored `.dev.vars` supplies the local CRM with a verified `GROUNDWORK_LOCAL_DATABASE_URL`. The legacy `GROUNDWORK_LOCAL_CRM_ENABLED` flag is obsolete. A connection probe authenticated as `groundwork_runtime_local` on `crm-local`, with row-level security active. `DATABASE_URL` still points at the Epic 0 proof.

The shared Clerk Development instance now permits sign-in without an Organization. CRM workspace routes still require a verified active Organization and current Neon membership. A dedicated local platform-admin account was provisioned with matching Clerk and Neon authorization at version 1 and zero memberships in both systems. The existing workspace owner's roles and platform permissions were preserved. The change is limited to Clerk Development and `crm-local`.

An earlier signed-in browser walkthrough verified creating a project, editing its stage and seller, linking a contact, creating and completing a task, saving flip analysis and a costing line, viewing the project roster, and viewing the workspace organization page. It also verified that a workspace owner without a platform-admin grant is denied `/admin`. RentCast and Realie accepted dummy keys and displayed only their last four characters. The keys and synthetic records were removed, and a Neon check verified their absence. No provider call used a dummy key.

The restricted local Neon branch has 20 checked-in migrations applied. Fixture tests cover workspace and project permissions, cross-tenant denial, grant revocation, and platform-admin reads and deletion with audit events. The signed-in browser also verified a direct project URL returns 404 after switching to a different active Organization. The synthetic project was removed and the browser returned to Joe's Organization. The separate `Groundwork Local QA` Clerk development organization is available for further tests. Joe's Organization is shared with Epic 0 and is protected from application-driven Clerk membership changes in local mode.

The local server was restarted with the development Clerk management key. In `Groundwork Local QA`, a synthetic second user completed Clerk password recovery, signed in, was promoted and downgraded through the workspace role controls, and lost workspace access while their session was still active after removal. A reserved-address invitation was created through the CRM. A second reserved-address invitation tested the corrected local sign-up route and opened the workspace with member permissions. A removed synthetic member could rejoin only after a fresh Clerk membership grant, and could then be removed again. The platform-admin browser test opened the audited admin dashboard and deleted a synthetic contact, which disappeared from the owner's workspace. The temporary global admin grant and synthetic memberships were revoked and no pending test invitations remained. Synthetic Clerk accounts are retained as disabled workspace fixtures.

Real RentCast and Realie responses still need valid workspace-owned keys. The signed-in browser verified their encrypted settings lifecycle, and Postgres fixtures tested permission checks and enrichment persistence. Joe's Organization shares its Clerk identity scope with Epic 0. Organization management tests use `Groundwork Local QA`; the local app does not publish Clerk role changes to the shared organization.

Local startup and variable names are in the [README](../README.md). The optional Epic 0 proof has its own [startup instructions](LOCAL-EPIC0-STAGING.md).

1. Verify live property enrichment with real workspace-owned provider keys.
2. Revisit hosting and production cutover after the local acceptance run. The fresh-start decision supersedes the previous D1 data-copy plan.

## Working rules

Follow the repository's `AGENTS.md`. Keep this status file current when milestones, deployments, or material decisions change. Do not infer that a successful staging workspace load proves the full CRM migration or authorization matrix.
