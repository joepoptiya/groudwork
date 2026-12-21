import { env } from "cloudflare:workers";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

export type WorkspaceRole = "owner" | "admin" | "member";
export type AppUser = {
  id: string;
  email: string;
  displayName: string;
  isSystemAdmin: boolean;
  mustChangePassword: boolean;
  sessionCreatedAt: string;
} & ({ userId: string; role: WorkspaceRole; workspaceName: string } | { userId: null; role: null; workspaceName: null });
export type WorkspaceUser = AppUser & { userId: string; role: WorkspaceRole; workspaceName: string };

const COOKIE = "groundwork_session";
const SESSION_SECONDS = 7 * 24 * 60 * 60;
// Cloudflare's production WebCrypto caps a single PBKDF2 call at 100,000 iterations.
// A separate server-side pepper protects hashes if the D1 database is exposed.
const PASSWORD_ITERATIONS = 100_000;
const PASSWORD_ALGORITHM = "pbkdf2-hmac-sha256-peppered";
const encoder = new TextEncoder();

const base64url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
const fromBase64url = (value: string) => Uint8Array.from(atob(value.replaceAll("-", "+").replaceAll("_", "/")), char => char.charCodeAt(0));
const randomToken = () => base64url(crypto.getRandomValues(new Uint8Array(32)));
const hexDigest = async (value: string) => Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(value))), byte => byte.toString(16).padStart(2, "0")).join("");

export async function createEmailVerification(userId: string): Promise<string> {
  if (!env.DB) throw new Error("Database unavailable.");
  const token = randomToken();
  await env.DB.prepare("INSERT INTO email_verifications (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)")
    .bind(await hexDigest(token), userId, new Date(Date.now() + 24 * 60 * 60_000).toISOString(), new Date().toISOString()).run();
  return token;
}

export async function verifyEmailToken(token: string): Promise<boolean> {
  if (!env.DB || !/^[A-Za-z0-9_-]{43}$/.test(token)) return false;
  const hash = await hexDigest(token);
  const row = await env.DB.prepare("SELECT user_id FROM email_verifications WHERE token_hash = ? AND expires_at > ?").bind(hash, new Date().toISOString()).first<{ user_id: string }>();
  if (!row) return false;
  await env.DB.batch([
    env.DB.prepare("UPDATE app_users SET email_verified = 1, updated_at = ? WHERE id = ?").bind(new Date().toISOString(), row.user_id),
    env.DB.prepare("DELETE FROM email_verifications WHERE token_hash = ?").bind(hash),
  ]);
  return true;
}

export function normalizeEmail(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const email = value.trim().toLowerCase();
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : null;
}

export function validPassword(value: unknown): value is string {
  return typeof value === "string" && value.length >= 12 && value.length <= 128;
}

export function safeReturnPath(value: unknown): string {
  if (typeof value !== "string" || !value.startsWith("/") || value.startsWith("//")) return "/";
  try {
    const url = new URL(value, "https://app.local");
    return url.origin === "https://app.local" ? `${url.pathname}${url.search}${url.hash}` : "/";
  } catch { return "/"; }
}

async function passwordKey(password: string): Promise<CryptoKey> {
  if (!env.PASSWORD_PEPPER) throw new Error("Password hashing is not configured.");
  const pepper = await crypto.subtle.importKey("raw", encoder.encode(env.PASSWORD_PEPPER), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const prehash = await crypto.subtle.sign("HMAC", pepper, encoder.encode(password));
  return crypto.subtle.importKey("raw", prehash, "PBKDF2", false, ["deriveBits"]);
}

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(24));
  const key = await passwordKey(password);
  const hash = new Uint8Array(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations: PASSWORD_ITERATIONS }, key, 256));
  return `${PASSWORD_ALGORITHM}$${PASSWORD_ITERATIONS}$${base64url(salt)}$${base64url(hash)}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [algorithm, count, saltText, hashText] = stored.split("$");
  if (algorithm !== PASSWORD_ALGORITHM || !count || !saltText || !hashText) return false;
  const iterations = Number(count);
  if (!Number.isInteger(iterations) || iterations !== PASSWORD_ITERATIONS) return false;
  const salt = fromBase64url(saltText);
  const expected = fromBase64url(hashText);
  const key = await passwordKey(password);
  const actual = new Uint8Array(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations }, key, expected.length * 8));
  let different = actual.length ^ expected.length;
  for (let index = 0; index < actual.length; index++) different |= actual[index] ^ expected[index];
  return different === 0;
}

export async function createSession(userId: string, workspaceId: string | null): Promise<string> {
  if (!env.DB) throw new Error("Database unavailable.");
  const token = randomToken();
  await env.DB.prepare("INSERT INTO app_sessions (token_hash, user_id, workspace_id, expires_at, created_at) VALUES (?, ?, ?, ?, ?)")
    .bind(await hexDigest(token), userId, workspaceId, new Date(Date.now() + SESSION_SECONDS * 1000).toISOString(), new Date().toISOString()).run();
  return token;
}

export function setSessionCookie(response: Response, token: string, request: Request): Response {
  const secure = new URL(request.url).protocol === "https:" ? "; Secure" : "";
  response.headers.append("Set-Cookie", `${COOKIE}=${token}; Path=/; Max-Age=${SESSION_SECONDS}; HttpOnly; SameSite=Lax${secure}`);
  response.headers.set("Cache-Control", "no-store");
  return response;
}

export function clearSessionCookie(response: Response, request: Request): Response {
  const secure = new URL(request.url).protocol === "https:" ? "; Secure" : "";
  response.headers.append("Set-Cookie", `${COOKIE}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax${secure}`);
  response.headers.set("Cache-Control", "no-store");
  return response;
}

async function sessionToken(): Promise<string | null> {
  const token = (await cookies()).get(COOKIE)?.value;
  return token && /^[A-Za-z0-9_-]{43}$/.test(token) ? token : null;
}

export async function revokeCurrentSession(): Promise<void> {
  const token = await sessionToken();
  if (token && env.DB) await env.DB.prepare("DELETE FROM app_sessions WHERE token_hash = ?").bind(await hexDigest(token)).run();
}

export async function getAppUser(): Promise<AppUser | null> {
  if (env.GROUNDWORK_LOCAL_CRM_ENABLED === "1") return null;
  const token = await sessionToken();
  if (!token || !env.DB) return null;
  const row = await env.DB.prepare("SELECT u.id, u.email, u.name, u.is_system_admin, u.must_change_password, s.created_at AS session_created_at, s.workspace_id, m.role, w.name AS workspace_name FROM app_sessions s JOIN app_users u ON u.id = s.user_id LEFT JOIN workspace_members m ON m.user_id = u.id AND m.workspace_id = s.workspace_id LEFT JOIN workspaces w ON w.id = s.workspace_id WHERE s.token_hash = ? AND s.expires_at > ? AND ((s.workspace_id IS NULL AND u.is_system_admin = 1) OR (s.workspace_id IS NOT NULL AND m.id IS NOT NULL AND w.id IS NOT NULL))")
    .bind(await hexDigest(token), new Date().toISOString()).first<{ id: string; email: string; name: string; is_system_admin: number; must_change_password: number; session_created_at: string; workspace_id: string | null; role: WorkspaceRole | null; workspace_name: string | null }>();
  if (!row) return null;
  const account = { id: row.id, email: row.email, displayName: row.name, isSystemAdmin: !!row.is_system_admin, mustChangePassword: !!row.must_change_password, sessionCreatedAt: row.session_created_at };
  return row.workspace_id && row.role && row.workspace_name
    ? { ...account, userId: row.workspace_id, role: row.role, workspaceName: row.workspace_name }
    : { ...account, userId: null, role: null, workspaceName: null };
}

export async function requireAppUser(returnTo = "/"): Promise<WorkspaceUser> {
  const user = await getAppUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(safeReturnPath(returnTo))}`);
  if (user.mustChangePassword) redirect("/change-password");
  if (!user.userId) redirect("/admin");
  return user as WorkspaceUser;
}

export async function getWorkspaceUser(): Promise<WorkspaceUser | null> {
  const user = await getAppUser();
  return user && !user.mustChangePassword && user.userId ? user as WorkspaceUser : null;
}

export function canEdit(user: WorkspaceUser): boolean { return user.role === "owner" || user.role === "admin"; }
export function sameOrigin(request: Request): boolean { return request.headers.get("origin") === new URL(request.url).origin; }

export async function loginAllowed(key: string): Promise<boolean> {
  const row = await env.DB?.prepare("SELECT locked_until FROM auth_rate_limits WHERE key = ?").bind(key).first<{ locked_until: string | null }>();
  return !row?.locked_until || row.locked_until <= new Date().toISOString();
}

export async function recordLoginFailure(key: string): Promise<void> {
  if (!env.DB) return;
  const now = Date.now();
  const row = await env.DB.prepare("SELECT failures, reset_at FROM auth_rate_limits WHERE key = ?").bind(key).first<{ failures: number; reset_at: string }>();
  const failures = row && row.reset_at > new Date(now).toISOString() ? row.failures + 1 : 1;
  const resetAt = row && row.reset_at > new Date(now).toISOString() ? row.reset_at : new Date(now + 15 * 60_000).toISOString();
  const lockedUntil = failures >= 5 ? new Date(now + 15 * 60_000).toISOString() : null;
  await env.DB.prepare("INSERT INTO auth_rate_limits (key, failures, reset_at, locked_until) VALUES (?, ?, ?, ?) ON CONFLICT(key) DO UPDATE SET failures = excluded.failures, reset_at = excluded.reset_at, locked_until = excluded.locked_until")
    .bind(key, failures, resetAt, lockedUntil).run();
}

export async function clearLoginFailures(key: string): Promise<void> {
  await env.DB?.prepare("DELETE FROM auth_rate_limits WHERE key = ?").bind(key).run();
}
