import { verifyToken } from "@clerk/backend";

// The pinned Clerk SDK's verifyToken also supports signed template JWTs.
const SESSION_TOKEN_CATEGORY = "cl_B7d4PD111AAA";

type SessionConfig = {
  origin: string;
  jwtKey: string;
};

export async function verifyClerkSession(token: string, { origin, jwtKey }: SessionConfig) {
  if (!token || !origin || !jwtKey) return null;
  try {
    const claims = await verifyToken(token, { jwtKey, authorizedParties: [origin] });
    const encodedHeader = token.split(".", 1)[0].replaceAll("-", "+").replaceAll("_", "/");
    const header = JSON.parse(atob(encodedHeader)) as { cat?: string };
    if (header.cat !== SESSION_TOKEN_CATEGORY) return null;
    if (claims.azp !== origin || typeof claims.sid !== "string" || !claims.sid ||
        typeof claims.sub !== "string" || !claims.sub ||
        (claims.sts !== undefined && claims.sts !== "active")) return null;
    return claims;
  } catch {
    return null;
  }
}
