"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState, type ReactNode } from "react";
import { Building2, ClipboardList, ContactRound, LayoutDashboard, Settings2, TrendingUp, Users, type LucideIcon } from "lucide-react";
import { AppShell, type NavItem } from "@/components/app-shell";
import ContactsScreen from "../contacts/contacts-screen";
import PipelineScreen from "../pipeline/pipeline-screen";
import ProjectsScreen from "../projects/projects-screen";
import SettingsScreen from "../settings/settings-screen";
import TasksScreen from "../tasks/tasks-screen";
import OverviewScreen from "./overview-screen";
import { ACTIVE_STAGES, type Property, type View } from "./records";
import { useWorkspace, WorkspaceContent, WorkspaceProvider, type WorkspaceRole } from "./workspace-provider";

const NAV: { id: View; label: string; icon: LucideIcon }[] = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "pipeline", label: "Deal pipeline", icon: TrendingUp },
  { id: "properties", label: "Projects", icon: Building2 },
  { id: "contacts", label: "Contacts", icon: ContactRound },
  { id: "tasks", label: "Tasks", icon: ClipboardList },
  { id: "settings", label: "Settings", icon: Settings2 },
];

type Props = {
  displayName: string;
  email: string;
  workspaceName: string;
  role: WorkspaceRole;
  localSession: { request: typeof fetch; accountControls: ReactNode };
};

export default function Workspace(props: Props) {
  return <WorkspaceProvider role={props.role} request={props.localSession.request}>
    <WorkspaceScreens {...props} />
  </WorkspaceProvider>;
}

function WorkspaceScreens({ displayName, email, workspaceName, role, localSession }: Props) {
  const { properties, contacts, tasks, workspaceManager, canCreateProject, canChangeStage, propertyName, contactName, setForm, openModal, updateQuick } = useWorkspace();
  const router = useRouter();
  const requestedView = useSearchParams().get("view");
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("All stages");
  const [pipelineLayout, setPipelineLayout] = useState<"kanban" | "list">(() => {
    try {
      return window.localStorage.getItem("groundwork-pipeline-view") === "list" ? "list" : "kanban";
    } catch {
      return "kanban";
    }
  });
  const view = NAV.find(item => item.id === requestedView && (item.id !== "settings" || workspaceManager))?.id ?? "overview";

  const activeDeals = properties.filter(p => ACTIVE_STAGES.includes(p.stage));
  const openTasks = tasks.filter(t => t.status !== "Done");
  const pipelineValue = activeDeals.reduce((sum, p) => sum + (p.arv || p.asking_price || 0), 0);
  const overdue = openTasks.filter(t => t.due_date && t.due_date < new Date().toISOString().slice(0, 10)).length;
  const filteredProperties = useMemo(() => properties.filter(p => (filter === "All stages" || p.stage === filter) && `${p.address} ${p.city} ${p.state} ${p.stage}`.toLowerCase().includes(query.toLowerCase())), [properties, filter, query]);
  const filteredContacts = useMemo(() => contacts.filter(c => `${c.name} ${c.role} ${c.company || ""} ${c.email || ""}`.toLowerCase().includes(query.toLowerCase())), [contacts, query]);
  const filteredTasks = useMemo(() => tasks.filter(t => `${t.title} ${t.notes || ""}`.toLowerCase().includes(query.toLowerCase())), [tasks, query]);
  const firstName = displayName.includes("@") ? displayName.split("@")[0] : displayName.split(" ")[0];
  const switchView = (next: View) => { if (next === "settings" && !workspaceManager) return; setQuery(""); setFilter("All stages"); window.history.replaceState(null, "", next === "overview" ? "/" : `/?view=${next}`); };
  const switchPipelineLayout = (next: "kanban" | "list") => { setPipelineLayout(next); try { window.localStorage.setItem("groundwork-pipeline-view", next); } catch { /* The view still changes for this page. */ } };
  const openProperty = (property: Property) => router.push(`/projects/${encodeURIComponent(property.id)}`);

  // Hiding a link is only a convenience. The server checks access on every request.
  const nav: NavItem[] = NAV.filter(item => item.id !== "settings" || workspaceManager).map(item => ({
    label: item.label, icon: item.icon, active: view === item.id,
    href: item.id === "overview" ? "/" : `/?view=${item.id}`,
    badge: item.id === "tasks" ? openTasks.length : undefined,
    onSelect: () => switchView(item.id),
  }));
  if (workspaceManager) nav.splice(-1, 0, { label: "Team", icon: Users, href: "/team", reload: true });

  return <AppShell
    navLabel="Workspace"
    nav={nav}
    crumbs={[{ label: "Workspace" }, { label: NAV.find(item => item.id === view)?.label ?? "Overview" }]}
    user={{ name: firstName || "Investor", detail: workspaceName }}
    defaultOpen={typeof document === "undefined" || !document.cookie.includes("sidebar_state=false")}
    accountMenu={<><div className="grid w-full gap-0.5"><strong>{displayName}</strong><span className="truncate text-muted-foreground" title={email}>{email}</span><span className="text-xs text-muted-foreground capitalize">Workspace {role}</span></div>{localSession.accountControls}</>}
  >
    <WorkspaceContent>
      {view === "overview" && <OverviewScreen firstName={firstName} properties={properties} contacts={contacts} activeDeals={activeDeals} openTasks={openTasks} pipelineValue={pipelineValue} overdue={overdue} canCreateProject={canCreateProject} propertyName={propertyName} contactName={contactName} switchView={switchView} openProperty={openProperty} openModal={openModal} />}
      {view === "pipeline" && <PipelineScreen properties={properties} activeDeals={activeDeals} pipelineValue={pipelineValue} pipelineLayout={pipelineLayout} switchPipelineLayout={switchPipelineLayout} canCreateProject={canCreateProject} canChangeStage={canChangeStage} contactName={contactName} updateQuick={updateQuick} openProperty={openProperty} openModal={openModal} setForm={setForm} />}
      {view === "properties" && <ProjectsScreen filteredProperties={filteredProperties} query={query} setQuery={setQuery} filter={filter} setFilter={setFilter} canCreateProject={canCreateProject} contactName={contactName} openProperty={openProperty} openModal={openModal} />}
      {view === "contacts" && <ContactsScreen filteredContacts={filteredContacts} query={query} setQuery={setQuery} openModal={openModal} />}
      {view === "tasks" && <TasksScreen filteredTasks={filteredTasks} openTasks={openTasks} query={query} setQuery={setQuery} propertyName={propertyName} contactName={contactName} updateQuick={updateQuick} openModal={openModal} />}
      {view === "settings" && <SettingsScreen canCreateProject={canCreateProject} openModal={openModal} />}
    </WorkspaceContent>
  </AppShell>;
}