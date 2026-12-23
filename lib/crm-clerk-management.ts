import { createClerkClient } from "@clerk/backend";

export type RoleProjection = {
  organization_id: string;
  workspace_id: string;
  clerk_user_id: string;
  role: "owner" | "admin" | "member";
  member_version: number;
  user_version: number;
  is_admin: boolean;
};

export function canManageLocalClerkOrganization(organizationId: string) {
  const protectedOrganizations = process.env.GROUNDWORK_LOCAL_PROTECTED_CLERK_ORGS?.split(",").map(id => id.trim()) ?? [];
  return organizationId.startsWith("org_") && !protectedOrganizations.includes(organizationId);
}

export function getLocalClerkManagement() {
  return process.env.CLERK_SECRET_KEY?.startsWith("sk_test_")
    ? createClerkClient({ secretKey: process.env.CLERK_SECRET_KEY }) : null;
}

export async function publishLocalRole(clerk: NonNullable<ReturnType<typeof getLocalClerkManagement>>, projection: RoleProjection) {
  const { organization_id, workspace_id, clerk_user_id, role, member_version } = projection;
  if (!canManageLocalClerkOrganization(organization_id)) throw new Error("This organization is protected from local membership changes.");
  await Promise.all([
    clerk.organizations.updateOrganizationMetadata(organization_id, { publicMetadata: { gw_workspace_id: workspace_id } }),
    clerk.organizations.updateOrganizationMembershipMetadata({
      organizationId: organization_id, userId: clerk_user_id,
      publicMetadata: { gw_role: role, gw_version: member_version },
    }),
  ]);
}
