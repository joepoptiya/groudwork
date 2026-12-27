"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { ChevronsUpDown, House, type LucideIcon } from "lucide-react";
import ThemeToggle from "@/components/theme-toggle";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from "@/components/ui/breadcrumb";
import {
  Sidebar, SidebarContent, SidebarFooter, SidebarGroup, SidebarGroupContent, SidebarGroupLabel, SidebarHeader, SidebarInset,
  SidebarMenu, SidebarMenuBadge, SidebarMenuButton, SidebarMenuItem, SidebarProvider, SidebarTrigger, useSidebar,
} from "@/components/ui/sidebar";
import { TooltipProvider } from "@/components/ui/tooltip";

export type NavItem = {
  label: string;
  href: string;
  icon: LucideIcon;
  active?: boolean;
  badge?: number;
  /** Load the page from scratch instead of switching inside the app. */
  reload?: boolean;
  /** Switch the view in place. The link's address still works in a new tab. */
  onSelect?: () => void;
};
export type Crumb = { label: string; href?: string };
export type ShellUser = { name: string; detail: string };

type Props = {
  /** Where the logo goes. */
  homeHref?: string;
  navLabel: string;
  nav: NavItem[];
  crumbs: Crumb[];
  user: ShellUser;
  accountMenu: ReactNode;
  defaultOpen?: boolean;
  children: ReactNode;
};

/** The frame around every signed-in page. Screens decide which links to pass; the server still checks every request. */
export function AppShell({ homeHref = "/", navLabel, nav, crumbs, user, accountMenu, defaultOpen, children }: Props) {
  return <TooltipProvider>
    <SidebarProvider defaultOpen={defaultOpen}>
      <Sidebar collapsible="icon">
        <SidebarHeader className="p-3 group-data-[collapsible=icon]:p-2">
          <Link href={homeHref} className="flex items-center gap-2.5 overflow-hidden rounded-md" aria-label="Groundwork home">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground"><House className="size-4.5" /></span>
            <span className="text-lg font-bold tracking-tight text-white group-data-[collapsible=icon]:hidden">groundwork<span className="text-sidebar-ring">.</span></span>
          </Link>
        </SidebarHeader>
        <SidebarContent>
          <SidebarGroup>
            <SidebarGroupLabel>{navLabel}</SidebarGroupLabel>
            <SidebarGroupContent>
              <nav aria-label="Main navigation"><SidebarMenu className="gap-1">{nav.map(item => <NavLink key={item.href} item={item} />)}</SidebarMenu></nav>
            </SidebarGroupContent>
          </SidebarGroup>
        </SidebarContent>
        {/* On a phone the account menu is in the top bar, because the slide-out sidebar would block Clerk's pop-ups. */}
        <SidebarFooter className="hidden border-t border-sidebar-border md:flex"><AccountMenu user={user}>{accountMenu}</AccountMenu></SidebarFooter>
      </Sidebar>
      <SidebarInset className="min-w-0">
        <header className="sticky top-0 z-20 flex h-14 shrink-0 items-center gap-3 border-b border-border bg-card px-4">
          <SidebarTrigger />
          <Breadcrumb className="min-w-0">
            <BreadcrumbList className="flex-nowrap">{crumbs.map((crumb, index) => <CrumbItem key={crumb.label} crumb={crumb} last={index === crumbs.length - 1} />)}</BreadcrumbList>
          </Breadcrumb>
          <div className="ml-auto flex items-center gap-2 [&_.theme-toggle_span]:hidden">
            <ThemeToggle />
            <div className="md:hidden"><AccountMenu user={user} compact>{accountMenu}</AccountMenu></div>
          </div>
        </header>
        <div className="flex-1">{children}</div>
        <SiteFooter />
      </SidebarInset>
    </SidebarProvider>
  </TooltipProvider>;
}

function NavLink({ item }: { item: NavItem }) {
  const { setOpenMobile } = useSidebar();
  const current = item.active ? "page" as const : undefined;
  const link = item.reload
    ? <a href={item.href} aria-current={current} />
    : <Link href={item.href} aria-current={current} onNavigate={event => {
      setOpenMobile(false);
      if (item.onSelect) { event.preventDefault(); item.onSelect(); }
    }} />;
  return <SidebarMenuItem>
    <SidebarMenuButton render={link} isActive={item.active} tooltip={item.label}><item.icon /><span>{item.label}</span></SidebarMenuButton>
    {!!item.badge && <SidebarMenuBadge>{item.badge}</SidebarMenuBadge>}
  </SidebarMenuItem>;
}

function CrumbItem({ crumb, last }: { crumb: Crumb; last: boolean }) {
  if (last) return <BreadcrumbItem className="min-w-0"><BreadcrumbPage className="truncate font-medium">{crumb.label}</BreadcrumbPage></BreadcrumbItem>;
  return <>
    <BreadcrumbItem>{crumb.href ? <BreadcrumbLink render={<Link href={crumb.href} />}>{crumb.label}</BreadcrumbLink> : crumb.label}</BreadcrumbItem>
    <BreadcrumbSeparator />
  </>;
}

// A plain panel, not a dropdown: Clerk's own pop-ups open from inside it, and a dropdown would close underneath them.
function AccountMenu({ user, compact = false, children }: { user: ShellUser; compact?: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const initials = user.name.split(/\s+/).slice(0, 2).map(part => part[0] ?? "").join("").toUpperCase() || "U";
  const avatar = <Avatar><AvatarFallback className="bg-primary text-primary-foreground">{initials}</AvatarFallback></Avatar>;
  const trigger = { "aria-label": "Account menu", "aria-expanded": open, onClick: () => setOpen(!open) };
  return <div className="relative" onKeyDown={event => { if (event.key === "Escape") setOpen(false); }}>
    {compact
      ? <button type="button" data-slot="account-trigger" className="flex cursor-pointer rounded-full" {...trigger}>{avatar}</button>
      : <SidebarMenuButton size="lg" {...trigger}>
        {avatar}
        <span className="grid min-w-0 flex-1 leading-tight"><span className="truncate font-medium text-white">{user.name}</span><span className="truncate text-xs">{user.detail}</span></span>
        <ChevronsUpDown className="ml-auto" />
      </SidebarMenuButton>}
    {open && <div className={`absolute z-30 grid w-60 justify-items-start gap-3 rounded-lg border border-border bg-popover p-3 text-sm text-popover-foreground shadow-lg ${compact ? "top-full right-0 mt-2" : "bottom-full left-0 mb-2"}`}>{children}</div>}
  </div>;
}

export function SiteFooter() {
  return <footer className="flex items-center justify-between gap-4 border-t border-border bg-card px-4 py-3 text-xs text-muted-foreground">
    <span>© {new Date().getFullYear()} Groundwork</span><span>v{process.env.APP_VERSION}</span>
  </footer>;
}
