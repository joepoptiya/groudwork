import { useMemo, useState } from "react";
import { Check, Plus, Search } from "lucide-react";
import { DataTable, type DataTableColumn } from "@/components/data-table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { 
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle
} from "@/components/ui/empty";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { formatDate, isOverdue } from "@/features/workspace/format";
import type { Entity, Item, Task } from "../workspace/records";
import { PageHeading } from "../workspace/shared";

type Props = {
  filteredTasks: Task[];
  openTasks: Task[];
  query: string;
  setQuery: (value: string) => void;
  propertyName: (id: string | null) => string;
  contactName: (id: string | null) => string;
  updateQuick: (
    entity: Entity,
    id: string,
    data: Record<string, unknown>,
  ) => Promise<void>;
  openModal: (entity: Entity, item?: Item) => void;
};

export default function TasksScreen({
  filteredTasks,
  openTasks,
  query,
  setQuery,
  propertyName,
  contactName,
  updateQuick,
  openModal,
}: Props) {
  const [show, setShow] = useState("todo");
  const tasks = filteredTasks.filter(t => show === "all" || (t.status === "Done") === (show === "done"));

  // Tasks without a due date sort last in either direction
  const columns = useMemo<DataTableColumn<Task>[]>(() => {
    const relatedTo = (t: Task) => t.property_id ? propertyName(t.property_id) : t.contact_id  ? contactName(t.contact_id) : "General";
    return [
      {
        id: "done", header: "Done", enableSorting: false,
        cell: ({ row: { original: t } }) => {
          const done = t.status === "Done";
          return (
            <Button 
              variant={done ? "default" : "outline"}
              size="icon-xs"
              className="rounded-full"
              aria-label={`Mark ${t.title} as ${done ? "open" : "done"}`}
              onClick={() => 
                void updateQuick("tasks", t.id, { status: done ? "Open" : "Done"} )
              }           
            >{done && <Check />}</Button>
          );
        }
      },
      {
        id: "title", header: "Task", accessorFn: t => t.title, sortFn: "text",
        cell: ({ row: { original: t } }) => <Button variant="link" className={`h-auto p-0 ${t.status === "Done" ? "text-muted-foreground line-through" : "text-foreground"}`} onClick={() => openModal("tasks", t)}>{t.title}</Button>,
      },
      { id: "related", header: "Related to", accessorFn: relatedTo, sortFn: "text", cell: ({ row }) => relatedTo(row.original) },
      {
        id: "due", header: "Due", accessorFn: t => t.due_date || undefined, sortFn: "basic", sortUndefined: "last",
        cell: ({ row: { original: t } }) => <span className="flex items-center gap-2">{formatDate(t.due_date)}{isOverdue(t.due_date, t.status) && <Badge variant="destructive">Overdue</Badge>}</span>,
      },      
    ];
  }, [contactName, openModal, propertyName, updateQuick]);

  const empty = query
    ? { title: "No matching tasks", description: "Try a different search or show all tasks" }
    : show === "done"
      ? { title: "No completed tasks yet", description: "Completed tasks will appear here." }
      : { title: "You’re all caught up", description: "Add a task to plan your next follow up." };

  return <>
    <PageHeading 
      kicker="FOLLOW UPS" 
      title="Tasks" 
      description="A clear next step for every promising opportunity." 
      action="Add task" 
      onAction={() => openModal("tasks")} 
    />
    <div className="mb-4 flex flex-wrap items-center gap-2">
      <InputGroup className="w-full bg-card sm:w-80">
        <InputGroupAddon><Search /></InputGroupAddon>
        <InputGroupInput 
          value={query} 
          onChange={event => setQuery(event.target.value)}
          placeholder="Search tasks..."
          aria-label="Search tasks"
        />
      </InputGroup>
      <NativeSelect className="bg-card" aria-label="Show tasks" value={show} onChange={event => setShow(event.target.value)}>
        <NativeSelectOption value="todo">To do</NativeSelectOption>
        <NativeSelectOption value="done">Completed</NativeSelectOption>
        <NativeSelectOption value="all">All tasks</NativeSelectOption>
      </NativeSelect>
      <span className="ml-auto text-sm text-muted-foreground">{openTasks.length} open</span>
    </div>
    <div className="overflow-hidden rounded-xl border border-border bg-card">
      {tasks.length
        ? <DataTable columns={columns} data={tasks} getRowId={task => task.id} onRowClick={task => openModal("tasks", task)} />
        : <Empty className="min-h-72">
          <EmptyHeader>
            <EmptyMedia variant="icon"><Check /></EmptyMedia>
            <EmptyTitle>{empty.title}</EmptyTitle>
            <EmptyDescription>{empty.description}</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            {query
              ? <Button variant="outline" onClick={() => setQuery("")}>Clear search</Button>
              : show !== "done" && <Button onClick={() => openModal("tasks")}><Plus data-icon="inline-start" />Add task</Button>}
          </EmptyContent>
        </Empty>}
    </div>
  </>;

/*  return (
    <>
      <PageHeading
        kicker="FOLLOW UPS"
        title="Tasks"
        description="A clear next step for every promising opportunity."
        action="Add task"
        onAction={() => openModal("tasks")}
      />
      <div className="toolbar">
        <label className="search-box">
          <Search size={18} />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search tasks..."
            aria-label="Search tasks"
          />
        </label>
        <span className="result-count">{openTasks.length} open</span>
      </div>
      <div className="task-sections">
        <div className="panel">
          <div className="list-section-heading">
            <h2>To do</h2>
            <span>
              {filteredTasks.filter((t) => t.status !== "Done").length}
            </span>
          </div>
          {filteredTasks
            .filter((t) => t.status !== "Done")
            .map((t) => (
              <TaskRow
                key={t.id}
                t={t}
                association={
                  t.property_id
                    ? propertyName(t.property_id)
                    : t.contact_id
                      ? contactName(t.contact_id)
                      : "General"
                }
                onCheck={() =>
                  void updateQuick("tasks", t.id, { status: "Done" })
                }
                onEdit={() => openModal("tasks", t)}
              />
            ))}
          {!filteredTasks.some((t) => t.status !== "Done") && (
            <EmptyList
              icon={Check}
              title="You’re all caught up"
              description="Add a task to plan your next follow up."
              action="Add task"
              onAdd={() => openModal("tasks")}
            />
          )}
        </div>
        <div className="panel">
          <div className="list-section-heading">
            <h2>Completed</h2>
            <span>
              {filteredTasks.filter((t) => t.status === "Done").length}
            </span>
          </div>
          {filteredTasks
            .filter((t) => t.status === "Done")
            .map((t) => (
              <TaskRow
                key={t.id}
                t={t}
                association={
                  t.property_id
                    ? propertyName(t.property_id)
                    : t.contact_id
                      ? contactName(t.contact_id)
                      : "General"
                }
                onCheck={() =>
                  void updateQuick("tasks", t.id, { status: "Open" })
                }
                onEdit={() => openModal("tasks", t)}
              />
            ))}
          {!filteredTasks.some((t) => t.status === "Done") && (
            <div className="completed-empty">
              Completed tasks will appear here.
            </div>
          )}
        </div>
      </div>
    </>
  ); */
}
