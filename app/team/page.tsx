import { env } from "cloudflare:workers";
import { redirect } from "next/navigation";
import { getWorkspaceUser } from "../../lib/app-auth";
import { canManageLocalClerkOrganization } from "../../lib/crm-clerk-management";
import { getLocalWorkspaceContext, openLocalWorkspaceDatabase } from "../../lib/crm-local-workspace";
import LocalOrganization from "./local-organization";
import InviteForm from "./invite-form";
import MemberControls from "./member-controls";

export const dynamic = "force-dynamic";
type Member = { user_id: string; email: string; name: string; role: string; status: string; can_create_projects: number; created_at: string };

export default async function TeamPage() {
  if (env.GROUNDWORK_LOCAL_CRM_ENABLED === "1") {
    const context = await getLocalWorkspaceContext();
    if (context.status !== 200 || !env.CLERK_PUBLISHABLE_KEY) redirect("/");
    const { sql, context: queries } = openLocalWorkspaceDatabase(context.databaseUrl, context.claims);
    const [, , manager, members] = await sql.transaction([...queries(),
      sql`SELECT public.gw_workspace_manager() AS allowed`, sql`SELECT * FROM public.gw_crm_workspace_team()`,
    ], { readOnly: true });
    if (!manager[0]?.allowed) redirect("/");
    const manageOrganization = canManageLocalClerkOrganization(context.claims.org_id);
    return <LocalOrganization publishableKey={env.CLERK_PUBLISHABLE_KEY} manageOrganization={manageOrganization}>
      <section className="management-card"><h2>Groundwork workspace access</h2>
        {manageOrganization && env.CLERK_SECRET_KEY?.startsWith("sk_test_") && <InviteForm clerk />}
        {(members as Member[]).map(member => <div key={member.user_id}>
          <strong>{member.name}</strong> <span>{member.role}</span>
          <MemberControls userId={member.user_id} currentRole={member.role}
            canCreateProjects={!!member.can_create_projects} actorRole={context.claims.gw_wr as "owner" | "admin"} canChangeRole={manageOrganization && env.CLERK_SECRET_KEY?.startsWith("sk_test_") === true} />
        </div>)}
      </section>
    </LocalOrganization>;
  }
  const user = await getWorkspaceUser();
  if (!user) redirect("/login");
  if ((user.role !== "owner" && user.role !== "admin")) return <main className="management-page"><div className="management-card"><h1>Workspace admin access required</h1><a href="/">Back to workspace</a></div></main>;
  const members = (await env.DB?.prepare("SELECT u.id AS user_id, u.email, u.name, m.role, m.status, m.can_create_projects, m.created_at FROM workspace_members m JOIN app_users u ON u.id = m.user_id WHERE m.workspace_id = ? ORDER BY CASE m.role WHEN 'owner' THEN 0 WHEN 'admin' THEN 1 ELSE 2 END, u.name")
    .bind(user.userId).all<Member>())?.results || [];
  return <main className="management-page"><div className="management-content"><a className="management-back" href="/">Back to workspace</a><div className="management-heading"><div><div className="section-kicker">WORKSPACE TEAM</div><h1>Team &amp; invitations</h1><p>{user.workspaceName}</p></div><span className="management-count">{members.length} members</span></div><section className="management-card"><h2>Invite a teammate</h2><InviteForm /></section><section className="management-card"><h2>Members</h2><div className="table-wrap"><table><thead><tr><th>NAME</th><th>EMAIL</th><th>ROLE</th><th>CREATE PROJECTS</th><th>STATUS</th><th>ADDED</th><th>ACCESS</th></tr></thead><tbody>{members.map(member => <tr key={member.email}><td><strong>{member.name}</strong></td><td>{member.email}</td><td><span className="status-pill">{member.role}</span></td><td>{member.can_create_projects ? "Yes" : "No"}</td><td>{member.status === "invited" ? "Awaiting first login" : "Active"}</td><td>{new Date(member.created_at).toLocaleDateString()}</td><td><MemberControls userId={member.user_id} currentRole={member.role} canCreateProjects={!!member.can_create_projects} actorRole={user.role as "owner" | "admin"} /></td></tr>)}</tbody></table></div></section></div></main>;
}
