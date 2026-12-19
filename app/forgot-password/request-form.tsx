"use client";

import { useState } from "react";

export default function ForgotPasswordForm() {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setBusy(true); setError(""); setMessage("");
    try {
      const response = await fetch("/api/auth/request-password-reset", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email }) });
      const result = await response.json() as { error?: string; message?: string };
      if (!response.ok) throw new Error(result.error || "Could not request a reset link.");
      setMessage(result.message || "If that email has a Groundwork account, check your inbox for a reset link.");
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Could not request a reset link."); }
    finally { setBusy(false); }
  };

  return <form onSubmit={submit}>
    <label htmlFor="recovery-email">Login email<input id="recovery-email" type="email" autoComplete="username" value={email} onChange={event => setEmail(event.target.value)} maxLength={254} required /></label>
    {message && <div className="auth-notice" role="status">{message}</div>}
    {error && <div className="auth-error" role="alert">{error}</div>}
    <button type="submit" className="primary-button" disabled={busy}>{busy ? "Sending..." : message ? "Send another link" : "Send reset link"}</button>
  </form>;
}
