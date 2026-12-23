# Groundwork CRM migration evidence

## December 20, 2026 verification

The active checkout is `/Users/joepoptiya/repo/Codex/groundwork` on `working`. The published [Groundwork CRM](https://groundwork-investor-crm-2026.flutedsequoia4.chatgpt.site/) is active at version 18. Its Sites project ID is `appgprj_6b217b19af9c8191abbcc0a4b9fce3ce`, and its D1 binding is `DB`. The Sites inventory exposes the logical binding and all 18 CRM tables. The backing Cloudflare account and database UUID still need to be confirmed through the owning control plane.

The private [Epic 0 staging Site](https://groundwork-epic0-staging-2026.flutedsequoia4.chatgpt.site/epic0) is active at version 13. The dedicated Groundwork Clerk application has a development instance only. Neon project `raspy-pine-10318153`, database `groundwork`, has 19 public tables with row-level security on `epic-0-staging` (`br-raspy-sound-af9drmmm`) and zero public tables on `main` (`br-twilight-rain-afdwhgel`).

The isolated `crm-preproduction` branch (`br-rapid-credit-afggwwqp`) was created from the empty `main` database. All five checked-in Postgres migrations were applied in one transaction, with their source hashes recorded in Drizzle's migration journal. A follow-up query verified 19 public tables with RLS, the restricted `groundwork_app` group, and zero users, workspaces, and properties. The branch has no CRM deployment or runtime login yet. Its direct endpoint is `ep-gentle-art-afodc2av.c-2.us-west-2.aws.neon.tech`.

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

The six additional staging rows are two users, two workspaces, and two memberships. Catalog checks found two workspaces with bootstrap-style IDs, one user with the bootstrap placeholder email and no password hash, and one corresponding owner membership. The remaining staging-only account and membership have not been attributed. Zero legacy users and zero legacy workspaces have Clerk identifiers mapped on this branch. Ciphertext equality passed. Decryption with the live encryption key and third-party integration calls remain unverified.

A separate live scan found two relationship failures across 25 checks. The sole RentCast row and sole Realie row share a legacy owner ID that matches no current D1 workspace or account. The current settings handlers look up records by workspace ID. Preserve both ciphertext rows and their original IDs, and confirm the intended workspace ownership before permitting access in the new runtime. The copy tool reports these failures and withholds a successful reconciliation until they have an explicit resolution.

## Current scope

The local CRM starts from an empty Neon database. The comparison above is historical evidence. No D1 records, accounts, grants, or integration keys are being imported. Integration keys are entered separately for each workspace. Hosting and changes to the published D1 CRM are outside the current local milestone.

## Published Site retirement

On 2026-12-22 the owner explicitly authorized permanent deletion of the published Groundwork CRM, with no tested current restore. Before deletion, Sites reported one managed D1 binding (`DB`) with 18 tables, zero linked schedules, and no custom domains. Support reported that Sites exposes the binding name while the backing Cloudflare account ID and database UUID are unavailable through documented controls.

The owner UI accepted permanent deletion of `groundwork-investor-crm-2026` (`appgprj_6b217b19af9c8191abbcc0a4b9fce3ce`). The Sites list no longer includes the project, both project lookup and D1 overview return project not found, and a fresh request to the former URL showed **Site not found**. The separate Epic 0 staging Site remained active. The provider-side resource reclamation and final billing status were not independently visible. The December rehearsal above remains historical evidence and does not represent a current recovery backup.

The owner subsequently approved permanent deletion of Groundwork Epic 0 Staging (`appgprj_6b2653a1b390819186f7dfb3ad9aaff3`). The Site had no custom domains or enabled schedules. Sites returned project not found after the deletion. The external Clerk development application and Neon databases were outside the approved deletion scope.
