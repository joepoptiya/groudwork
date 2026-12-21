import { env } from "cloudflare:workers";
import { clearSessionCookie, revokeCurrentSession, sameOrigin, verifyEmailToken } from "../../../../lib/app-auth";

export async function POST(request: Request) {
  if (env.GROUNDWORK_LOCAL_CRM_ENABLED === "1") return new Response(null, { status: 404 });
  if (!sameOrigin(request)) return Response.json({ error: "Invalid request origin." }, { status: 403 });
  const body = await request.json() as { token?: unknown };
  const token = typeof body.token === "string" ? body.token : "";
  if (!await verifyEmailToken(token)) return Response.json({ error: "This verification link is invalid or expired." }, { status: 400 });
  try { await revokeCurrentSession(); }
  catch { console.error("Could not revoke the prior session after email verification."); }
  return clearSessionCookie(Response.json({ ok: true, redirect: "/login?verified=1" }), request);
}
