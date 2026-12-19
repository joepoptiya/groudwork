import { env } from "cloudflare:workers";

const encode = (value: Uint8Array) => btoa(String.fromCharCode(...value));
const decode = (value: string) => Uint8Array.from(atob(value), char => char.charCodeAt(0));
const publicEmailDomains = new Set(["gmail.com", "googlemail.com", "yahoo.com", "yahoo.co.uk", "outlook.com", "hotmail.com", "live.com", "msn.com", "aol.com", "icloud.com", "me.com", "proton.me", "protonmail.com"]);

export class EmailDeliveryError extends Error {}

export function senderAddressIssue(address: string): string | null {
  const domain = address.trim().toLowerCase().split("@").at(-1);
  return domain && publicEmailDomains.has(domain)
    ? "Resend cannot send from a public mailbox address. Verify a domain you own in Resend, then use an address on that domain in Admin email settings."
    : null;
}

async function encryptionKey(): Promise<CryptoKey> {
  const hex = env.RENTCAST_ENCRYPTION_KEY;
  if (!hex || !/^[0-9a-f]{64}$/i.test(hex)) throw new Error("Email key encryption is unavailable.");
  const bytes = new Uint8Array(32);
  hex.match(/.{2}/g)!.forEach((pair, index) => { bytes[index] = parseInt(pair, 16); });
  return crypto.subtle.importKey("raw", bytes, "AES-GCM", false, ["encrypt", "decrypt"]);
}

export async function emailConfigStatus(): Promise<{ configured: boolean; fromAddress: string | null; senderIssue: string | null }> {
  const row = await env.DB?.prepare("SELECT from_address FROM email_settings WHERE id = 1").first<{ from_address: string }>();
  return { configured: !!row, fromAddress: row?.from_address || null, senderIssue: row ? senderAddressIssue(row.from_address) : null };
}

export async function saveEmailConfig(apiKey: string, fromAddress: string): Promise<void> {
  if (!env.DB) throw new Error("Database unavailable.");
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ciphertext = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await encryptionKey(), new TextEncoder().encode(apiKey)));
  await env.DB.prepare("INSERT INTO email_settings (id, ciphertext, iv, from_address, updated_at) VALUES (1, ?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET ciphertext = excluded.ciphertext, iv = excluded.iv, from_address = excluded.from_address, updated_at = excluded.updated_at")
    .bind(encode(ciphertext), encode(iv), fromAddress, new Date().toISOString()).run();
}

export async function saveEmailSender(fromAddress: string): Promise<void> {
  if (!env.DB) throw new Error("Database unavailable.");
  const result = await env.DB.prepare("UPDATE email_settings SET from_address = ?, updated_at = ? WHERE id = 1")
    .bind(fromAddress, new Date().toISOString()).run();
  if (!result.meta.changes) throw new Error("Resend API key is not configured.");
}

async function readEmailConfig(): Promise<{ apiKey: string; fromAddress: string }> {
  const row = await env.DB?.prepare("SELECT ciphertext, iv, from_address FROM email_settings WHERE id = 1").first<{ ciphertext: string; iv: string; from_address: string }>();
  if (!row) throw new EmailDeliveryError("Invitation email is not configured. Ask the system administrator to add a Resend key and sender address.");
  const issue = senderAddressIssue(row.from_address);
  if (issue) throw new EmailDeliveryError(issue);
  const bytes = await crypto.subtle.decrypt({ name: "AES-GCM", iv: decode(row.iv) }, await encryptionKey(), decode(row.ciphertext));
  return { apiKey: new TextDecoder().decode(bytes), fromAddress: row.from_address };
}

async function resendFailure(response: Response, purpose: string): Promise<EmailDeliveryError> {
  const details = await response.json().catch(() => ({})) as { name?: unknown; message?: unknown };
  const code = typeof details.name === "string" ? details.name : "unknown";
  const providerMessage = typeof details.message === "string" ? details.message : "";
  console.error("Resend email rejected", { purpose, status: response.status, code });
  if (response.status === 401) return new EmailDeliveryError("Resend rejected the API key. Update it in Admin email settings.");
  if (/testing emails|your own email address/i.test(providerMessage)) return new EmailDeliveryError("Resend's test sender can only email your Resend account address. Verify a domain and update the sender in Admin email settings.");
  if (/domain|sender|from address/i.test(providerMessage) || response.status === 403) return new EmailDeliveryError("Resend rejected the sender address. Verify its domain in Resend and update Admin email settings.");
  return new EmailDeliveryError(`Resend could not send the ${purpose} email (HTTP ${response.status}). Check Admin email settings and Resend logs.`);
}

export async function sendInvitation(email: string, workspaceName: string, role: string, temporaryPassword: string, siteOrigin: string, id: string): Promise<void> {
  const { apiKey, fromAddress } = await readEmailConfig();
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json", "Idempotency-Key": `groundwork-invite-${id}`, "User-Agent": "GroundworkCRM/1.0" },
    body: JSON.stringify({
      from: fromAddress,
      to: [email],
      subject: `Your invitation to ${workspaceName} on Groundwork`,
      text: `You have been invited to ${workspaceName} as a ${role}.\n\nSign in: ${siteOrigin}/login\nEmail: ${email}\nTemporary password: ${temporaryPassword}\n\nYou must change this password when you first sign in. If you were not expecting this invitation, ignore this message.`,
    }),
  });
  if (!response.ok) throw await resendFailure(response, "invitation");
}

export async function sendVerification(email: string, workspaceName: string, siteOrigin: string, token: string, id: string): Promise<void> {
  const { apiKey, fromAddress } = await readEmailConfig();
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json", "Idempotency-Key": `groundwork-verify-${id}`, "User-Agent": "GroundworkCRM/1.0" },
    body: JSON.stringify({ from: fromAddress, to: [email], subject: "Verify your Groundwork email", text: `Confirm your email to activate ${workspaceName}:\n\n${siteOrigin}/verify-email?token=${encodeURIComponent(token)}\n\nThis link expires in 24 hours. If you did not create this workspace, ignore this message.` }),
  });
  if (!response.ok) throw await resendFailure(response, "verification");
}

export async function sendPasswordReset(email: string, siteOrigin: string, token: string, id: string): Promise<void> {
  const { apiKey, fromAddress } = await readEmailConfig();
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json", "Idempotency-Key": `groundwork-reset-${id}`, "User-Agent": "GroundworkCRM/1.0" },
    body: JSON.stringify({
      from: fromAddress,
      to: [email],
      subject: "Reset your Groundwork password",
      text: `Use this link to set a new Groundwork password:\n\n${siteOrigin}/reset-password?token=${encodeURIComponent(token)}\n\nThis link expires in 30 minutes and can be used once. If you did not request a reset, you can ignore this email.`,
    }),
  });
  if (!response.ok) throw await resendFailure(response, "password reset");
}
