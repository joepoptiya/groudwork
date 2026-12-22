import { env } from "cloudflare:workers";
import { getLocalWorkspaceContext, openLocalWorkspaceDatabase } from "./crm-local-workspace";
import { sameOrigin } from "./app-auth";

type Provider = "rentcast" | "realie";

async function integrationKey() {
  const hex = env.GROUNDWORK_LOCAL_ENCRYPTION_KEY;
  if (!hex || !/^[a-f\d]{64}$/i.test(hex)) throw new Error("Local encryption key unavailable.");
  const bytes = Uint8Array.from(hex.match(/../g)!, pair => parseInt(pair, 16));
  return crypto.subtle.importKey("raw", bytes, "AES-GCM", false, ["encrypt", "decrypt"]);
}

export async function encryptLocalIntegration(value: string) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ciphertext = new Uint8Array(await crypto.subtle.encrypt(
    { name: "AES-GCM", iv }, await integrationKey(), new TextEncoder().encode(value),
  ));
  return { ciphertext: btoa(String.fromCharCode(...ciphertext)), iv: btoa(String.fromCharCode(...iv)) };
}

export async function decryptLocalIntegration(iv: string, ciphertext: string) {
  return new TextDecoder().decode(await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: Uint8Array.from(atob(iv), character => character.charCodeAt(0)) },
    await integrationKey(), Uint8Array.from(atob(ciphertext), character => character.charCodeAt(0)),
  ));
}

const json = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { "Cache-Control": "no-store" } });

export async function handleLocalIntegration(request: Request, provider: Provider) {
  if (request.method !== "GET" && !sameOrigin(request)) return json({ error: "Invalid request origin." }, 403);
  const access = await getLocalWorkspaceContext(request);
  if (access.status !== 200) return json({ error: "Workspace access is unavailable." }, access.status);

  try {
    const { sql, context } = openLocalWorkspaceDatabase(access.databaseUrl, access.claims);
    const workspace = access.claims.gw_wid;
    const rentcast = provider === "rentcast";
    const manager = sql`SELECT public.gw_workspace_manager() AS allowed`;
    const read = () => rentcast
      ? sql`SELECT rentcast_last_four AS last_four, comp_count, search_radius, updated_at
          FROM public.user_integrations WHERE user_id = ${workspace}`
      : sql`SELECT last_four, updated_at FROM public.realie_integrations WHERE user_id = ${workspace}`;
    const status = (row?: Record<string, unknown>) => ({
      configured: !!row, lastFour: row?.last_four ?? null, updatedAt: row?.updated_at ?? null,
      ...(rentcast ? { compCount: row?.comp_count ?? 5, searchRadius: row?.search_radius ?? 3 } : {}),
    });
    if (request.method === "GET") {
      const [, , permission, rows] = await sql.transaction([...context(), manager, read()], { readOnly: true });
      return permission[0]?.allowed ? json(status(rows[0])) : json({ error: "Workspace admin access required." }, 403);
    }
    if (request.method === "DELETE") {
      const remove = rentcast
        ? sql`DELETE FROM public.user_integrations WHERE user_id = ${workspace}`
        : sql`DELETE FROM public.realie_integrations WHERE user_id = ${workspace}`;
      const [, , permission] = await sql.transaction([...context(), manager, remove]);
      return permission[0]?.allowed ? json(status()) : json({ error: "Workspace admin access required." }, 403);
    }
    const body = await request.json() as { apiKey?: unknown; compCount?: unknown; searchRadius?: unknown } | null;
    if (!body || typeof body !== "object") return json({ error: "Invalid integration settings." }, 400);
    const apiKey = typeof body.apiKey === "string" ? body.apiKey.trim() : "";
    const compCount = Number(body.compCount);
    const searchRadius = Number(body.searchRadius);
    if (rentcast && (![5, 10, 15, 20].includes(compCount) || ![1, 3, 5, 10].includes(searchRadius))) {
      return json({ error: "Choose valid comp settings." }, 400);
    }
    if ((!rentcast || apiKey) && (apiKey.length < 8 || apiKey.length > 512 || /[\s\u0000-\u001f]/.test(apiKey))) {
      return json({ error: "Enter a valid API key." }, 400);
    }
    const encrypted = apiKey ? await encryptLocalIntegration(apiKey) : null;
    const now = new Date().toISOString();
    const update = rentcast
      ? encrypted
        ? sql`INSERT INTO public.user_integrations (user_id, rentcast_ciphertext, rentcast_iv, rentcast_last_four, comp_count, search_radius, updated_at)
            SELECT ${workspace}, ${encrypted.ciphertext}, ${encrypted.iv}, ${apiKey.slice(-4)}, ${compCount}, ${searchRadius}, ${now}
            WHERE public.gw_workspace_manager()
            ON CONFLICT (user_id) DO UPDATE SET rentcast_ciphertext=${encrypted.ciphertext},
            rentcast_iv=${encrypted.iv}, rentcast_last_four=excluded.rentcast_last_four,
            comp_count=excluded.comp_count, search_radius=excluded.search_radius, updated_at=excluded.updated_at`
        : sql`UPDATE public.user_integrations SET comp_count=${compCount}, search_radius=${searchRadius},
            updated_at=${now} WHERE user_id=${workspace}`
      : sql`INSERT INTO public.realie_integrations (user_id, ciphertext, iv, last_four, updated_at)
          SELECT ${workspace}, ${encrypted!.ciphertext}, ${encrypted!.iv}, ${apiKey.slice(-4)}, ${now}
          WHERE public.gw_workspace_manager()
          ON CONFLICT (user_id) DO UPDATE SET ciphertext=${encrypted!.ciphertext}, iv=${encrypted!.iv},
            last_four=excluded.last_four, updated_at=excluded.updated_at`;
    const [, , permission, , rows] = await sql.transaction([...context(), manager, update, read()]);
    if (!permission[0]?.allowed) return json({ error: "Workspace admin access required." }, 403);
    return rows[0] ? json(status(rows[0])) : json({ error: "Enter a RentCast API key." }, 400);
  } catch (error) {
    if (error instanceof SyntaxError) return json({ error: "Invalid integration settings." }, 400);
    return json({ error: "Could not access workspace integration settings." }, 503);
  }
}
