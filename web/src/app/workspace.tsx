"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useEffectEvent, useMemo, useState, type ReactNode } from "react";
import { Building2, CalendarDays, CircleDollarSign, ClipboardList, ContactRound, Home, LayoutDashboard, Menu, MoreHorizontal, Settings2, TrendingUp, X } from "lucide-react";
import ThemeToggle from "../components/theme-toggle";
import ContactsScreen from "../features/contacts/contacts-screen";
import PipelineScreen from "../features/pipeline/pipeline-screen";
import ProjectsScreen from "../features/projects/projects-screen";
import SettingsScreen from "../features/settings/settings-screen";
import TasksScreen from "../features/tasks/tasks-screen";
import { initials } from "../features/workspace/format";
import OverviewScreen from "../features/workspace/overview-screen";
import RecordModal from "../features/workspace/record-modal";
import { ACTIVE_STAGES, placeholder, type Contact, type Entity, type FormState, type Item, type Property, type Task, type View } from "../features/workspace/records";

const NAV: { id: View; label: string; icon: typeof Home }[] = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "pipeline", label: "Deal pipeline", icon: TrendingUp },
  { id: "properties", label: "Projects", icon: Building2 },
  { id: "contacts", label: "Contacts", icon: ContactRound },
  { id: "tasks", label: "Tasks", icon: ClipboardList },
  { id: "settings", label: "Settings", icon: Settings2 },
];

export default function Workspace({ displayName, email, workspaceName, role, localSession }: { displayName: string; email: string; workspaceName: string; role: "owner" | "admin" | "member"; localSession: { request: typeof fetch; accountControls: ReactNode } }) {
  const request = localSession.request;
  const router = useRouter();
  const searchParams = useSearchParams();
  const requestedView = searchParams.get("view");
  const editPropertyId = searchParams.get("editProperty");
  const [properties, setProperties] = useState<Property[]>([]);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("All stages");
  const [pipelineLayout, setPipelineLayout] = useState<"kanban" | "list">(() => {
    try {
      return window.localStorage.getItem("groundwork-pipeline-view") === "list" ? "list" : "kanban";
    } catch {
      return "kanban";
    }
  });
  const [modal, setModal] = useState<{ entity: Entity; item?: Item } | null>(null);
  const [form, setForm] = useState<FormState>({});
  const [saving, setSaving] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [canCreateProject, setCanCreateProject] = useState(role !== "member");
  const workspaceManager = role === "owner" || role === "admin";
  const view = NAV.find(item => item.id === requestedView && (item.id !== "settings" || workspaceManager))?.id ?? "overview";
  const roleGrants = (property: Property) => { try { return JSON.parse(property.project_grants || "[]") as string[]; } catch { return []; } };
  const canEditProperty = (property: Property) => workspaceManager || property.project_role === "owner" || property.project_role === "admin" || (property.project_role === "contributor" && (property.project_specialty === "agent" || roleGrants(property).includes("edit_property")));
  const canChangeStage = (property: Property) => workspaceManager || property.project_role === "owner" || property.project_role === "admin";
  const canEditAnalysis = (property: Property) => canChangeStage(property) || (property.project_role === "contributor" && (property.project_specialty === "analyst" || roleGrants(property).includes("edit_analysis")));
  const canEditCosting = (property: Property) => canChangeStage(property) || (property.project_role === "contributor" && (property.project_specialty === "contractor" || roleGrants(property).includes("edit_costing")));
  const canEditContact = (contact: Contact) => workspaceManager || (contact.project_ids || "").split(",").some(id => properties.some(property => property.id === id && property.project_role !== "viewer"));
  const canWrite = workspaceManager || properties.some(property => property.project_role && property.project_role !== "viewer");

  const refresh = useCallback((signal?: AbortSignal) =>
    request("/api/data", { cache: "no-store", signal }).then(async response => {
      const data = await response.json() as { error?: string; properties?: Property[]; contacts?: Contact[]; tasks?: Task[]; canCreateProject?: boolean };
      if (!response.ok) throw new Error(data.error || "Could not load workspace.");
      if (signal?.aborted) return;
      const loadedProperties = data.properties || [];
      setProperties(loadedProperties);
      setContacts(data.contacts || []);
      setTasks(data.tasks || []);
      setCanCreateProject(!!data.canCreateProject);
      setError("");
      return loadedProperties;
    }).catch(reason => {
      if (!signal?.aborted) setError(reason instanceof Error ? reason.message : "Could not load workspace.");
    }).finally(() => {
      if (!signal?.aborted) setLoading(false);
    }), [request]);

  const mutate = async (entity: Entity, action: "create" | "update" | "delete", data?: Record<string, unknown>, id?: string) => {
    const response = await request("/api/data", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ entity, action, data, id }) });
    const result = await response.json() as { error?: string; ok?: boolean; id?: string };
    if (!response.ok) throw new Error(result.error || "Could not save changes.");
    await refresh();
    return result;
  };

  const openModal = (entity: Entity, item?: Item) => {
    if (entity === "properties" && !item && !canCreateProject) { setNotice("Ask a workspace admin for permission to create projects."); return; }
    if (entity === "properties" && item && !canEditProperty(item as Property)) { setNotice("You cannot edit this project property."); return; }
    if (entity === "contacts" && item && !canEditContact(item as Contact)) { setNotice("You cannot edit this project contact."); return; }
    if (entity === "tasks" && item && !workspaceManager && !properties.some(property => property.id === (item as Task).property_id && property.project_role !== "viewer")) { setNotice("You cannot edit this project task."); return; }
    if (entity !== "properties" && !canWrite) { setNotice("You need an editable project assignment."); return; }
    const base = placeholder(entity);
    if (item) for (const key of Object.keys(base)) base[key] = String((item as unknown as Record<string, unknown>)[key] ?? "");
    if (entity === "contacts" && item) delete base.project_id;
    if (entity === "properties" && item) {
      if (!canEditAnalysis(item as Property)) { delete base.offer_price; delete base.arv; }
      if (!canEditCosting(item as Property)) delete base.rehab_cost;
    }
    setForm(base); setModal({ entity, item }); setError("");
  };
  const openRequestedProperty = useEffectEvent((property: Property) => {
    if (!modal) openModal("properties", property);
  });

  useEffect(() => {
    const controller = new AbortController();
    void refresh(controller.signal).then(properties => {
      if (controller.signal.aborted || !editPropertyId) return;
      const property = properties?.find(item => item.id === editPropertyId);
      if (property) openRequestedProperty(property);
    });
    return () => controller.abort();
  }, [refresh, editPropertyId]);

  const saveModal = async (event: React.FormEvent) => {
    event.preventDefault(); if (!modal) return;
    setSaving(true); setError("");
    try {
      const saved = await mutate(modal.entity, modal.item ? "update" : "create", form, modal.item?.id);
      setNotice(`${modal.entity === "properties" ? "Property" : modal.entity === "contacts" ? "Contact" : "Task"} saved.`);
      setModal(null);
      if (modal.entity === "properties") {
        if (!modal.item && saved.id) router.push(`/projects/${encodeURIComponent(saved.id)}`);
        else if (modal.item) {
          const returnTo = searchParams.get("returnTo");
          if (returnTo?.startsWith("/projects/") && !returnTo.startsWith("//")) router.push(returnTo);
        }
      }
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Could not save changes."); }
    finally { setSaving(false); }
  };
  const deleteItem = async () => {
    if (!modal?.item) return;
    if ((modal.entity === "properties" || modal.entity === "contacts") && !workspaceManager) { setNotice("Workspace admin access required to delete this record."); return; }
    if (!window.confirm("Delete this record? This cannot be undone.")) return;
    setSaving(true); setError("");
    try { await mutate(modal.entity, "delete", undefined, modal.item.id); setNotice("Record deleted."); setModal(null); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Could not delete record."); }
    finally { setSaving(false); }
  };
  const updateQuick = async (entity: Entity, id: string, data: Record<string, unknown>) => {
    if (!canWrite) { setNotice("You need an editable project assignment."); return; }
    try { await mutate(entity, "update", data, id); setNotice("Updated."); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Could not update record."); }
  };

  const activeDeals = properties.filter(p => ACTIVE_STAGES.includes(p.stage));
  const openTasks = tasks.filter(t => t.status !== "Done");
  const pipelineValue = activeDeals.reduce((sum, p) => sum + (p.arv || p.asking_price || 0), 0);
  const overdue = openTasks.filter(t => t.due_date && t.due_date < new Date().toISOString().slice(0, 10)).length;
  const filteredProperties = useMemo(() => properties.filter(p => (filter === "All stages" || p.stage === filter) && `${p.address} ${p.city} ${p.state} ${p.stage}`.toLowerCase().includes(query.toLowerCase())), [properties, filter, query]);
  const filteredContacts = useMemo(() => contacts.filter(c => `${c.name} ${c.role} ${c.company || ""} ${c.email || ""}`.toLowerCase().includes(query.toLowerCase())), [contacts, query]);
  const filteredTasks = useMemo(() => tasks.filter(t => `${t.title} ${t.notes || ""}`.toLowerCase().includes(query.toLowerCase())), [tasks, query]);
  const contactName = (id: string | null) => contacts.find(c => c.id === id)?.name || "—";
  const propertyName = (id: string | null) => properties.find(p => p.id === id)?.address || "—";
  const firstName = displayName.includes("@") ? displayName.split("@")[0] : displayName.split(" ")[0];
  const switchView = (next: View) => { if (next === "settings" && !workspaceManager) return; setQuery(""); setFilter("All stages"); setMenuOpen(false); setAccountOpen(false); window.history.replaceState(null, "", next === "overview" ? "/" : `/?view=${next}`); };
  const switchPipelineLayout = (next: "kanban" | "list") => { setPipelineLayout(next); try { window.localStorage.setItem("groundwork-pipeline-view", next); } catch { /* The view still changes for this page. */ } };
  const openProperty = (property: Property) => router.push(`/projects/${encodeURIComponent(property.id)}`);

  return <div className="app-shell">
    <aside className={`sidebar ${menuOpen ? "sidebar-open" : ""}`}>
      <div className="brand"><span className="brand-mark"><Home size={21} strokeWidth={2.5} /></span><span className="brand-word">groundwork<span className="brand-dot">.</span><small>INVESTOR CRM</small></span></div>
      <div className="sidebar-label">WORKSPACE</div>
      <nav aria-label="Main navigation" className="nav-list">{NAV.filter(item => item.id !== "settings" || workspaceManager).map(item => <button key={item.id} className={`nav-item ${view === item.id ? "active" : ""}`} onClick={() => switchView(item.id)}><item.icon size={19} strokeWidth={1.9} /><span>{item.label}</span>{item.id === "tasks" && openTasks.length > 0 && <span className="nav-count">{openTasks.length}</span>}</button>)}</nav>
      <div className="sidebar-bottom"><div className="sidebar-tip"><div className="tip-icon"><CircleDollarSign size={19} /></div><strong>Stay on top of every deal</strong><p>Keep property details, people, and next steps in one place.</p></div><div className="account-wrap"><button type="button" className="account" aria-label="Account menu" aria-expanded={accountOpen} aria-controls="account-menu" onClick={() => setAccountOpen(!accountOpen)}><span className="avatar">{initials(firstName || "U")}</span><span className="account-copy"><strong>{firstName || "Investor"}</strong><span>{workspaceName}</span></span><MoreHorizontal size={18} /></button>{accountOpen && <div className="account-menu" id="account-menu"><div className="account-menu-heading">SIGNED IN AS · {role.toUpperCase()}</div><div className="account-menu-email" title={email}>{email}</div>{workspaceManager && <a href="/team" className="sign-out">Team &amp; invites</a>}{localSession.accountControls}</div>}</div></div>
    </aside>

    <div className="main-area">
      <header className="topbar"><button className="mobile-menu icon-button" aria-label="Open menu" onClick={() => setMenuOpen(!menuOpen)}><Menu size={21} /></button><div className="breadcrumb">Workspace <span>/</span> <strong>{NAV.find(n => n.id === view)?.label}</strong></div><div className="top-actions"><ThemeToggle /><span className="today"><CalendarDays size={16} /> {new Date().toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}</span><div className="top-avatar">{initials(firstName || "U")}</div></div></header>
      <main className="content">
        {error && <div className="alert error" role="alert">{error}<button aria-label="Dismiss" onClick={() => setError("")}><X size={16} /></button></div>}
        {notice && <div className="alert notice" role="status">{notice}<button aria-label="Dismiss" onClick={() => setNotice("")}><X size={16} /></button></div>}
        {!canWrite && <div className="alert notice">Your projects are read only. Ask a project admin for a contributor role to make changes.</div>}

        {view === "overview" && <OverviewScreen firstName={firstName} properties={properties} contacts={contacts} activeDeals={activeDeals} openTasks={openTasks} pipelineValue={pipelineValue} overdue={overdue} canCreateProject={canCreateProject} propertyName={propertyName} contactName={contactName} switchView={switchView} openProperty={openProperty} openModal={openModal} />}

        {view === "pipeline" && <PipelineScreen properties={properties} activeDeals={activeDeals} pipelineValue={pipelineValue} pipelineLayout={pipelineLayout} switchPipelineLayout={switchPipelineLayout} canCreateProject={canCreateProject} canChangeStage={canChangeStage} contactName={contactName} updateQuick={updateQuick} openProperty={openProperty} openModal={openModal} setForm={setForm} />}

        {view === "properties" && <ProjectsScreen filteredProperties={filteredProperties} query={query} setQuery={setQuery} filter={filter} setFilter={setFilter} canCreateProject={canCreateProject} contactName={contactName} openProperty={openProperty} openModal={openModal} />}

        {view === "contacts" && <ContactsScreen filteredContacts={filteredContacts} query={query} setQuery={setQuery} openModal={openModal} />}

        {view === "tasks" && <TasksScreen filteredTasks={filteredTasks} openTasks={openTasks} query={query} setQuery={setQuery} propertyName={propertyName} contactName={contactName} updateQuick={updateQuick} openModal={openModal} />}
        {view === "settings" && <SettingsScreen canCreateProject={canCreateProject} openModal={openModal} />}
        {loading && <div className="loading-overlay">Loading your workspace...</div>}
      </main>
    </div>

    {modal && <RecordModal modal={modal} setModal={setModal} form={form} setForm={setForm} saveModal={saveModal} deleteItem={deleteItem} saving={saving} error={error} properties={properties} contacts={contacts} workspaceManager={workspaceManager} canChangeStage={canChangeStage} canEditAnalysis={canEditAnalysis} canEditCosting={canEditCosting} />}
  </div>;
}
