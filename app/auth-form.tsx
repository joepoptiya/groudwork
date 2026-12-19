"use client";

import { useState } from "react";
import { Eye, EyeOff, Home, LockKeyhole } from "lucide-react";

type Mode = "login" | "signup" | "setup" | "change";

function PasswordField({ name, label, autoComplete, minLength }: { name: string; label: string; autoComplete: string; minLength?: number }) {
  const [visible, setVisible] = useState(false);
  const id = `auth-${name}`;

  return <div className="auth-password-field">
    <label htmlFor={id}>{label}</label>
    <div className="auth-password-input">
      <input id={id} name={name} type={visible ? "text" : "password"} minLength={minLength} maxLength={128} required autoComplete={autoComplete} />
      <button type="button" className="auth-password-toggle" onClick={() => setVisible(value => !value)} aria-label={`${visible ? "Hide" : "Show"} ${label.toLowerCase()}`} aria-pressed={visible} aria-controls={id}>
        {visible ? <EyeOff size={19} aria-hidden="true" /> : <Eye size={19} aria-hidden="true" />}
      </button>
    </div>
  </div>;
}

export default function AuthForm({ mode, email, next, forced = false, notice }: { mode: Mode; email?: string; next?: string; forced?: boolean; notice?: string }) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const title = mode === "setup" ? "Set up Groundwork" : mode === "signup" ? "Create your workspace" : mode === "change" ? "Choose a new password" : "Welcome back";
  const description = mode === "setup" ? "Create the system admin account to manage Groundwork." : mode === "signup" ? "Start a private workspace for your real estate deals." : mode === "change" ? forced ? "You signed in with your temporary password. Choose a different password to finish setting up your account." : "Update the password for your account." : "Sign in to your investor workspace.";

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setError("");
    const data = new FormData(event.currentTarget);
    const payload = Object.fromEntries(data.entries());
    if (mode === "change" && payload.newPassword !== payload.confirmPassword) { setError("New passwords do not match."); return; }
    setBusy(true);
    if (mode === "login") payload.next = next || "/";
    try {
      const path = mode === "change" ? "change-password" : mode;
      const response = await fetch(`/api/auth/${path}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
      const result = await response.json() as { error?: string; redirect?: string };
      if (!response.ok) throw new Error(result.error || "Could not complete the request.");
      window.location.assign(result.redirect || "/");
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Could not complete the request."); setBusy(false); }
  };

  return <main className="auth-page"><div className="auth-card"><a className="auth-brand" href="/"><span><Home size={22} /></span><strong>groundwork<span>.</span></strong></a><div className="auth-icon"><LockKeyhole size={22} /></div><h1>{title}</h1><p>{description}</p>{notice && <div className="auth-notice" role="status">{notice}</div>}<form onSubmit={submit}>
    {(mode === "signup" || mode === "setup") && <label>Full name<input name="name" required autoComplete="name" maxLength={100} /></label>}
    {mode === "signup" && <label>Workspace name<input name="workspaceName" required autoComplete="organization" maxLength={100} /></label>}
    {mode === "setup" ? <div className="auth-fixed-email">Admin email <strong>{email}</strong></div> : mode !== "change" && <label>Email<input name="email" type="email" required autoComplete="email" maxLength={254} /></label>}
    {mode === "change" && !forced && <PasswordField name="currentPassword" label="Current password" autoComplete="current-password" />}
    <PasswordField name={mode === "change" ? "newPassword" : "password"} label={mode === "change" ? "New password" : "Password"} minLength={mode === "login" ? undefined : 12} autoComplete={mode === "login" ? "current-password" : "new-password"} />
    {mode === "change" && <PasswordField name="confirmPassword" label="Confirm new password" autoComplete="new-password" minLength={12} />}
    {mode !== "login" && <span className="auth-hint">Use at least 12 characters.{mode === "change" && forced ? " Choose a password different from the temporary one." : ""}</span>}
    {error && <div className="auth-error" role="alert">{error}</div>}
    <button type="submit" className="primary-button" disabled={busy}>{busy ? "Please wait..." : mode === "login" ? "Sign in" : mode === "change" ? "Change password" : mode === "setup" ? "Create admin account" : "Create workspace"}</button>
  </form>{mode === "login" && <><div className="auth-footer"><a href="/forgot-password">Forgot email or password?</a></div><div className="auth-footer">New to Groundwork? <a href="/signup">Create a workspace</a></div></>}{mode === "signup" && <div className="auth-footer">Already have an account? <a href="/login">Sign in</a></div>}{mode === "change" && forced && <div className="auth-footer"><a href="/login?switch=1">Sign in again</a> · <a href="/forgot-password">Forgot password?</a></div>}</div></main>;
}
