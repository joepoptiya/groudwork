"use client";

import { useCallback, useEffect, useState } from "react";
import { Check, Plus } from "lucide-react";
import { useWorkspace } from "../workspace/workspace-provider";

type Task = { id: string; title: string; description: string | null; status: "Open" | "Done"; created_at: string; updated_at: string };
const empty = { title: "", description: "" };

export default function ProjectTasks({ projectId, canEdit, canDelete }: { projectId: string; canEdit: boolean; canDelete: boolean }) {
  const { request } = useWorkspace();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [form, setForm] = useState(empty);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const endpoint = `/api/projects/${encodeURIComponent(projectId)}/tasks`;
  const load = useCallback((signal?: AbortSignal) =>
    request(endpoint, { cache: "no-store", signal }).then(async response => {
      const data = await response.json() as { tasks?: Task[]; error?: string };
      if (!response.ok) throw new Error(data.error || "Could not load tasks.");
      if (signal?.aborted) return;
      setTasks(data.tasks || []); setLoading(false);
    }), [endpoint, request]);
  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal).catch(reason => {
      if (!controller.signal.aborted) {
        setError(reason instanceof Error ? reason.message : "Could not load tasks.");
        setLoading(false);
      }
    });
    return () => controller.abort();
  }, [load]);
  const mutate = async (body: Record<string, unknown>) => {
    setBusy(true); setError("");
    try {
      const response = await request(endpoint, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const data = await response.json() as { error?: string };
      if (!response.ok) throw new Error(data.error || "Could not save task.");
      await load();
      return true;
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Could not save task."); return false; }
    finally { setBusy(false); }
  };
  const create = async (event: React.FormEvent) => {
    event.preventDefault();
    if (await mutate({ action: "create", ...form })) setForm(empty);
  };
  return <section className="panel project-module"><div className="panel-heading"><div><div className="section-kicker">PROJECT TASKS</div><h2>Task list</h2></div><span className="module-count">{tasks.filter(task => task.status === "Open").length} open</span></div>
    <p className="source-note">Tasks on this page belong to this project. Each task has an ID, title, description, and status.</p>
    {error && <p className="form-error" role="alert">{error}</p>}
    {canEdit && <form className="project-task-create" onSubmit={create}><label>New task title<input value={form.title} onChange={event => setForm(current => ({ ...current, title: event.target.value }))} maxLength={200} required placeholder="What needs to be done?" /></label><label>Description<textarea value={form.description} onChange={event => setForm(current => ({ ...current, description: event.target.value }))} maxLength={5000} rows={2} placeholder="Add context for the team" /></label><button className="primary-button" disabled={busy}><Plus size={16} /> Add task</button></form>}
    {loading ? <p>Loading tasks...</p> : tasks.length ? <div className="project-task-list">{tasks.map(task => <TaskRow key={task.id} task={task} canEdit={canEdit} canDelete={canDelete} busy={busy} mutate={mutate} />)}</div> : <div className="project-module-empty">No tasks for this project yet.</div>}
  </section>;
}

function TaskRow({ task, canEdit, canDelete, busy, mutate }: { task: Task; canEdit: boolean; canDelete: boolean; busy: boolean; mutate: (body: Record<string, unknown>) => Promise<boolean> }) {
  const [title, setTitle] = useState(task.title);
  const [description, setDescription] = useState(task.description || "");
  const [status, setStatus] = useState<Task["status"]>(task.status);
  const [editing, setEditing] = useState(false);
  const save = async (event: React.FormEvent) => { event.preventDefault(); if (await mutate({ action: "update", taskId: task.id, title, description, status })) setEditing(false); };
  return <article className="project-task-card"><div className="project-task-main"><div><span className="project-record-id" title={task.id}>ID {task.id}</span><h3>{task.title}</h3><p>{task.description || "No description"}</p></div><span className={`status-pill ${task.status === "Done" ? "closed" : "new-lead"}`}>{task.status === "Done" && <Check size={13} />} {task.status}</span></div>
    {canEdit && <div className="project-task-actions"><button type="button" className="text-button" onClick={() => setEditing(!editing)}>{editing ? "Cancel" : "Edit task"}</button></div>}
    {editing && canEdit && <form className="project-record-form" onSubmit={save}><label>Title<input value={title} onChange={event => setTitle(event.target.value)} maxLength={200} required /></label><label>Description<textarea value={description} onChange={event => setDescription(event.target.value)} maxLength={5000} rows={3} /></label><label>Status<select value={status} onChange={event => setStatus(event.target.value as Task["status"])}><option value="Open">Open</option><option value="Done">Done</option></select></label><div className="project-team-actions"><button className="primary-button" disabled={busy}>Save task</button>{canDelete && <button type="button" className="secondary-button" disabled={busy} onClick={() => { if (window.confirm("Delete this task?")) void mutate({ action: "delete", taskId: task.id }); }}>Delete</button>}</div></form>}
  </article>;
}
