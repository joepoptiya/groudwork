"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import ProjectsScreen from "@/features/projects/projects-screen";
import { useWorkspace } from "@/features/workspace/workspace-provider";

export default function ProjectsPage() {
  const { properties, canCreateProject, contactName, openModal } = useWorkspace();
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("All stages");
  const filteredProperties = useMemo(() => properties.filter(property =>
    (filter === "All stages" || property.stage === filter)
    && `${property.address} ${property.city} ${property.state} ${property.stage}`.toLowerCase().includes(query.toLowerCase())), [properties, filter, query]);

  return <ProjectsScreen
    filteredProperties={filteredProperties}
    query={query}
    setQuery={setQuery}
    filter={filter}
    setFilter={setFilter}
    canCreateProject={canCreateProject}
    contactName={contactName}
    openProperty={property => router.push(`/projects/${encodeURIComponent(property.id)}`)}
    openModal={openModal}
  />;
}
