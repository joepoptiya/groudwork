"use client";

import { ClerkProvider, SignIn, SignOutButton, useAuth, useOrganization, useOrganizationList, useUser } from "@clerk/react";
import { usePathname, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useEffectEvent, useRef, useState, type ReactNode } from "react";
import WorkspaceFrame from "./workspace-frame";
import { WorkspaceProvider, type WorkspaceRole } from "./workspace-provider";

type Organization = { id: string; name: string; slug: string | null };
type Opened = { name: string; role: WorkspaceRole };

/** Signs the person in if needed, switches Clerk to the workspace in the address, then shows the page. */
export default function WorkspaceEntry({ publishableKey, slug, children }: { publishableKey: string; slug: string; children: ReactNode }) {
  return <ClerkProvider publishableKey={publishableKey} signInUrl="/" signUpUrl="/signup">
    <SignedIn><FindWorkspace slug={slug}>{children}</FindWorkspace></SignedIn>
  </ClerkProvider>;
}

function SignedIn({ children }: { children: ReactNode }) {
  const { isLoaded, isSignedIn } = useAuth();
  const pathname = usePathname();
  const search = useSearchParams().toString();
  // After signing in or up, come back to this same address.
  const here = search ? `${pathname}?${search}` : pathname;
  if (isLoaded && !isSignedIn) return <Card><SignIn routing="hash" signUpUrl={`/signup?next=${encodeURIComponent(here)}`} forceRedirectUrl={here} /></Card>;
  return children;
}

function FindWorkspace({ slug, children }: { slug: string; children: ReactNode }) {
  const { isLoaded, userMemberships } = useOrganizationList({ userMemberships: { pageSize: 50 } });
  const email = useUser().user?.primaryEmailAddress?.emailAddress;
  const organizations: Organization[] = userMemberships?.data?.map(membership => membership.organization) ?? [];
  const match = organizations.find(organization => organization.slug === slug);
  // Keep the workspace once it is found, so the page stays open while Clerk refreshes its list.
  const [found, setFound] = useState<Organization | null>(null);
  if (match && match.id !== found?.id) setFound({ id: match.id, name: match.name, slug });

  if (found) return <OpenWorkspace key={found.id} organization={found} slug={slug} others={organizations.filter(item => item.id !== found.id)}>{children}</OpenWorkspace>;
  if (userMemberships?.isError) return <Card><p role="alert">Could not load your workspaces. Refresh the page to try again.</p></Card>;
  if (!isLoaded || !userMemberships || userMemberships.isLoading || userMemberships.isFetching) return <Card><p role="status">Opening workspace…</p></Card>;
  return <Card>
    <p role="alert">This workspace does not exist, or you are not a member of it.</p>
    {email && <p>You are signed in as <strong>{email}</strong>. If someone sent you this link, ask them to invite that email address.</p>}
    <OtherWorkspaces organizations={organizations} />
  </Card>;
}

function OpenWorkspace({ organization, slug, others, children }: { organization: Organization; slug: string; others: Organization[]; children: ReactNode }) {
  const { getToken, orgId } = useAuth();
  const { setActive } = useOrganizationList();
  const { organization: active } = useOrganization();
  const [opened, setOpened] = useState<Opened | null>(null);
  const [error, setError] = useState("");
  const organizationId = organization.id;

  // Always ask for a token for this page's workspace, whichever workspace is open in another tab.
  const request = useCallback<typeof fetch>(async (input, init) => {
    const token = await getToken({ organizationId });
    if (!token) throw new Error("Your session has ended. Sign in again.");
    const headers = new Headers(init?.headers);
    headers.set("Authorization", `Bearer ${token}`);
    return fetch(input, { ...init, headers, cache: "no-store" });
  }, [getToken, organizationId]);

  const open = useEffectEvent(async (): Promise<Opened> => {
    if (orgId !== organizationId) await setActive?.({ organization: organizationId });
    let response = await request("/api/data");
    // A new member's access may not be in the token yet. Publish it, then try once more with a fresh token.
    if (response.status === 403 && (await request("/api/team/session", { method: "POST" })).ok) {
      const token = await getToken({ organizationId, skipCache: true });
      if (token) response = await fetch("/api/data", { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" });
    }
    if (!response.ok) throw new Error(response.status === 503
      ? "The local Neon connection is unavailable."
      : "You do not have access to this workspace in Groundwork yet. Its owner may need to open it first.");
    const { workspace } = await response.json() as { workspace: Opened };
    return { name: workspace.name, role: workspace.role };
  });

  useEffect(() => {
    let cancelled = false;
    open().then(
      result => { if (!cancelled) setOpened(result); },
      reason => { if (!cancelled) setError(reason instanceof Error ? reason.message : "Workspace access failed."); },
    );
    return () => { cancelled = true; };
  }, []);

  // If someone changes the slug on the Team page, move to the new address.
  const currentSlug = active?.id === organizationId ? active.slug : null;
  const slugSeen = useRef(false);
  useEffect(() => {
    if (currentSlug === slug) slugSeen.current = true;
    else if (currentSlug && slugSeen.current) {
      window.location.replace(window.location.href.replace(`/w/${encodeURIComponent(slug)}`, `/w/${encodeURIComponent(currentSlug)}`));
    }
  }, [currentSlug, slug]);

  if (error) return <Card><p role="alert">{error}</p><OtherWorkspaces organizations={others} /></Card>;
  if (!opened) return <Card><p role="status">Opening workspace…</p></Card>;
  return <WorkspaceProvider slug={slug} role={opened.role} request={request}>
    <WorkspaceFrame workspaceName={organization.name || opened.name} role={opened.role}>{children}</WorkspaceFrame>
  </WorkspaceProvider>;
}

function Card({ children }: { children: ReactNode }) {
  return <main className="auth-page"><section className="auth-card"><h1>Groundwork CRM</h1>{children}</section></main>;
}

function OtherWorkspaces({ organizations }: { organizations: Organization[] }) {
  return <>
    {organizations.length > 0 && <>
      <p>Open one of your workspaces:</p>
      <ul className="grid gap-2">{organizations.map(organization => <li key={organization.id}>
        <a className="text-primary underline" href={organization.slug ? `/w/${organization.slug}` : "/"}>{organization.name}</a>
      </li>)}</ul>
    </>}
    <div className="local-sign-in-actions"><SignOutButton redirectUrl="/"><button className="secondary-button" type="button">Sign out</button></SignOutButton></div>
  </>;
}
