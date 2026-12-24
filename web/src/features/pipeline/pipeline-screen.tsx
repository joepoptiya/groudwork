import { Building2, ClipboardList, LayoutDashboard, MapPin, MoreHorizontal, Plus } from "lucide-react";
import type { Dispatch, SetStateAction } from "react";
import { money, shortMoney } from "../workspace/format";
import { STAGES, type Entity, type FormState, type Item, type Property } from "../workspace/records";
import { EmptyList, PageHeading } from "../workspace/shared";

type Props = {
  properties: Property[];
  activeDeals: Property[];
  pipelineValue: number;
  pipelineLayout: "kanban" | "list";
  switchPipelineLayout: (next: "kanban" | "list") => void;
  canCreateProject: boolean;
  canChangeStage: (property: Property) => boolean;
  contactName: (id: string | null) => string;
  updateQuick: (entity: Entity, id: string, data: Record<string, unknown>) => Promise<void>;
  openProperty: (property: Property) => void;
  openModal: (entity: Entity, item?: Item) => void;
  setForm: Dispatch<SetStateAction<FormState>>;
};

export default function PipelineScreen({ properties, activeDeals, pipelineValue, pipelineLayout, switchPipelineLayout, canCreateProject, canChangeStage, contactName, updateQuick, openProperty, openModal, setForm }: Props) {
  return <>
    <PageHeading kicker="DEAL MANAGEMENT" title="Deal pipeline" description="See where every opportunity stands and move deals forward." action={canCreateProject ? "Add project" : ""} onAction={() => openModal("properties")} />
    <div className="pipeline-toolbar"><div className="pipeline-summary"><strong>{activeDeals.length}</strong> active deals <span>·</span> {shortMoney(pipelineValue)} estimated pipeline value</div><div className="pipeline-view-switch" role="group" aria-label="Pipeline view"><button type="button" className={pipelineLayout === "kanban" ? "active" : ""} aria-pressed={pipelineLayout === "kanban"} onClick={() => switchPipelineLayout("kanban")}><LayoutDashboard size={16} /> Kanban</button><button type="button" className={pipelineLayout === "list" ? "active" : ""} aria-pressed={pipelineLayout === "list"} onClick={() => switchPipelineLayout("list")}><ClipboardList size={16} /> List</button></div></div>
    {pipelineLayout === "kanban" ? <div className="kanban">{STAGES.map((stage, index) => <div className="kanban-column" key={stage}><div className="kanban-heading"><span className={`stage-dot stage-dot-${index}`} /><strong>{stage}</strong><span className="column-count">{properties.filter(p => p.stage === stage).length}</span></div><div className="kanban-body">{properties.filter(p => p.stage === stage).map(p => <div className="deal-card" key={p.id}><div className="deal-card-top"><span className="deal-type">{p.property_type}</span><button aria-label={`Edit ${p.address}`} onClick={() => openModal("properties", p)}><MoreHorizontal size={18} /></button></div><button className="deal-title" onClick={() => openProperty(p)}>{p.address}</button><div className="deal-city"><MapPin size={14} />{p.city}, {p.state}</div><div className="deal-metrics"><span>Asking <strong>{money(p.asking_price)}</strong></span><span>ARV <strong>{money(p.arv)}</strong></span></div><div className="deal-footer"><select aria-label={`Stage for ${p.address}`} value={p.stage} disabled={!canChangeStage(p)} onChange={e => void updateQuick("properties", p.id, { stage: e.target.value })}>{STAGES.map(s => <option key={s}>{s}</option>)}</select><span>{p.seller_id ? contactName(p.seller_id) : "No seller"}</span></div></div>)}{canCreateProject && <button className="add-deal" onClick={() => { openModal("properties"); setForm(prev => ({ ...prev, stage })); }}><Plus size={17} /> Add deal</button>}</div></div>)}</div> : <div className="table-panel pipeline-list"><div className="table-wrap"><table><thead><tr><th>PROPERTY</th><th>STAGE</th><th>TYPE</th><th>ASKING</th><th>ARV</th><th>SELLER</th><th>UPDATED</th><th>ACTIONS</th></tr></thead><tbody>{properties.map(p => <tr key={p.id}><td><button type="button" className="pipeline-property-link" onClick={() => openProperty(p)}><strong>{p.address}</strong><small>{p.city}, {p.state}{p.zip ? ` ${p.zip}` : ""}</small></button></td><td><select className="pipeline-stage-select" aria-label={`Stage for ${p.address}`} value={p.stage} disabled={!canChangeStage(p)} onChange={e => void updateQuick("properties", p.id, { stage: e.target.value })}>{STAGES.map(s => <option key={s}>{s}</option>)}</select></td><td>{p.property_type}</td><td>{money(p.asking_price)}</td><td>{money(p.arv)}</td><td>{p.seller_id ? contactName(p.seller_id) : "—"}</td><td>{new Date(p.updated_at).toLocaleDateString()}</td><td><button type="button" className="pipeline-edit-button" onClick={() => openModal("properties", p)}>Edit</button></td></tr>)}</tbody></table></div>{!properties.length && <EmptyList icon={Building2} title="No deals yet" description="Add your first property to start the pipeline." onAdd={() => openModal("properties")} action={canCreateProject ? "Add project" : ""} />}</div>}
  </>;
}
