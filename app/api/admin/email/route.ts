import { getAppUser, sameOrigin } from "../../../../lib/app-auth";
import { emailConfigStatus, saveEmailConfig, saveEmailSender, senderAddressIssue } from "../../../../lib/invitation-email";

export async function GET() {
  const user = await getAppUser();
  if (!user?.isSystemAdmin || user.mustChangePassword) return Response.json({ error: "System admin access required." }, { status: 403 });
  return Response.json(await emailConfigStatus(), { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  const user = await getAppUser();
  if (!user?.isSystemAdmin || user.mustChangePassword) return Response.json({ error: "System admin access required." }, { status: 403 });
  if (!sameOrigin(request)) return Response.json({ error: "Invalid request origin." }, { status: 403 });
  const body = await request.json() as Record<string, unknown>;
  const apiKey = typeof body.apiKey === "string" ? body.apiKey.trim() : "";
  const fromAddress = typeof body.fromAddress === "string" ? body.fromAddress.trim() : "";
  if (fromAddress.length > 254 || !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(fromAddress)) return Response.json({ error: "Enter a valid sender email address." }, { status: 400 });
  const issue = senderAddressIssue(fromAddress);
  if (issue) return Response.json({ error: issue }, { status: 400 });
  if (apiKey && !/^re_[A-Za-z0-9_\-]{8,}$/.test(apiKey)) return Response.json({ error: "Enter a valid Resend API key." }, { status: 400 });
  if (!apiKey && !(await emailConfigStatus()).configured) return Response.json({ error: "Enter a Resend API key." }, { status: 400 });
  try { if (apiKey) await saveEmailConfig(apiKey, fromAddress); else await saveEmailSender(fromAddress); return Response.json(await emailConfigStatus()); }
  catch { return Response.json({ error: "Could not save the email settings." }, { status: 500 }); }
}
