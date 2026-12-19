"use client";

import { ClerkProvider, OrganizationSwitcher, SignIn, SignUp, useAuth } from "@clerk/react";
import { useEffect, useState } from "react";

type Project = { id: string; address: string; city: string; state: string; stage: string };
type Snapshot = { userId: string; workspaceId: string; role: string; projects: Project[] };

function StagingWorkspace() {
  const { getToken, isLoaded, orgId } = useAuth();
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!isLoaded || !orgId) { setSnapshot(null); return; }
    let active = true;
    setLoading(true);
    setError("");
    getToken({ organizationId: orgId, skipCache: true }).then(token => fetch("/api/epic0/session", {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      cache: "no-store",
    })).then(async response => {
      const body = await response.json() as Snapshot & { error?: string };
      if (!response.ok) throw new Error(body.error || "Workspace access failed.");
      if (active) setSnapshot(body);
    }).catch(reason => { if (active) { setSnapshot(null); setError(reason instanceof Error ? reason.message : "Workspace access failed."); } })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [getToken, isLoaded, orgId]);

  return <section className="auth-card" style={{ maxWidth: 720 }}>
    <h1>Staging workspace</h1>
    <p>Choose an organization to check the projects this session can access.</p>
    <OrganizationSwitcher hidePersonal />
    {!orgId && <p role="status">No active workspace selected.</p>}
    {loading && <p role="status">Loading your projects…</p>}
    {error && <p className="auth-error" role="alert">{error}</p>}
    {snapshot && <><p>Workspace: {snapshot.workspaceId} · Role: {snapshot.role}</p>
      <h2>Projects</h2>
      {snapshot.projects.length === 0 ? <p>No projects are available to this account.</p> :
        <ul>{snapshot.projects.map(project => <li key={project.id}>{project.address}, {project.city}, {project.state} · {project.stage}</li>)}</ul>}
    </>}
  </section>;
}

function StagingContent() {
  const { isLoaded, isSignedIn } = useAuth();
  const [mode, setMode] = useState<"login" | "signup">("login");
  if (!isLoaded) return <main className="auth-page"><div className="auth-card"><p role="status">Loading sign-in…</p></div></main>;
  return <main className="auth-page">{isSignedIn ? <StagingWorkspace /> :
    <div className="auth-card"><h1>Groundwork staging</h1>
      {mode === "login" ? <SignIn routing="hash" forceRedirectUrl="/epic0" /> : <SignUp routing="hash" forceRedirectUrl="/epic0" />}
      <p><button type="button" onClick={() => setMode(mode === "login" ? "signup" : "login")}>{mode === "login" ? "Create a test account" : "Sign in"}</button></p>
    </div>}
  </main>;
}

export default function StagingClerkScreen({ publishableKey }: { publishableKey: string }) {
  return <ClerkProvider publishableKey={publishableKey} signInUrl="/epic0" signUpUrl="/epic0">
    <StagingContent />
  </ClerkProvider>;
}
