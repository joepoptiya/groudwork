import { env, waitUntil } from "cloudflare:workers";
import { loginAllowed, normalizeEmail, recordLoginFailure, sameOrigin } from "../../../../lib/app-auth";
import { emailConfigStatus, sendPasswordReset } from "../../../../lib/invitation-email";
import { newResetToken, resetTokenHash } from "../../../../lib/password-reset";

const generic = "If that email has a Groundwork account, we sent a password reset link. Check your inbox and spam folder.";

async function deliverReset(email: string, siteOrigin: string) {
  if (!env.DB) return;
  const account = await env.DB.prepare("SELECT u.id FROM app_users u LEFT JOIN workspace_members m ON m.user_id = u.id WHERE u.email = ? AND (u.is_system_admin = 1 OR m.id IS NOT NULL) LIMIT 1")
    .bind(email).first<{ id: string }>();
  if (!account) return;

  const token = newResetToken();
  const tokenHash = await resetTokenHash(token);
  const now = new Date();
  try {
    await env.DB.prepare("INSERT INTO password_reset_tokens (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)")
      .bind(tokenHash, account.id, new Date(now.getTime() + 30 * 60_000).toISOString(), now.toISOString()).run();
    await sendPasswordReset(email, siteOrigin, token, crypto.randomUUID());
  } catch (error) {
    try { await env.DB.prepare("DELETE FROM password_reset_tokens WHERE token_hash = ?").bind(tokenHash).run(); }
    catch { console.error("Could not clean up failed password reset request"); }
    console.error("Password reset email failed", error instanceof Error ? error.name : "Unknown error");
  }
}

export async function POST(request: Request) {
  if (env.GROUNDWORK_LOCAL_CRM_ENABLED === "1") return new Response(null, { status: 404 });
  if (!sameOrigin(request)) return Response.json({ error: "Invalid request origin." }, { status: 403 });
  if (!env.DB) return Response.json({ error: "Password reset is unavailable right now." }, { status: 503 });
  const config = await emailConfigStatus();
  if (!config.configured || config.senderIssue) return Response.json({ error: "Password reset email is unavailable. Ask the system administrator to check email settings." }, { status: 503 });
  let body: Record<string, unknown>;
  try { body = await request.json() as Record<string, unknown>; }
  catch { return Response.json({ error: "Enter your login email." }, { status: 400 }); }
  const email = normalizeEmail(body?.email);
  if (!email) return Response.json({ error: "Enter a valid email address." }, { status: 400 });
  const emailKey = `reset-email:${email}`;
  const ip = request.headers.get("cf-connecting-ip");
  const ipKey = ip ? `reset-ip:${ip}` : null;
  if (!await loginAllowed(emailKey) || (ipKey && !await loginAllowed(ipKey))) return Response.json({ error: "Too many reset requests. Try again in 15 minutes." }, { status: 429 });
  await recordLoginFailure(emailKey);
  if (ipKey) await recordLoginFailure(ipKey);

  waitUntil(deliverReset(email, new URL(request.url).origin).catch(error => {
    console.error("Password reset request failed", error instanceof Error ? error.name : "Unknown error");
  }));
  return Response.json({ ok: true, message: generic });
}
