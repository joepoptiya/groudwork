import { env } from "cloudflare:workers";
import { notFound, redirect } from "next/navigation";

export default function OrganizationLandingPage() {
  if (env.GROUNDWORK_LOCAL_CRM_ENABLED !== "1") notFound();
  // Clerk has already selected the organization. The CRM uses the verified
  // session instead of the slug in the redirect to authorize the workspace.
  redirect("/");
}
