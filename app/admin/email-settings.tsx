"use client";

import { useState } from "react";

export default function EmailSettings({ configured, fromAddress, senderIssue }: { configured: boolean; fromAddress: string | null; senderIssue: string | null }) {
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [busy, setBusy] = useState(false);
  const [currentSender, setCurrentSender] = useState(fromAddress);
  const [currentIssue, setCurrentIssue] = useState(senderIssue);
  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setBusy(true); setError(""); setSuccess("");
    const form = event.currentTarget;
    const body = Object.fromEntries(new FormData(form).entries());
    try {
      const response = await fetch("/api/admin/email", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const data = await response.json() as { error?: string; fromAddress?: string; senderIssue?: string | null };
      if (!response.ok) throw new Error(data.error || "Could not save email settings.");
      setCurrentSender(data.fromAddress || null);
      setCurrentIssue(data.senderIssue || null);
      setSuccess("Resend settings saved. Groundwork will use this sender for verification and invitations.");
      const keyField = form.elements.namedItem("apiKey") as HTMLInputElement | null;
      if (keyField) keyField.value = "";
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Could not save email settings."); }
    finally { setBusy(false); }
  };
  return <div><p>{configured ? `Resend key saved. Current sender: ${currentSender}.` : "Add a Resend API key and an email address on your verified sending domain."}</p>{currentIssue && <p className="form-error" role="alert">{currentIssue}</p>}<p>Verify a domain in <a href="https://resend.com/domains" target="_blank" rel="noopener noreferrer">Resend Domains</a>, then use an address on that domain. Public mailbox addresses such as Gmail cannot be senders.</p><form className="management-form" onSubmit={submit}><div className="management-fields"><label>Resend API key<input name="apiKey" type="password" required={!configured} autoComplete="off" placeholder={configured ? "Leave blank to keep current key" : "re_..."} /></label><label>Sender address on verified domain<input name="fromAddress" type="email" required defaultValue={fromAddress || ""} placeholder="invites@yourdomain.com" /></label></div>{error && <p className="form-error" role="alert">{error}</p>}{success && <p className="settings-success" role="status">{success}</p>}<button className="primary-button" disabled={busy}>{busy ? "Saving..." : "Save email settings"}</button></form></div>;
}
