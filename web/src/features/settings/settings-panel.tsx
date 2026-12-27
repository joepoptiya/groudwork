"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, ExternalLink, KeyRound, LockKeyhole, Trash2 } from "lucide-react";
import { useWorkspace } from "../workspace/workspace-provider";

type Status = { configured: boolean; lastFour: string | null; updatedAt: string | null; compCount: number; searchRadius: number };
type RealieStatus = Pick<Status, "configured" | "lastFour" | "updatedAt">;

export default function SettingsPanel() {
  const { request } = useWorkspace();
  const [status, setStatus] = useState<Status | null>(null);
  const [apiKey, setApiKey] = useState("");
  const [realieStatus, setRealieStatus] = useState<RealieStatus | null>(null);
  const [realieKey, setRealieKey] = useState("");
  const [compCount, setCompCount] = useState(5);
  const [searchRadius, setSearchRadius] = useState(3);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [realieBusy, setRealieBusy] = useState(false);
  const [realieMessage, setRealieMessage] = useState("");
  const [realieError, setRealieError] = useState("");

  useEffect(() => {
    void request("/api/settings/rentcast", { cache: "no-store" }).then(async response => {
      const result = await response.json() as Status & { error?: string };
      if (!response.ok) throw new Error(result.error || "Could not load settings.");
      setStatus(result);
      setCompCount(result.compCount); setSearchRadius(result.searchRadius);
    }).catch(reason => setError(reason instanceof Error ? reason.message : "Could not load settings."));
    void request("/api/settings/realie", { cache: "no-store" }).then(async response => {
      const result = await response.json() as RealieStatus & { error?: string };
      if (!response.ok) throw new Error(result.error || "Could not load Realie settings.");
      setRealieStatus(result);
    }).catch(reason => setRealieError(reason instanceof Error ? reason.message : "Could not load Realie settings."));
  }, [request]);

  async function save(event: React.FormEvent) {
    event.preventDefault(); setBusy(true); setError(""); setMessage("");
    try {
      const response = await request("/api/settings/rentcast", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ apiKey, compCount, searchRadius }) });
      const result = await response.json() as Status & { error?: string };
      if (!response.ok) throw new Error(result.error || "Could not save key.");
      setStatus(result); setApiKey(""); setMessage("RentCast settings saved. New deals will include RentCast property details and listing comps.");
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Could not save key."); }
    finally { setBusy(false); }
  }

  async function remove() {
    if (!window.confirm("Remove your saved RentCast key? Existing property data will remain, but RentCast lookups will stop.")) return;
    setBusy(true); setError(""); setMessage("");
    try {
      const response = await request("/api/settings/rentcast", { method: "DELETE" });
      const result = await response.json() as Status & { error?: string };
      if (!response.ok) throw new Error(result.error || "Could not remove key.");
      setStatus(result); setCompCount(result.compCount); setSearchRadius(result.searchRadius); setMessage("RentCast key removed.");
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Could not remove key."); }
    finally { setBusy(false); }
  }

  async function saveRealie(event: React.FormEvent) {
    event.preventDefault(); setRealieBusy(true); setRealieError(""); setRealieMessage("");
    try {
      const response = await request("/api/settings/realie", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ apiKey: realieKey }) });
      const result = await response.json() as RealieStatus & { error?: string };
      if (!response.ok) throw new Error(result.error || "Could not save Realie key.");
      setRealieStatus(result); setRealieKey(""); setRealieMessage("Realie key saved. New deals will request its property record and recorded sale comps.");
    } catch (reason) { setRealieError(reason instanceof Error ? reason.message : "Could not save Realie key."); }
    finally { setRealieBusy(false); }
  }

  async function removeRealie() {
    if (!window.confirm("Remove your saved Realie key? Existing imported data will remain.")) return;
    setRealieBusy(true); setRealieError(""); setRealieMessage("");
    try {
      const response = await request("/api/settings/realie", { method: "DELETE" });
      const result = await response.json() as RealieStatus & { error?: string };
      if (!response.ok) throw new Error(result.error || "Could not remove Realie key.");
      setRealieStatus(result); setRealieMessage("Realie key removed.");
    } catch (reason) { setRealieError(reason instanceof Error ? reason.message : "Could not remove Realie key."); }
    finally { setRealieBusy(false); }
  }

  return <div className="settings-layout">
    <div className="settings-providers">
    <section className="settings-card">
      <div className="settings-card-head"><span className="settings-card-icon"><KeyRound size={23} /></span><div><h2>RentCast property data</h2><p>Connect your own API key to import property records, sale listings, and comparable properties.</p></div></div>
      <div className={`integration-state ${status?.configured ? "connected" : ""}`}><span className="integration-state-icon">{status?.configured ? <CheckCircle2 size={18} /> : <LockKeyhole size={18} />}</span><div><strong>{status?.configured ? "Key saved" : "No key saved"}</strong><small>{status?.configured ? `Ending in ${status.lastFour} · Saved ${status.updatedAt ? new Date(status.updatedAt).toLocaleDateString() : "recently"}` : "Add a key to enable automatic imports on new deals."}</small></div></div>
      <form onSubmit={save} className="settings-form"><label htmlFor="rentcast-key">{status?.configured ? "Replace API key (leave blank to keep current key)" : "API key"}</label><input id="rentcast-key" type="password" autoComplete="off" spellCheck={false} value={apiKey} onChange={event => setApiKey(event.target.value)} placeholder="Paste your RentCast API key" required={!status?.configured} minLength={8} /><p>Your key is encrypted before storage and used only by the server for your property lookups. It is never displayed again.</p><div className="settings-options"><label>Comparable listings to request<select value={compCount} onChange={event => setCompCount(Number(event.target.value))}><option value={5}>5 comps</option><option value={10}>10 comps</option><option value={15}>15 comps</option><option value={20}>20 comps</option></select></label><label>Search radius<select value={searchRadius} onChange={event => setSearchRadius(Number(event.target.value))}><option value={1}>1 mile</option><option value={3}>3 miles</option><option value={5}>5 miles</option><option value={10}>10 miles</option></select></label></div><p>A wider radius can find more comps, but they may be less similar to the property.</p><div className="settings-form-actions"><button type="submit" className="primary-button" disabled={busy}>{busy ? "Saving..." : "Save settings"}</button>{status?.configured && <button type="button" className="settings-remove" onClick={remove} disabled={busy}><Trash2 size={16} /> Remove key</button>}</div></form>
      {message && <div className="settings-success" role="status">{message}</div>}{error && <div className="settings-error" role="alert">{error}</div>}
    </section>
    <section className="settings-card">
      <div className="settings-card-head"><span className="settings-card-icon"><KeyRound size={23} /></span><div><h2>Realie property data</h2><p>Add Realie&apos;s county records and recorded sale comps to each deal.</p></div></div>
      <div className={`integration-state ${realieStatus?.configured ? "connected" : ""}`}><span className="integration-state-icon">{realieStatus?.configured ? <CheckCircle2 size={18} /> : <LockKeyhole size={18} />}</span><div><strong>{realieStatus?.configured ? "Key saved" : "No key saved"}</strong><small>{realieStatus?.configured ? `Ending in ${realieStatus.lastFour} · Saved ${realieStatus.updatedAt ? new Date(realieStatus.updatedAt).toLocaleDateString() : "recently"}` : "Add your key to include Realie on new deals."}</small></div></div>
      <form onSubmit={saveRealie} className="settings-form"><label htmlFor="realie-key">{realieStatus?.configured ? "Replace Realie API key" : "Realie API key"}</label><input id="realie-key" type="password" autoComplete="off" spellCheck={false} value={realieKey} onChange={event => setRealieKey(event.target.value)} placeholder="Paste your Realie API key" required minLength={8} /><p>Your key is encrypted before storage and used by the server for property and comp lookups.</p><div className="settings-form-actions"><button type="submit" className="primary-button" disabled={realieBusy}>{realieBusy ? "Saving..." : "Save Realie key"}</button>{realieStatus?.configured && <button type="button" className="settings-remove" onClick={removeRealie} disabled={realieBusy}><Trash2 size={16} /> Remove key</button>}</div></form>
      {realieMessage && <div className="settings-success" role="status">{realieMessage}</div>}{realieError && <div className="settings-error" role="alert">{realieError}</div>}
    </section>
    </div>
    <aside className="settings-help"><h3>How it works</h3><ol><li>Save one or both API keys.</li><li>Create a deal with its street address, city, state, and ZIP code. Groundwork requests data from both connected providers.</li><li>Review the merged property facts and labeled comps on the deal page. Refresh when needed.</li></ol><p>RentCast supplies listing data; Realie adds county records and recorded sales. Coverage varies by address.</p><a href="https://developers.rentcast.io/" target="_blank" rel="noopener noreferrer">RentCast API documentation <ExternalLink size={14} /></a><a href="https://docs.realie.ai/api-reference/v3/overview" target="_blank" rel="noopener noreferrer">Realie API documentation <ExternalLink size={14} /></a></aside>
  </div>;
}
