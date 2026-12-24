"use client";

import { useState } from "react";

export default function MemberControls({ userId, currentRole, canCreateProjects, actorRole, canChangeRole = true }: { userId: string; currentRole: string; canCreateProjects: boolean; actorRole: "owner" | "admin"; canChangeRole?: boolean }) {
  const [role, setRole] = useState(currentRole);
  const [create, setCreate] = useState(canCreateProjects);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const request = async (method: "POST" | "DELETE") => {
    setBusy(true); setError("");
    try {
      const response = await fetch("/api/team/members", { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ userId, role, canCreateProjects: create }) });
      const data = await response.json() as { error?: string };
      if (!response.ok) throw new Error(data.error || "Could not update member.");
      window.location.reload();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Could not update member."); setBusy(false); }
  };
  if (currentRole === "owner") return <span className="admin-protected">Workspace owner</span>;
  if (currentRole === "admin" && actorRole !== "owner") return <span className="admin-protected">Workspace admin</span>;
  return <details className="member-controls"><summary>Manage access</summary><div><label>Workspace role<select value={role} onChange={event => setRole(event.target.value)} disabled={!canChangeRole || actorRole !== "owner"}><option value="member">Member</option><option value="admin">Admin</option>{actorRole === "owner" && <option value="owner">Owner</option>}</select></label><label><input type="checkbox" checked={create} onChange={event => setCreate(event.target.checked)} /> Can create projects</label><div className="project-team-actions"><button type="button" className="primary-button" disabled={busy} onClick={() => void request("POST")}>Save</button><button type="button" className="secondary-button" disabled={busy} onClick={() => { if (window.confirm("Remove this person from the workspace?")) void request("DELETE"); }}>Remove</button></div>{error && <span className="form-error" role="alert">{error}</span>}</div></details>;
}
