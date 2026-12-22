"use client";

import { ClerkProvider, OrganizationSwitcher, SignIn, SignUp, SignOutButton, UserButton, useAuth, useOrganization, useUser } from "@clerk/react";
import { useCallback, useEffect, useState } from "react";
import Workspace from "./workspace";

type ActiveWorkspace = { id: string; name: string; role: "owner" | "admin" | "member" };

function LocalWorkspace({ signUp }: { signUp: boolean }) {
  const { getToken, isLoaded, isSignedIn, orgId } = useAuth();
  const { organization } = useOrganization();
  const { user, isLoaded: isUserLoaded } = useUser();
  const isSystemAdmin = user?.publicMetadata.gw_system_admin === true;
  const adminLink = isSystemAdmin ? <a href="/admin">System admin</a> : null;
  const [result, setResult] = useState<{ orgId: string; workspace?: ActiveWorkspace; error?: string } | null>(null);

  const request = useCallback<typeof fetch>(async (input, init) => {
    const token = await getToken();
    const headers = new Headers(init?.headers);
    if (token) headers.set("Authorization", `Bearer ${token}`);
    return fetch(input, { ...init, headers, cache: "no-store" });
  }, [getToken]);

  useEffect(() => {
    if (!isSignedIn || !orgId) return;
    let cancelled = false;
    async function open() {
      try {
        let response = await request("/api/data");
        if (response.status === 403 && (await request("/api/team/session", { method: "POST" })).ok) {
          const token = await getToken({ skipCache: true });
          if (token) response = await fetch("/api/data", { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" });
        }
        if (!response.ok) throw new Error(response.status === 503
          ? "The local Neon connection is unavailable."
          : "This Clerk organization does not have access to the local workspace.");
        const { workspace } = await response.json() as { workspace: ActiveWorkspace };
        if (!cancelled) setResult({ orgId: orgId!, workspace });
      } catch (error) {
        if (!cancelled) setResult({
          orgId: orgId!, error: error instanceof Error ? error.message : "Workspace access failed.",
        });
      }
    }
    void open();
    return () => { cancelled = true; };
  }, [isSignedIn, orgId, request, getToken]);

  if (isSignedIn && isSystemAdmin && !orgId) {
    return <main className="auth-page"><section className="auth-card">
      <h1>Groundwork System Admin</h1>
      <p>Open the admin portal to manage data across workspaces.</p>
      <div className="local-sign-in-actions">
        <a className="primary-button" href="/admin">Open admin portal</a>
        <SignOutButton redirectUrl="/"><button className="secondary-button" type="button">Sign out</button></SignOutButton>
      </div>
    </section></main>;
  }

  const workspace = orgId && result?.orgId === orgId ? result.workspace : null;
  if (workspace) {
    return <Workspace
      key={workspace.id}
      displayName={user?.fullName || user?.firstName || "Investor"}
      email={user?.primaryEmailAddress?.emailAddress || ""}
      workspaceName={organization?.name || workspace.name}
      role={workspace.role}
      isSystemAdmin={false}
      localSession={{ request, accountControls: <><OrganizationSwitcher hidePersonal afterSelectOrganizationUrl="/" afterCreateOrganizationUrl="/" /><UserButton /><SignOutButton />{adminLink}</> }}
    />;
  }
  return <main className="auth-page"><section className="auth-card">
    <h1>Groundwork CRM</h1>
    {!isLoaded || (isSignedIn && !isUserLoaded) ? <p role="status">Loading Clerk…</p>
      : !isSignedIn ? (signUp
        ? <SignUp routing="hash" signInUrl="/" forceRedirectUrl="/" />
        : <SignIn routing="hash" signUpUrl="/signup" forceRedirectUrl="/" />)
      : <><div className="local-sign-in-actions">
          <OrganizationSwitcher hidePersonal afterSelectOrganizationUrl="/" afterCreateOrganizationUrl="/" />
          <SignOutButton redirectUrl="/"><button className="secondary-button" type="button">Sign out</button></SignOutButton>
          {adminLink}
        </div>
        {result?.orgId === orgId && result?.error ? <p role="alert">{result.error}</p>
          : <p role="status">{orgId ? "Opening workspace…" : "Choose a workspace to continue."}</p>}
      </>}
  </section></main>;
}

export default function LocalCrm({ publishableKey, signUp = false }: { publishableKey: string; signUp?: boolean }) {
  return <ClerkProvider publishableKey={publishableKey} signInUrl="/" signUpUrl="/signup">
    <LocalWorkspace signUp={signUp} />
  </ClerkProvider>;
}
