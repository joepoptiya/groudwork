"use client";

import { useMemo, useState } from "react";
import TasksScreen from "@/features/tasks/tasks-screen";
import { useWorkspace } from "@/features/workspace/workspace-provider";

export default function TasksPage() {
  const { tasks, propertyName, contactName, updateQuick, openModal } = useWorkspace();
  const [query, setQuery] = useState("");
  const openTasks = tasks.filter(task => task.status !== "Done");
  const filteredTasks = useMemo(() => tasks.filter(task =>
    `${task.title} ${task.notes || ""}`.toLowerCase().includes(query.toLowerCase())), [tasks, query]);

  return <TasksScreen
    filteredTasks={filteredTasks}
    openTasks={openTasks}
    query={query}
    setQuery={setQuery}
    propertyName={propertyName}
    contactName={contactName}
    updateQuick={updateQuick}
    openModal={openModal}
  />;
}
