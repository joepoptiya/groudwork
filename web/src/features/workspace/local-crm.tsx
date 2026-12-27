"use client";

import { ClerkProvider, OrganizationSwitcher, SignIn, SignUp, SignOutButton, useAuth, useOrganization, useUser } from "@clerk/react";
import { useSearchParams } from "next/navigation";
import { useEffect } from "react";

// Pages that used to live at /?view=...
const OLD_VIEWS: Record<string, string> = { pipeline: "/pipeline", properties: "/projects", contacts: "/contacts", tasks: "/tasks", team: "/team", settings: "/settings" };

/** The front door: sign in or up, then go to the current workspace. */
function FrontDoor({ signUp }: { signUp: boolean }) {
  const { isLoaded, isSignedIn, orgId } = useAuth();
  const { organization } = useOrganization();
  const { user, isLoaded: isUserLoaded } = useUser();
  const search = useSearchParams();
  const project = search.get("project");
  const view = search.get("view") ?? "";
  const page = project ? `/projects/${encodeURIComponent(project)}` : Object.hasOwn(OLD_VIEWS, view) ? OLD_VIEWS[view] : "";
  const returnTo = project ? `/?project=${encodeURIComponent(project)}` : page ? `/?view=${view}` : "/";
  const isSystemAdmin = user?.publicMetadata.gw_system_admin === true;
  const slug = isSignedIn && organization?.id === orgId ? organization?.slug : null;

  useEffect(() => {
    if (slug) window.location.replace(`/w/${encodeURIComponent(slug)}${page}`);
  }, [slug, page]);

  const signOut = <SignOutButton redirectUrl="/"><button className="secondary-button" type="button">Sign out</button></SignOutButton>;
  if (isSignedIn && isSystemAdmin && !orgId) {
    return <main className="auth-page"><section className="auth-card">
      <h1>Groundwork System Admin</h1>
      <p>Open the admin portal to manage data across workspaces.</p>
      <div className="local-sign-in-actions"><a className="primary-button" href="/admin">Open admin portal</a>{signOut}</div>
    </section></main>;
  }
  return <main className="auth-page"><section className="auth-card">
    <h1>Groundwork CRM</h1>
    {!isLoaded || (isSignedIn && !isUserLoaded) ? <p role="status">Loading Clerk…</p>
      : !isSignedIn ? (signUp
        ? <SignUp routing="hash" signInUrl="/" forceRedirectUrl={returnTo} />
        : <SignIn routing="hash" signUpUrl="/signup" forceRedirectUrl={returnTo} />)
      : <><div className="local-sign-in-actions">
          <OrganizationSwitcher hidePersonal afterSelectOrganizationUrl="/w/:slug" afterCreateOrganizationUrl="/w/:slug" />
          {signOut}
          {isSystemAdmin && <a href="/admin">System admin</a>}
        </div>
        <p role="status">{!orgId ? "Choose a workspace to continue." : organization && !organization.slug ? "This workspace has no web address yet. Add a slug to it in Clerk." : "Opening workspace…"}</p>
      </>}
  </section></main>;
}

export default function LocalCrm({ publishableKey, signUp = false }: { publishableKey: string; signUp?: boolean }) {
  return <ClerkProvider publishableKey={publishableKey} signInUrl="/" signUpUrl="/signup">
    <FrontDoor signUp={signUp} />
  </ClerkProvider>;
}
