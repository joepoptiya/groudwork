# Groundwork CRM migration evidence

This record preserves the December 2026 D1 reconciliation and the retirement of both ChatGPT Sites. See [project status](PROJECT-STATUS.md) for the current CRM environment.

## December 20, 2026 verification

The verification used the `working` branch in `/Users/joepoptiya/repo/Codex/groundwork`. The published [Groundwork CRM](https://groundwork-investor-crm-2026.flutedsequoia4.chatgpt.site/) was active at version 18. Its Sites project ID was `appgprj_6b217b19af9c8191abbcc0a4b9fce3ce`, and its D1 binding was `DB`. The Sites inventory exposed the logical binding and all 18 CRM tables. The backing Cloudflare account and database UUID were unconfirmed.

The private [Epic 0 staging Site](https://groundwork-epic0-staging-2026.flutedsequoia4.chatgpt.site/epic0) was active at version 13. The dedicated Groundwork Clerk application had a development instance only. Neon project `raspy-pine-10318153`, database `groundwork`, had 19 public tables with row-level security on `epic-0-staging` (`br-raspy-sound-af9drmmm`) and zero public tables on `main` (`br-twilight-rain-afdwhgel`).

The isolated `crm-preproduction` branch (`br-rapid-credit-afggwwqp`) was created from the empty `main` database. The five Postgres migrations available at the time were applied in one transaction, with their source hashes recorded in Drizzle's migration journal. A follow-up query verified 19 public tables with RLS, the restricted `groundwork_app` group, and zero users, workspaces, and properties. At that point the branch had no CRM deployment or runtime login. Its direct endpoint was `ep-gentle-art-afodc2av.c-2.us-west-2.aws.neon.tech`.

The table below compares the paged live D1 read with the existing Neon rehearsal. Matching compares every legacy column, including IDs, roles, grants, hashes, session records, and integration ciphertext. These were separate read-only scans during normal operation.

| Table | D1 rows | Staging rows | Matched | Missing | Extra |
| --- | ---: | ---: | ---: | ---: | ---: |
| `app_sessions` | 1 | 1 | 1 | 0 | 0 |
| `app_users` | 3 | 5 | 3 | 0 | 2 |
| `auth_rate_limits` | 6 | 6 | 6 | 0 | 0 |
| `contacts` | 0 | 0 | 0 | 0 | 0 |
| `email_settings` | 1 | 1 | 1 | 0 | 0 |
| `email_verifications` | 0 | 0 | 0 | 0 | 0 |
| `password_reset_tokens` | 0 | 0 | 0 | 0 | 0 |
| `project_analysis` | 0 | 0 | 0 | 0 | 0 |
| `project_contacts` | 0 | 0 | 0 | 0 | 0 |
| `project_cost_items` | 0 | 0 | 0 | 0 | 0 |
| `project_members` | 2 | 2 | 2 | 0 | 0 |
| `properties` | 1 | 1 | 1 | 0 | 0 |
| `property_enrichment` | 0 | 0 | 0 | 0 | 0 |
| `realie_integrations` | 1 | 1 | 1 | 0 | 0 |
| `tasks` | 1 | 1 | 1 | 0 | 0 |
| `user_integrations` | 1 | 1 | 1 | 0 | 0 |
| `workspace_members` | 2 | 4 | 2 | 0 | 2 |
| `workspaces` | 1 | 3 | 1 | 0 | 2 |
| **Total** | **20** | **26** | **20** | **0** | **6** |

The six additional staging rows were two users, two workspaces, and two memberships. Catalog checks found two workspaces with bootstrap-style IDs, one user with the bootstrap placeholder email and no password hash, and one corresponding owner membership. The scan did not attribute the remaining staging-only account and membership. Zero legacy users and zero legacy workspaces had Clerk identifiers mapped on this branch. Ciphertext equality passed. Decryption with the live encryption key and third-party integration calls were outside the rehearsal.

A separate read-only scan found two relationship failures across 25 checks. The sole RentCast row and sole Realie row shared a legacy owner ID that matched no D1 workspace or account in the scan. The settings handlers looked up records by workspace ID. The migration plan at the time called for retaining both ciphertext rows and their original IDs and confirming workspace ownership before granting access. The copy tool reported the failures and withheld a successful reconciliation pending resolution.

## Current scope

The Next.js CRM uses Clerk Development and the isolated Neon `crm-local` branch. That database started empty. The fresh-start decision superseded the D1 import plan for records, accounts, grants, and integration keys. Each workspace supplies its own integration keys. The reconciliation above documents the rehearsal and its findings.

## Published Site retirement

On 2026-12-22 the owner explicitly authorized permanent deletion of the published Groundwork CRM, with no tested current restore. Before deletion, Sites reported one managed D1 binding (`DB`) with 18 tables, zero linked schedules, and no custom domains. Support reported that Sites exposes the binding name while the backing Cloudflare account ID and database UUID are unavailable through documented controls.

The owner UI accepted permanent deletion of `groundwork-investor-crm-2026` (`appgprj_6b217b19af9c8191abbcc0a4b9fce3ce`). The Sites list no longer includes the project, both project lookup and D1 overview return project not found, and a fresh request to the former URL showed **Site not found**. The separate Epic 0 staging Site remained active. The provider-side resource reclamation and final billing status were not independently visible. The December rehearsal above remains historical evidence and does not represent a current recovery backup.

The owner subsequently approved permanent deletion of Groundwork Epic 0 Staging (`appgprj_6b2653a1b390819186f7dfb3ad9aaff3`). The Site had no custom domains or enabled schedules. Sites returned project not found after the deletion. The external Clerk development application and Neon databases were outside the approved deletion scope.
