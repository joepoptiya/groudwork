import { env } from "cloudflare:workers";
import { readStagingWorkspace } from "../../../../lib/epic0-staging-session";

export const dynamic = "force-dynamic";

export async function GET(request: Request): Promise<Response> {
  if (env.EPIC0_STAGING_ENABLED !== "1") return new Response(null, { status: 404 });
  const { APP_ORIGIN, CLERK_PUBLISHABLE_KEY, CLERK_JWT_KEY, DATABASE_URL, EPIC0_DATABASE_ROLE } = env;
  if (!APP_ORIGIN || !CLERK_PUBLISHABLE_KEY || !CLERK_JWT_KEY || !DATABASE_URL || !EPIC0_DATABASE_ROLE) {
    return Response.json({ error: "Staging integration is not configured." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
  return readStagingWorkspace(request, {
    origin: APP_ORIGIN,
    publishableKey: CLERK_PUBLISHABLE_KEY,
    jwtKey: CLERK_JWT_KEY,
    databaseUrl: DATABASE_URL,
    databaseRole: EPIC0_DATABASE_ROLE,
  });
}
