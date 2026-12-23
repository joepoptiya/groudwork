// Isolated compile/runtime probe. This is not imported by the Groundwork app.
import { createClerkClient } from "@clerk/backend";
import { neon } from "@neondatabase/serverless";

type ProbeEnv = {
  APP_ORIGIN: string;
  CLERK_PUBLISHABLE_KEY: string;
  CLERK_SECRET_KEY: string;
  CLERK_JWT_KEY: string;
  DATABASE_URL: string;
};

const clerkNeonProbe = {
  async fetch(request: Request, env: ProbeEnv): Promise<Response> {
    if (!env.APP_ORIGIN || !env.CLERK_PUBLISHABLE_KEY || !env.CLERK_SECRET_KEY || !env.CLERK_JWT_KEY || !env.DATABASE_URL) {
      return Response.json({ ready: false }, { status: 503 });
    }
    const clerk = createClerkClient({ publishableKey: env.CLERK_PUBLISHABLE_KEY, secretKey: env.CLERK_SECRET_KEY });
    const state = await clerk.authenticateRequest(request, {
      authorizedParties: [env.APP_ORIGIN],
      jwtKey: env.CLERK_JWT_KEY,
    });
    if (!state.isAuthenticated) return Response.json({ authenticated: false }, { status: 401 });
    const sql = neon(env.DATABASE_URL);
    const [row] = await sql`SELECT 1 AS database_ready`;
    return Response.json({ authenticated: true, databaseReady: row?.database_ready === 1 });
  },
};

export default clerkNeonProbe;
