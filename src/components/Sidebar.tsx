"use client";

import { FileText, Plus, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { DocumentSummary } from "@/lib/types";
import { messageOf, send } from "./request";

/** The account's other documents. `title` is this document's current one, so a rename shows at once. */
export function Sidebar({ currentId, title, onClose }: { currentId: string; title: string; onClose: () => void }) {
  const router = useRouter();
  const [documents, setDocuments] = useState<DocumentSummary[] | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    send<DocumentSummary[]>("/api/documents").then(setDocuments, (cause) => setError(messageOf(cause)));
  }, []);

  async function create() {
    try {
      const { id } = await send<{ id: string }>("/api/documents", "POST", {});
      router.push(`/d/${id}?new=1`);
    } catch (cause) {
      setError(messageOf(cause));
    }
  }

  const group = (label: string, list: DocumentSummary[], shared: boolean) =>
    list.length > 0 && (
      <section>
        <h3>{label}</h3>
        <ul className={shared ? "shared" : undefined}>
          {list.map((doc) => (
            <li key={doc.id}>
              <Link href={`/d/${doc.id}`} aria-current={doc.id === currentId ? "page" : undefined}>
                <FileText size={16} aria-hidden="true" />
                <span>{doc.id === currentId ? title || doc.title : doc.title}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    );

  return (
    <nav className="sidebar" aria-label="Your documents">
      <div className="dialog-head">
        <button className="button" onClick={create}>
          <Plus size={17} />
          New document
        </button>
        <button className="icon-button" onClick={onClose} aria-label="Close document list">
          <X size={18} />
        </button>
      </div>
      {error && <p className="error">{error}</p>}
      {!documents && !error && <p className="muted small">Loading…</p>}
      {documents &&
        group(
          "Owned by you",
          documents.filter((doc) => doc.role === "owner"),
          false,
        )}
      {documents &&
        group(
          "Shared with you",
          documents.filter((doc) => doc.role !== "owner"),
          true,
        )}
    </nav>
  );
}
