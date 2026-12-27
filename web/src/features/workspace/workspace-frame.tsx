"use client";

import { OrganizationSwitcher, SignOutButton, UserButton, useUser } from "@clerk/react";
import { Building2, ClipboardList, ContactRound, LayoutDashboard, Settings2, TrendingUp, Users } from "lucide-react";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { AppShell, type NavItem } from "@/components/app-shell";
import { useWorkspace, WorkspaceContent, type WorkspaceRole } from "./workspace-provider";

/** The sidebar, top bar and footer around every workspace page. */
export default function WorkspaceFrame({ workspaceName, role, children }: { workspaceName: string; role: WorkspaceRole; children: ReactNode }) {
  const { base, properties, tasks, workspaceManager, projectHref } = useWorkspace();
  const { user } = useUser();
  const pathname = usePathname();
  const displayName = user?.fullName || user?.firstName || "Investor";
  const email = user?.primaryEmailAddress?.emailAddress || "";

  const page = (label: string, path: string, icon: NavItem["icon"], badge?: number): NavItem =>
    ({ label, icon, badge, href: `${base}${path}`, active: pathname === `${base}${path}` || (path !== "" && pathname.startsWith(`${base}${path}/`)) });

  // Hiding a link is only a convenience. The server checks access on every request.
  const nav: NavItem[] = [
    page("Overview", "", LayoutDashboard),
    page("Deal pipeline", "/pipeline", TrendingUp),
    page("Projects", "/projects", Building2),
    page("Contacts", "/contacts", ContactRound),
    page("Tasks", "/tasks", ClipboardList, tasks.filter(task => task.status !== "Done").length),
    ...(workspaceManager ? [
      { label: "Team", icon: Users, href: "/team", reload: true },
      page("Settings", "/settings", Settings2),
    ] : []),
  ];

  const current = nav.find(item => item.active);
  const project = properties.find(property => pathname === projectHref(property.id));
  const crumbs = [{ label: workspaceName, href: base }, { label: current?.label ?? "Overview", href: current?.href }];
  if (project) crumbs.push({ label: project.address, href: undefined });

  return <AppShell
    homeHref={base}
    navLabel="Workspace"
    nav={nav}
    crumbs={crumbs}
    user={{ name: displayName.split(" ")[0], detail: workspaceName }}
    defaultOpen={typeof document === "undefined" || !document.cookie.includes("sidebar_state=false")}
    accountMenu={<>
      <div className="grid w-full gap-0.5">
        <strong>{displayName}</strong>
        <span className="truncate text-muted-foreground" title={email}>{email}</span>
        <span className="text-xs text-muted-foreground capitalize">Workspace {role}</span>
      </div>
      <OrganizationSwitcher hidePersonal afterSelectOrganizationUrl="/w/:slug" afterCreateOrganizationUrl="/w/:slug" />
      <UserButton />
      <SignOutButton />
      {user?.publicMetadata.gw_system_admin === true && <a href="/admin">System admin</a>}
    </>}
  >
    <WorkspaceContent>{children}</WorkspaceContent>
  </AppShell>;
}
