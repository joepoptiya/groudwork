"use client";

import { useState } from "react";
import { useWorkspace } from "../workspace/workspace-provider";

/** The server decides canManage and canChangeRole, and checks again when something is saved. */
export type Member = { id: string; name: string; email: string; role: string; canCreateProjects: boolean; canManage: boolean; canChangeRole: boolean };

export default function MemberControls({ member, onSaved }: { member: Member; onSaved: () => Promise<void> }) {
  const { request } = useWorkspace();
  const [role, setRole] = useState(member.role);
  const [create, setCreate] = useState(member.canCreateProjects);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const save = async (method: "POST" | "DELETE") => {
    setBusy(true); setError("");
    try {
      const response = await request("/api/team/members", { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ userId: member.id, role, canCreateProjects: create }) });
      const data = await response.json() as { error?: string };
      if (!response.ok) throw new Error(data.error || "Could not update member.");
      // Handing over ownership changes your own role too, so start the page again.
      if (role === "owner") window.location.reload();
      else await onSaved();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Could not update member."); }
    finally { setBusy(false); }
  };
  return <details className="member-controls"><summary>Manage access</summary><div>
    <label>Workspace role<select value={role} onChange={event => setRole(event.target.value)} disabled={!member.canChangeRole}>
      <option value="member">Member</option><option value="admin">Admin</option>{member.canChangeRole && <option value="owner">Owner</option>}
    </select></label>
    <label><input type="checkbox" checked={create} onChange={event => setCreate(event.target.checked)} /> Can create projects</label>
    <div className="project-team-actions">
      <button type="button" className="primary-button" disabled={busy} onClick={() => void save("POST")}>Save</button>
      <button type="button" className="secondary-button" disabled={busy} onClick={() => { if (window.confirm("Remove this person from the workspace?")) void save("DELETE"); }}>Remove</button>
    </div>
    {error && <span className="form-error" role="alert">{error}</span>}
  </div></details>;
}
