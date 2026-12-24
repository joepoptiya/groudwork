"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useEffectEvent, useMemo, useState, type ReactNode } from "react";
import { Building2, CalendarDays, Check, ChevronDown, CircleDollarSign, ClipboardList, ContactRound, Home, LayoutDashboard, MapPin, Menu, MoreHorizontal, Plus, Search, Settings2, SlidersHorizontal, TrendingUp, X } from "lucide-react";
import SettingsPanel from "./settings-panel";
import ThemeToggle from "../components/theme-toggle";

type Property = { id: string; address: string; city: string; state: string; zip: string | null; property_type: string; stage: string; asking_price: number | null; offer_price: number | null; arv: number | null; rehab_cost: number | null; seller_id: string | null; notes: string | null; created_at: string; updated_at: string; project_role: "owner" | "admin" | "contributor" | "viewer" | null; project_specialty: string | null; project_grants: string | null };
type Contact = { id: string; name: string; role: string; phone: string | null; email: string | null; company: string | null; notes: string | null; project_ids: string | null; created_at: string; updated_at: string };
type Task = { id: string; title: string; due_date: string | null; status: string; property_id: string | null; contact_id: string | null; notes: string | null; created_at: string; updated_at: string };
type Entity = "properties" | "contacts" | "tasks";
type View = "overview" | "pipeline" | "properties" | "contacts" | "tasks" | "settings";
type Item = Property | Contact | Task;
type FormState = Record<string, string>;

const STAGES = ["New lead", "Contacted", "Analyzing", "Offer made", "Under contract", "Closed", "Lost"];
const ACTIVE_STAGES = STAGES.slice(0, 5);
const NAV: { id: View; label: string; icon: typeof Home }[] = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "pipeline", label: "Deal pipeline", icon: TrendingUp },
  { id: "properties", label: "Projects", icon: Building2 },
  { id: "contacts", label: "Contacts", icon: ContactRound },
  { id: "tasks", label: "Tasks", icon: ClipboardList },
  { id: "settings", label: "Settings", icon: Settings2 },
];
const money = (value: number | null | undefined) => value == null ? "—" : new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(value);
const shortMoney = (value: number) => new Intl.NumberFormat("en-US", { notation: "compact", style: "currency", currency: "USD", maximumFractionDigits: 1 }).format(value);
const formatDate = (date: string | null) => date ? new Date(`${date}T12:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "No due date";
const initials = (name: string) => name.split(/\s+/).slice(0, 2).map(part => part[0] || "").join("").toUpperCase();
const placeholder = (entity: Entity): FormState => entity === "properties" ? { address: "", city: "", state: "", zip: "", property_type: "Single family", stage: "New lead", asking_price: "", offer_price: "", arv: "", rehab_cost: "", seller_id: "", notes: "" } : entity === "contacts" ? { name: "", role: "Seller", phone: "", email: "", company: "", project_id: "", notes: "" } : { title: "", due_date: "", status: "Open", property_id: "", contact_id: "", notes: "" };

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
  const editedContact = modal?.entity === "contacts" ? modal.item as Contact | undefined : undefined;
  const linkedProjectNames = editedContact?.project_ids?.split(",").map(id =>
    properties.find(property => property.id === id)?.address ?? "Unavailable project"
  ) ?? [];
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

        {view === "overview" && <>
          <section className="welcome"><div><div className="eyebrow"><span className="eyebrow-line" /> YOUR INVESTMENT HQ</div><h1>Good to see you, {firstName || "Investor"}<span className="period">.</span></h1><p>Here’s what’s happening across your deals today.</p></div>{canCreateProject && <button className="primary-button" onClick={() => openModal("properties")}><Plus size={18} /> Add project</button>}</section>
          <section className="stat-grid" aria-label="Portfolio summary"><Stat icon={Building2} label="Active deals" value={String(activeDeals.length)} sub="In your pipeline" tone="blue" /><Stat icon={CircleDollarSign} label="Pipeline value" value={shortMoney(pipelineValue)} sub="Estimated value" tone="green" /><Stat icon={ContactRound} label="Contacts" value={String(contacts.length)} sub="In your network" tone="orange" /><Stat icon={ClipboardList} label="Open tasks" value={String(openTasks.length)} sub={overdue ? `${overdue} overdue` : "Nothing overdue"} tone="violet" /></section>
          <div className="overview-grid"><section className="panel"><div className="panel-heading"><div><div className="section-kicker">DEAL FLOW</div><h2>Pipeline snapshot</h2></div><button className="text-button" onClick={() => switchView("pipeline")}>View pipeline</button></div><div className="stage-bars">{ACTIVE_STAGES.map((stage, index) => { const count = properties.filter(p => p.stage === stage).length; return <div className="stage-line" key={stage}><span className="stage-name">{stage}</span><div className="bar-track"><div className={`bar-fill bar-${index}`} style={{ width: `${activeDeals.length ? Math.max(count ? 8 : 0, count / activeDeals.length * 100) : 0}%` }} /></div><strong>{count}</strong></div>; })}</div>{properties.length === 0 && <div className="panel-empty">Your pipeline starts with your first property.</div>}</section>
          <section className="panel activity-panel"><div className="panel-heading"><div><div className="section-kicker">NEXT UP</div><h2>Upcoming tasks</h2></div><button className="text-button" onClick={() => switchView("tasks")}>View all</button></div>{openTasks.length ? <div className="task-preview-list">{openTasks.slice(0, 4).map(task => <button className="task-preview" key={task.id} onClick={() => openModal("tasks", task)}><span className="task-check" /><span className="task-preview-copy"><strong>{task.title}</strong><small>{task.property_id ? propertyName(task.property_id) : task.contact_id ? contactName(task.contact_id) : "General task"}</small></span><span className={`due-chip ${task.due_date && task.due_date < new Date().toISOString().slice(0,10) ? "late" : ""}`}>{formatDate(task.due_date)}</span></button>)}</div> : <div className="empty-mini"><ClipboardList size={28} /><strong>Clear schedule</strong><span>Add a follow up so nothing slips through.</span><button className="secondary-button" onClick={() => openModal("tasks")}>Add task</button></div>}</section></div>
          <section className="panel recent-panel"><div className="panel-heading"><div><div className="section-kicker">YOUR PORTFOLIO</div><h2>Recent properties</h2></div><button className="text-button" onClick={() => switchView("properties")}>View all properties</button></div>{properties.length ? <div className="property-row-list">{properties.slice(0, 4).map(p => <PropertyRow key={p.id} p={p} onClick={() => openProperty(p)} />)}</div> : <div className="empty-wide"><div className="empty-illustration"><Building2 size={36} /></div><strong>Your next deal starts here</strong><p>Add a property to track the numbers, stage, seller, and next steps.</p><button className="primary-button" onClick={() => openModal("properties")}><Plus size={17} /> Add your first property</button></div>}</section>
        </>}

        {view === "pipeline" && <>
          <PageHeading kicker="DEAL MANAGEMENT" title="Deal pipeline" description="See where every opportunity stands and move deals forward." action={canCreateProject ? "Add project" : ""} onAction={() => openModal("properties")} />
          <div className="pipeline-toolbar"><div className="pipeline-summary"><strong>{activeDeals.length}</strong> active deals <span>·</span> {shortMoney(pipelineValue)} estimated pipeline value</div><div className="pipeline-view-switch" role="group" aria-label="Pipeline view"><button type="button" className={pipelineLayout === "kanban" ? "active" : ""} aria-pressed={pipelineLayout === "kanban"} onClick={() => switchPipelineLayout("kanban")}><LayoutDashboard size={16} /> Kanban</button><button type="button" className={pipelineLayout === "list" ? "active" : ""} aria-pressed={pipelineLayout === "list"} onClick={() => switchPipelineLayout("list")}><ClipboardList size={16} /> List</button></div></div>
          {pipelineLayout === "kanban" ? <div className="kanban">{STAGES.map((stage, index) => <div className="kanban-column" key={stage}><div className="kanban-heading"><span className={`stage-dot stage-dot-${index}`} /><strong>{stage}</strong><span className="column-count">{properties.filter(p => p.stage === stage).length}</span></div><div className="kanban-body">{properties.filter(p => p.stage === stage).map(p => <div className="deal-card" key={p.id}><div className="deal-card-top"><span className="deal-type">{p.property_type}</span><button aria-label={`Edit ${p.address}`} onClick={() => openModal("properties", p)}><MoreHorizontal size={18} /></button></div><button className="deal-title" onClick={() => openProperty(p)}>{p.address}</button><div className="deal-city"><MapPin size={14} />{p.city}, {p.state}</div><div className="deal-metrics"><span>Asking <strong>{money(p.asking_price)}</strong></span><span>ARV <strong>{money(p.arv)}</strong></span></div><div className="deal-footer"><select aria-label={`Stage for ${p.address}`} value={p.stage} disabled={!canChangeStage(p)} onChange={e => void updateQuick("properties", p.id, { stage: e.target.value })}>{STAGES.map(s => <option key={s}>{s}</option>)}</select><span>{p.seller_id ? contactName(p.seller_id) : "No seller"}</span></div></div>)}{canCreateProject && <button className="add-deal" onClick={() => { openModal("properties"); setForm(prev => ({ ...prev, stage })); }}><Plus size={17} /> Add deal</button>}</div></div>)}</div> : <div className="table-panel pipeline-list"><div className="table-wrap"><table><thead><tr><th>PROPERTY</th><th>STAGE</th><th>TYPE</th><th>ASKING</th><th>ARV</th><th>SELLER</th><th>UPDATED</th><th>ACTIONS</th></tr></thead><tbody>{properties.map(p => <tr key={p.id}><td><button type="button" className="pipeline-property-link" onClick={() => openProperty(p)}><strong>{p.address}</strong><small>{p.city}, {p.state}{p.zip ? ` ${p.zip}` : ""}</small></button></td><td><select className="pipeline-stage-select" aria-label={`Stage for ${p.address}`} value={p.stage} disabled={!canChangeStage(p)} onChange={e => void updateQuick("properties", p.id, { stage: e.target.value })}>{STAGES.map(s => <option key={s}>{s}</option>)}</select></td><td>{p.property_type}</td><td>{money(p.asking_price)}</td><td>{money(p.arv)}</td><td>{p.seller_id ? contactName(p.seller_id) : "—"}</td><td>{new Date(p.updated_at).toLocaleDateString()}</td><td><button type="button" className="pipeline-edit-button" onClick={() => openModal("properties", p)}>Edit</button></td></tr>)}</tbody></table></div>{!properties.length && <EmptyList icon={Building2} title="No deals yet" description="Add your first property to start the pipeline." onAdd={() => openModal("properties")} action={canCreateProject ? "Add project" : ""} />}</div>}
        </>}

        {view === "properties" && <><PageHeading kicker="PROJECTS" title="Projects" description="Your assigned projects, each centered on one property." action={canCreateProject ? "Add project" : ""} onAction={() => openModal("properties")} /><div className="toolbar"><label className="search-box"><Search size={18} /><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search properties..." aria-label="Search properties" /></label><label className="select-box"><SlidersHorizontal size={17} /><select value={filter} onChange={e => setFilter(e.target.value)} aria-label="Filter by stage"><option>All stages</option>{STAGES.map(s => <option key={s}>{s}</option>)}</select><ChevronDown size={15} /></label><span className="result-count">{filteredProperties.length} properties</span></div><div className="table-panel"><div className="table-wrap"><table><thead><tr><th>PROPERTY</th><th>STAGE</th><th>ASKING</th><th>ARV</th><th>SELLER</th><th>UPDATED</th><th></th></tr></thead><tbody>{filteredProperties.map(p => <tr key={p.id} onClick={() => openProperty(p)} tabIndex={0} onKeyDown={e => e.key === "Enter" && openProperty(p)}><td><strong>{p.address}</strong><small>{p.city}, {p.state} · {p.property_type}</small></td><td><span className={`status-pill ${p.stage.toLowerCase().replaceAll(" ", "-")}`}>{p.stage}</span></td><td>{money(p.asking_price)}</td><td>{money(p.arv)}</td><td>{contactName(p.seller_id)}</td><td>{new Date(p.updated_at).toLocaleDateString()}</td><td><MoreHorizontal size={18} /></td></tr>)}</tbody></table></div>{!filteredProperties.length && <EmptyList icon={Building2} title={query || filter !== "All stages" ? "No matching properties" : "No properties yet"} description="Add a property to begin tracking your deals." onAdd={() => openModal("properties")} action={canCreateProject ? "Add project" : ""} />}</div></>}

        {view === "contacts" && <><PageHeading kicker="YOUR NETWORK" title="Contacts" description="Keep sellers, buyers, agents, and partners close to every deal." action="Add contact" onAction={() => openModal("contacts")} /><div className="toolbar"><label className="search-box"><Search size={18} /><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search contacts..." aria-label="Search contacts" /></label><span className="result-count">{filteredContacts.length} contacts</span></div><div className="contact-grid">{filteredContacts.map(c => <button className="contact-card" key={c.id} onClick={() => openModal("contacts", c)}><div className="contact-card-top"><span className="contact-avatar">{initials(c.name)}</span><MoreHorizontal size={18} /></div><strong>{c.name}</strong><span className="role-chip">{c.role}</span><div className="contact-details"><span>{c.company || "Independent"}</span><span>{c.email || c.phone || "No contact details"}</span></div></button>)}</div>{!filteredContacts.length && <div className="panel"><EmptyList icon={ContactRound} title={query ? "No matching contacts" : "Your network starts here"} description="Add sellers, buyers, agents, lenders, or anyone you work with." onAdd={() => openModal("contacts")} action="Add contact" /></div>}</>}

        {view === "tasks" && <><PageHeading kicker="FOLLOW UPS" title="Tasks" description="A clear next step for every promising opportunity." action="Add task" onAction={() => openModal("tasks")} /><div className="toolbar"><label className="search-box"><Search size={18} /><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search tasks..." aria-label="Search tasks" /></label><span className="result-count">{openTasks.length} open</span></div><div className="task-sections"><div className="panel"><div className="list-section-heading"><h2>To do</h2><span>{filteredTasks.filter(t => t.status !== "Done").length}</span></div>{filteredTasks.filter(t => t.status !== "Done").map(t => <TaskRow key={t.id} t={t} association={t.property_id ? propertyName(t.property_id) : t.contact_id ? contactName(t.contact_id) : "General"} onCheck={() => void updateQuick("tasks", t.id, { status: "Done" })} onEdit={() => openModal("tasks", t)} />)}{!filteredTasks.some(t => t.status !== "Done") && <EmptyList icon={Check} title="You’re all caught up" description="Add a task to plan your next follow up." action="Add task" onAdd={() => openModal("tasks")} />}</div><div className="panel"><div className="list-section-heading"><h2>Completed</h2><span>{filteredTasks.filter(t => t.status === "Done").length}</span></div>{filteredTasks.filter(t => t.status === "Done").map(t => <TaskRow key={t.id} t={t} association={t.property_id ? propertyName(t.property_id) : t.contact_id ? contactName(t.contact_id) : "General"} onCheck={() => void updateQuick("tasks", t.id, { status: "Open" })} onEdit={() => openModal("tasks", t)} />)}{!filteredTasks.some(t => t.status === "Done") && <div className="completed-empty">Completed tasks will appear here.</div>}</div></div></>}
        {view === "settings" && <><PageHeading kicker="INTEGRATIONS" title="Settings" description="Connect the property data sources behind your deal research." action={canCreateProject ? "Add project" : ""} onAction={() => openModal("properties")} /><SettingsPanel /></>}
        {loading && <div className="loading-overlay">Loading your workspace...</div>}
      </main>
    </div>

    {modal && <div className="modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) setModal(null); }}><div className="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title"><div className="modal-header"><div><div className="section-kicker">{modal.item ? "EDIT RECORD" : "NEW RECORD"}</div><h2 id="modal-title">{modal.item ? "Edit" : "Add"} {modal.entity === "properties" ? "property" : modal.entity === "contacts" ? "contact" : "task"}</h2></div><button className="icon-button" aria-label="Close" onClick={() => setModal(null)}><X size={21} /></button></div><form onSubmit={saveModal}><div className="modal-body">
      {modal.entity === "properties" && <><p className="import-hint">Enter the full address. After saving, Groundwork will open the deal and import available property facts, taxes, listing price, and comps using your connected RentCast and Realie keys.</p><div className="form-grid"><Field label="Street address" name="address" value={form.address} setForm={setForm} required wide /><Field label="City" name="city" value={form.city} setForm={setForm} required /><Field label="State" name="state" value={form.state} setForm={setForm} required /><Field label="ZIP code" name="zip" value={form.zip} setForm={setForm} required /><SelectField label="Property type" name="property_type" value={form.property_type} setForm={setForm} options={["Single family", "Multifamily", "Condo", "Townhouse", "Land", "Commercial", "Other"]} /><SelectField label="Deal stage" name="stage" value={form.stage} setForm={setForm} options={STAGES} disabled={!!modal.item && !canChangeStage(modal.item as Property)} /><SelectField label="Seller / contact" name="seller_id" value={form.seller_id} setForm={setForm} options={contacts.map(c => ({ value: c.id, label: c.name }))} empty="None selected" /><Field label="Asking price" name="asking_price" value={form.asking_price} setForm={setForm} type="number" />{(!modal.item || canEditAnalysis(modal.item as Property)) && <Field label="Offer price" name="offer_price" value={form.offer_price} setForm={setForm} type="number" />}{(!modal.item || canEditAnalysis(modal.item as Property)) && <Field label="After repair value" name="arv" value={form.arv} setForm={setForm} type="number" />}{(!modal.item || canEditCosting(modal.item as Property)) && <Field label="Rehab estimate" name="rehab_cost" value={form.rehab_cost} setForm={setForm} type="number" />}</div><Notes value={form.notes} setForm={setForm} /></>}
      {modal.entity === "contacts" && <>
        <div className="form-grid">
          <Field label="Full name" name="name" value={form.name} setForm={setForm} required wide />
          <SelectField label="Contact type" name="role" value={form.role} setForm={setForm} options={["Seller", "Buyer", "Agent", "Lender", "Contractor", "Partner", "Other"]} />
          <Field label="Company" name="company" value={form.company} setForm={setForm} />
          <Field label="Email" name="email" value={form.email} setForm={setForm} type="email" />
          <Field label="Phone" name="phone" value={form.phone} setForm={setForm} type="tel" />
          {editedContact ? <div className="field wide">
            <span>{linkedProjectNames.length > 1 ? "Linked projects" : "Project"}</span>
            <span>{linkedProjectNames.join(", ") || "Workspace contact"}</span>
          </div> : <SelectField label="Project" name="project_id" value={form.project_id} setForm={setForm}
            options={properties.filter(property => workspaceManager || property.project_role !== "viewer").map(property => ({ value: property.id, label: property.address }))}
            empty="Workspace contact" />}
        </div>
        <Notes value={form.notes} setForm={setForm} />
      </>}
      {modal.entity === "tasks" && <><div className="form-grid"><Field label="Task" name="title" value={form.title} setForm={setForm} required wide /><Field label="Due date" name="due_date" value={form.due_date} setForm={setForm} type="date" /><SelectField label="Status" name="status" value={form.status} setForm={setForm} options={["Open", "Done"]} /><SelectField label="Property" name="property_id" value={form.property_id} setForm={setForm} options={properties.map(p => ({ value: p.id, label: p.address }))} empty="None selected" /><SelectField label="Contact" name="contact_id" value={form.contact_id} setForm={setForm} options={contacts.map(c => ({ value: c.id, label: c.name }))} empty="None selected" /></div><Notes value={form.notes} setForm={setForm} /></>}
      {error && <p className="form-error" role="alert">{error}</p>}
    </div><div className="modal-footer">{modal.item && (workspaceManager || modal.entity === "tasks" && properties.some(p => p.id === (modal.item as Task).property_id && canChangeStage(p))) && <button type="button" className="delete-button" onClick={deleteItem} disabled={saving}>Delete</button>}<div className="footer-actions"><button type="button" className="secondary-button" onClick={() => setModal(null)}>Cancel</button><button type="submit" className="primary-button" disabled={saving}>{saving ? "Saving..." : modal.item ? "Save changes" : "Add record"}</button></div></div></form></div></div>}
  </div>;
}

function Stat({ icon: Icon, label, value, sub, tone }: { icon: typeof Home; label: string; value: string; sub: string; tone: string }) { return <div className="stat-card"><div className={`stat-icon ${tone}`}><Icon size={21} strokeWidth={1.8} /></div><div className="stat-label">{label}</div><div className="stat-value">{value}</div><div className="stat-sub">{sub}</div></div>; }
function PageHeading({ kicker, title, description, action, onAction }: { kicker: string; title: string; description: string; action: string; onAction: () => void }) { return <section className="page-heading"><div><div className="eyebrow"><span className="eyebrow-line" />{kicker}</div><h1>{title}<span className="period">.</span></h1><p>{description}</p></div>{action && <button className="primary-button" onClick={onAction}><Plus size={18} />{action}</button>}</section>; }
function PropertyRow({ p, onClick }: { p: Property; onClick: () => void }) { return <button className="property-row" onClick={onClick}><span className="property-icon"><Building2 size={20} /></span><span className="property-name"><strong>{p.address}</strong><small><MapPin size={13} /> {p.city}, {p.state}</small></span><span className={`status-pill ${p.stage.toLowerCase().replaceAll(" ", "-")}`}>{p.stage}</span><span className="property-price"><strong>{money(p.arv || p.asking_price)}</strong><small>{p.arv ? "Est. ARV" : "Asking price"}</small></span></button>; }
function TaskRow({ t, association, onCheck, onEdit }: { t: Task; association: string; onCheck: () => void; onEdit: () => void }) { return <div className={`task-row ${t.status === "Done" ? "done" : ""}`}><button className="task-toggle" aria-label={t.status === "Done" ? "Mark as open" : "Mark as done"} onClick={onCheck}>{t.status === "Done" && <Check size={14} />}</button><button className="task-main" onClick={onEdit}><strong>{t.title}</strong><span>{association}</span></button><span className={`due-chip ${t.due_date && t.due_date < new Date().toISOString().slice(0,10) && t.status !== "Done" ? "late" : ""}`}>{formatDate(t.due_date)}</span><button className="task-more" aria-label={`Edit ${t.title}`} onClick={onEdit}><MoreHorizontal size={18} /></button></div>; }
function EmptyList({ icon: Icon, title, description, action, onAdd }: { icon: typeof Home; title: string; description: string; action: string; onAdd: () => void }) { return <div className="empty-list"><span className="empty-list-icon"><Icon size={28} /></span><strong>{title}</strong><p>{description}</p>{action && <button className="secondary-button" onClick={onAdd}><Plus size={17} />{action}</button>}</div>; }
function Field({ label, name, value, setForm, type = "text", required = false, wide = false }: { label: string; name: string; value?: string; setForm: React.Dispatch<React.SetStateAction<FormState>>; type?: string; required?: boolean; wide?: boolean }) { return <label className={`field ${wide ? "wide" : ""}`}><span>{label}{required && <em> *</em>}</span><input name={name} type={type} min={type === "number" ? "0" : undefined} step={type === "number" ? "1" : undefined} value={value || ""} onChange={e => setForm(prev => ({ ...prev, [name]: e.target.value }))} required={required} /></label>; }
function SelectField({ label, name, value, setForm, options, empty, disabled = false }: { label: string; name: string; value?: string; setForm: React.Dispatch<React.SetStateAction<FormState>>; options: (string | { value: string; label: string })[]; empty?: string; disabled?: boolean }) { return <label className="field"><span>{label}</span><span className="field-select"><select name={name} value={value || ""} disabled={disabled} onChange={e => setForm(prev => ({ ...prev, [name]: e.target.value }))}>{empty && <option value="">{empty}</option>}{options.map(o => typeof o === "string" ? <option key={o} value={o}>{o}</option> : <option key={o.value} value={o.value}>{o.label}</option>)}</select><ChevronDown size={16} /></span></label>; }
function Notes({ value, setForm }: { value?: string; setForm: React.Dispatch<React.SetStateAction<FormState>> }) { return <label className="field notes-field"><span>Notes</span><textarea value={value || ""} onChange={e => setForm(prev => ({ ...prev, notes: e.target.value }))} placeholder="Add context, conversation notes, or your next step..." rows={4} /></label>; }
