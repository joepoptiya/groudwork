import { env } from "cloudflare:workers";
import { getLocalWorkspaceContext } from "../../../../../lib/crm-local-workspace";
import { openCrmTaskStore, type TaskMutation } from "../../../../../lib/crm-task-store";
import { getWorkspaceUser, sameOrigin } from "../../../../../lib/app-auth";
import { canProject, getProjectAccess } from "../../../../../lib/project-access";

type Context = { params: Promise<{ id: string }> };
const json = (data: unknown, status = 200) => Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
const clean = (value: unknown, max: number) => typeof value === "string" ? value.trim().slice(0, max) : "";

async function localTaskAccess(request: Request) {
  const access = await getLocalWorkspaceContext(request);
  if (access.status === 503) return { response: json({ error: "Local Clerk and Neon are not configured." }, 503) };
  if (access.status === 401) return { response: json({ error: "Sign in required." }, 401) };
  if (access.status === 403) return { response: json({ error: "Workspace access is unavailable." }, 403) };
  return { store: openCrmTaskStore(access.databaseUrl, access.claims) };
}

function parseMutation(body: Record<string, unknown>): TaskMutation | string {
  const { action, status } = body;
  const title = clean(body.title, 200);
  const description = clean(body.description, 5000) || null;
  if (action === "create") return title ? { action, title, description } : "Enter a task title.";
  const taskId = clean(body.taskId, 128);
  if (!taskId) return "Task ID required.";
  if (action === "delete") return { action, taskId };
  if (action === "update") {
    return title && (status === "Open" || status === "Done")
      ? { action, taskId, title, description, status }
      : "Enter a valid task title and status.";
  }
  return "Unknown task action.";
}

async function readMutation(request: Request) {
  try {
    const body: unknown = await request.json();
    if (body && typeof body === "object" && !Array.isArray(body)) {
      return parseMutation(body as Record<string, unknown>);
    }
  } catch {
    return "Invalid request body.";
  }
  return "Invalid request body.";
}

export async function GET(request: Request, { params }: Context) {
  if (env.GROUNDWORK_LOCAL_CRM_ENABLED === "1") {
    const access = await localTaskAccess(request);
    if (access.response) return access.response;
    try {
      const tasks = await access.store.read((await params).id);
      return tasks ? json({ tasks }) : json({ error: "Project tasks are unavailable." }, 403);
    } catch {
      return json({ error: "Could not load project tasks." }, 503);
    }
  }
  const user = await getWorkspaceUser();
  if (!user) return json({ error: "Sign in required." }, 401);
  const { id } = await params;
  const access = await getProjectAccess(user, id);
  if (!access || !canProject(access, "view_tasks")) return json({ error: "Project tasks are unavailable." }, 403);
  const tasks = await env.DB!.prepare("SELECT id, title, notes AS description, status, created_at, updated_at FROM tasks WHERE property_id = ? AND user_id = ? ORDER BY CASE status WHEN 'Done' THEN 1 ELSE 0 END, created_at DESC")
    .bind(id, user.userId).all();
  return json({ tasks: tasks.results });
}

export async function POST(request: Request, { params }: Context) {
  if (env.GROUNDWORK_LOCAL_CRM_ENABLED === "1") {
    if (!sameOrigin(request)) return json({ error: "Invalid request origin." }, 403);
    const access = await localTaskAccess(request);
    if (access.response) return access.response;
    const input = await readMutation(request);
    if (typeof input === "string") return json({ error: input }, 400);
    try {
      const result = await access.store.mutate((await params).id, input);
      if (result.status === "denied") return json({ error: "Project task editing access required." }, 403);
      if (result.status === "missing") return json({ error: "Task not found." }, 404);
      return json(input.action === "create" ? { ok: true, id: result.id } : { ok: true });
    } catch {
      return json({ error: "Could not save project task changes." }, 503);
    }
  }
  const user = await getWorkspaceUser();
  if (!user) return json({ error: "Sign in required." }, 401);
  if (!sameOrigin(request)) return json({ error: "Invalid request origin." }, 403);
  const { id } = await params;
  const access = await getProjectAccess(user, id);
  if (!access || !canProject(access, "tasks_write")) return json({ error: "Project task editing access required." }, 403);
  const input = await readMutation(request);
  if (typeof input === "string") return json({ error: input }, 400);
  const db = env.DB!;
  const now = new Date().toISOString();
  if (input.action === "create") {
    const newId = crypto.randomUUID();
    await db.prepare("INSERT INTO tasks (id, user_id, title, status, property_id, notes, created_at, updated_at) VALUES (?, ?, ?, 'Open', ?, ?, ?, ?)")
      .bind(newId, user.userId, input.title, id, input.description, now, now).run();
    return json({ ok: true, id: newId });
  }
  const { taskId } = input;
  const task = await db.prepare("SELECT id FROM tasks WHERE id = ? AND property_id = ? AND user_id = ?")
    .bind(taskId, id, user.userId).first();
  if (!task) return json({ error: "Task not found." }, 404);
  if (input.action === "update") {
    await db.prepare("UPDATE tasks SET title = ?, notes = ?, status = ?, updated_at = ? WHERE id = ? AND property_id = ? AND user_id = ?")
      .bind(input.title, input.description, input.status, now, taskId, id, user.userId).run();
    return json({ ok: true });
  }
  if (!canProject(access, "manage")) return json({ error: "Project admin access required to delete a task." }, 403);
  await db.prepare("DELETE FROM tasks WHERE id = ? AND property_id = ? AND user_id = ?").bind(taskId, id, user.userId).run();
  return json({ ok: true });
}
