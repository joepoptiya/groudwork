# Groundwork CRM

Groundwork runs locally on Next.js with Clerk development sessions and the isolated Neon `crm-local` branch. See [project status](docs/PROJECT-STATUS.md) for the deployment history and acceptance checks.

## Run locally

Use Node.js 22.13 or newer and pnpm 11.25.0. Install the pinned dependencies and start the local CRM.

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Open [http://localhost:5173](http://localhost:5173), sign in through Clerk, and select a Groundwork Organization. The build can also be run locally with `pnpm build` followed by `pnpm start`. Stop the dev server first to free port 5173.

Both server commands load the existing ignored `.dev.vars` directly through Node. Keep development credentials out of Git. The local CRM uses these variables.

| Variable | Local value |
| --- | --- |
| `APP_ORIGIN` | `http://localhost:5173`. If you override the port, set this to the resulting origin. |
| `CLERK_PUBLISHABLE_KEY` | Clerk development publishable key, starting with `pk_test_`. |
| `CLERK_JWT_KEY` | Clerk development public JWT verification PEM. Use a quoted multiline value. |
| `CLERK_SECRET_KEY` | Clerk development secret key for Organization invitations, membership updates, and claim synchronization. |
| `GROUNDWORK_LOCAL_DATABASE_URL` | Neon connection URL for `crm-local`, database `groundwork`, with role `groundwork_runtime_local`. |
| `GROUNDWORK_LOCAL_ENCRYPTION_KEY` | Existing 64-character hex encryption key for workspace integration settings. Preserve it to keep saved provider keys readable. |
| `GROUNDWORK_LOCAL_PROTECTED_CLERK_ORGS` | Comma-separated Clerk Organization IDs shared with other environments. Use the dedicated QA Organization for membership tests. |

## Checks

Run `pnpm lint --max-warnings=0`, `pnpm build`, and the local regression scripts.

```sh
for test in scripts/crm/test-*.mjs; do node "$test" || exit 1; done
```

## Database history

`pnpm db:generate` generates PostgreSQL migrations in `drizzle-postgres/`. The SQL and snapshots in `drizzle/` document the published CRM's D1 schema and support migration and recovery review. See [migration evidence](docs/CRM-MIGRATION-EVIDENCE.md).
