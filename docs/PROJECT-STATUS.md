# Groundwork project status

Updated: 2026-12-19 UTC. This file is the handoff for new Codex chats; verify live state before acting on it.

## Source and environments

- The active source checkout is the repository containing this file. Older `~/Documents/Codex` checkouts are historical copies. Local Epic 0 setup work is on the `working` branch, created from `main`.
- The existing [Groundwork CRM](https://groundwork-investor-crm-2026.flutedsequoia4.chatgpt.site/) is an active Sites deployment (version 18). Its application still uses D1 and custom email/password authentication. It has not been migrated to Clerk or Neon.
- [Groundwork Epic 0 Staging](https://groundwork-epic0-staging-2026.flutedsequoia4.chatgpt.site/epic0) is a separate, private Sites deployment (version 13, source commit `079e1adf9413776e01f7a04c7e95adc29d829042`). It is a limited Clerk and Neon read-only workspace proof, not the full CRM.
- Both Sites' latest listed deployments succeeded. No Vercel pre-production or production deployment is configured. Vercel is the current hosting proposal, not a final decision.

## Verified and reported progress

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

Local Epic 0 startup instructions and required variable names are in [LOCAL-EPIC0-STAGING.md](LOCAL-EPIC0-STAGING.md). The root `.dev.vars` is ignored and now holds local-only development Clerk and restricted Neon staging values. `npm run build` and the staging claim-shape test passed. `npm run dev` served `/epic0` with HTTP 200; the configured API rejected an unauthenticated request with HTTP 401. In a local browser, Clerk sign-in loaded Joe's Organization as Owner with zero projects and the expected empty-workspace message. This verifies one local signed-in path, not the full authorization matrix.

1. Decide the production hosting and environment layout. If Vercel is chosen, prepare local, pre-production, and production configuration without replacing the working Sites deployments first.
2. Complete Clerk onboarding and Organization-to-workspace provisioning; verify real browser sign-in, workspace switching, account linking, and denied cross-tenant access.
3. Convert the legacy CRM's D1 queries and custom authentication to Neon and Clerk. Implement permission-aware reads and writes, project grants, audit events, and role revocation checks before broadening access.
4. Repeat data inventory and migration rehearsal using current records. Reconcile counts, relationships, encrypted settings, and identity mappings, then prove rollback before any cutover.
5. Test the complete CRM on pre-production, including project access, tasks, analysis, costing, property enrichment, invites, and admin actions. Promote only a tested build and keep the old data available for recovery during cutover.

## Working rules

Follow the repository's `AGENTS.md`. Keep this status file current when milestones, deployments, or material decisions change. Do not infer that a successful staging workspace load proves the full CRM migration or authorization matrix.
