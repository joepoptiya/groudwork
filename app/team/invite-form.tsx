"use client";

import { useState } from "react";

export default function InviteForm({ clerk = false }: { clerk?: boolean }) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setBusy(true); setError("");
    const form = event.currentTarget;
    const body = Object.fromEntries(new FormData(form).entries());
    try {
      const response = await fetch("/api/team/invite", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const data = await response.json() as { error?: string };
      if (!response.ok) throw new Error(data.error || "Could not invite this user.");
      window.location.reload();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Could not invite this user."); setBusy(false); }
  };
  return <form className="management-form" onSubmit={submit}><div className="management-fields"><label>Email address<input type="email" name="email" required autoComplete="off" placeholder="colleague@example.com" /></label><label>Workspace role<select name="role" defaultValue="member"><option value="member">Member · assigned projects only</option></select></label></div><p>{clerk ? "Clerk emails an invitation. Assign projects after the member signs in and opens this workspace." : "Groundwork emails a temporary password. Assign the person to projects after they join. They must change the password on first sign in."}</p>{error && <p className="form-error" role="alert">{error}</p>}<button className="primary-button" disabled={busy}>{busy ? "Sending invitation..." : "Send invitation"}</button></form>;
}
