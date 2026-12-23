import { redirect } from "next/navigation";

export default function OrganizationLandingPage() {
  // Clerk has already selected the organization. The CRM uses the verified
  // session instead of the slug in the redirect to authorize the workspace.
  redirect("/");
}
