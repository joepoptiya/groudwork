import { env } from "cloudflare:workers";
import { redirect } from "next/navigation";
import { getWorkspaceUser } from "../../lib/app-auth";
import InviteForm from "./invite-form";
import MemberControls from "./member-controls";

export const dynamic = "force-dynamic";
type Member = { user_id: string; email: string; name: string; role: string; status: string; can_create_projects: number; created_at: string };

export default async function TeamPage() {
  const user = await getWorkspaceUser();
  if (!user) redirect("/login");
  if ((user.role !== "owner" && user.role !== "admin")) return <main className="management-page"><div className="management-card"><h1>Workspace admin access required</h1><a href="/">Back to workspace</a></div></main>;
  const members = (await env.DB?.prepare("SELECT u.id AS user_id, u.email, u.name, m.role, m.status, m.can_create_projects, m.created_at FROM workspace_members m JOIN app_users u ON u.id = m.user_id WHERE m.workspace_id = ? ORDER BY CASE m.role WHEN 'owner' THEN 0 WHEN 'admin' THEN 1 ELSE 2 END, u.name")
    .bind(user.userId).all<Member>())?.results || [];
  return <main className="management-page"><div className="management-content"><a className="management-back" href="/">Back to workspace</a><div className="management-heading"><div><div className="section-kicker">WORKSPACE TEAM</div><h1>Team &amp; invitations</h1><p>{user.workspaceName}</p></div><span className="management-count">{members.length} members</span></div><section className="management-card"><h2>Invite a teammate</h2><InviteForm /></section><section className="management-card"><h2>Members</h2><div className="table-wrap"><table><thead><tr><th>NAME</th><th>EMAIL</th><th>ROLE</th><th>CREATE PROJECTS</th><th>STATUS</th><th>ADDED</th><th>ACCESS</th></tr></thead><tbody>{members.map(member => <tr key={member.email}><td><strong>{member.name}</strong></td><td>{member.email}</td><td><span className="status-pill">{member.role}</span></td><td>{member.can_create_projects ? "Yes" : "No"}</td><td>{member.status === "invited" ? "Awaiting first login" : "Active"}</td><td>{new Date(member.created_at).toLocaleDateString()}</td><td><MemberControls userId={member.user_id} currentRole={member.role} canCreateProjects={!!member.can_create_projects} actorRole={user.role as "owner" | "admin"} /></td></tr>)}</tbody></table></div></section></div></main>;
}
