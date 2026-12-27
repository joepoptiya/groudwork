"use client";

import { useParams } from "next/navigation";
import PropertyDetails from "@/features/projects/property-details";

export default function ProjectPage() {
  const { projectId } = useParams<{ projectId: string }>();
  return <PropertyDetails key={projectId} id={projectId} />;
}
