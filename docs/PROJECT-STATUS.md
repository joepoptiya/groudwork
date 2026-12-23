# Groundwork project status

Updated 2026-12-23 UTC. Use this handoff for current repo guidance and dated verification results. Verify live state before acting on deployment or data.

## Source and environments

- `main` includes the Next.js CRM and Cloudflare/D1 removal from PR #2, followed by the retired Epic 0 proof cleanup from PR #3. Older `~/Documents/Codex` checkouts are historical copies.
- The local CRM runs on Next.js with Clerk Development and the isolated Neon `crm-local` branch (`br-blue-bar-afkbg2z1`). The branch started empty and has the 20 checked-in Postgres migrations. Integration keys belong to individual workspaces.
- `pnpm dev` and `pnpm start` default to port 5173 and load the ignored `.dev.vars`. The configured Neon runtime role is `groundwork_runtime_local`. See the [README](../README.md) for setup and checks.
- The former Groundwork CRM at `groundwork-investor-crm-2026.flutedsequoia4.chatgpt.site` (version 18) was permanently deleted from ChatGPT Sites on 2026-12-22 with explicit owner approval. At retirement, the former URL showed **Site not found**, and Sites could no longer resolve the project or its managed D1 binding.
- The separate private **Groundwork Epic 0 Staging** Site (version 13, source commit `079e1adf9413776e01f7a04c7e95adc29d829042`) was also permanently deleted from ChatGPT Sites on 2026-12-22 with explicit owner approval. Its former URL was `groundwork-epic0-staging-2026.flutedsequoia4.chatgpt.site/epic0`.
- Both ChatGPT Sites were retired. Vercel remains the hosting proposal for a future pre-production and production deployment.

## Verification history

- On December 23, a local production browser run on the first cleanup draft used disposable Clerk Development users and the isolated Neon branch. The workspace owner and member opened the CRM and were denied both the global dashboard and the admin deletion endpoint. A system admin with zero memberships opened the global dashboard. Cleanup confirmed zero remaining fixture workspaces, memberships, and accounts in Neon and deletion of the disposable Clerk users and Organization. Immutable audit records were retained.
- In that run, the frozen install, TypeScript check, lint, five JavaScript regression scripts, and Python schema comparison passed. The default Turbopack build hit a local worker port error on both the baseline and cleanup runs. The Webpack production build passed and supplied the browser run.

- Earlier lint and browser runs covered query-driven navigation, fetch cleanup, Clerk authentication, project tab links, deal edit and return navigation, pipeline layout persistence, contact links, permissions, and the comparable-property map with mocked data. An Epic 0 proof check used mocked workspace responses to verify Organization switching before the proof was removed.
- An earlier local acceptance run covered dev and production startup, Clerk signup with a development email code, password sign-in and sign-out, deal and contact mutations, workspace and project tasks, flip analysis, costing, project grants, workspace role changes and removal, a reserved-address invitation, and platform-admin access and deletion.
- The contact editor now displays the saved project names from the workspace response. Browser checks verified reopening a linked contact, saving other edits without losing its link, the workspace-contact label for unlinked contacts, the project picker on creation, and the display of multiple or unavailable links.
- Mocked RentCast and Realie responses exercised rejection, recovery, merging, and persistence into Neon. Neon returned zero test workspaces, memberships, business rows, and integration keys after that run. Historical audit rows and inactive identity mappings were retained. The temporary Clerk users and Organizations were removed.

- An earlier production build returned HTTP 401 to anonymous data reads and 403 to a wrong-origin write.
- A signed-in browser check in Groundwork Local QA verified project creation and stage updates, seller assignment, task completion, flip analysis, costing totals, project and workspace team views, and the masked settings lifecycle for both property-data providers. Switching Organizations blocked the QA project URL, and the workspace owner was denied platform-admin access. Neon confirmed removal of the synthetic project, tasks, analysis, costing, contact, and dummy keys. The fixture suite exercised authorized platform-admin access and audited deletion.
## Migration and retirement history

- On December 18, the `epic-0-staging` Neon rehearsal copied 20 legacy D1 rows. On December 20, a read-only comparison matched all 20 across every legacy column and found six additional staging rows. The review found no Clerk identifiers mapped to legacy users or workspaces and two provider settings rows with a legacy owner that the scan could not match. The local CRM uses a fresh start and workspace-specific settings.
- At the December 20 verification, the separate Neon `crm-preproduction` branch (`br-rapid-credit-afggwwqp`) had the five Postgres migrations then available, 19 RLS-enabled public tables, and an empty CRM dataset. It had no CRM deployment at that point.
- On December 22, the owner approved retirement of both Sites. The published CRM had no reported custom domains or linked schedules, and deletion proceeded without a tested current restore. Provider-side reclamation and final billing could not be independently checked. The D1 SQL, schema snapshots, reconciliation table, and [retirement record](CRM-MIGRATION-EVIDENCE.md#published-site-retirement) remain available.

## Product decisions

- A workspace has members, deals, and projects. A project has one property, assigned users, tasks, flip analysis, and costing. A deal becomes a rehab project after acquisition closes.
- A system admin is global and needs no workspace. Workspace and project access follow verified Clerk JWT claims plus current Postgres membership, project grants, and RLS. See the [authorization contract](RBAC-JWT-CONTRACT.md).
- Tasks are simple rows with ID, title, description, and status for now. Rental analysis and task items are future work.
- Development is intended to run locally; pre-production and production are proposed for Vercel with separate credentials and data. This deployment design is not implemented or finalized.

## Local QA and authorization

Clerk Development permits sign-in without an Organization. Workspace routes require a verified active Organization and current Neon membership. An earlier local setup provisioned a dedicated platform-admin account with matching Clerk and Neon authorization at version 1 and zero memberships in both systems.

An earlier signed-in browser walkthrough verified creating a project, editing its stage and seller, linking a contact, creating and completing a task, saving flip analysis and a costing line, viewing the project roster, and viewing the workspace organization page. It also verified that a workspace owner without a platform-admin grant is denied `/admin`. RentCast and Realie accepted dummy keys and displayed only their last four characters. The keys and synthetic records were removed, and a Neon check verified their absence. No provider call used a dummy key.

Fixture tests cover workspace and project permissions, cross-tenant denial, grant revocation, and audited platform-admin reads and deletion. A signed-in browser run verified that a direct project URL returned 404 after switching Organizations. Earlier membership tests used the separate `Groundwork Local QA` Organization. The Organization shared with the former Epic 0 prototype is protected from local Clerk membership changes through `GROUNDWORK_LOCAL_PROTECTED_CLERK_ORGS`.

The local server was restarted with the development Clerk management key. In `Groundwork Local QA`, a synthetic second user completed Clerk password recovery, signed in, was promoted and downgraded through the workspace role controls, and lost workspace access while their session was still active after removal. A reserved-address invitation was created through the CRM. A second reserved-address invitation tested the corrected local sign-up route and opened the workspace with member permissions. A removed synthetic member could rejoin only after a fresh Clerk membership grant, and could then be removed again. The platform-admin browser test opened the audited admin dashboard and deleted a synthetic contact, which disappeared from the owner's workspace. The temporary global admin grant and synthetic memberships were revoked and no pending test invitations remained. Synthetic Clerk accounts are retained as disabled workspace fixtures.

## Next work and release gates

1. Verify live RentCast and Realie enrichment with workspace-owned provider keys. Browser and fixture checks have covered settings, permission checks, and persistence with synthetic keys and mocked responses.
2. Decide on hosting and define separate pre-production and production environments. The fresh-start decision superseded the D1 data-copy plan.

## Working rules

Follow the repository's [working rules](../AGENTS.md). Update this status when milestones, deployments, or material decisions change.
