"use client";

import { useCallback, useEffect, useState } from "react";
import { useWorkspace } from "../workspace/workspace-provider";

type Member = { user_id: string; name: string; email: string; role: string | null; specialty: string | null; grants_json: string | null };
const grants = [
  ["view_analysis", "View analysis"], ["edit_analysis", "Edit analysis"],
  ["view_costing", "View costing"], ["edit_costing", "Edit costing"],
  ["view_financing", "View financing"], ["edit_financing", "Edit financing"],
  ["edit_property", "Edit property"], ["view_tasks", "View tasks"], ["view_contacts", "View contacts"], ["view_team", "View project team"],
];

export default function ProjectTeam({ projectId, canManage }: { projectId: string; canManage: boolean }) {
  const { request } = useWorkspace();
  const [members, setMembers] = useState<Member[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const load = useCallback((signal?: AbortSignal) =>
    request(`/api/projects/${encodeURIComponent(projectId)}/team`, { cache: "no-store", signal }).then(async response => {
      const data = await response.json() as { members?: Member[]; error?: string };
      if (!response.ok) throw new Error(data.error || "Could not load project team.");
      if (signal?.aborted) return;
      setMembers(data.members || []); setLoading(false);
    }), [projectId, request]);
  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal).catch(reason => {
      if (!controller.signal.aborted) {
        setError(String(reason));
        setLoading(false);
      }
    });
    return () => controller.abort();
  }, [load]);
  return <section className="panel detail-panel project-team"><div className="panel-heading"><div><div className="section-kicker">PROJECT ACCESS</div><h2>Project team</h2></div></div>
    <p className="source-note">Only assigned people can open this project. Roles and specialties apply to this project only.</p>
    {error && <p className="form-error" role="alert">{error}</p>}
    {loading ? <p>Loading team...</p> : members.length ? <div className="project-team-list">{members.map(member => <MemberRow key={`${member.user_id}:${member.role}:${member.specialty}:${member.grants_json}`} member={member} projectId={projectId} canManage={canManage} reload={load} onError={setError} />)}</div> : <p>No project members yet.</p>}
  </section>;
}

function MemberRow({ member, projectId, canManage, reload, onError }: { member: Member; projectId: string; canManage: boolean; reload: () => Promise<void>; onError: (value: string) => void }) {
  const { request } = useWorkspace();
  const [role, setRole] = useState(member.role || "viewer");
  const [specialty, setSpecialty] = useState(member.specialty || "");
  const [selected, setSelected] = useState<string[]>(() => { try { return JSON.parse(member.grants_json || "[]") as string[]; } catch { return []; } });
  const [busy, setBusy] = useState(false);
  const save = async () => {
    if (role === "owner" && member.role !== "owner" && !window.confirm(`Transfer project ownership to ${member.name}?`)) return;
    setBusy(true); onError("");
    try {
      const response = await request(`/api/projects/${encodeURIComponent(projectId)}/team`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ userId: member.user_id, role, specialty: role === "contributor" ? specialty : null, grants: role === "viewer" ? selected.filter(item => item.startsWith("view_")) : selected }) });
      const data = await response.json() as { error?: string };
      if (!response.ok) throw new Error(data.error || "Could not save access.");
      await reload();
    } catch (reason) { onError(reason instanceof Error ? reason.message : "Could not save access."); }
    finally { setBusy(false); }
  };
  const remove = async () => {
    if (!window.confirm(`Remove ${member.name} from this project?`)) return;
    setBusy(true); onError("");
    try {
      const response = await request(`/api/projects/${encodeURIComponent(projectId)}/team`, { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ userId: member.user_id }) });
      const data = await response.json() as { error?: string };
      if (!response.ok) throw new Error(data.error || "Could not remove access.");
      await reload();
    } catch (reason) { onError(reason instanceof Error ? reason.message : "Could not remove access."); }
    finally { setBusy(false); }
  };
  return <div className="project-team-row"><div><strong>{member.name}</strong><small>{member.email}</small></div>{canManage ? <details><summary>{member.role ? `${member.role}${member.specialty ? ` · ${member.specialty}` : ""}` : "Assign access"}</summary><div className="project-team-editor"><label>Project role<select value={role} onChange={event => setRole(event.target.value)}><option value="viewer">Viewer</option><option value="contributor">Contributor</option><option value="admin">Project admin</option><option value="owner">Project owner</option></select></label>{role === "contributor" && <label>Specialty<select value={specialty} onChange={event => setSpecialty(event.target.value)}><option value="">None</option><option value="agent">Real estate agent</option><option value="contractor">General contractor</option><option value="financing">Financing</option><option value="analyst">Analyst</option></select></label>}<div className="project-grants"><strong>Additional module grants</strong>{grants.filter(([key]) => role !== "viewer" || key.startsWith("view_")).map(([key, label]) => <label key={key}><input type="checkbox" checked={selected.includes(key)} onChange={event => setSelected(current => event.target.checked ? [...current, key] : current.filter(item => item !== key))} />{label}</label>)}</div><div className="project-team-actions"><button type="button" className="primary-button" onClick={() => void save()} disabled={busy}>{busy ? "Saving..." : "Save access"}</button>{member.role && member.role !== "owner" && <button type="button" className="secondary-button" onClick={() => void remove()} disabled={busy}>Remove</button>}</div></div></details> : <span className="role-chip">{member.role}{member.specialty ? ` · ${member.specialty}` : ""}</span>}</div>;
}
