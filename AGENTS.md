# Groundwork project guidance

## Read first

- Read `docs/PROJECT-STATUS.md` for the current environment, verified progress, and next work.
- Read `docs/EPIC-0-FOUNDATION.md` and `docs/RBAC-JWT-CONTRACT.md` before changing authentication, tenancy, or data access. Check status statements against code and live services because older notes may lag.

## Product model

- A workspace contains members, acquisition deals, and rehab projects. A project belongs to one workspace and has one property, assigned users, tasks, flip analysis, and costing.
- An acquisition becomes a rehab project after closing. System admins operate at platform scope without workspace membership.
- Users may see only the projects to which their current workspace role or project grant gives access.

## Architecture and safety

- The published CRM still uses D1 and custom authentication. The separate Epic 0 staging Site proves an initial Clerk and Neon read path; the production migration is incomplete.
- Verify Clerk session JWTs on the server. Check current workspace membership and project grants in Postgres and preserve row-level security. Never trust client-supplied roles or unverified JWT contents. Follow `docs/RBAC-JWT-CONTRACT.md` for the claim contract and authorization sequence.
- Keep development, staging, and production data and credentials separate. Never commit or log passwords, API keys, connection strings, or local environment files.
- Protect the working Sites and their data while migrating. Plan a repeatable data copy, reconciliation, and rollback before any cutover. Do not change the live CRM when the task concerns staging only.
- Production hosting is undecided. Vercel is the current proposal for pre-production and production; record the final choice before implementing deployment.

## Working process

- Work from this repository, not older copies under `~/Documents/Codex`.
- Make focused changes. For code changes, run `npm run build` and tests relevant to the behavior changed, especially authentication, permissions, and migrations. Documentation-only changes do not need a build.
- Update `docs/PROJECT-STATUS.md` after a milestone or a change in deployment, data, or architecture. Update `CHANGELOG.md` and the visible version for releases.
- Report what changed, what was verified, and any remaining risk or unverified behavior.
