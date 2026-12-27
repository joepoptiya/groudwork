import {
  Building2,
  ClipboardList,
  LayoutDashboard,
  MapPin,
  MoreHorizontal,
  Plus,
} from "lucide-react";
import { useMemo, type Dispatch, type SetStateAction } from "react";
import Link from "next/link";
import { DataTable, type DataTableColumn } from "@/components/data-table";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import { money, shortMoney } from "../workspace/format";
import {
  STAGES,
  type Entity,
  type FormState,
  type Item,
  type Property,
} from "../workspace/records";
import { PageHeading } from "../workspace/shared";
import { useWorkspace } from "../workspace/workspace-provider";

type Props = {
  properties: Property[];
  activeDeals: Property[];
  pipelineValue: number;
  pipelineLayout: "kanban" | "list";
  switchPipelineLayout: (next: "kanban" | "list") => void;
  canCreateProject: boolean;
  canChangeStage: (property: Property) => boolean;
  contactName: (id: string | null) => string;
  updateQuick: (
    entity: Entity,
    id: string,
    data: Record<string, unknown>,
  ) => Promise<void>;
  openProperty: (property: Property) => void;
  openModal: (entity: Entity, item?: Item) => void;
  setForm: Dispatch<SetStateAction<FormState>>;
};

export default function PipelineScreen({ properties, activeDeals, pipelineValue, pipelineLayout, switchPipelineLayout, canCreateProject, canChangeStage, contactName, updateQuick, openProperty, openModal, setForm }: Props) {
  const { projectHref } = useWorkspace();
  // Missing amounts and sellers sort last in either direction.
  const columns = useMemo<DataTableColumn<Property>[]>(() => [
    {
      id: "property", header: "Property", accessorFn: p => p.address, sortFn: "text",
      cell: ({ row: { original: p } }) => <div>
        <Link href={projectHref(p.id)} className="font-medium text-foreground underline-offset-4 hover:underline">{p.address}</Link>
        <div className="text-xs text-muted-foreground">{p.city}, {p.state}{p.zip ? ` ${p.zip}` : ""} · {p.property_type}</div>
      </div>,
    },
    {
      id: "stage", header: "Stage", accessorFn: p => STAGES.indexOf(p.stage), sortFn: "basic",
      cell: ({ row: { original: p } }) => <NativeSelect size="sm" className="min-w-36" aria-label={`Stage for ${p.address}`} value={p.stage} disabled={!canChangeStage(p)} onChange={event => void updateQuick("properties", p.id, { stage: event.target.value })}>
        {STAGES.map(stage => <NativeSelectOption key={stage}>{stage}</NativeSelectOption>)}
      </NativeSelect>,
    },
    { id: "asking", header: "Asking", accessorFn: p => p.asking_price ?? undefined, sortFn: "basic", sortUndefined: "last", cell: ({ row }) => <span className="tabular-nums">{money(row.original.asking_price)}</span> },
    { id: "arv", header: "ARV", accessorFn: p => p.arv ?? undefined, sortFn: "basic", sortUndefined: "last", cell: ({ row }) => <span className="tabular-nums">{money(row.original.arv)}</span> },
    { id: "seller", header: "Seller", accessorFn: p => p.seller_id ? contactName(p.seller_id) : undefined, sortFn: "text", sortUndefined: "last", cell: ({ row }) => contactName(row.original.seller_id) },
    { id: "updated", header: "Updated", accessorFn: p => new Date(p.updated_at).getTime(), sortFn: "basic", cell: ({ row }) => new Date(row.original.updated_at).toLocaleDateString() },
    { id: "edit", header: "", enableSorting: false, cell: ({ row: { original: p } }) => <Button variant="outline" size="sm" aria-label={`Edit ${p.address}`} onClick={() => openModal("properties", p)}>Edit</Button> },
  ], [canChangeStage, contactName, openModal, projectHref, updateQuick]);

  return <>
    <PageHeading kicker="DEAL MANAGEMENT" title="Deal pipeline" description="See where every opportunity stands and move deals forward." action={canCreateProject ? "Add project" : ""} onAction={() => openModal("properties")} />
    <div className="pipeline-toolbar"><div className="pipeline-summary"><strong>{activeDeals.length}</strong> active deals <span>·</span> {shortMoney(pipelineValue)} estimated pipeline value</div><div className="pipeline-view-switch" role="group" aria-label="Pipeline view"><button type="button" className={pipelineLayout === "kanban" ? "active" : ""} aria-pressed={pipelineLayout === "kanban"} onClick={() => switchPipelineLayout("kanban")}><LayoutDashboard size={16} /> Kanban</button><button type="button" className={pipelineLayout === "list" ? "active" : ""} aria-pressed={pipelineLayout === "list"} onClick={() => switchPipelineLayout("list")}><ClipboardList size={16} /> List</button></div></div>
    {pipelineLayout === "kanban" ? <div className="kanban">{STAGES.map((stage, index) => <div className="kanban-column" key={stage}><div className="kanban-heading"><span className={`stage-dot stage-dot-${index}`} /><strong>{stage}</strong><span className="column-count">{properties.filter(p => p.stage === stage).length}</span></div><div className="kanban-body">{properties.filter(p => p.stage === stage).map(p => <div className="deal-card" key={p.id}><div className="deal-card-top"><span className="deal-type">{p.property_type}</span><button aria-label={`Edit ${p.address}`} onClick={() => openModal("properties", p)}><MoreHorizontal size={18} /></button></div><button className="deal-title" onClick={() => openProperty(p)}>{p.address}</button><div className="deal-city"><MapPin size={14} />{p.city}, {p.state}</div><div className="deal-metrics"><span>Asking <strong>{money(p.asking_price)}</strong></span><span>ARV <strong>{money(p.arv)}</strong></span></div><div className="deal-footer"><select aria-label={`Stage for ${p.address}`} value={p.stage} disabled={!canChangeStage(p)} onChange={e => void updateQuick("properties", p.id, { stage: e.target.value })}>{STAGES.map(s => <option key={s}>{s}</option>)}</select><span>{p.seller_id ? contactName(p.seller_id) : "No seller"}</span></div></div>)}{canCreateProject && <button className="add-deal" onClick={() => { openModal("properties"); setForm(prev => ({ ...prev, stage })); }}><Plus size={17} /> Add deal</button>}</div></div>)}</div> : <div className="overflow-hidden rounded-xl border border-border bg-card">
      {properties.length
        ? <DataTable columns={columns} data={properties} getRowId={property => property.id} onRowClick={openProperty} />
        : <Empty className="min-h-72">
          <EmptyHeader>
            <EmptyMedia variant="icon"><Building2 /></EmptyMedia>
            <EmptyTitle>No deals yet</EmptyTitle>
            <EmptyDescription>Add your first property to start the pipeline.</EmptyDescription>
          </EmptyHeader>
          {canCreateProject && <EmptyContent><Button onClick={() => openModal("properties")}><Plus data-icon="inline-start" />Add project</Button></EmptyContent>}
        </Empty>}
    </div>}
  </>;
}
