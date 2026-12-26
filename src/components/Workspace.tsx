"use client";

import { EditorContent, useEditor } from "@tiptap/react";
import { ArrowLeft, Sparkles, UserPlus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { extensions, MAX_TITLE_CHARS } from "@/lib/content";
import type { FullDocument, User } from "@/lib/types";
import { AccountMenu } from "./AccountMenu";
import { AskPanel } from "./AskPanel";
import { ExportMenu } from "./ExportMenu";
import { messageOf, send } from "./request";
import { ShareDialog } from "./ShareDialog";
import { ThemeToggle } from "./ThemeToggle";
import { Toolbar } from "./Toolbar";
import { useAutosave, type SaveState } from "./useAutosave";

const STATUS: Record<SaveState["kind"], string> = {
  saved: "Saved",
  pending: "Saving…",
  saving: "Saving…",
  offline: "Not saved, retrying",
  blocked: "Not saved",
};

export function Workspace({ user, users, document: doc, aiLabel }: { user: User; users: User[]; document: FullDocument; aiLabel: string | null }) {
  const router = useRouter();
  const canEdit = doc.role !== "viewer";
  const { state, change, reset, saveNow } = useAutosave(doc.id, doc.version);
  const [panel, setPanel] = useState<"share" | "ask" | null>(null);
  const [sharedWith, setSharedWith] = useState(doc.sharedWith);
  const [error, setError] = useState("");

  const editor = useEditor({
    extensions,
    content: doc.content,
    editable: canEdit,
    immediatelyRender: false, // the server can't render the editor
    editorProps: { attributes: { class: "prose", "aria-label": "Document text", ...(canEdit ? { role: "textbox", "aria-multiline": "true" } : {}) } },
    onUpdate: ({ editor }) => change(editor.getJSON()),
  });

  async function saveAsCopy() {
    setError("");
    try {
      const { id } = await send<{ id: string }>("/api/documents", "POST", {
        title: `${doc.title.slice(0, MAX_TITLE_CHARS - 10)} (my copy)`,
        content: editor?.getJSON(),
      });
      reset(0); // the text is safe in the copy, so leaving needs no warning
      router.push(`/d/${id}`);
    } catch (cause) {
      setError(messageOf(cause));
    }
  }

  async function loadLatest() {
    setError("");
    try {
      const latest = await send<FullDocument>(`/api/documents/${doc.id}`);
      editor?.commands.setContent(latest.content, { emitUpdate: false });
      reset(latest.version);
    } catch (cause) {
      setError(messageOf(cause));
    }
  }

  return (
    <div className="workspace">
      <header className="topbar">
        <Link className="icon-button" href="/" aria-label="Back to documents" title="Back to documents"><ArrowLeft size={19} /></Link>
        <Title id={doc.id} initial={doc.title} canEdit={canEdit} onError={setError} />
        <span className={`status ${state.kind}`} role="status">{canEdit ? STATUS[state.kind] : "View only"}</span>
        <div className="topbar-end">
          {aiLabel && (
            <button className="button" aria-label="Ask" aria-pressed={panel === "ask"} onClick={() => setPanel(panel === "ask" ? null : "ask")}>
              <Sparkles size={17} /><span className="label">Ask</span>
            </button>
          )}
          <ExportMenu id={doc.id} saveNow={saveNow} onError={setError} />
          {doc.role === "owner" ? (
            <button className="button primary" onClick={() => setPanel("share")}>
              <UserPlus size={17} /><span className="label">Share{sharedWith ? ` (${sharedWith})` : ""}</span>
            </button>
          ) : (
            <span className="tag shared">Shared by {doc.ownerName}</span>
          )}
          <ThemeToggle />
          <AccountMenu user={user} users={users} beforeSwitch={saveNow} />
        </div>
      </header>

      {canEdit && editor && <Toolbar editor={editor} />}

      {state.kind === "blocked" && (
        <div className="notice" role="alert">
          <p><strong>{state.message}</strong> Your text is still here, but it can&rsquo;t be saved over this document.</p>
          <div>
            <button className="button primary" onClick={saveAsCopy}>Keep mine as a copy</button>
            {state.conflict && <button className="button" onClick={loadLatest}>Discard mine and load theirs</button>}
          </div>
        </div>
      )}
      {error && <p className="error bar" role="alert">{error}</p>}

      <div className="desk">
        <main className="sheet" onClick={(event) => event.target === event.currentTarget && editor?.commands.focus("end")}>
          {editor ? <EditorContent editor={editor} /> : <p className="muted">Opening…</p>}
        </main>
        {panel === "ask" && aiLabel && <AskPanel id={doc.id} aiLabel={aiLabel} saveNow={saveNow} onClose={() => setPanel(null)} />}
      </div>

      {panel === "share" && (
        <ShareDialog
          id={doc.id}
          user={user}
          users={users}
          onClose={(count) => {
            if (count !== null) setSharedWith(count);
            setPanel(null);
          }}
        />
      )}
    </div>
  );
}

function Title({ id, initial, canEdit, onError }: { id: string; initial: string; canEdit: boolean; onError: (message: string) => void }) {
  const [title, setTitle] = useState(initial);
  const saved = useRef(initial);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (new URLSearchParams(location.search).has("new")) {
      input.current?.select();
      history.replaceState(null, "", location.pathname);
    }
  }, []);

  useEffect(() => {
    document.title = `${title || "Untitled"} - Folio`;
  }, [title]);

  if (!canEdit) return <h1 className="title">{title}</h1>;

  async function save() {
    const next = title.trim();
    if (!next) return setTitle(saved.current); // an empty title puts the old one back
    if (next === saved.current) return;
    onError("");
    try {
      const result = await send<{ title: string }>(`/api/documents/${id}`, "PATCH", { title: next });
      saved.current = result.title;
      setTitle(result.title);
    } catch (cause) {
      onError(`The title wasn't saved. ${messageOf(cause)}`);
    }
  }

  return (
    <input
      ref={input}
      className="title"
      aria-label="Document title"
      value={title}
      maxLength={MAX_TITLE_CHARS}
      onChange={(event) => setTitle(event.target.value)}
      onBlur={save}
      onKeyDown={(event) => {
        if (event.key === "Enter") event.currentTarget.blur();
        if (event.key === "Escape") setTitle(saved.current);
      }}
    />
  );
}
