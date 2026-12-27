"use client";

import { useCallback, useEffect, useState } from "react";
import { useWorkspace } from "../workspace/workspace-provider";

type Analysis = { purchase_price: number | null; arv: number | null; closing_costs: number; holding_costs: number; selling_cost_percent: number; financing_costs: number; other_costs: number };
type Property = { asking_price: number | null; offer_price: number | null; arv: number | null; rehab_cost: number | null };
type Costing = { renovation_lines: number; renovation: number; acquisition: number; holding: number; selling: number; other: number };
type Form = Record<keyof Analysis, string>;
const money = (value: number | null) => value == null ? "—" : new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(value);
const percent = (value: number | null) => value == null ? "—" : `${value.toFixed(1)}%`;
const empty: Form = { purchase_price: "", arv: "", closing_costs: "0", holding_costs: "0", selling_cost_percent: "0", financing_costs: "0", other_costs: "0" };
const fields: { key: keyof Analysis; label: string; note?: string }[] = [
  { key: "purchase_price", label: "Purchase price override", note: "Leave blank to use the offer or asking price" },
  { key: "arv", label: "After repair value override", note: "Leave blank to use the project's ARV" },
  { key: "closing_costs", label: "Closing costs" },
  { key: "holding_costs", label: "Holding costs" },
  { key: "financing_costs", label: "Financing costs" },
  { key: "other_costs", label: "Other costs" },
  { key: "selling_cost_percent", label: "Selling costs (% of ARV)" },
];

export default function ProjectAnalysis({ projectId, canEdit, canOpenCosting, onCosting }: { projectId: string; canEdit: boolean; canOpenCosting: boolean; onCosting: () => void }) {
  const { request } = useWorkspace();
  const [form, setForm] = useState<Form>(empty);
  const [property, setProperty] = useState<Property | null>(null);
  const [costing, setCosting] = useState<Costing>({ renovation_lines: 0, renovation: 0, acquisition: 0, holding: 0, selling: 0, other: 0 });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const endpoint = `/api/projects/${encodeURIComponent(projectId)}/analysis`;
  const load = useCallback((signal?: AbortSignal) =>
    request(endpoint, { cache: "no-store", signal }).then(async response => {
      const data = await response.json() as { property?: Property; analysis?: Analysis | null; costing?: Costing; error?: string };
      if (!response.ok || !data.property) throw new Error(data.error || "Could not load analysis.");
      if (signal?.aborted) return;
      setProperty(data.property); setCosting(data.costing || { renovation_lines: 0, renovation: 0, acquisition: 0, holding: 0, selling: 0, other: 0 });
      if (data.analysis) setForm(Object.fromEntries(Object.entries(data.analysis).filter(([key]) => key in empty).map(([key, value]) => [key, value == null ? "" : String(value)])) as Form);
      setLoading(false);
    }), [endpoint, request]);
  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal).catch(reason => {
      if (!controller.signal.aborted) {
        setError(reason instanceof Error ? reason.message : "Could not load analysis.");
        setLoading(false);
      }
    });
    return () => controller.abort();
  }, [load]);
  const save = async (event: React.FormEvent) => {
    event.preventDefault(); setSaving(true); setError(""); setNotice("");
    try {
      const response = await request(endpoint, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(form) });
      const data = await response.json() as { error?: string };
      if (!response.ok) throw new Error(data.error || "Could not save analysis.");
      setNotice("Flip analysis saved."); await load();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Could not save analysis."); }
    finally { setSaving(false); }
  };
  const number = (key: keyof Analysis) => Number(form[key] || 0);
  const purchase = form.purchase_price !== "" ? number("purchase_price") : property?.offer_price ?? property?.asking_price ?? null;
  const arv = form.arv !== "" ? number("arv") : property?.arv ?? null;
  const rehab = costing.renovation_lines ? Number(costing.renovation) : property?.rehab_cost ?? 0;
  const selling = (arv == null ? 0 : arv * number("selling_cost_percent") / 100) + Number(costing.selling);
  const totalCosts = purchase == null ? null : purchase + rehab + Number(costing.acquisition) + Number(costing.holding) + Number(costing.other) + number("closing_costs") + number("holding_costs") + number("financing_costs") + number("other_costs") + selling;
  const profit = arv == null || totalCosts == null ? null : arv - totalCosts;
  const roi = profit == null || !totalCosts ? null : profit / totalCosts * 100;
  const margin = profit == null || !arv ? null : profit / arv * 100;
  return <section className="panel project-module"><div className="panel-heading"><div><div className="section-kicker">FLIP ANALYSIS</div><h2>Project returns</h2></div></div>
    <p className="source-note">Estimate a flip using the purchase price, after repair value, renovation budget, and transaction costs.</p>
    {error && <p className="form-error" role="alert">{error}</p>}{notice && <p className="project-notice" role="status">{notice}</p>}
    {loading ? <p>Loading analysis...</p> : <><div className="project-metric-grid"><Metric label="Purchase price" value={money(purchase)} /><Metric label="After repair value" value={money(arv)} /><Metric label="Renovation budget" value={money(rehab)} /><Metric label="Total costs" value={money(totalCosts)} /><Metric label="Projected profit" value={money(profit)} /><Metric label="Return on cost" value={percent(roi)} /><Metric label="Profit margin" value={percent(margin)} /></div>
      <p className="source-note">{canOpenCosting ? <button className="inline-link" type="button" onClick={onCosting}>Costing</button> : "Costing"} lines are included by category. Renovation lines replace the property&apos;s rehab estimate when present. The amounts below add to those lines; selling costs also include the percentage entered below.</p>
      <form className="project-analysis-form" onSubmit={save}><div className="project-field-grid">{fields.map(field => <label key={field.key}><span>{field.label}</span><input type="number" min="0" max={field.key === "selling_cost_percent" ? 100 : 1000000000} step={field.key === "selling_cost_percent" ? "0.1" : "1"} value={form[field.key]} onChange={event => setForm(current => ({ ...current, [field.key]: event.target.value }))} disabled={!canEdit} />{field.note && <small>{field.note}</small>}</label>)}</div>{canEdit && <button className="primary-button" disabled={saving}>{saving ? "Saving..." : "Save analysis"}</button>}</form>
    </>}
  </section>;
}

function Metric({ label, value }: { label: string; value: string }) { return <div className="project-metric"><span>{label}</span><strong>{value}</strong></div>; }
