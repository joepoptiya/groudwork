import { Check, Search } from "lucide-react";
import type { Entity, Item, Task } from "../workspace/records";
import { EmptyList, PageHeading, TaskRow } from "../workspace/shared";

type Props = {
  filteredTasks: Task[];
  openTasks: Task[];
  query: string;
  setQuery: (value: string) => void;
  propertyName: (id: string | null) => string;
  contactName: (id: string | null) => string;
  updateQuick: (entity: Entity, id: string, data: Record<string, unknown>) => Promise<void>;
  openModal: (entity: Entity, item?: Item) => void;
};

export default function TasksScreen({ filteredTasks, openTasks, query, setQuery, propertyName, contactName, updateQuick, openModal }: Props) {
  return <><PageHeading kicker="FOLLOW UPS" title="Tasks" description="A clear next step for every promising opportunity." action="Add task" onAction={() => openModal("tasks")} /><div className="toolbar"><label className="search-box"><Search size={18} /><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search tasks..." aria-label="Search tasks" /></label><span className="result-count">{openTasks.length} open</span></div><div className="task-sections"><div className="panel"><div className="list-section-heading"><h2>To do</h2><span>{filteredTasks.filter(t => t.status !== "Done").length}</span></div>{filteredTasks.filter(t => t.status !== "Done").map(t => <TaskRow key={t.id} t={t} association={t.property_id ? propertyName(t.property_id) : t.contact_id ? contactName(t.contact_id) : "General"} onCheck={() => void updateQuick("tasks", t.id, { status: "Done" })} onEdit={() => openModal("tasks", t)} />)}{!filteredTasks.some(t => t.status !== "Done") && <EmptyList icon={Check} title="You’re all caught up" description="Add a task to plan your next follow up." action="Add task" onAdd={() => openModal("tasks")} />}</div><div className="panel"><div className="list-section-heading"><h2>Completed</h2><span>{filteredTasks.filter(t => t.status === "Done").length}</span></div>{filteredTasks.filter(t => t.status === "Done").map(t => <TaskRow key={t.id} t={t} association={t.property_id ? propertyName(t.property_id) : t.contact_id ? contactName(t.contact_id) : "General"} onCheck={() => void updateQuick("tasks", t.id, { status: "Open" })} onEdit={() => openModal("tasks", t)} />)}{!filteredTasks.some(t => t.status === "Done") && <div className="completed-empty">Completed tasks will appear here.</div>}</div></div></>;
}
