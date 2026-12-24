import { X } from "lucide-react";
import type { Dispatch, FormEvent, SetStateAction } from "react";
import { Field, Notes, SelectField } from "./form-fields";
import { STAGES, type Contact, type Entity, type FormState, type Item, type Property, type Task } from "./records";

type Props = {
  modal: { entity: Entity; item?: Item };
  setModal: (modal: null) => void;
  form: FormState;
  setForm: Dispatch<SetStateAction<FormState>>;
  saveModal: (event: FormEvent) => Promise<void>;
  deleteItem: () => Promise<void>;
  saving: boolean;
  error: string;
  properties: Property[];
  contacts: Contact[];
  workspaceManager: boolean;
  canChangeStage: (property: Property) => boolean;
  canEditAnalysis: (property: Property) => boolean;
  canEditCosting: (property: Property) => boolean;
};

export default function RecordModal({ modal, setModal, form, setForm, saveModal, deleteItem, saving, error, properties, contacts, workspaceManager, canChangeStage, canEditAnalysis, canEditCosting }: Props) {
  const editedContact = modal?.entity === "contacts" ? modal.item as Contact | undefined : undefined;
  const linkedProjectNames = editedContact?.project_ids?.split(",").map(id =>
    properties.find(property => property.id === id)?.address ?? "Unavailable project"
  ) ?? [];

  return <div className="modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) setModal(null); }}><div className="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title"><div className="modal-header"><div><div className="section-kicker">{modal.item ? "EDIT RECORD" : "NEW RECORD"}</div><h2 id="modal-title">{modal.item ? "Edit" : "Add"} {modal.entity === "properties" ? "property" : modal.entity === "contacts" ? "contact" : "task"}</h2></div><button className="icon-button" aria-label="Close" onClick={() => setModal(null)}><X size={21} /></button></div><form onSubmit={saveModal}><div className="modal-body">
    {modal.entity === "properties" && <><p className="import-hint">Enter the full address. After saving, Groundwork will open the deal and import available property facts, taxes, listing price, and comps using your connected RentCast and Realie keys.</p><div className="form-grid"><Field label="Street address" name="address" value={form.address} setForm={setForm} required wide /><Field label="City" name="city" value={form.city} setForm={setForm} required /><Field label="State" name="state" value={form.state} setForm={setForm} required /><Field label="ZIP code" name="zip" value={form.zip} setForm={setForm} required /><SelectField label="Property type" name="property_type" value={form.property_type} setForm={setForm} options={["Single family", "Multifamily", "Condo", "Townhouse", "Land", "Commercial", "Other"]} /><SelectField label="Deal stage" name="stage" value={form.stage} setForm={setForm} options={STAGES} disabled={!!modal.item && !canChangeStage(modal.item as Property)} /><SelectField label="Seller / contact" name="seller_id" value={form.seller_id} setForm={setForm} options={contacts.map(c => ({ value: c.id, label: c.name }))} empty="None selected" /><Field label="Asking price" name="asking_price" value={form.asking_price} setForm={setForm} type="number" />{(!modal.item || canEditAnalysis(modal.item as Property)) && <Field label="Offer price" name="offer_price" value={form.offer_price} setForm={setForm} type="number" />}{(!modal.item || canEditAnalysis(modal.item as Property)) && <Field label="After repair value" name="arv" value={form.arv} setForm={setForm} type="number" />}{(!modal.item || canEditCosting(modal.item as Property)) && <Field label="Rehab estimate" name="rehab_cost" value={form.rehab_cost} setForm={setForm} type="number" />}</div><Notes value={form.notes} setForm={setForm} /></>}
    {modal.entity === "contacts" && <>
      <div className="form-grid">
        <Field label="Full name" name="name" value={form.name} setForm={setForm} required wide />
        <SelectField label="Contact type" name="role" value={form.role} setForm={setForm} options={["Seller", "Buyer", "Agent", "Lender", "Contractor", "Partner", "Other"]} />
        <Field label="Company" name="company" value={form.company} setForm={setForm} />
        <Field label="Email" name="email" value={form.email} setForm={setForm} type="email" />
        <Field label="Phone" name="phone" value={form.phone} setForm={setForm} type="tel" />
        {editedContact ? <div className="field wide">
          <span>{linkedProjectNames.length > 1 ? "Linked projects" : "Project"}</span>
          <span>{linkedProjectNames.join(", ") || "Workspace contact"}</span>
        </div> : <SelectField label="Project" name="project_id" value={form.project_id} setForm={setForm}
          options={properties.filter(property => workspaceManager || property.project_role !== "viewer").map(property => ({ value: property.id, label: property.address }))}
          empty="Workspace contact" />}
      </div>
      <Notes value={form.notes} setForm={setForm} />
    </>}
    {modal.entity === "tasks" && <><div className="form-grid"><Field label="Task" name="title" value={form.title} setForm={setForm} required wide /><Field label="Due date" name="due_date" value={form.due_date} setForm={setForm} type="date" /><SelectField label="Status" name="status" value={form.status} setForm={setForm} options={["Open", "Done"]} /><SelectField label="Property" name="property_id" value={form.property_id} setForm={setForm} options={properties.map(p => ({ value: p.id, label: p.address }))} empty="None selected" /><SelectField label="Contact" name="contact_id" value={form.contact_id} setForm={setForm} options={contacts.map(c => ({ value: c.id, label: c.name }))} empty="None selected" /></div><Notes value={form.notes} setForm={setForm} /></>}
    {error && <p className="form-error" role="alert">{error}</p>}
  </div><div className="modal-footer">{modal.item && (workspaceManager || modal.entity === "tasks" && properties.some(p => p.id === (modal.item as Task).property_id && canChangeStage(p))) && <button type="button" className="delete-button" onClick={deleteItem} disabled={saving}>Delete</button>}<div className="footer-actions"><button type="button" className="secondary-button" onClick={() => setModal(null)}>Cancel</button><button type="submit" className="primary-button" disabled={saving}>{saving ? "Saving..." : modal.item ? "Save changes" : "Add record"}</button></div></div></form></div></div>;
}
