import { env } from "cloudflare:workers";
import { handleLocalIntegration } from "../../../../lib/crm-local-integrations";
import { getWorkspaceUser, sameOrigin } from "../../../../lib/app-auth";
import { removeRentcastKey, rentcastKeyStatus, saveRentcastKey, updateRentcastPreferences } from "../../../../lib/rentcast-key";

export const dynamic = "force-dynamic";
const json = (data: unknown, status = 200) => Response.json(data, { status, headers: { "Cache-Control": "no-store" } });

export async function GET(request: Request) {
  if (env.GROUNDWORK_LOCAL_CRM_ENABLED === "1") return handleLocalIntegration(request, "rentcast");
  const user = await getWorkspaceUser();
  if (!user) return json({ error: "Sign in required." }, 401);
  try { return json(await rentcastKeyStatus(user.userId)); }
  catch { return json({ error: "Could not read integration settings." }, 500); }
}

export async function POST(request: Request) {
  if (env.GROUNDWORK_LOCAL_CRM_ENABLED === "1") return handleLocalIntegration(request, "rentcast");
  const user = await getWorkspaceUser();
  if (!user) return json({ error: "Sign in required." }, 401);
  if ((user.role !== "owner" && user.role !== "admin")) return json({ error: "Workspace admin access required." }, 403);
  if (!sameOrigin(request)) return json({ error: "Invalid request origin." }, 403);
  try {
    const body = await request.json() as { apiKey?: unknown; compCount?: unknown; searchRadius?: unknown };
    const apiKey = typeof body.apiKey === "string" ? body.apiKey.trim() : "";
    const compCount = Number(body.compCount);
    const searchRadius = Number(body.searchRadius);
    if (![5, 10, 15, 20].includes(compCount) || ![1, 3, 5, 10].includes(searchRadius)) return json({ error: "Choose valid comp settings." }, 400);
    if (apiKey && (apiKey.length < 8 || apiKey.length > 512 || /[\s\u0000-\u001f]/.test(apiKey))) return json({ error: "Enter a valid RentCast API key." }, 400);
    if (apiKey) await saveRentcastKey(user.userId, apiKey, compCount, searchRadius);
    else if ((await rentcastKeyStatus(user.userId)).configured) await updateRentcastPreferences(user.userId, compCount, searchRadius);
    else return json({ error: "Enter a RentCast API key." }, 400);
    return json(await rentcastKeyStatus(user.userId));
  } catch (error) {
    console.error("Could not save integration settings", error instanceof Error ? error.message : "unknown");
    return json({ error: "Could not save the API key." }, 500);
  }
}

export async function DELETE(request: Request) {
  if (env.GROUNDWORK_LOCAL_CRM_ENABLED === "1") return handleLocalIntegration(request, "rentcast");
  const user = await getWorkspaceUser();
  if (!user) return json({ error: "Sign in required." }, 401);
  if ((user.role !== "owner" && user.role !== "admin")) return json({ error: "Workspace admin access required." }, 403);
  if (!sameOrigin(request)) return json({ error: "Invalid request origin." }, 403);
  try { await removeRentcastKey(user.userId); return json(await rentcastKeyStatus(user.userId)); }
  catch { return json({ error: "Could not remove the API key." }, 500); }
}
