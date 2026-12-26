├── drizzle/                        # Generated SQL migrations & Drizzle meta files
├── public/                         # Static assets (logos, favicons, OG images)
├── src/
│   ├── app/                        # Next.js App Router (Routing & Layouts ONLY)
│   │   ├── (marketing)/            # Public landing pages, pricing, blog (unauthenticated)
│   │   │   ├── layout.tsx          # Public navbar & footer
│   │   │   └── page.tsx
│   │   ├── (auth)/                 # Clerk sign-in / sign-up routes
│   │   │   ├── sign-in/[[...sign-in]]/page.tsx
│   │   │   └── sign-up/[[...sign-up]]/page.tsx
│   │   ├── (dashboard)/            # Authenticated SaaS workspace
│   │   │   ├── onboarding/         # Org creation / invite acceptance flow
│   │   │   └── [tenantSlug]/       # Dynamic tenant context (or subdomain rewrite target)
│   │   │       ├── layout.tsx      # Tenant verification + AppShell (Sidebar/Header)
│   │   │       ├── page.tsx        # Tenant overview
│   │   │       ├── settings/       # Billing, team members, org settings
│   │   │       └── [feature]/      # Feature routes (e.g., projects, analytics)
│   │   ├── api/
│   │   │   └── webhooks/
│   │   │       ├── clerk/route.ts  # Sync Clerk Users & Orgs -> Neon DB
│   │   │       └── stripe/route.ts # Subscription & billing sync
│   │   ├── layout.tsx              # Root layout (<ClerkProvider>, fonts, ThemeProvider)
│   │   └── globals.css             # Tailwind + shadcn/ui CSS variables
│   │
│   ├── components/                 # Shared, cross-feature UI components
│   │   ├── ui/                     # Raw shadcn/ui primitives (button, dialog, table, etc.)
│   │   └── layout/                 # Global layout shells (app-sidebar, org-switcher, navbar)
│   │
│   ├── db/                         # Neon & Drizzle configuration
│   │   ├── index.ts                # Neon HTTP/WebSocket client + Drizzle instance
│   │   ├── schema/                 # Modular Drizzle table definitions & relations
│   │   │   ├── index.ts            # Re-exports all schemas
│   │   │   ├── users.ts
│   │   │   ├── tenants.ts          # Organizations / Workspaces + memberships
│   │   │   └── projects.ts         # Domain tables (all include tenantId)
│   │   └── queries/                # Reusable, tenant-scoped read helpers
│   │
│   ├── modules/                    # Domain-driven business logic (The core of your SaaS)
│   │   ├── billing/
│   │   ├── projects/
│   │   │   ├── actions.ts          # Next.js Server Actions ('use server')
│   │   │   ├── schemas.ts          # Zod validation schemas
│   │   │   ├── components/         # Feature-specific UI (e.g., project-card.tsx)
│   │   │   └── types.ts
│   │   └── tenants/
│   │
│   ├── lib/                        # Core utilities & third-party SDK wrappers
│   │   ├── auth.ts                 # Helper to get current Clerk user + verify tenant access
│   │   ├── stripe.ts
│   │   └── utils.ts                # shadcn/ui `cn()` helper & formatters
│   │
│   └── proxy.ts                    # Next.js 16+ middleware/proxy (or middleware.ts in <=15)
│
├── drizzle.config.ts               # Drizzle Kit configuration pointing to Neon
├── components.json                 # shadcn/ui CLI config (aliases -> @/components/ui)
└── next.config.ts
