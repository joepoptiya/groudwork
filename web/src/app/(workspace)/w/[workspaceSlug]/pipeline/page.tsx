"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import PipelineScreen from "@/features/pipeline/pipeline-screen";
import { ACTIVE_STAGES } from "@/features/workspace/records";
import { useWorkspace } from "@/features/workspace/workspace-provider";

type Layout = "kanban" | "list";

function savedLayout(): Layout {
  try {
    return window.localStorage.getItem("groundwork-pipeline-view") === "list" ? "list" : "kanban";
  } catch {
    return "kanban";
  }
}

export default function PipelinePage() {
  const { properties, canCreateProject, canChangeStage, contactName, updateQuick, openModal, setForm } = useWorkspace();
  const router = useRouter();
  const [layout, setLayout] = useState<Layout>(savedLayout);
  const activeDeals = properties.filter(property => ACTIVE_STAGES.includes(property.stage));
  const switchLayout = (next: Layout) => {
    setLayout(next);
    try { window.localStorage.setItem("groundwork-pipeline-view", next); } catch { /* The layout still changes for this page. */ }
  };

  return <PipelineScreen
    properties={properties}
    activeDeals={activeDeals}
    pipelineValue={activeDeals.reduce((sum, property) => sum + (property.arv || property.asking_price || 0), 0)}
    pipelineLayout={layout}
    switchPipelineLayout={switchLayout}
    canCreateProject={canCreateProject}
    canChangeStage={canChangeStage}
    contactName={contactName}
    updateQuick={updateQuick}
    openProperty={property => router.push(`/projects/${encodeURIComponent(property.id)}`)}
    openModal={openModal}
    setForm={setForm}
  />;
}
