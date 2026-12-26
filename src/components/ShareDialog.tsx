"use client";

import { X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { Share, ShareRole, User } from "@/lib/types";
import { Avatar } from "./Avatar";
import { messageOf, send } from "./request";

export function ShareDialog({ id, user, users, onClose }: { id: string; user: User; users: User[]; onClose: (count: number | null) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [shares, setShares] = useState<Share[] | null>(null);
  const [person, setPerson] = useState("");
  const [role, setRole] = useState<ShareRole>("viewer");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const url = `/api/documents/${id}/shares`;

  async function run(action: () => Promise<Share[]>) {
    setBusy(true);
    setError("");
    try {
      setShares(await action());
      return true;
    } catch (cause) {
      setError(messageOf(cause));
      return false;
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    dialog.current?.showModal();
    void run(() => send<Share[]>(url));
  }, [url]);

  const available = users.filter((other) => other.id !== user.id && !shares?.some((share) => share.id === other.id));

  return (
    <dialog
      ref={dialog}
      className="dialog"
      aria-labelledby="share-title"
      onClose={() => onClose(shares?.length ?? null)}
      onClick={(event) => event.target === dialog.current && dialog.current.close()}
    >
      <div className="dialog-body">
        <div className="dialog-head">
          <h2 id="share-title">Share this document</h2>
          <button className="icon-button" onClick={() => dialog.current?.close()} aria-label="Close"><X size={18} /></button>
        </div>

        {shares && available.length > 0 && (
          <form
            className="share-form"
            onSubmit={async (event) => {
              event.preventDefault();
              if (await run(() => send<Share[]>(url, "PUT", { userId: person, role }))) setPerson("");
            }}
          >
            <select aria-label="Person" value={person} onChange={(event) => setPerson(event.target.value)} required>
              <option value="" disabled>Choose a person</option>
              {available.map((other) => <option key={other.id} value={other.id}>{other.name} ({other.email})</option>)}
            </select>
            <select aria-label="Access" value={role} onChange={(event) => setRole(event.target.value as ShareRole)}>
              <option value="viewer">Can view</option>
              <option value="editor">Can edit</option>
            </select>
            <button className="button primary" disabled={busy || !person}>Share</button>
          </form>
        )}
        {shares && !available.length && <p className="muted small">Everyone with an account already has access.</p>}
        {error && <p className="error" role="alert">{error}</p>}

        <h3>People with access</h3>
        <ul className="people">
          <li><Avatar {...user} /><span><strong>{user.name} (you)</strong><small>{user.email}</small></span><span className="muted small">Owner</span></li>
          {shares?.map((share) => (
            <li key={share.id}>
              <Avatar {...share} />
              <span><strong>{share.name}</strong><small>{share.email}</small></span>
              <select
                aria-label={`Access for ${share.name}`}
                value={share.role}
                disabled={busy}
                onChange={(event) => run(() => send<Share[]>(url, "PUT", { userId: share.id, role: event.target.value }))}
              >
                <option value="viewer">Can view</option>
                <option value="editor">Can edit</option>
              </select>
              <button
                className="icon-button"
                disabled={busy}
                aria-label={`Remove ${share.name}`}
                title="Remove access"
                onClick={() => run(() => send<Share[]>(`${url}?userId=${encodeURIComponent(share.id)}`, "DELETE"))}
              >
                <X size={17} />
              </button>
            </li>
          ))}
        </ul>
        {!shares && !error && <p className="muted small">Loading…</p>}
      </div>
    </dialog>
  );
}
