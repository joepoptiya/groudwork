import { env } from "cloudflare:workers";
import { handleLocalIntegration } from "../../../../lib/crm-local-integrations";
import { getWorkspaceUser, sameOrigin } from "../../../../lib/app-auth";
import { realieKeyStatus, removeRealieKey, saveRealieKey } from "../../../../lib/realie-key";

export const dynamic = "force-dynamic";
const json = (data: unknown, status = 200) => Response.json(data, { status, headers: { "Cache-Control": "no-store" } });

export async function GET(request: Request) {
  if (env.GROUNDWORK_LOCAL_CRM_ENABLED === "1") return handleLocalIntegration(request, "realie");
  const user = await getWorkspaceUser();
  if (!user) return json({ error: "Sign in required." }, 401);
  try { return json(await realieKeyStatus(user.userId)); }
  catch { return json({ error: "Could not read Realie settings." }, 500); }
}

export async function POST(request: Request) {
  if (env.GROUNDWORK_LOCAL_CRM_ENABLED === "1") return handleLocalIntegration(request, "realie");
  const user = await getWorkspaceUser();
  if (!user) return json({ error: "Sign in required." }, 401);
  if ((user.role !== "owner" && user.role !== "admin")) return json({ error: "Workspace admin access required." }, 403);
  if (!sameOrigin(request)) return json({ error: "Invalid request origin." }, 403);
  try {
    const body = await request.json() as { apiKey?: unknown };
    const apiKey = typeof body.apiKey === "string" ? body.apiKey.trim() : "";
    if (apiKey.length < 8 || apiKey.length > 512 || /[\s\u0000-\u001f]/.test(apiKey)) return json({ error: "Enter a valid Realie API key." }, 400);
    await saveRealieKey(user.userId, apiKey);
    return json(await realieKeyStatus(user.userId));
  } catch { return json({ error: "Could not save the Realie key." }, 500); }
}

export async function DELETE(request: Request) {
  if (env.GROUNDWORK_LOCAL_CRM_ENABLED === "1") return handleLocalIntegration(request, "realie");
  const user = await getWorkspaceUser();
  if (!user) return json({ error: "Sign in required." }, 401);
  if ((user.role !== "owner" && user.role !== "admin")) return json({ error: "Workspace admin access required." }, 403);
  if (!sameOrigin(request)) return json({ error: "Invalid request origin." }, 403);
  try { await removeRealieKey(user.userId); return json(await realieKeyStatus(user.userId)); }
  catch { return json({ error: "Could not remove the Realie key." }, 500); }
}
