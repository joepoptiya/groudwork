import { env } from "cloudflare:workers";
import { clearSessionCookie, hashPassword, sameOrigin, validPassword, verifyPassword } from "../../../../lib/app-auth";
import { resetTokenHash, validResetToken } from "../../../../lib/password-reset";

export async function POST(request: Request) {
  if (env.GROUNDWORK_LOCAL_CRM_ENABLED === "1") return new Response(null, { status: 404 });
  if (!sameOrigin(request)) return Response.json({ error: "Invalid request origin." }, { status: 403 });
  if (!env.DB) return Response.json({ error: "Password reset is unavailable right now." }, { status: 503 });
  let body: Record<string, unknown>;
  try { body = await request.json() as Record<string, unknown>; }
  catch { return Response.json({ error: "Invalid reset request." }, { status: 400 }); }
  if (!validResetToken(body?.token) || !validPassword(body?.password)) return Response.json({ error: "Enter a new password of at least 12 characters." }, { status: 400 });
  const tokenHash = await resetTokenHash(body.token);
  const now = new Date().toISOString();
  const account = await env.DB.prepare("SELECT u.id, u.email, u.password_hash FROM password_reset_tokens r JOIN app_users u ON u.id = r.user_id WHERE r.token_hash = ? AND r.expires_at > ?")
    .bind(tokenHash, now).first<{ id: string; email: string; password_hash: string }>();
  if (!account) return Response.json({ error: "This reset link is invalid or expired. Request a new one." }, { status: 400 });
  if (await verifyPassword(body.password, account.password_hash)) return Response.json({ error: "Choose a password you have not used for this account." }, { status: 400 });

  const results = await env.DB.batch([
    env.DB.prepare("UPDATE app_users SET password_hash = ?, email_verified = 1, must_change_password = 0, updated_at = ? WHERE id = ? AND EXISTS (SELECT 1 FROM password_reset_tokens WHERE token_hash = ? AND user_id = ? AND expires_at > ?)")
      .bind(await hashPassword(body.password), now, account.id, tokenHash, account.id, now),
    env.DB.prepare("UPDATE workspace_members SET status = 'active' WHERE user_id = ?").bind(account.id),
    env.DB.prepare("DELETE FROM app_sessions WHERE user_id = ?").bind(account.id),
    env.DB.prepare("DELETE FROM password_reset_tokens WHERE user_id = ?").bind(account.id),
    env.DB.prepare("DELETE FROM auth_rate_limits WHERE key = ?").bind(`email:${account.email}`),
  ]);
  if (!results[0].meta.changes) return Response.json({ error: "This reset link has already been used. Request a new one." }, { status: 400 });
  return clearSessionCookie(Response.json({ ok: true, redirect: "/login?reset=1" }), request);
}
