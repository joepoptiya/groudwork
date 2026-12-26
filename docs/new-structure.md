# Groundwork structure

This is the agreed target structure. It is being built in steps, so check the code before assuming a route exists.

- **now**: exists today, though it may still be at an older address
- **next**: added with the shared workspace layout
- **later**: add it with its feature. Do not create empty folders for it.

## Routes

```
web/src/app/
├── layout.tsx                        now    whole site
├── not-found.tsx, error.tsx          next
│
├── (marketing)/                      Public
│   ├── page.tsx                      next   /  opens the app or sign-in until there is a home page
│   └── pricing, privacy, terms       later
│
├── (auth)/                           Signed out
│   ├── sign-in/                      next   /sign-in  (at / today)
│   └── sign-up/                      now    /sign-up  (at /signup today)
│
├── (external)/                       No account, private link
│   ├── share/[token]/                later  view-only project link
│   └── sign/[token]/                 later  sign a document
│
├── onboarding/                       Signed in, no workspace yet
│   └── organization, plan, workspace later
│
├── (workspace)/w/[workspaceSlug]/    Signed in, inside a workspace
│   ├── layout.tsx                    next   shared sidebar, top bar, footer
│   ├── loading.tsx, error.tsx        next
│   ├── page.tsx                      next   opens overview
│   ├── overview/                     now
│   ├── pipeline/                     now
│   ├── projects/                     now
│   │   └── [projectId]/
│   │       ├── layout.tsx            next   project heading and tabs
│   │       ├── page.tsx              now    project overview
│   │       ├── property, tasks, analysis, costing, team   now (tabs today)
│   │       └── documents/            later
│   ├── contacts/                     now
│   │   └── [contactId]/              later
│   ├── tasks/                        now
│   │   └── [taskId]/                 later
│   ├── documents/                    later
│   │   └── [documentId]/             later
│   ├── team/                         now
│   │   └── [memberId]/               later
│   └── settings/                     now
│       └── integrations, billing     later
│
├── admin/                            System admins only
│   ├── page.tsx                      now
│   ├── workspaces/[workspaceId]/     later
│   └── users/[userId]/               later
│
└── api/                              Endpoints, not pages
    ├── data, projects/[id], properties/[id], settings, team, admin   now
    └── webhooks/clerk, webhooks/stripe                               later
```

## Code

```
web/src/
├── app/          routes and layouts only
├── components/   shared controls (ui/) and blocks, with no business rules
├── features/     one folder per area: screens, forms, wording
├── hooks/        shared React hooks
└── server/       sign-in checks, data access, database schema and migrations
```

Imports go one way: `app` uses `features`, and `features` uses `components`. Browser code may import only types from `server`.

## Rules

1. The workspace slug in the address chooses a workspace. It never grants access. The server checks membership and project access on every request.
2. Do not rely on a layout for security. Check access where data is read or changed.
3. Records use IDs in addresses, not names or street addresses.
4. Each record has one address. A task opened from a project still opens at `tasks/[taskId]`.
5. A deal is a project, so the pipeline opens `projects/[projectId]`.
6. Share and signing links need no account. They must be hard to guess, expire, be revocable, and open only what was shared.
7. When an address changes, redirect the old one.