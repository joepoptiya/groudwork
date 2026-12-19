"use client";
import { useState } from "react";

export default function VerifyButton({ token }: { token: string }) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const verify = async () => {
    setBusy(true); setError("");
    try {
      const response = await fetch("/api/auth/verify-email", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token }) });
      const data = await response.json() as { error?: string; redirect?: string };
      if (!response.ok) throw new Error(data.error || "Verification failed.");
      window.location.assign(data.redirect || "/login");
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Verification failed."); setBusy(false); }
  };
  return <><button className="primary-button" onClick={verify} disabled={busy}>{busy ? "Verifying..." : "Verify email"}</button>{error && <p className="auth-error" role="alert">{error}</p>}</>;
}
