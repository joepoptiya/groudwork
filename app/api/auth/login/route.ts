import { env } from "cloudflare:workers";
import { clearLoginFailures, createSession, hashPassword, loginAllowed, normalizeEmail, recordLoginFailure, revokeCurrentSession, safeReturnPath, sameOrigin, setSessionCookie, verifyPassword } from "../../../../lib/app-auth";

export async function POST(request: Request) {
  if (env.GROUNDWORK_LOCAL_CRM_ENABLED === "1") return new Response(null, { status: 404 });
  if (!sameOrigin(request)) return Response.json({ error: "Invalid request origin." }, { status: 403 });
  if (!env.DB) return Response.json({ error: "Database unavailable." }, { status: 503 });
  const body = await request.json() as Record<string, unknown>;
  const email = normalizeEmail(body.email);
  const password = typeof body.password === "string" ? body.password : "";
  if (!email || !password || password.length > 128) return Response.json({ error: "Invalid email or password." }, { status: 401 });
  const key = `email:${email}`;
  const ip = request.headers.get("cf-connecting-ip");
  const ipKey = ip ? `login-ip:${ip}` : null;
  if (!await loginAllowed(key) || (ipKey && !await loginAllowed(ipKey))) return Response.json({ error: "Too many attempts. Try again in 15 minutes." }, { status: 429 });
  const row = await env.DB.prepare("SELECT u.id, u.password_hash, u.email_verified, u.must_change_password, u.is_system_admin, m.workspace_id FROM app_users u LEFT JOIN workspace_members m ON m.user_id = u.id WHERE u.email = ? LIMIT 1")
    .bind(email).first<{ id: string; password_hash: string; email_verified: number; must_change_password: number; is_system_admin: number; workspace_id: string | null }>();
  const passwordMatches = row ? await verifyPassword(password, row.password_hash) : (await hashPassword(password), false);
  if (!row || !passwordMatches) {
    await recordLoginFailure(key);
    if (ipKey) await recordLoginFailure(ipKey);
    return Response.json({ error: "Invalid email or password." }, { status: 401 });
  }
  if (!row.email_verified) return Response.json({ error: "Check your email to verify this account before signing in." }, { status: 403 });
  if (!row.workspace_id && !row.is_system_admin) return Response.json({ error: "This account has no active workspace." }, { status: 403 });
  await clearLoginFailures(key);
  await revokeCurrentSession();
  const token = await createSession(row.id, row.workspace_id);
  const requested = safeReturnPath(body.next);
  return setSessionCookie(Response.json({ ok: true, redirect: row.must_change_password ? "/change-password" : row.workspace_id ? requested : "/admin" }), token, request);
}
