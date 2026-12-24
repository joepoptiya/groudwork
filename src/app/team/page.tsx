import { redirect } from "next/navigation";
import { canManageLocalClerkOrganization } from "../../server/auth/clerk-management";
import { getLocalWorkspaceContext, openLocalWorkspaceDatabase } from "../../server/data/workspace";
import LocalOrganization from "./local-organization";
import InviteForm from "./invite-form";
import MemberControls from "./member-controls";

export const dynamic = "force-dynamic";
type Member = { user_id: string; email: string; name: string; role: string; status: string; can_create_projects: number; created_at: string };

export default async function TeamPage() {
  const context = await getLocalWorkspaceContext();
  if (context.status !== 200 || !process.env.CLERK_PUBLISHABLE_KEY) redirect("/");
  const { sql, context: queries } = openLocalWorkspaceDatabase(context.databaseUrl, context.claims);
  const [, , manager, members] = await sql.transaction([...queries(),
    sql`SELECT public.gw_workspace_manager() AS allowed`, sql`SELECT * FROM public.gw_crm_workspace_team()`,
  ], { readOnly: true });
  if (!manager[0]?.allowed) redirect("/");
  const manageOrganization = canManageLocalClerkOrganization(context.claims.org_id);
  return <LocalOrganization publishableKey={process.env.CLERK_PUBLISHABLE_KEY} manageOrganization={manageOrganization}>
    <section className="management-card"><h2>Groundwork workspace access</h2>
      {manageOrganization && process.env.CLERK_SECRET_KEY?.startsWith("sk_test_") && <InviteForm />}
      {(members as Member[]).map(member => <div key={member.user_id}>
        <strong>{member.name}</strong> <span>{member.role}</span>
        <MemberControls userId={member.user_id} currentRole={member.role}
          canCreateProjects={!!member.can_create_projects} actorRole={context.claims.gw_wr as "owner" | "admin"} canChangeRole={manageOrganization && process.env.CLERK_SECRET_KEY?.startsWith("sk_test_") === true} />
      </div>)}
    </section>
  </LocalOrganization>;
}
