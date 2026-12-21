import { env } from "cloudflare:workers";
import { createSession, getAppUser, hashPassword, revokeCurrentSession, sameOrigin, setSessionCookie, validPassword, verifyPassword } from "../../../../lib/app-auth";

export async function POST(request: Request) {
  if (env.GROUNDWORK_LOCAL_CRM_ENABLED === "1") return new Response(null, { status: 404 });
  if (!sameOrigin(request)) return Response.json({ error: "Invalid request origin." }, { status: 403 });
  const user = await getAppUser();
  if (!user || !env.DB) return Response.json({ error: "Sign in required." }, { status: 401 });
  const body = await request.json() as Record<string, unknown>;
  if (!validPassword(body.newPassword) || body.confirmPassword !== body.newPassword) return Response.json({ error: "Enter a new password of at least 12 characters and confirm it." }, { status: 400 });
  const row = await env.DB.prepare("SELECT password_hash, updated_at FROM app_users WHERE id = ?").bind(user.id).first<{ password_hash: string; updated_at: string }>();
  if (!row) return Response.json({ error: "Account unavailable." }, { status: 401 });
  if (user.mustChangePassword) {
    const signedInAt = Date.parse(user.sessionCreatedAt);
    if (!Number.isFinite(signedInAt) || Date.now() - signedInAt > 30 * 60_000 || signedInAt < Date.parse(row.updated_at)) {
      return Response.json({ error: "This sign-in is no longer current. Sign in with the latest temporary password from your invitation." }, { status: 401 });
    }
  } else if (typeof body.currentPassword !== "string" || !await verifyPassword(body.currentPassword, row.password_hash)) {
    return Response.json({ error: "Current password is incorrect." }, { status: 400 });
  }
  if (await verifyPassword(body.newPassword, row.password_hash)) return Response.json({ error: "Choose a different password." }, { status: 400 });
  await env.DB.batch([
    env.DB.prepare("UPDATE app_users SET password_hash = ?, must_change_password = 0, updated_at = ? WHERE id = ?").bind(await hashPassword(body.newPassword), new Date().toISOString(), user.id),
    env.DB.prepare("UPDATE workspace_members SET status = 'active' WHERE user_id = ?").bind(user.id),
    env.DB.prepare("DELETE FROM app_sessions WHERE user_id = ?").bind(user.id),
  ]);
  await revokeCurrentSession();
  const token = await createSession(user.id, user.userId);
  return setSessionCookie(Response.json({ ok: true, redirect: user.userId ? "/" : "/admin" }), token, request);
}
