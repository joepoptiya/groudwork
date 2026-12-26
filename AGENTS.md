# Groundwork project guidance

## Read first

- Read `docs/PROJECT-STATUS.md` for the current environment, verified progress, and next work.
- Read `docs/RBAC-JWT-CONTRACT.md` before changing authentication, tenancy, or data access. Check status statements against code and live services because older notes may lag.
- Read `docs/new-structure.md` before adding or moving routes, folders, or shared components.

## Product model

- A workspace contains members, acquisition deals, and rehab projects. A project belongs to one workspace and has one property, assigned users, tasks, flip analysis, and costing.
- An acquisition becomes a rehab project after closing. System admins operate at platform scope without workspace membership.
- Users may see only the projects to which their current workspace role or project grant gives access.

## Architecture and safety

- The local CRM uses Clerk and Neon. See the project status for hosted deployment history.
- Verify Clerk session JWTs on the server. Check current workspace membership and project grants in Postgres and preserve row-level security. Never trust client-supplied roles or unverified JWT contents. Follow `docs/RBAC-JWT-CONTRACT.md` for the claim contract and authorization sequence.
- Keep development, staging, and production data and credentials separate. Never commit or log passwords, API keys, connection strings, or local environment files.
- No hosted CRM is live and no legacy data copy is planned. Both former ChatGPT Sites were permanently deleted; see the project status. Plan a rollback before any future production cutover.
- Production hosting is undecided. Vercel is the current proposal for pre-production and production; record the final choice before implementing deployment.

## Working process

- Work from this repository, not older copies under `~/Documents/Codex`.
- The app lives in `web/`. Run every `pnpm` command from there. Shared docs stay in `docs/`.
- Make focused changes. For code changes, run `pnpm build` and tests relevant to the behavior changed, especially authentication, permissions, and migrations. Documentation-only changes do not need a build.
- Update `docs/PROJECT-STATUS.md` after a milestone or a change in deployment, data, or architecture. Update `CHANGELOG.md` and the version in `web/package.json` on every push.
- Report what changed, what was verified, and any remaining risk or unverified behavior.
- When asked for a design, plan, mockup, or review, do not change code. Present it and wait for approval.