"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useEffectEvent, useState, type Dispatch, type FormEvent, type ReactNode, type SetStateAction } from "react";
import { X } from "lucide-react";
import RecordModal from "./record-modal";
import { placeholder, type Contact, type Entity, type FormState, type Item, type Property, type Task } from "./records";

export type WorkspaceRole = "owner" | "admin" | "member";

type WorkspaceValue = {
  properties: Property[];
  contacts: Contact[];
  tasks: Task[];
  workspaceManager: boolean;
  canCreateProject: boolean;
  canChangeStage: (property: Property) => boolean;
  propertyName: (id: string | null) => string;
  contactName: (id: string | null) => string;
  setForm: Dispatch<SetStateAction<FormState>>;
  openModal: (entity: Entity, item?: Item) => void;
  updateQuick: (entity: Entity, id: string, data: Record<string, unknown>) => Promise<void>;
};

const WorkspaceContext = createContext<WorkspaceValue | null>(null);

/** The workspace's records, what this person may do with them, and the actions that change them. */
export function useWorkspace() {
  const value = useContext(WorkspaceContext);
  if (!value) throw new Error("useWorkspace must be used inside WorkspaceProvider.");
  return value;
}

type ContentValue = {
  loading: boolean;
  error: string;
  notice: string;
  canWrite: boolean;
  clearError: () => void;
  clearNotice: () => void;
  recordModal: ReactNode;
};

const ContentContext = createContext<ContentValue | null>(null);

/** Loads and saves the workspace's records. Hiding a button is only a convenience: the server checks every request. */
export function WorkspaceProvider({ role, request, children }: { role: WorkspaceRole; request: typeof fetch; children: ReactNode }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const editPropertyId = searchParams.get("editProperty");
  const [properties, setProperties] = useState<Property[]>([]);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [modal, setModal] = useState<{ entity: Entity; item?: Item } | null>(null);
  const [form, setForm] = useState<FormState>({});
  const [saving, setSaving] = useState(false);
  const [canCreateProject, setCanCreateProject] = useState(role !== "member");

  const workspaceManager = role === "owner" || role === "admin";
  const roleGrants = (property: Property) => { try { return JSON.parse(property.project_grants || "[]") as string[]; } catch { return []; } };
  const canChangeStage = (property: Property) => workspaceManager || property.project_role === "owner" || property.project_role === "admin";
  const canEditProperty = (property: Property) => canChangeStage(property) || (property.project_role === "contributor" && (property.project_specialty === "agent" || roleGrants(property).includes("edit_property")));
  const canEditAnalysis = (property: Property) => canChangeStage(property) || (property.project_role === "contributor" && (property.project_specialty === "analyst" || roleGrants(property).includes("edit_analysis")));
  const canEditCosting = (property: Property) => canChangeStage(property) || (property.project_role === "contributor" && (property.project_specialty === "contractor" || roleGrants(property).includes("edit_costing")));
  const canEditContact = (contact: Contact) => workspaceManager || (contact.project_ids || "").split(",").some(id => properties.some(property => property.id === id && property.project_role !== "viewer"));
  const canWrite = workspaceManager || properties.some(property => property.project_role && property.project_role !== "viewer");

  const refresh = useCallback((signal?: AbortSignal) =>
    request("/api/data", { cache: "no-store", signal }).then(async response => {
      const data = await response.json() as { error?: string; properties?: Property[]; contacts?: Contact[]; tasks?: Task[]; canCreateProject?: boolean };
      if (!response.ok) throw new Error(data.error || "Could not load workspace.");
      if (signal?.aborted) return;
      const loadedProperties = data.properties || [];
      setProperties(loadedProperties);
      setContacts(data.contacts || []);
      setTasks(data.tasks || []);
      setCanCreateProject(!!data.canCreateProject);
      setError("");
      return loadedProperties;
    }).catch(reason => {
      if (!signal?.aborted) setError(reason instanceof Error ? reason.message : "Could not load workspace.");
    }).finally(() => {
      if (!signal?.aborted) setLoading(false);
    }), [request]);

  const mutate = async (entity: Entity, action: "create" | "update" | "delete", data?: Record<string, unknown>, id?: string) => {
    const response = await request("/api/data", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ entity, action, data, id }) });
    const result = await response.json() as { error?: string; ok?: boolean; id?: string };
    if (!response.ok) throw new Error(result.error || "Could not save changes.");
    await refresh();
    return result;
  };

  const openModal = (entity: Entity, item?: Item) => {
    if (entity === "properties" && !item && !canCreateProject) { setNotice("Ask a workspace admin for permission to create projects."); return; }
    if (entity === "properties" && item && !canEditProperty(item as Property)) { setNotice("You cannot edit this project property."); return; }
    if (entity === "contacts" && item && !canEditContact(item as Contact)) { setNotice("You cannot edit this project contact."); return; }
    if (entity === "tasks" && item && !workspaceManager && !properties.some(property => property.id === (item as Task).property_id && property.project_role !== "viewer")) { setNotice("You cannot edit this project task."); return; }
    if (entity !== "properties" && !canWrite) { setNotice("You need an editable project assignment."); return; }
    const base = placeholder(entity);
    if (item) for (const key of Object.keys(base)) base[key] = String((item as unknown as Record<string, unknown>)[key] ?? "");
    if (entity === "contacts" && item) delete base.project_id;
    if (entity === "properties" && item) {
      if (!canEditAnalysis(item as Property)) { delete base.offer_price; delete base.arv; }
      if (!canEditCosting(item as Property)) delete base.rehab_cost;
    }
    setForm(base); setModal({ entity, item }); setError("");
  };
  const openRequestedProperty = useEffectEvent((property: Property) => {
    if (!modal) openModal("properties", property);
  });

  useEffect(() => {
    const controller = new AbortController();
    void refresh(controller.signal).then(loaded => {
      if (controller.signal.aborted || !editPropertyId) return;
      const property = loaded?.find(item => item.id === editPropertyId);
      if (property) openRequestedProperty(property);
    });
    return () => controller.abort();
  }, [refresh, editPropertyId]);

  const saveModal = async (event: FormEvent) => {
    event.preventDefault(); if (!modal) return;
    setSaving(true); setError("");
    try {
      const saved = await mutate(modal.entity, modal.item ? "update" : "create", form, modal.item?.id);
      setNotice(`${modal.entity === "properties" ? "Property" : modal.entity === "contacts" ? "Contact" : "Task"} saved.`);
      setModal(null);
      if (modal.entity === "properties") {
        if (!modal.item && saved.id) router.push(`/projects/${encodeURIComponent(saved.id)}`);
        else if (modal.item) {
          const returnTo = searchParams.get("returnTo");
          if (returnTo?.startsWith("/projects/") && !returnTo.startsWith("//")) router.push(returnTo);
        }
      }
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Could not save changes."); }
    finally { setSaving(false); }
  };
  const deleteItem = async () => {
    if (!modal?.item) return;
    if ((modal.entity === "properties" || modal.entity === "contacts") && !workspaceManager) { setNotice("Workspace admin access required to delete this record."); return; }
    if (!window.confirm("Delete this record? This cannot be undone.")) return;
    setSaving(true); setError("");
    try { await mutate(modal.entity, "delete", undefined, modal.item.id); setNotice("Record deleted."); setModal(null); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Could not delete record."); }
    finally { setSaving(false); }
  };
  const updateQuick = async (entity: Entity, id: string, data: Record<string, unknown>) => {
    if (!canWrite) { setNotice("You need an editable project assignment."); return; }
    try { await mutate(entity, "update", data, id); setNotice("Updated."); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Could not update record."); }
  };

  const contactName = (id: string | null) => contacts.find(c => c.id === id)?.name || "—";
  const propertyName = (id: string | null) => properties.find(p => p.id === id)?.address || "—";

  return <WorkspaceContext value={{ properties, contacts, tasks, workspaceManager, canCreateProject, canChangeStage, propertyName, contactName, setForm, openModal, updateQuick }}>
    <ContentContext value={{
      loading, error, notice, canWrite,
      clearError: () => setError(""),
      clearNotice: () => setNotice(""),
      recordModal: modal && <RecordModal modal={modal} setModal={setModal} form={form} setForm={setForm} saveModal={saveModal} deleteItem={deleteItem} saving={saving} error={error} properties={properties} contacts={contacts} workspaceManager={workspaceManager} canChangeStage={canChangeStage} canEditAnalysis={canEditAnalysis} canEditCosting={canEditCosting} />,
    }}>
      {children}
    </ContentContext>
  </WorkspaceContext>;
}

/** The page area: messages, the page itself, the loading cover, and the add/edit form when it is open. */
export function WorkspaceContent({ children }: { children: ReactNode }) {
  const content = useContext(ContentContext);
  if (!content) throw new Error("WorkspaceContent must be used inside WorkspaceProvider.");
  const { loading, error, notice, canWrite, clearError, clearNotice, recordModal } = content;

  return <>
    <div className="content w-full">
      {error && <div className="alert error" role="alert">{error}<button aria-label="Dismiss" onClick={clearError}><X size={16} /></button></div>}
      {notice && <div className="alert notice" role="status">{notice}<button aria-label="Dismiss" onClick={clearNotice}><X size={16} /></button></div>}
      {!canWrite && <div className="alert notice">Your projects are read only. Ask a project admin for a contributor role to make changes.</div>}
      {children}
      {loading && <div className="loading-overlay">Loading your workspace...</div>}
    </div>
    {recordModal}
  </>;
}