"use client";

import { useId, useState } from "react";

type Kind = "workspace" | "user" | "property" | "contact" | "task" | "import" | "analysis" | "cost_item";

const titles: Record<Kind, string> = {
  workspace: "Delete workspace",
  user: "Delete user",
  property: "Delete deal",
  contact: "Delete contact",
  task: "Delete task",
  import: "Delete property import",
  analysis: "Delete flip analysis",
  cost_item: "Delete cost item",
};

const consequences: Record<Kind, string> = {
  workspace: "This permanently removes the workspace, its users, projects, tasks, analyses, costing, contacts, property imports and comps, integration settings, and sessions.",
  user: "This removes the account and its access. Deals and other workspace records remain.",
  property: "This removes the project, its property details and comps, tasks, analysis, costing, and team assignments.",
  contact: "This removes the contact and clears its links from deals and tasks. Those deals and tasks remain.",
  task: "This permanently removes the task.",
  import: "This removes the imported property details and comps. The deal remains.",
  analysis: "This removes the project's saved flip assumptions. The project remains.",
  cost_item: "This removes this project cost line. The project remains.",
};

export default function AdminDeleteButton({ kind, id, label }: { kind: Kind; id: string; label: string }) {
  const [open, setOpen] = useState(false);
  const [confirmation, setConfirmation] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const titleId = useId();
  const descriptionId = useId();
  const inputId = useId();

  const close = () => { if (!busy) { setOpen(false); setConfirmation(""); setError(""); } };
  const remove = async () => {
    if (kind === "workspace" && confirmation !== label) return;
    setBusy(true); setError("");
    try {
      const response = await fetch("/api/admin/delete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind, id, confirmation }),
      });
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error || "Could not delete this record.");
      window.location.reload();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not delete this record.");
      setBusy(false);
    }
  };

  return <>
    <button type="button" className="admin-delete-trigger" onClick={() => setOpen(true)} aria-label={`${titles[kind]}: ${label}`}>Delete</button>
    {open && <div className="modal-backdrop" onKeyDown={event => { if (event.key === "Escape") close(); }}>
      <div className="modal admin-delete-dialog" role="dialog" aria-modal="true" aria-labelledby={titleId} aria-describedby={descriptionId}>
        <div className="modal-header"><h2 id={titleId}>{titles[kind]}</h2></div>
        <div className="modal-body">
          <strong className="admin-delete-name">{label}</strong>
          <p id={descriptionId}>{consequences[kind]}</p>
          {kind === "workspace" && <label className="admin-confirm-label" htmlFor={inputId}>Type <strong>{label}</strong> to confirm
            <input id={inputId} value={confirmation} onChange={event => setConfirmation(event.target.value)} autoComplete="off" autoFocus />
          </label>}
          {error && <p className="form-error" role="alert">{error}</p>}
        </div>
        <div className="modal-footer"><div className="footer-actions">
          <button type="button" className="secondary-button" onClick={close} disabled={busy} autoFocus={kind !== "workspace"}>Cancel</button>
          <button type="button" className="admin-delete-confirm" onClick={remove} disabled={busy || (kind === "workspace" && confirmation !== label)}>{busy ? "Deleting..." : "Delete permanently"}</button>
        </div></div>
      </div>
    </div>}
  </>;
}
