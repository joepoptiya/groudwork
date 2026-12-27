"use client";

import { OrganizationProfile } from "@clerk/react";
import { useCallback, useEffect, useState } from "react";
import { PageHeading } from "../workspace/shared";
import { useWorkspace } from "../workspace/workspace-provider";
import InviteForm from "./invite-form";
import MemberControls, { type Member } from "./member-controls";

type Team = { members: Member[]; canInvite: boolean; canManageOrganization: boolean };

/** Who can open this workspace, and what each person may do in it. */
export default function TeamScreen() {
  const { request } = useWorkspace();
  const [team, setTeam] = useState<Team | null>(null);
  const [error, setError] = useState("");

  const load = useCallback((signal?: AbortSignal) =>
    request("/api/team/members", { signal }).then(async response => {
      const result = await response.json() as Team & { error?: string };
      if (!response.ok) throw new Error(result.error || "Could not load the team.");
      if (!signal?.aborted) { setTeam(result); setError(""); }
    }).catch(reason => {
      if (!signal?.aborted) setError(reason instanceof Error ? reason.message : "Could not load the team.");
    }), [request]);

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);

  return <>
    <PageHeading kicker="WORKSPACE" title="Team" description="Who can open this workspace, and what they can do in it." action="" onAction={() => {}} />
    {error && <div className="alert error" role="alert">{error}</div>}
    {!team && !error && <p role="status">Loading team...</p>}
    {team && <div className="grid gap-6">
      <section className="management-card"><h2>Groundwork workspace access</h2>
        {team.canInvite && <InviteForm />}
        <ul className="mt-6 grid gap-4">{team.members.map(member => <li key={member.id} className="grid gap-1 border-t border-border pt-4">
          <div><strong>{member.name}</strong> <span className="text-muted-foreground">{member.email}</span></div>
          <span className="text-sm text-muted-foreground capitalize">{member.role}</span>
          {member.canManage && <MemberControls key={`${member.role}-${member.canCreateProjects}`} member={member} onSaved={load} />}
        </li>)}</ul>
      </section>
      {team.canManageOrganization
        ? <OrganizationProfile routing="hash" afterLeaveOrganizationUrl="/" />
        : <p>This Clerk organization is protected from local membership changes. Choose a separate development organization to test invitations and Clerk role changes.</p>}
    </div>}
  </>;
}
