import { env } from "cloudflare:workers";
import { getWorkspaceUser, sameOrigin } from "../../../../../lib/app-auth";
import { canProject, getProjectAccess } from "../../../../../lib/project-access";

type Context = { params: Promise<{ id: string }> };
const json = (data: unknown, status = 200) => Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
const clean = (value: unknown, max: number) => typeof value === "string" ? value.trim().slice(0, max) : "";

export async function GET(_request: Request, { params }: Context) {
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
  const user = await getWorkspaceUser();
  if (!user) return json({ error: "Sign in required." }, 401);
  if (!sameOrigin(request)) return json({ error: "Invalid request origin." }, 403);
  const { id } = await params;
  const access = await getProjectAccess(user, id);
  if (!access || !canProject(access, "tasks_write")) return json({ error: "Project task editing access required." }, 403);
  let body: Record<string, unknown>;
  try { body = await request.json() as Record<string, unknown>; } catch { return json({ error: "Invalid request body." }, 400); }
  const action = body.action;
  const taskId = clean(body.taskId, 128);
  const db = env.DB!;
  const now = new Date().toISOString();
  if (action === "create") {
    const title = clean(body.title, 200);
    const description = clean(body.description, 5000);
    if (!title) return json({ error: "Enter a task title." }, 400);
    const newId = crypto.randomUUID();
    await db.prepare("INSERT INTO tasks (id, user_id, title, status, property_id, notes, created_at, updated_at) VALUES (?, ?, ?, 'Open', ?, ?, ?, ?)")
      .bind(newId, user.userId, title, id, description || null, now, now).run();
    return json({ ok: true, id: newId });
  }
  if (!taskId) return json({ error: "Task ID required." }, 400);
  const task = await db.prepare("SELECT id FROM tasks WHERE id = ? AND property_id = ? AND user_id = ?")
    .bind(taskId, id, user.userId).first();
  if (!task) return json({ error: "Task not found." }, 404);
  if (action === "update") {
    const title = clean(body.title, 200);
    const description = clean(body.description, 5000);
    const status = body.status;
    if (!title || (status !== "Open" && status !== "Done")) return json({ error: "Enter a valid task title and status." }, 400);
    await db.prepare("UPDATE tasks SET title = ?, notes = ?, status = ?, updated_at = ? WHERE id = ? AND property_id = ? AND user_id = ?")
      .bind(title, description || null, status, now, taskId, id, user.userId).run();
    return json({ ok: true });
  }
  if (action === "delete") {
    if (!canProject(access, "manage")) return json({ error: "Project admin access required to delete a task." }, 403);
    await db.prepare("DELETE FROM tasks WHERE id = ? AND property_id = ? AND user_id = ?").bind(taskId, id, user.userId).run();
    return json({ ok: true });
  }
  return json({ error: "Unknown task action." }, 400);
}
