"use client";

import { useUser } from "@clerk/react";
import { useParams, useRouter } from "next/navigation";
import OverviewScreen from "@/features/workspace/overview-screen";
import { ACTIVE_STAGES, type View } from "@/features/workspace/records";
import { useWorkspace } from "@/features/workspace/workspace-provider";

export default function OverviewPage() {
  const { properties, contacts, tasks, canCreateProject, propertyName, contactName, openModal } = useWorkspace();
  const { workspaceSlug } = useParams<{ workspaceSlug: string }>();
  const { user } = useUser();
  const router = useRouter();
  const activeDeals = properties.filter(property => ACTIVE_STAGES.includes(property.stage));
  const openTasks = tasks.filter(task => task.status !== "Done");
  const goTo = (view: View) => router.push(`/w/${workspaceSlug}${view === "overview" ? "" : `/${view === "properties" ? "projects" : view}`}`);

  return <OverviewScreen
    firstName={(user?.fullName || user?.firstName || "Investor").split(" ")[0]}
    properties={properties}
    contacts={contacts}
    activeDeals={activeDeals}
    openTasks={openTasks}
    pipelineValue={activeDeals.reduce((sum, property) => sum + (property.arv || property.asking_price || 0), 0)}
    overdue={openTasks.filter(task => task.due_date && task.due_date < new Date().toISOString().slice(0, 10)).length}
    canCreateProject={canCreateProject}
    propertyName={propertyName}
    contactName={contactName}
    switchView={goTo}
    openProperty={property => router.push(`/projects/${encodeURIComponent(property.id)}`)}
    openModal={openModal}
  />;
}
