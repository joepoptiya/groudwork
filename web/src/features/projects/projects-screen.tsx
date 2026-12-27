import { useMemo } from "react";
import Link from "next/link";
import { Building2, Plus, Search } from "lucide-react";
import { DataTable, type DataTableColumn } from "@/components/data-table";
import { Button } from "@/components/ui/button";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { money } from "../workspace/format";
import { STAGES, type Entity, type Item, type Property } from "../workspace/records";
import { PageHeading } from "../workspace/shared";
import { useWorkspace } from "../workspace/workspace-provider";
import StageBadge from "./stage-badge";

type Props = {
  filteredProperties: Property[];
  query: string;
  setQuery: (value: string) => void;
  filter: string;
  setFilter: (value: string) => void;
  canCreateProject: boolean;
  contactName: (id: string | null) => string;
  openProperty: (property: Property) => void;
  openModal: (entity: Entity, item?: Item) => void;
};

export default function ProjectsScreen({ filteredProperties, query, setQuery, filter, setFilter, canCreateProject, contactName, openProperty, openModal }: Props) {
  const { projectHref } = useWorkspace();
  // Missing amounts and sellers sort last in either direction.
  const columns = useMemo<DataTableColumn<Property>[]>(() => [
    {
      id: "property", header: "Property", accessorFn: p => p.address, sortFn: "text",
      cell: ({ row: { original: p } }) => <div>
        <Link href={projectHref(p.id)} className="font-medium text-foreground underline-offset-4 hover:underline">{p.address}</Link>
        <div className="text-xs text-muted-foreground">{p.city}, {p.state} · {p.property_type}</div>
      </div>,
    },
    { id: "stage", header: "Stage", accessorFn: p => STAGES.indexOf(p.stage), sortFn: "basic", cell: ({ row }) => <StageBadge stage={row.original.stage} /> },
    { id: "asking", header: "Asking", accessorFn: p => p.asking_price ?? undefined, sortFn: "basic", sortUndefined: "last", cell: ({ row }) => <span className="tabular-nums">{money(row.original.asking_price)}</span> },
    { id: "arv", header: "ARV", accessorFn: p => p.arv ?? undefined, sortFn: "basic", sortUndefined: "last", cell: ({ row }) => <span className="tabular-nums">{money(row.original.arv)}</span> },
    { id: "seller", header: "Seller", accessorFn: p => p.seller_id ? contactName(p.seller_id) : undefined, sortFn: "text", sortUndefined: "last", cell: ({ row }) => contactName(row.original.seller_id) },
    { id: "updated", header: "Updated", accessorFn: p => new Date(p.updated_at).getTime(), sortFn: "basic", cell: ({ row }) => new Date(row.original.updated_at).toLocaleDateString() },
  ], [contactName, projectHref]);
  const filtering = !!query || filter !== "All stages";

  return <>
    <PageHeading kicker="PROJECTS" title="Projects" description="Your assigned projects, each centered on one property." action={canCreateProject ? "Add project" : ""} onAction={() => openModal("properties")} />
    <div className="mb-4 flex flex-wrap items-center gap-2">
      <InputGroup className="w-full bg-card sm:w-80">
        <InputGroupAddon><Search /></InputGroupAddon>
        <InputGroupInput value={query} onChange={event => setQuery(event.target.value)} placeholder="Search projects..." aria-label="Search projects" />
      </InputGroup>
      <NativeSelect className="rounded-lg bg-card" value={filter} onChange={event => setFilter(event.target.value)} aria-label="Filter by stage">
        <NativeSelectOption>All stages</NativeSelectOption>
        {STAGES.map(stage => <NativeSelectOption key={stage}>{stage}</NativeSelectOption>)}
      </NativeSelect>
      <span className="ml-auto text-sm text-muted-foreground">{filteredProperties.length} {filteredProperties.length === 1 ? "project" : "projects"}</span>
    </div>
    <div className="overflow-hidden rounded-xl border border-border bg-card">
      {filteredProperties.length
        ? <DataTable columns={columns} data={filteredProperties} getRowId={property => property.id} onRowClick={openProperty} />
        : <Empty className="min-h-72">
          <EmptyHeader>
            <EmptyMedia variant="icon"><Building2 /></EmptyMedia>
            <EmptyTitle>{filtering ? "No matching projects" : "No projects yet"}</EmptyTitle>
            <EmptyDescription>{filtering ? "Try a different search or stage." : "Add a property to begin tracking your deals."}</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            {filtering
              ? <Button variant="outline" onClick={() => { setQuery(""); setFilter("All stages"); }}>Clear filters</Button>
              : canCreateProject && <Button onClick={() => openModal("properties")}><Plus data-icon="inline-start" />Add project</Button>}
          </EmptyContent>
        </Empty>}
    </div>
  </>;
}
