"use client";

import { useCallback, useEffect, useState } from "react";
import { Plus } from "lucide-react";
import { useWorkspace } from "../workspace/workspace-provider";

type CostItem = { id: string; category: string; description: string; quantity: number; unit_cost: number };
type Form = { category: string; description: string; quantity: string; unitCost: string };
const empty: Form = { category: "Renovation", description: "", quantity: "1", unitCost: "" };
const categories = ["Renovation", "Acquisition", "Holding", "Selling", "Other"];
const money = (value: number) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(value);

export default function ProjectCosting({ projectId, canEdit }: { projectId: string; canEdit: boolean }) {
  const { request } = useWorkspace();
  const [items, setItems] = useState<CostItem[]>([]);
  const [form, setForm] = useState<Form>(empty);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const endpoint = `/api/projects/${encodeURIComponent(projectId)}/costing`;
  const load = useCallback((signal?: AbortSignal) =>
    request(endpoint, { cache: "no-store", signal }).then(async response => {
      const data = await response.json() as { items?: CostItem[]; error?: string };
      if (!response.ok) throw new Error(data.error || "Could not load costing.");
      if (signal?.aborted) return;
      setItems(data.items || []); setLoading(false);
    }), [endpoint, request]);
  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal).catch(reason => {
      if (!controller.signal.aborted) {
        setError(reason instanceof Error ? reason.message : "Could not load costing.");
        setLoading(false);
      }
    });
    return () => controller.abort();
  }, [load]);
  const send = async (body: Record<string, unknown>) => {
    setBusy(true); setError(""); setNotice("");
    try {
      const response = await request(endpoint, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const data = await response.json() as { error?: string };
      if (!response.ok) throw new Error(data.error || "Could not save cost item.");
      await load(); setNotice("Costing updated."); return true;
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Could not save cost item."); return false; }
    finally { setBusy(false); }
  };
  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (await send({ action: editingId ? "update" : "create", itemId: editingId, ...form })) { setEditingId(null); setForm(empty); }
  };
  const edit = (item: CostItem) => { setEditingId(item.id); setForm({ category: item.category, description: item.description, quantity: String(item.quantity), unitCost: String(item.unit_cost) }); };
  const total = items.reduce((sum, item) => sum + item.quantity * item.unit_cost, 0);
  const renovation = items.filter(item => item.category === "Renovation").reduce((sum, item) => sum + item.quantity * item.unit_cost, 0);
  return <section className="panel project-module"><div className="panel-heading"><div><div className="section-kicker">PROJECT COSTING</div><h2>Cost lines</h2></div><span className="module-count">{items.length} items</span></div>
    <p className="source-note">Track estimated costs by category. Renovation lines feed the flip analysis.</p>
    {error && <p className="form-error" role="alert">{error}</p>}{notice && <p className="project-notice" role="status">{notice}</p>}
    <div className="project-metric-grid"><div className="project-metric"><span>Total project costs</span><strong>{money(total)}</strong></div><div className="project-metric"><span>Renovation subtotal</span><strong>{money(renovation)}</strong></div></div>
    {loading ? <p>Loading cost lines...</p> : items.length ? <div className="table-wrap"><table className="project-cost-table"><thead><tr><th>CATEGORY</th><th>DESCRIPTION</th><th>QUANTITY</th><th>UNIT COST</th><th>LINE TOTAL</th>{canEdit && <th>ACTION</th>}</tr></thead><tbody>{items.map(item => <tr key={item.id}><td>{item.category}</td><td><strong>{item.description}</strong></td><td>{item.quantity}</td><td>{money(item.unit_cost)}</td><td><strong>{money(item.quantity * item.unit_cost)}</strong></td>{canEdit && <td><button className="text-button" type="button" onClick={() => edit(item)}>Edit</button></td>}</tr>)}</tbody></table></div> : <div className="project-module-empty">No cost items yet. Add a renovation, acquisition, holding, selling, or other cost.</div>}
    {canEdit && <form className="project-cost-form" onSubmit={save}><h3>{editingId ? "Edit cost item" : "Add cost item"}</h3><div className="project-field-grid"><label>Category<select value={form.category} onChange={event => setForm(current => ({ ...current, category: event.target.value }))}>{categories.map(category => <option key={category}>{category}</option>)}</select></label><label>Description<input value={form.description} onChange={event => setForm(current => ({ ...current, description: event.target.value }))} maxLength={240} required placeholder="e.g. Kitchen renovation" /></label><label>Quantity<input type="number" min="0.01" max="100000" step="0.01" value={form.quantity} onChange={event => setForm(current => ({ ...current, quantity: event.target.value }))} required /></label><label>Unit cost<input type="number" min="0" max="1000000000" step="1" value={form.unitCost} onChange={event => setForm(current => ({ ...current, unitCost: event.target.value }))} required /></label></div><div className="project-team-actions"><button className="primary-button" disabled={busy}><Plus size={16} />{editingId ? "Save item" : "Add item"}</button>{editingId && <><button type="button" className="secondary-button" onClick={() => { setEditingId(null); setForm(empty); }}>Cancel</button><button type="button" className="secondary-button" disabled={busy} onClick={() => { if (window.confirm("Delete this cost item?")) void send({ action: "delete", itemId: editingId }).then(ok => { if (ok) { setEditingId(null); setForm(empty); } }); }}>Delete</button></>}</div></form>}
  </section>;
}
