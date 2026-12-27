"use client";

import { useState, type FormEvent } from "react";
import { useWorkspace } from "../workspace/workspace-provider";

export default function InviteForm() {
  const { request } = useWorkspace();
  const [error, setError] = useState("");
  const [sentTo, setSentTo] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setBusy(true); setError(""); setSentTo("");
    const form = event.currentTarget;
    const body = Object.fromEntries(new FormData(form).entries());
    try {
      const response = await request("/api/team/invite", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const data = await response.json() as { error?: string };
      if (!response.ok) throw new Error(data.error || "Could not invite this user.");
      setSentTo(String(body.email)); form.reset();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Could not invite this user."); }
    finally { setBusy(false); }
  };
  return <form className="management-form" onSubmit={submit}>
    <div className="management-fields">
      <label>Email address<input type="email" name="email" required autoComplete="off" placeholder="colleague@example.com" /></label>
      <label>Workspace role<select name="role" defaultValue="member"><option value="member">Member · assigned projects only</option></select></label>
    </div>
    <p>Clerk emails an invitation. Assign projects after the member signs in and opens this workspace.</p>
    {error && <p className="form-error" role="alert">{error}</p>}
    {sentTo && <p role="status">Invitation sent to {sentTo}.</p>}
    <button className="primary-button" disabled={busy}>{busy ? "Sending invitation..." : "Send invitation"}</button>
  </form>;
}
