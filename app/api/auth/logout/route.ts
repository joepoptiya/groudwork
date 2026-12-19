import { clearSessionCookie, revokeCurrentSession, sameOrigin } from "../../../../lib/app-auth";

export async function POST(request: Request) {
  if (!sameOrigin(request)) return new Response("Invalid request origin.", { status: 403 });
  await revokeCurrentSession();
  return clearSessionCookie(new Response(null, { status: 303, headers: { Location: new URL("/login", request.url).toString() } }), request);
}
