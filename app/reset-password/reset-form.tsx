"use client";

import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";

export default function ResetPasswordForm({ token }: { token: string }) {
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (password !== confirmation) { setError("Passwords do not match."); return; }
    setBusy(true); setError("");
    try {
      const response = await fetch("/api/auth/reset-password", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token, password }) });
      const result = await response.json() as { error?: string; redirect?: string };
      if (!response.ok) throw new Error(result.error || "Could not reset the password.");
      window.location.assign(result.redirect || "/login?reset=1");
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Could not reset the password."); setBusy(false); }
  };

  return <form onSubmit={submit}>
    <div className="auth-password-field"><label htmlFor="reset-password">New password</label><div className="auth-password-input">
      <input id="reset-password" type={visible ? "text" : "password"} autoComplete="new-password" minLength={12} maxLength={128} value={password} onChange={event => setPassword(event.target.value)} required />
      <button type="button" className="auth-password-toggle" onClick={() => setVisible(value => !value)} aria-label={`${visible ? "Hide" : "Show"} password`} aria-pressed={visible} aria-controls="reset-password">{visible ? <EyeOff size={19} aria-hidden="true" /> : <Eye size={19} aria-hidden="true" />}</button>
    </div></div>
    <label htmlFor="reset-confirm">Confirm new password<input id="reset-confirm" type={visible ? "text" : "password"} autoComplete="new-password" minLength={12} maxLength={128} value={confirmation} onChange={event => setConfirmation(event.target.value)} required /></label>
    {error && <div className="auth-error" role="alert">{error}</div>}
    <button type="submit" className="primary-button" disabled={busy}>{busy ? "Saving..." : "Save new password"}</button>
  </form>;
}
