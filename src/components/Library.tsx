"use client";

import { FileText, Plus, Trash2, Upload } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { DocumentSummary, User } from "@/lib/types";
import { AccountMenu } from "./AccountMenu";
import { messageOf, send } from "./request";
import { ThemeToggle } from "./ThemeToggle";

export function Library({ user, users, documents }: { user: User; users: User[]; documents: DocumentSummary[] }) {
  const router = useRouter();
  const picker = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const owned = documents.filter((doc) => doc.role === "owner");
  const shared = documents.filter((doc) => doc.role !== "owner");

  // Coming back from the editor can show a cached list, so ask for the current one.
  useEffect(() => router.refresh(), [router]);

  async function run(label: string, action: () => Promise<void>) {
    setBusy(label);
    setError("");
    try {
      await action();
    } catch (cause) {
      setError(messageOf(cause));
      setBusy("");
    }
  }

  const create = () =>
    run("create", async () => {
      const { id } = await send<{ id: string }>("/api/documents", "POST", {});
      router.push(`/d/${id}?new=1`);
    });

  const importFile = (file: File) =>
    run("import", async () => {
      const form = new FormData();
      form.append("file", file);
      const { id } = await send<{ id: string }>("/api/import", "POST", form);
      router.push(`/d/${id}`);
    });

  const remove = (doc: DocumentSummary) => {
    const others = doc.sharedWith ? " People you shared it with will lose it too." : "";
    if (!confirm(`Delete "${doc.title}"? This can't be undone.${others}`)) return;
    run("delete", async () => {
      await send(`/api/documents/${doc.id}`, "DELETE");
      router.refresh();
      setBusy("");
    });
  };

  return (
    <>
      <header className="topbar">
        <span className="wordmark">Folio</span>
        <div className="topbar-end">
          <ThemeToggle />
          <AccountMenu user={user} users={users} />
        </div>
      </header>
      <main className="library">
        <div className="library-head">
          <h1>Documents</h1>
          <div className="library-actions">
            <button className="button" onClick={() => picker.current?.click()} disabled={!!busy}>
              <Upload size={17} />
              {busy === "import" ? "Importing…" : "Import file"}
            </button>
            <button className="button primary" onClick={create} disabled={!!busy}>
              <Plus size={17} />
              {busy === "create" ? "Creating…" : "New document"}
            </button>
          </div>
          <p className="muted small">
            Import a .docx or .pdf file (up to 4 MB), or .md or .txt (up to 500 KB), as a new document.
          </p>
          <input
            ref={picker}
            type="file"
            accept=".docx,.pdf,.md,.txt"
            hidden
            aria-label="Import a file"
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = ""; // so the same file can be chosen again
              if (file) importFile(file);
            }}
          />
        </div>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}

        <section aria-labelledby="owned">
          <h2 id="owned">
            Owned by you <span className="count">{owned.length}</span>
          </h2>
          {owned.length ? (
            <ul className="doc-list">
              {owned.map((doc) => (
                <Row key={doc.id} doc={doc} user={user}>
                  <span className="tag">{doc.sharedWith ? `Shared with ${doc.sharedWith}` : "Private"}</span>
                  <button
                    className="icon-button"
                    onClick={() => remove(doc)}
                    disabled={!!busy}
                    aria-label={`Delete ${doc.title}`}
                    title="Delete"
                  >
                    <Trash2 size={17} />
                  </button>
                </Row>
              ))}
            </ul>
          ) : (
            <p className="empty">
              You haven&rsquo;t written anything yet. Start a new document, or import a file you already have.
            </p>
          )}
        </section>

        <section aria-labelledby="shared">
          <h2 id="shared">
            Shared with you <span className="count">{shared.length}</span>
          </h2>
          {shared.length ? (
            <ul className="doc-list shared">
              {shared.map((doc) => (
                <Row key={doc.id} doc={doc} user={user}>
                  <span className="tag shared">{doc.role === "editor" ? "Can edit" : "View only"}</span>
                </Row>
              ))}
            </ul>
          ) : (
            <p className="empty">Documents other people share with you will appear here.</p>
          )}
        </section>
      </main>
    </>
  );
}

function Row({ doc, user, children }: { doc: DocumentSummary; user: User; children: React.ReactNode }) {
  const editor = doc.updatedByName === user.name ? "you" : doc.updatedByName;
  return (
    <li>
      <FileText size={20} className="doc-icon" aria-hidden="true" />
      <div className="doc-main">
        <Link href={`/d/${doc.id}`}>{doc.title}</Link>
        <small>
          {doc.role !== "owner" && `Owned by ${doc.ownerName}. `}Edited <When iso={doc.updatedAt} /> by {editor}
        </small>
      </div>
      <div className="doc-end">{children}</div>
    </li>
  );
}

function When({ iso }: { iso: string }) {
  // Filled in after load: the server doesn't know the reader's time zone.
  const [text, setText] = useState("");
  useEffect(() => {
    const minutes = Math.round((Date.now() - Date.parse(iso)) / 60_000);
    setText(
      minutes < 1
        ? "just now"
        : minutes < 60
          ? `${minutes} min ago`
          : new Date(iso).toLocaleString(undefined, {
              day: "numeric",
              month: "short",
              hour: "numeric",
              minute: "2-digit",
            }),
    );
  }, [iso]);
  return <time dateTime={iso}>{text}</time>;
}
