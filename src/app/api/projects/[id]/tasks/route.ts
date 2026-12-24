import { getLocalWorkspaceContext } from "../../../../../server/data/workspace";
import { openCrmTaskStore, type TaskMutation } from "../../../../../server/data/tasks";
import { sameOrigin } from "../../../../../server/auth/request";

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
  const access = await localTaskAccess(request);
  if (access.response) return access.response;
  try {
    const tasks = await access.store.read((await params).id);
    return tasks ? json({ tasks }) : json({ error: "Project tasks are unavailable." }, 403);
  } catch {
    return json({ error: "Could not load project tasks." }, 503);
  }
}

export async function POST(request: Request, { params }: Context) {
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
