import { env } from "cloudflare:workers";
import { getChatGPTUser } from "../../../chatgpt-auth";
import { createSession, hashPassword, normalizeEmail, sameOrigin, setSessionCookie, validPassword } from "../../../../lib/app-auth";

export async function POST(request: Request) {
  if (env.GROUNDWORK_LOCAL_CRM_ENABLED === "1") return new Response(null, { status: 404 });
  if (!sameOrigin(request)) return Response.json({ error: "Invalid request origin." }, { status: 403 });
  const platformUser = await getChatGPTUser();
  if (!env.DB || !platformUser || normalizeEmail(platformUser.email) !== normalizeEmail(env.BOOTSTRAP_OWNER_EMAIL)) return Response.json({ error: "Owner setup is unavailable." }, { status: 403 });
  const existing = await env.DB.prepare("SELECT id FROM app_users WHERE is_system_admin = 1 LIMIT 1").first();
  if (existing) return Response.json({ error: "Owner setup is complete." }, { status: 409 });
  const body = await request.json() as Record<string, unknown>;
  const name = typeof body.name === "string" ? body.name.trim().slice(0, 100) : "";
  if (!name || !validPassword(body.password)) return Response.json({ error: "Enter your name and a password of at least 12 characters." }, { status: 400 });
  const userId = crypto.randomUUID();
  const now = new Date().toISOString();
  try {
    await env.DB.prepare("INSERT INTO app_users (id, email, name, password_hash, email_verified, is_system_admin, must_change_password, created_at, updated_at) VALUES (?, ?, ?, ?, 1, 1, 0, ?, ?)")
      .bind(userId, normalizeEmail(platformUser.email), name, await hashPassword(body.password), now, now).run();
    const token = await createSession(userId, null);
    return setSessionCookie(Response.json({ ok: true, redirect: "/admin" }), token, request);
  } catch (error) {
    console.error("Owner setup failed", error instanceof Error ? { name: error.name, message: error.message } : "Unknown error");
    return Response.json({ error: "Could not create the owner account." }, { status: 500 });
  }
}
