# Groundwork versions

The number in `package.json` is the application version shown in the site footer. Bump it for each published feature or fix release.

## 0.4.0 — Shared lists

- Rebuilt the Projects, Contacts, Deals, and Tasks lists on one shared table with sorting and pages of 20.
- Added links to projects from the address, and a clear button when a search finds nothing.
- Combined open and completed tasks into one list with a To do, Completed, or All tasks filter.
- Added an Overdue badge on tasks that uses your local date.
- Set up shadcn/ui components with Groundwork colors in light and dark mode.

## 0.3.0 — Project work areas

- Added Overview, Property Details, Tasks, Analysis, Costing, and Team sections to each project page at `/projects/[id]`.
- Added a project task list with task ID, title, description, and status.
- Added a flip analysis using project purchase, resale, renovation, and transaction cost inputs.
- Added project costing lines and renovation totals that feed the flip analysis.
- Kept project level access rules on each new section and its API.

## 0.2.0 — Project access

- Introduced project membership and project roles for each deal property.
- Limited ordinary members to assigned projects and their linked records.
- Added project team assignment, specialties, and module grants.
- Preserved existing members' access to their existing workspace deals during migration.
- Added the application version to the footer.

## 0.1.0 — Initial CRM

- Workspace CRM, property imports and comps, account authentication, invitations, and system administration.
