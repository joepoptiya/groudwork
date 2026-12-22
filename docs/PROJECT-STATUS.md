# Groundwork project status

Updated: 2026-12-21 UTC. This file is the handoff for new Codex chats; verify live state before acting on it.

## Source and environments

- The active source checkout is the repository containing this file. Older `~/Documents/Codex` checkouts are historical copies. Local Epic 0 setup work is on the `working` branch, created from `main`.
- The existing [Groundwork CRM](https://groundwork-investor-crm-2026.flutedsequoia4.chatgpt.site/) is an active Sites deployment (version 18). Its application still uses D1 and custom email/password authentication. It has not been migrated to Clerk or Neon.
- [Groundwork Epic 0 Staging](https://groundwork-epic0-staging-2026.flutedsequoia4.chatgpt.site/epic0) is a separate, private Sites deployment (version 13, source commit `079e1adf9413776e01f7a04c7e95adc29d829042`). It is a limited Clerk and Neon read-only workspace proof, not the full CRM.
- Both Sites' latest listed deployments succeeded. No Vercel pre-production or production deployment is configured. Vercel is the current hosting proposal, not a final decision.

## Verified and reported progress

- A December 20 read-only comparison verified that all 20 live D1 rows match the earlier Neon rehearsal across every legacy column. Staging also contains six extra rows and has no Clerk identifiers mapped to the legacy users or workspace. The historical per-table comparison is in [CRM-MIGRATION-EVIDENCE.md](CRM-MIGRATION-EVIDENCE.md).
- The separate Neon `crm-preproduction` branch (`br-rapid-credit-afggwwqp`) now has the five repository Postgres migrations and 19 RLS-enabled public tables. It has no CRM deployment or source data. The live relationship scan found that the RentCast and Realie setting rows share an owner ID absent from both current D1 workspaces and accounts. The fresh Neon CRM will create its own workspace-scoped settings.

- The `working` branch uses pnpm 11.25.0 with a committed pnpm lockfile and exact dependency build-script approvals. The npm lockfile and npm installer path were removed. A frozen pnpm install, build, TypeScript check, and staging claim-shape test pass locally. The full lint run still has existing errors in unrelated modules and the pre-existing staging effect.
- The local Epic 0 workspace now has a Clerk sign-out button. A browser check loaded the signed-in empty workspace, clicked **Sign out**, saw the Clerk sign-in screen, and reopened `/epic0` still signed out. No Site was deployed.

- The staging route verifies a Clerk session and active Organization, then performs a read-only Neon transaction using transaction-local claims and the restricted `groundwork_runtime_staging` role. See `app/api/epic0/session/route.ts`, `lib/epic0-staging-session.ts`, and `docs/RBAC-JWT-CONTRACT.md`.
- The user reported completing Google sign-up, creating an Organization, getting past workspace setup, and loading an empty workspace. The staging UI allows a workspace with zero projects. This confirms that flow from the user's session; no automated browser acceptance run or multi-user authorization test has been recorded.
- The Neon `epic-0-staging` branch has a Postgres schema, RLS policies, and a restricted read role. A 2026-12-18 rehearsal copied and reconciled 20 legacy D1 rows. These counts are a snapshot, not a final migration or live synchronization.
- Staging Site settings hold `APP_ORIGIN`, `CLERK_PUBLISHABLE_KEY`, `CLERK_JWT_KEY`, `DATABASE_URL`, `EPIC0_DATABASE_ROLE`, and `EPIC0_STAGING_ENABLED`. The Clerk JWT key and Neon URL are marked secret in Sites. No values belong in this repository.

## Product decisions

- A workspace has members, deals, and projects. A project has one property, assigned users, tasks, flip analysis, and costing. A deal becomes a rehab project after acquisition closes.
- A system admin is global and needs no workspace. Workspace and project access follow verified Clerk JWT claims plus current Postgres membership, project grants, and RLS; see `docs/RBAC-JWT-CONTRACT.md`.
- Tasks are simple rows with ID, title, description, and status for now. Rental analysis and task items are future work.
- Development is intended to run locally; pre-production and production are proposed for Vercel with separate credentials and data. This deployment design is not implemented or finalized.

## Next work and release gates

The current goal is the full CRM on macOS with Clerk development and the isolated Neon `crm-local` branch (`br-blue-bar-afkbg2z1`). Start with an empty database. D1 data import and hosting selection are outside this local milestone. Integration keys belong to individual workspaces.

The ignored `.dev.vars` enables the local CRM with a verified `GROUNDWORK_LOCAL_DATABASE_URL`. A connection probe authenticated as `groundwork_runtime_local` on `crm-local`, with row-level security active. `DATABASE_URL` still points at the Epic 0 proof.

The shared Clerk Development instance now permits sign-in without an Organization. CRM workspace routes still require a verified active Organization and current Neon membership. A dedicated local platform-admin account was provisioned with matching Clerk and Neon authorization at version 1 and zero memberships in both systems. The existing workspace owner's roles and platform permissions were preserved. The change is limited to Clerk Development and `crm-local`.

The local server is running at `http://localhost:5173/`. A signed-in browser walkthrough verified creating a project, editing its stage and seller, linking a contact, creating and completing a task, saving flip analysis and a costing line, viewing the project roster, and viewing the workspace organization page. It also verified that a workspace owner without a platform-admin grant is denied `/admin`. RentCast and Realie accepted dummy keys and displayed only their last four characters. The keys and synthetic records were removed, and a Neon check verified their absence. No provider call used a dummy key.

The restricted local Neon branch has 20 checked-in migrations applied. Fixture tests cover workspace and project permissions, cross-tenant denial, grant revocation, and platform-admin reads and deletion with audit events. The signed-in browser also verified a direct project URL returns 404 after switching to a different active Organization. The synthetic project was removed and the browser returned to Joe's Organization. The separate `Groundwork Local QA` Clerk development organization is available for further tests. Joe's Organization is shared with Epic 0 and is protected from application-driven Clerk membership changes in local mode.

The local server was restarted with the development Clerk management key. In `Groundwork Local QA`, a synthetic second user completed Clerk password recovery, signed in, was promoted and downgraded through the workspace role controls, and lost workspace access while their session was still active after removal. A reserved-address invitation was created through the CRM. A second reserved-address invitation tested the corrected local sign-up route and opened the workspace with member permissions. A removed synthetic member could rejoin only after a fresh Clerk membership grant, and could then be removed again. The platform-admin browser test opened the audited admin dashboard and deleted a synthetic contact, which disappeared from the owner's workspace. The temporary global admin grant and synthetic memberships were revoked and no pending test invitations remained. Synthetic Clerk accounts are retained as disabled workspace fixtures.

Real RentCast and Realie responses still need valid workspace-owned keys. The signed-in browser verified their encrypted settings lifecycle, and Postgres fixtures tested permission checks and enrichment persistence. Joe's Organization shares its Clerk identity scope with Epic 0. Organization management tests use `Groundwork Local QA`; the local app does not publish Clerk role changes to the shared organization.

Local Epic 0 startup instructions and required variable names are in [LOCAL-EPIC0-STAGING.md](LOCAL-EPIC0-STAGING.md). The root `.dev.vars` is ignored and now holds local-only development Clerk and restricted Neon staging values. `npm run build` and the staging claim-shape test passed. `npm run dev` served `/epic0` with HTTP 200; the configured API rejected an unauthenticated request with HTTP 401. In a local browser, Clerk sign-in loaded Joe's Organization as Owner with zero projects and the expected empty-workspace message. This verifies one local signed-in path, not the full authorization matrix.

1. Verify live property enrichment with real workspace-owned provider keys.
2. Revisit hosting and production cutover after the local acceptance run. The fresh-start decision supersedes the previous D1 data-copy plan.

## Working rules

Follow the repository's `AGENTS.md`. Keep this status file current when milestones, deployments, or material decisions change. Do not infer that a successful staging workspace load proves the full CRM migration or authorization matrix.
