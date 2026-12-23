"use client";

import { ClerkProvider, OrganizationSwitcher, SignIn, SignOutButton, SignUp, useAuth, useOrganization } from "@clerk/react";
import { Building2, Home, LayoutDashboard, LogOut } from "lucide-react";
import { useEffect, useState } from "react";
import ThemeToggle from "../theme-toggle";
import "./staging-workspace.css";

type Project = { id: string; address: string; city: string; state: string; stage: string };
type Snapshot = { userId: string; workspaceId: string; workspaceName: string; role: string; projects: Project[] };

function StagingWorkspace({ orgId }: { orgId: string | null | undefined }) {
  const { getToken } = useAuth();
  const { organization } = useOrganization();
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(Boolean(orgId));
  const [view, setView] = useState<"overview" | "projects">("overview");

  useEffect(() => {
    if (!orgId) return;
    const controller = new AbortController();
    getToken({ organizationId: orgId, skipCache: true }).then(token => fetch("/api/epic0/session", {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      cache: "no-store",
      signal: controller.signal,
    })).then(async response => {
      const body = await response.json() as Snapshot & { error?: string };
      if (!response.ok) throw new Error(body.error || "Workspace access failed.");
      if (!controller.signal.aborted) {
        setSnapshot(body);
        setError("");
      }
    }).catch(reason => {
      if (!controller.signal.aborted) {
        setSnapshot(null);
        setError(reason instanceof Error ? reason.message : "Workspace access failed.");
      }
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [getToken, orgId]);

  if (!snapshot) return <main className="auth-page"><section className="auth-card" style={{ maxWidth: 720 }}>
    <h1>{orgId ? "Opening your workspace" : "Choose a workspace"}</h1>
    <p>{orgId ? "Your workspace is loading." : "Select an organization to open its workspace."}</p>
    <OrganizationSwitcher hidePersonal />
    <SignOutButton redirectUrl="/epic0"><button type="button" className="epic0-signout"><LogOut size={17} />Sign out</button></SignOutButton>
    {loading && <p role="status">Loading workspace…</p>}
    {error && <p className="auth-error" role="alert">{error}</p>}
  </section></main>;

  const workspaceName = organization && organization.id === orgId ? organization.name : snapshot.workspaceName;
  return <div className="app-shell epic0-app">
    <aside className="sidebar epic0-sidebar">
      <div className="brand"><span className="brand-mark"><Home size={23} /></span><span className="brand-word">groundwork<span className="brand-dot">.</span><small>INVESTOR CRM</small></span></div>
      <p className="sidebar-label">WORKSPACE</p>
      <nav className="nav-list" aria-label="Workspace navigation">
        <button type="button" className={`nav-item ${view === "overview" ? "active" : ""}`} onClick={() => setView("overview")} aria-current={view === "overview" ? "page" : undefined}><LayoutDashboard size={19} />Overview</button>
        <button type="button" className={`nav-item ${view === "projects" ? "active" : ""}`} onClick={() => setView("projects")} aria-current={view === "projects" ? "page" : undefined}><Building2 size={19} />Projects</button>
      </nav>
      <div className="sidebar-bottom epic0-workspace-switcher"><span className="sidebar-label">SWITCH WORKSPACE</span><OrganizationSwitcher hidePersonal /><SignOutButton redirectUrl="/epic0"><button type="button" className="epic0-signout"><LogOut size={17} />Sign out</button></SignOutButton></div>
    </aside>
    <div className="main-area">
      <header className="topbar epic0-topbar"><div className="breadcrumb">{workspaceName}<span>/</span><strong>{view === "overview" ? "Overview" : "Projects"}</strong></div><ThemeToggle /></header>
      <main className="content">
        <div className="page-heading"><div><div className="eyebrow"><span className="eyebrow-line" />YOUR WORKSPACE</div><h1>{view === "overview" ? `Welcome to ${workspaceName}` : "Projects"}</h1><p>{view === "overview" ? "Your workspace is ready. Projects can be added whenever you're ready." : "Projects in this workspace"}</p></div></div>
        {view === "overview" && <section className="stat-grid epic0-stats" aria-label="Workspace summary"><div className="stat-card"><span className="stat-label">Projects</span><div className="stat-value">{snapshot.projects.length}</div><p className="stat-sub">In this workspace</p></div><div className="stat-card"><span className="stat-label">Your role</span><div className="stat-value epic0-role">{snapshot.role}</div><p className="stat-sub">Workspace access</p></div></section>}
        <section className="panel epic0-project-panel"><h2>{view === "overview" ? "Recent projects" : "All projects"}</h2>
          {snapshot.projects.length === 0 ? <div className="epic0-empty"><span className="epic0-empty-icon"><Building2 size={25} /></span><h3>Your workspace is ready</h3><p>There are no projects yet. You can use the workspace now and add a project later.</p></div> :
            <ul className="epic0-project-list">{snapshot.projects.map(project => <li key={project.id}><strong>{project.address}</strong><span>{project.city}, {project.state}</span><span>{project.stage}</span></li>)}</ul>}
        </section>
      </main>
    </div>
  </div>;
}

function StagingContent() {
  const { isLoaded, isSignedIn, orgId } = useAuth();
  const [mode, setMode] = useState<"login" | "signup">("login");
  if (!isLoaded) return <main className="auth-page"><div className="auth-card"><p role="status">Loading sign-in…</p></div></main>;
  if (isSignedIn) return <StagingWorkspace key={orgId ?? "personal"} orgId={orgId} />;
  return <main className="auth-page"><div className="auth-card"><h1>Groundwork staging</h1>
      {mode === "login" ? <SignIn routing="hash" forceRedirectUrl="/epic0" /> : <SignUp routing="hash" forceRedirectUrl="/epic0" />}
      <p><button type="button" onClick={() => setMode(mode === "login" ? "signup" : "login")}>{mode === "login" ? "Create a test account" : "Sign in"}</button></p>
    </div>
  </main>;
}

export default function StagingClerkScreen({ publishableKey }: { publishableKey: string }) {
  return <ClerkProvider publishableKey={publishableKey} signInUrl="/epic0" signUpUrl="/epic0">
    <StagingContent />
  </ClerkProvider>;
}
