import { Building2, CircleDollarSign, ClipboardList, ContactRound, Plus } from "lucide-react";
import { formatDate, shortMoney } from "./format";
import { ACTIVE_STAGES, type Contact, type Entity, type Item, type Property, type Task, type View } from "./records";
import { PropertyRow, Stat } from "./shared";

type Props = {
  firstName: string;
  properties: Property[];
  contacts: Contact[];
  activeDeals: Property[];
  openTasks: Task[];
  pipelineValue: number;
  overdue: number;
  canCreateProject: boolean;
  propertyName: (id: string | null) => string;
  contactName: (id: string | null) => string;
  switchView: (next: View) => void;
  openProperty: (property: Property) => void;
  openModal: (entity: Entity, item?: Item) => void;
};

export default function OverviewScreen({ firstName, properties, contacts, activeDeals, openTasks, pipelineValue, overdue, canCreateProject, propertyName, contactName, switchView, openProperty, openModal }: Props) {
  return <>
    <section className="welcome"><div><div className="eyebrow"><span className="eyebrow-line" /> YOUR INVESTMENT HQ</div><h1>Good to see you, {firstName || "Investor"}<span className="period">.</span></h1><p>Here’s what’s happening across your deals today.</p></div>{canCreateProject && <button className="primary-button" onClick={() => openModal("properties")}><Plus size={18} /> Add project</button>}</section>
    <section className="stat-grid" aria-label="Portfolio summary"><Stat icon={Building2} label="Active deals" value={String(activeDeals.length)} sub="In your pipeline" tone="blue" /><Stat icon={CircleDollarSign} label="Pipeline value" value={shortMoney(pipelineValue)} sub="Estimated value" tone="green" /><Stat icon={ContactRound} label="Contacts" value={String(contacts.length)} sub="In your network" tone="orange" /><Stat icon={ClipboardList} label="Open tasks" value={String(openTasks.length)} sub={overdue ? `${overdue} overdue` : "Nothing overdue"} tone="violet" /></section>
    <div className="overview-grid"><section className="panel"><div className="panel-heading"><div><div className="section-kicker">DEAL FLOW</div><h2>Pipeline snapshot</h2></div><button className="text-button" onClick={() => switchView("pipeline")}>View pipeline</button></div><div className="stage-bars">{ACTIVE_STAGES.map((stage, index) => { const count = properties.filter(p => p.stage === stage).length; return <div className="stage-line" key={stage}><span className="stage-name">{stage}</span><div className="bar-track"><div className={`bar-fill bar-${index}`} style={{ width: `${activeDeals.length ? Math.max(count ? 8 : 0, count / activeDeals.length * 100) : 0}%` }} /></div><strong>{count}</strong></div>; })}</div>{properties.length === 0 && <div className="panel-empty">Your pipeline starts with your first property.</div>}</section>
    <section className="panel activity-panel"><div className="panel-heading"><div><div className="section-kicker">NEXT UP</div><h2>Upcoming tasks</h2></div><button className="text-button" onClick={() => switchView("tasks")}>View all</button></div>{openTasks.length ? <div className="task-preview-list">{openTasks.slice(0, 4).map(task => <button className="task-preview" key={task.id} onClick={() => openModal("tasks", task)}><span className="task-check" /><span className="task-preview-copy"><strong>{task.title}</strong><small>{task.property_id ? propertyName(task.property_id) : task.contact_id ? contactName(task.contact_id) : "General task"}</small></span><span className={`due-chip ${task.due_date && task.due_date < new Date().toISOString().slice(0,10) ? "late" : ""}`}>{formatDate(task.due_date)}</span></button>)}</div> : <div className="empty-mini"><ClipboardList size={28} /><strong>Clear schedule</strong><span>Add a follow up so nothing slips through.</span><button className="secondary-button" onClick={() => openModal("tasks")}>Add task</button></div>}</section></div>
    <section className="panel recent-panel"><div className="panel-heading"><div><div className="section-kicker">YOUR PORTFOLIO</div><h2>Recent properties</h2></div><button className="text-button" onClick={() => switchView("properties")}>View all properties</button></div>{properties.length ? <div className="property-row-list">{properties.slice(0, 4).map(p => <PropertyRow key={p.id} p={p} onClick={() => openProperty(p)} />)}</div> : <div className="empty-wide"><div className="empty-illustration"><Building2 size={36} /></div><strong>Your next deal starts here</strong><p>Add a property to track the numbers, stage, seller, and next steps.</p><button className="primary-button" onClick={() => openModal("properties")}><Plus size={17} /> Add your first property</button></div>}</section>
  </>;
}
