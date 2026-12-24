import { Building2, ChevronDown, MoreHorizontal, Search, SlidersHorizontal } from "lucide-react";
import { money } from "../workspace/format";
import { STAGES, type Entity, type Item, type Property } from "../workspace/records";
import { EmptyList, PageHeading } from "../workspace/shared";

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
  return <><PageHeading kicker="PROJECTS" title="Projects" description="Your assigned projects, each centered on one property." action={canCreateProject ? "Add project" : ""} onAction={() => openModal("properties")} /><div className="toolbar"><label className="search-box"><Search size={18} /><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search properties..." aria-label="Search properties" /></label><label className="select-box"><SlidersHorizontal size={17} /><select value={filter} onChange={e => setFilter(e.target.value)} aria-label="Filter by stage"><option>All stages</option>{STAGES.map(s => <option key={s}>{s}</option>)}</select><ChevronDown size={15} /></label><span className="result-count">{filteredProperties.length} properties</span></div><div className="table-panel"><div className="table-wrap"><table><thead><tr><th>PROPERTY</th><th>STAGE</th><th>ASKING</th><th>ARV</th><th>SELLER</th><th>UPDATED</th><th></th></tr></thead><tbody>{filteredProperties.map(p => <tr key={p.id} onClick={() => openProperty(p)} tabIndex={0} onKeyDown={e => e.key === "Enter" && openProperty(p)}><td><strong>{p.address}</strong><small>{p.city}, {p.state} · {p.property_type}</small></td><td><span className={`status-pill ${p.stage.toLowerCase().replaceAll(" ", "-")}`}>{p.stage}</span></td><td>{money(p.asking_price)}</td><td>{money(p.arv)}</td><td>{contactName(p.seller_id)}</td><td>{new Date(p.updated_at).toLocaleDateString()}</td><td><MoreHorizontal size={18} /></td></tr>)}</tbody></table></div>{!filteredProperties.length && <EmptyList icon={Building2} title={query || filter !== "All stages" ? "No matching properties" : "No properties yet"} description="Add a property to begin tracking your deals." onAdd={() => openModal("properties")} action={canCreateProject ? "Add project" : ""} />}</div></>;
}
