export type Property = { id: string; address: string; city: string; state: string; zip: string | null; property_type: string; stage: string; asking_price: number | null; offer_price: number | null; arv: number | null; rehab_cost: number | null; seller_id: string | null; notes: string | null; created_at: string; updated_at: string; project_role: "owner" | "admin" | "contributor" | "viewer" | null; project_specialty: string | null; project_grants: string | null };
export type Contact = { id: string; name: string; role: string; phone: string | null; email: string | null; company: string | null; notes: string | null; project_ids: string | null; created_at: string; updated_at: string };
export type Task = { id: string; title: string; due_date: string | null; status: string; property_id: string | null; contact_id: string | null; notes: string | null; created_at: string; updated_at: string };
export type Entity = "properties" | "contacts" | "tasks";
export type View = "overview" | "pipeline" | "properties" | "contacts" | "tasks" | "settings";
export type Item = Property | Contact | Task;
export type FormState = Record<string, string>;

export const STAGES = ["New lead", "Contacted", "Analyzing", "Offer made", "Under contract", "Closed", "Lost"];
export const ACTIVE_STAGES = STAGES.slice(0, 5);

// Starting values for the add and edit forms.
export const placeholder = (entity: Entity): FormState => entity === "properties" ? { address: "", city: "", state: "", zip: "", property_type: "Single family", stage: "New lead", asking_price: "", offer_price: "", arv: "", rehab_cost: "", seller_id: "", notes: "" } : entity === "contacts" ? { name: "", role: "Seller", phone: "", email: "", company: "", project_id: "", notes: "" } : { title: "", due_date: "", status: "Open", property_id: "", contact_id: "", notes: "" };
