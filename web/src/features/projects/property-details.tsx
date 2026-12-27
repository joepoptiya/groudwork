"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useEffectEvent, useRef, useState } from "react";
import { Building2, CalendarDays, CircleDollarSign, MapPin, RefreshCw, Ruler, Settings2, type LucideIcon } from "lucide-react";
import type { ProjectPermissions } from "../../server/auth/project-access";
import type { PropertyProfile, Comparable } from "../../server/property-data/rentcast";
import CompMap from "./comp-map";
import { useWorkspace } from "../workspace/workspace-provider";
import ProjectTeam from "./project-team";
import ProjectTasks from "./project-tasks";
import ProjectAnalysis from "./project-analysis";
import ProjectCosting from "./project-costing";

type Deal = {
  id: string; address: string; city: string; state: string; zip: string | null; property_type: string; stage: string;
  asking_price: number | null; offer_price: number | null; arv: number | null; rehab_cost: number | null;
  notes: string | null; seller_name: string | null; seller_email: string | null; seller_phone: string | null;
};
type Enrichment = { status: string; message: string | null; fetchedAt: string | null; updatedAt: string; profile: PropertyProfile | null };
type ResponseData = { property?: Deal; permissions?: ProjectPermissions; enrichment?: Enrichment | null; error?: string; code?: string };
const dollars = (value: number | null | undefined) => value == null ? "Not available" : new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(value);
const amount = (value: number | null | undefined) => value == null ? "Not available" : new Intl.NumberFormat("en-US").format(value);
const date = (value: string | null | undefined) => value ? new Date(`${value.slice(0, 10)}T12:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "Not available";
const featureLabel = (key: string) => key.replace(/([A-Z])/g, " $1").replace(/^./, char => char.toUpperCase());
type Tab = "overview" | "property" | "tasks" | "analysis" | "costing" | "team";

export default function PropertyDetails({ id }: { id: string }) {
  const { base, properties, request, refresh, openModal } = useWorkspace();
  const [can, setCan] = useState<ProjectPermissions | null>(null);
  const [deal, setDeal] = useState<Deal | null>(null);
  const [enrichment, setEnrichment] = useState<Enrichment | null>(null);
  const [keyConfigured, setKeyConfigured] = useState<boolean | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  // The server decides what this person may do and checks again on every request. This only shows or hides things.
  const canWrite = !!can?.editProperty, canRefresh = !!can?.refresh, canConfigure = !!can?.openSettings, canManageTeam = !!can?.manageTeam;
  const canViewTasks = !!can?.viewTasks, canViewAnalysis = !!can?.viewAnalysis, canViewCosting = !!can?.viewCosting, canViewTeam = !!can?.viewTeam;
  const requestedTab = useSearchParams().get("tab");
  const tabs: { id: Tab; label: string; visible: boolean }[] = [
    { id: "overview", label: "Overview", visible: true }, { id: "property", label: "Property details", visible: true },
    { id: "tasks", label: "Tasks", visible: canViewTasks }, { id: "analysis", label: "Analysis", visible: canViewAnalysis },
    { id: "costing", label: "Costing", visible: canViewCosting }, { id: "team", label: "Team", visible: canViewTeam },
  ];
  const activeTab = tabs.find(tab => tab.id === requestedTab && tab.visible)?.id ?? "overview";
  const switchTab = (tab: Tab) => {
    const url = new URL(window.location.href);
    if (tab === "overview") url.searchParams.delete("tab"); else url.searchParams.set("tab", tab);
    window.history.replaceState(null, "", `${url.pathname}${url.search}`);
  };
  const load = useCallback((signal?: AbortSignal) =>
    request(`/api/properties/${encodeURIComponent(id)}`, { cache: "no-store", signal }).then(async response => {
      const result = await response.json() as ResponseData;
      if (!response.ok || !result.property || !result.permissions) throw new Error(result.error || "Could not load property.");
      if (signal?.aborted) return;
      setDeal(result.property);
      setCan(result.permissions);
      setEnrichment(result.enrichment || null);
      if (result.permissions.openSettings) {
        const settings = await Promise.all([
          request("/api/settings/rentcast", { cache: "no-store", signal }),
          request("/api/settings/realie", { cache: "no-store", signal }),
        ]);
        const statuses = await Promise.all(settings.map(async response =>
          response.ok ? await response.json() as { configured: boolean } : { configured: false }
        ));
        if (!signal?.aborted) setKeyConfigured(statuses.some(status => status.configured));
      }
    }), [id, request]);

  const importData = useCallback(async () => {
    setRefreshing(true); setError("");
    try {
      const response = await request(`/api/properties/${encodeURIComponent(id)}`, { method: "POST" });
      const result = await response.json() as ResponseData;
      if (!response.ok) throw new Error(result.error || "Could not import property data.");
      await load();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Could not import property data."); }
    finally { setRefreshing(false); }
  }, [id, load, request]);

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal).then(() => {
      if (!controller.signal.aborted) setLoading(false);
    }).catch(reason => {
      if (!controller.signal.aborted) {
        setError(reason instanceof Error ? reason.message : "Could not load property.");
        setLoading(false);
      }
    });
    return () => controller.abort();
  }, [load]);

  // After the deal is edited, show the saved values.
  const updatedAt = properties.find(property => property.id === id)?.updated_at;
  const shownUpdate = useRef(updatedAt);
  useEffect(() => {
    const changed = shownUpdate.current !== undefined && shownUpdate.current !== updatedAt;
    shownUpdate.current = updatedAt;
    if (changed) load().catch(() => setError("Could not show the latest changes. Refresh the page."));
  }, [updatedAt, load]);

  // The lists keep their records while a project is open, so load them again on the way out.
  const refreshLists = useEffectEvent(() => { void refresh(); });
  useEffect(() => () => refreshLists(), []);

  // Start from the latest numbers, because Analysis and Costing can change them while this page is open.
  const editDeal = async () => {
    const latest = (await refresh())?.find(property => property.id === id);
    if (latest) openModal("properties", latest);
  };

  if (loading) return <div className="detail-loading">Loading property details...</div>;
  if (!deal) return <div className="detail-loading"><p>{error || "Property not found."}</p><Link href={`${base}/projects`}>Back to projects</Link></div>;
  const profile = enrichment?.profile;
  const facts = profile?.property;
  const listing = profile?.listing;
  const valuation = profile?.valuation;
  const comps = profile?.comparables || [];

  return <>
      <section className="detail-hero"><div><div className="eyebrow"><span className="eyebrow-line" /> PROJECT</div><h1>{deal.address}<span className="period">.</span></h1><p><MapPin size={17} /> {deal.city}, {deal.state} {deal.zip || ""}</p><div className="detail-badges"><span className={`status-pill ${deal.stage.toLowerCase().replaceAll(" ", "-")}`}>{deal.stage}</span><span className="detail-type">{facts?.propertyType || deal.property_type}</span>{enrichment?.fetchedAt && <span className="detail-fetched">Data refreshed {date(enrichment.fetchedAt)}</span>}</div></div>{(canWrite || canRefresh) && <div className="detail-actions">{canWrite && <button type="button" className="secondary-button" onClick={() => void editDeal()}>Edit deal</button>}{canRefresh && <button className="primary-button" onClick={() => { switchTab("property"); void importData(); }} disabled={refreshing}><RefreshCw size={16} className={refreshing ? "spin" : ""} /> {refreshing ? "Importing..." : profile ? "Refresh data" : "Import property data"}</button>}</div>}</section>

      {error && <div className="detail-alert error" role="alert">{error}{canConfigure && keyConfigured === false && <Link href={`${base}/settings`}>Open Settings</Link>}</div>}
      {canConfigure && keyConfigured === false && <div className="detail-alert info"><LockIcon /> <div><strong>Connect RentCast or Realie to import property data.</strong><span>Save an API key in Settings, then refresh this deal.</span></div><Link href={`${base}/settings`}>Open Settings</Link></div>}
      {enrichment?.message && <div className="detail-alert warning" role="status">{enrichment.message}</div>}

      <nav className="project-tabs" aria-label="Project sections">{tabs.filter(tab => tab.visible).map(tab => <button key={tab.id} type="button" aria-current={activeTab === tab.id ? "page" : undefined} className={activeTab === tab.id ? "active" : ""} onClick={() => switchTab(tab.id)}>{tab.label}</button>)}</nav>

      {activeTab === "overview" && <><section className="detail-stat-grid" aria-label="Project snapshot">
        <DetailStat icon={CircleDollarSign} label="Asking price" value={dollars(deal.asking_price)} sub="Property entry" />
        <DetailStat icon={Building2} label="Bedrooms / bathrooms" value={facts?.bedrooms != null || facts?.bathrooms != null ? `${facts?.bedrooms ?? "—"} / ${facts?.bathrooms ?? "—"}` : "Not available"} sub="Property facts" />
        <DetailStat icon={Ruler} label="Living area" value={facts?.squareFootage != null ? `${amount(facts.squareFootage)} sq ft` : "Not available"} sub="Property facts" />
        <DetailStat icon={CalendarDays} label="Annual taxes" value={dollars(facts?.annualTaxes)} sub={facts?.taxYear ? `Tax year ${facts.taxYear}` : "Property facts"} />
      </section><div className="detail-main-grid"><section className="panel detail-panel"><div className="panel-heading"><div><div className="section-kicker">AT A GLANCE</div><h2>Project summary</h2></div></div><div className="fact-grid"><Info label="Deal stage" value={deal.stage} /><Info label="Property type" value={facts?.propertyType || deal.property_type} /><Info label="Asking price" value={dollars(deal.asking_price)} />{canViewAnalysis && <Info label="Offer price" value={dollars(deal.offer_price)} />}{canViewAnalysis && <Info label="After repair value" value={dollars(deal.arv)} />}{canViewCosting && <Info label="Rehab estimate" value={dollars(deal.rehab_cost)} />}</div></section><section className="panel detail-panel"><div className="panel-heading"><div><div className="section-kicker">NEXT STEPS</div><h2>Work on this project</h2></div></div><p className="source-note">Open a project section to work with its property, tasks, analysis, costing, or team.</p><div className="project-overview-actions">{canViewTasks && <button type="button" className="secondary-button" onClick={() => switchTab("tasks")}>Open tasks</button>}{canViewAnalysis && <button type="button" className="secondary-button" onClick={() => switchTab("analysis")}>Open analysis</button>}{canViewCosting && <button type="button" className="secondary-button" onClick={() => switchTab("costing")}>Open costing</button>}</div>{deal.notes && <p className="project-overview-note"><strong>Project notes</strong><br />{deal.notes}</p>}</section></div></>}

      {activeTab === "property" && <>

      <section className="detail-stat-grid" aria-label="Key property details">
        <DetailStat icon={CircleDollarSign} label="Asking price" value={dollars(deal.asking_price)} sub={listing?.status === "Active" ? "Current listing or deal entry" : "Deal entry"} />
        <DetailStat icon={Building2} label="Bedrooms / bathrooms" value={facts?.bedrooms != null || facts?.bathrooms != null ? `${facts?.bedrooms ?? "—"} / ${facts?.bathrooms ?? "—"}` : "Not available"} sub="From property record" />
        <DetailStat icon={Ruler} label="Living area" value={facts?.squareFootage != null ? `${amount(facts.squareFootage)} sq ft` : "Not available"} sub="From property record" />
        <DetailStat icon={CalendarDays} label="Annual taxes" value={dollars(facts?.annualTaxes)} sub={facts?.taxYear ? `Tax year ${facts.taxYear}` : "From property record"} />
      </section>

      <div className="detail-main-grid"><div className="detail-primary">
        <section className="panel detail-panel"><div className="panel-heading"><div><div className="section-kicker">PROPERTY RECORD</div><h2>Property facts</h2></div><SourceTag available={!!facts} /></div><div className="fact-grid"><Info label="Property type" value={facts?.propertyType || deal.property_type} /><Info label="Year built" value={amount(facts?.yearBuilt)} /><Info label="Bedrooms" value={amount(facts?.bedrooms)} /><Info label="Bathrooms" value={amount(facts?.bathrooms)} /><Info label="Living area" value={facts?.squareFootage != null ? `${amount(facts.squareFootage)} sq ft` : "Not available"} /><Info label="Lot size" value={facts?.lotSize != null ? `${amount(facts.lotSize)} sq ft` : "Not available"} /><Info label="County" value={facts?.county} /><Info label="Assessor parcel ID" value={facts?.assessorId} /><Info label="Zoning" value={facts?.zoning} /><Info label="HOA fee / month" value={dollars(facts?.hoaFee)} /></div></section>
        <section className="panel detail-panel"><div className="panel-heading"><div><div className="section-kicker">RECORDS</div><h2>Taxes & sale history</h2></div></div><div className="fact-grid"><Info label="Annual property taxes" value={dollars(facts?.annualTaxes)} note={facts?.taxYear ? String(facts.taxYear) : undefined} /><Info label="Assessed value" value={dollars(facts?.assessedValue)} note={facts?.assessmentYear ? String(facts.assessmentYear) : undefined} /><Info label="Last sale price" value={dollars(facts?.lastSalePrice)} /><Info label="Last sale date" value={date(facts?.lastSaleDate)} /></div></section>
        {facts && Object.keys(facts.features).length > 0 && <section className="panel detail-panel"><div className="panel-heading"><div><div className="section-kicker">COUNTY RECORD</div><h2>Additional features</h2></div></div><div className="fact-grid">{Object.entries(facts.features).map(([key, value]) => <Info key={key} label={featureLabel(key)} value={typeof value === "boolean" ? value ? "Yes" : "No" : String(value)} />)}</div></section>}
      </div><div className="detail-side">
        <section className="panel detail-panel"><div className="panel-heading"><div><div className="section-kicker">DEAL CONTEXT</div><h2>People & notes</h2></div></div><div className="detail-info-list"><Info label="Seller / contact" value={deal.seller_name} /><Info label="Email" value={deal.seller_email} /><Info label="Phone" value={deal.seller_phone} /><Info label="Notes" value={deal.notes} /></div></section>
        <section className="panel detail-panel"><div className="panel-heading"><div><div className="section-kicker">DATA SOURCES</div><h2>Import status</h2></div></div><div className="source-list"><span>Property record <SourceTag available={!!facts} /></span><span>RentCast listing <SourceTag available={!!listing} /></span><span>Value estimate <SourceTag available={!!valuation} /></span><span>Realie record <SourceTag available={profile?.sources.realie === "available"} /></span><span>Realie sale comps <SourceTag available={profile?.sources.realieComps === "available"} /></span></div><p className="source-note">RentCast facts take priority where both sources have a value; Realie fills gaps. Review dates and source details before making an offer.</p></section>
      </div></div>

      <section className="panel comps-panel"><div className="panel-heading"><div><div className="section-kicker">MARKET CONTEXT</div><h2>Comparable properties <span className="comps-count">{comps.length}</span></h2></div></div><p className="comps-intro">RentCast provides nearby sale listing comps. Realie adds recorded sale comps from county records. Each comp shows its source and listed or sale date.</p>{comps.length > 0 && <CompMap address={`${deal.address}, ${deal.city}, ${deal.state}`} location={profile?.location} comps={comps} />}{comps.length ? <div className="comps-grid">{comps.map((comp, index) => <CompCard key={`${comp.id}-${comp.priceLabel}-${index}`} comp={comp} number={index + 1} />)}</div> : <div className="comps-empty">{refreshing ? "Looking for comparable properties..." : canRefresh ? "No comps imported yet. Refresh property data to try again." : "No comparable properties are available yet."}</div>}{comps.length > 0 && comps.length < 3 && <p className="comps-limited">Only {comps.length} comps were available for this property. No additional matches were invented.</p>}</section>
      </>}
      {activeTab === "tasks" && canViewTasks && <ProjectTasks projectId={id} canEdit={!!can?.editTasks} canDelete={canManageTeam} />}
      {activeTab === "analysis" && canViewAnalysis && <ProjectAnalysis projectId={id} canEdit={!!can?.editAnalysis} canOpenCosting={canViewCosting} onCosting={() => switchTab("costing")} />}
      {activeTab === "costing" && canViewCosting && <ProjectCosting projectId={id} canEdit={!!can?.editCosting} />}
      {activeTab === "team" && canViewTeam && <ProjectTeam projectId={id} canManage={canManageTeam} />}
  </>;
}

function LockIcon() { return <span className="detail-info-icon"><Settings2 size={20} /></span>; }
function DetailStat({ icon: Icon, label, value, sub }: { icon: LucideIcon; label: string; value: string; sub: string }) { return <div className="detail-stat"><span className="detail-stat-icon"><Icon size={20} /></span><span>{label}</span><strong>{value}</strong><small>{sub}</small></div>; }
function Info({ label, value, note }: { label: string; value?: string | number | null; note?: string }) { return <div className="detail-info"><span>{label}</span><strong>{value === null || value === undefined || value === "" ? "Not available" : value}</strong>{note && <small>{note}</small>}</div>; }
function SourceTag({ available }: { available: boolean }) { return <span className={`source-tag ${available ? "available" : "missing"}`}>{available ? "Imported" : "Unavailable"}</span>; }
function CompCard({ comp, number }: { comp: Comparable; number: number }) { return <article className="comp-card"><div className="comp-card-top"><span className="comp-kind">Comp {number} · {comp.priceLabel}</span><span className="comp-distance">{comp.distance != null ? `${comp.distance.toFixed(1)} mi away` : comp.status || ""}</span></div><h3>{comp.address}</h3><div className="comp-price">{dollars(comp.price)}</div><div className="comp-date"><CalendarDays size={13} /><span>{comp.priceLabel === "Recorded sale" ? "Sale date" : "Listed date"}: <strong>{comp.date ? date(comp.date) : "Unavailable"}</strong></span></div><div className="comp-facts"><span>{comp.bedrooms ?? "—"} bd</span><span>{comp.bathrooms ?? "—"} ba</span><span>{comp.squareFootage != null ? `${amount(comp.squareFootage)} sq ft` : "Size n/a"}</span></div><div className="comp-card-bottom"><span>{comp.source || "RentCast"}</span><span>{comp.propertyType || "Property type unavailable"}</span></div></article>; }
