import { env } from "cloudflare:workers";
import { createEmailVerification, hashPassword, loginAllowed, normalizeEmail, recordLoginFailure, sameOrigin, validPassword } from "../../../../lib/app-auth";
import { EmailDeliveryError, emailConfigStatus, sendVerification } from "../../../../lib/invitation-email";

export async function POST(request: Request) {
  if (env.GROUNDWORK_LOCAL_CRM_ENABLED === "1") return new Response(null, { status: 404 });
  if (!sameOrigin(request)) return Response.json({ error: "Invalid request origin." }, { status: 403 });
  if (!env.DB) return Response.json({ error: "Database unavailable." }, { status: 503 });
  const ready = await env.DB.prepare("SELECT id FROM app_users WHERE is_system_admin = 1 LIMIT 1").first();
  if (!ready) return Response.json({ error: "Signup is not open yet." }, { status: 503 });
  const emailStatus = await emailConfigStatus();
  if (!emailStatus.configured) return Response.json({ error: "Signup is not open until invitation email is configured." }, { status: 503 });
  if (emailStatus.senderIssue) return Response.json({ error: emailStatus.senderIssue }, { status: 503 });
  const body = await request.json() as Record<string, unknown>;
  const email = normalizeEmail(body.email);
  const name = typeof body.name === "string" ? body.name.trim().slice(0, 100) : "";
  const workspaceName = typeof body.workspaceName === "string" ? body.workspaceName.trim().slice(0, 100) : "";
  if (!email || !name || !workspaceName || !validPassword(body.password)) return Response.json({ error: "Enter a valid email, name, workspace name, and password of at least 12 characters." }, { status: 400 });
  const rateKey = `signup:${request.headers.get("cf-connecting-ip") || email}`;
  if (!await loginAllowed(rateKey)) return Response.json({ error: "Too many signup attempts. Try again later." }, { status: 429 });
  await recordLoginFailure(rateKey);
  const userId = crypto.randomUUID();
  const workspaceId = crypto.randomUUID();
  const now = new Date().toISOString();
  try {
    await env.DB.batch([
      env.DB.prepare("INSERT INTO workspaces (id, name, created_at) VALUES (?, ?, ?)").bind(workspaceId, workspaceName, now),
      env.DB.prepare("INSERT INTO app_users (id, email, name, password_hash, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)").bind(userId, email, name, await hashPassword(body.password), now, now),
      env.DB.prepare("INSERT INTO workspace_members (id, workspace_id, user_id, role, status, created_at) VALUES (?, ?, ?, 'owner', 'active', ?)").bind(crypto.randomUUID(), workspaceId, userId, now),
    ]);
    const token = await createEmailVerification(userId);
    await sendVerification(email, workspaceName, new URL(request.url).origin, token, userId);
    return Response.json({ ok: true, redirect: "/check-email" });
  } catch (error) {
    if (error instanceof Error && error.message.includes("UNIQUE")) return Response.json({ error: "This email already has an account. Sign in instead." }, { status: 409 });
    await env.DB.batch([
      env.DB.prepare("DELETE FROM email_verifications WHERE user_id = ?").bind(userId),
      env.DB.prepare("DELETE FROM workspace_members WHERE user_id = ?").bind(userId),
      env.DB.prepare("DELETE FROM app_users WHERE id = ?").bind(userId),
      env.DB.prepare("DELETE FROM workspaces WHERE id = ?").bind(workspaceId),
    ]);
    console.error("Signup failed", error instanceof Error ? error.name : "Unknown error");
    return Response.json({ error: error instanceof EmailDeliveryError ? error.message : "Could not create the workspace or send verification email." }, { status: error instanceof EmailDeliveryError ? 502 : 500 });
  }
}
