"use client";

import { EditorContent, useEditor } from "@tiptap/react";
import { ArrowLeft, PanelLeft, Sparkles, UserPlus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { extensions, MAX_TITLE_CHARS } from "@/lib/content";
import type { FullDocument, Presence, User } from "@/lib/types";
import { AccountMenu } from "./AccountMenu";
import { AskPanel } from "./AskPanel";
import { Avatar } from "./Avatar";
import { ExportMenu } from "./ExportMenu";
import { messageOf, send } from "./request";
import { ShareDialog } from "./ShareDialog";
import { Sidebar } from "./Sidebar";
import { ThemeToggle } from "./ThemeToggle";
import { Toolbar } from "./Toolbar";
import { useAutosave, type SaveState } from "./useAutosave";
import { usePages } from "./usePages";
import { usePresence } from "./usePresence";
import { Zoom } from "./Zoom";

const STATUS: Record<SaveState["kind"], string> = {
  saved: "Saved",
  pending: "Saving…",
  saving: "Saving…",
  offline: "Not saved, retrying",
  blocked: "Not saved",
};

/** `user` is null for a visitor reading through a public link. */
export function Workspace({ user, users, document: doc, aiLabel }: { user: User | null; users: User[]; document: FullDocument; aiLabel: string | null }) {
  const router = useRouter();
  const canEdit = doc.role !== "viewer";
  const { state, change, reset, saveNow, isClean, currentVersion } = useAutosave(doc.id, doc.version);
  const [panel, setPanel] = useState<"share" | "ask" | null>(null);
  const [sharedWith, setSharedWith] = useState(doc.sharedWith);
  const [linkRole, setLinkRole] = useState(doc.linkRole);
  const [title, setTitle] = useState(doc.title);
  const [zoom, setZoom] = useState(100);
  const [sidebar, setSidebar] = useState(false);
  const [news, setNews] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!user) return;
    let saved: string | null = null;
    try {
      saved = localStorage.getItem("sidebar");
    } catch {
      // storage can be blocked; fall back to the screen size
    }
    if (window.innerWidth > 1100 && saved !== "closed") setSidebar(true);
  }, [user]);

  function toggleSidebar(open: boolean) {
    setSidebar(open);
    try {
      localStorage.setItem("sidebar", open ? "open" : "closed");
    } catch {
      // the choice then lasts only until the next page
    }
  }

  const editor = useEditor({
    extensions,
    content: doc.content,
    editable: canEdit,
    immediatelyRender: false, // the server can't render the editor
    editorProps: { attributes: { class: "prose", "aria-label": "Document text", ...(canEdit ? { role: "textbox", "aria-multiline": "true" } : {}) } },
    onUpdate: ({ editor }) => change(editor.getJSON()),
  });

  const people = usePresence(doc.id, user !== null, showNewer, setError);

  /** Brings in someone else's saved changes, but never over text that isn't saved yet. */
  async function showNewer(latest: Presence) {
    if (!editor || latest.version <= currentVersion() || !isClean()) return;
    try {
      const next = await send<FullDocument>(`/api/documents/${doc.id}`);
      if (!isClean() || next.version <= currentVersion()) return; // typing started while it loaded
      replaceContent(next);
      setNews(`Updated with ${next.updatedByName === user?.name ? "your changes from another tab" : `${next.updatedByName}'s changes`}`);
    } catch {
      // the next check tries again
    }
  }

  function replaceContent(next: FullDocument) {
    if (!editor) return;
    const { from, to } = editor.state.selection;
    // Kept out of undo: Ctrl+Z must not remove another person's work.
    editor.chain().setMeta("addToHistory", false).setContent(next.content, { emitUpdate: false }).run();
    const end = editor.state.doc.content.size;
    editor.commands.setTextSelection({ from: Math.min(from, end), to: Math.min(to, end) });
    reset(next.version);
  }

  useEffect(() => {
    if (!news) return;
    const timer = setTimeout(() => setNews(""), 5000);
    return () => clearTimeout(timer);
  }, [news]);

  usePages(editor);

  async function saveAsCopy() {
    setError("");
    try {
      const { id } = await send<{ id: string }>("/api/documents", "POST", {
        title: `${title.slice(0, MAX_TITLE_CHARS - 10)} (my copy)`,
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
      replaceContent(await send<FullDocument>(`/api/documents/${doc.id}`));
    } catch (cause) {
      setError(messageOf(cause));
    }
  }

  return (
    <div className="workspace">
      <header className="topbar">
        {user && (
          <>
            <Link className="icon-button" href="/" aria-label="Back to documents" title="Back to documents"><ArrowLeft size={19} /></Link>
            <button className="icon-button" aria-pressed={sidebar} aria-label="Document list" title="Document list" onClick={() => toggleSidebar(!sidebar)}><PanelLeft size={19} /></button>
          </>
        )}
        <Title id={doc.id} initial={doc.title} onSaved={setTitle} canEdit={canEdit} onError={setError} />
        <span className={`status ${state.kind}`} role="status">{(state.kind === "saved" && news) || (canEdit ? STATUS[state.kind] : "View only")}</span>
        <div className="topbar-end">
          {people.length > 0 && (
            <span className="people-here" title={`${people.map((person) => person.name).join(" and ")} also here`}>
              {people.map((person) => <Avatar key={person.id} {...person} />)}
              <span className="label">{people.length === 1 ? `${people[0].name.split(" ")[0]} is also here` : `${people.length} others here`}</span>
            </span>
          )}
          {aiLabel && (
            <button className="button" aria-label="Ask" aria-pressed={panel === "ask"} onClick={() => setPanel(panel === "ask" ? null : "ask")}>
              <Sparkles size={17} /><span className="label">Ask</span>
            </button>
          )}
          {user && <ExportMenu id={doc.id} saveNow={saveNow} onError={setError} />}
          {doc.role === "owner" ? (
            <button className="button primary" onClick={() => setPanel("share")}>
              <UserPlus size={17} /><span className="label">Share{linkRole !== "none" ? " (link on)" : sharedWith ? ` (${sharedWith})` : ""}</span>
            </button>
          ) : (
            <span className="tag shared">Shared by {doc.ownerName}</span>
          )}
          <ThemeToggle />
          {user ? (
            <AccountMenu user={user} users={users} beforeSwitch={saveNow} />
          ) : (
            <Link className="button primary" href={`/login?next=/d/${doc.id}`}>{linkRole === "editor" ? "Sign in to edit" : "Sign in"}</Link>
          )}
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
        {sidebar && <Sidebar currentId={doc.id} title={title} onClose={() => toggleSidebar(false)} />}
        <div className="stage">
          <main
            className={zoom > 100 ? "sheet zoomed" : "sheet"}
            style={{ "--zoom": zoom / 100 } as CSSProperties}
            onClick={(event) => event.target === event.currentTarget && editor?.commands.focus("end")}
          >
            {editor ? <EditorContent editor={editor} /> : <p className="muted">Opening…</p>}
          </main>
          <Zoom value={zoom} onChange={setZoom} />
        </div>
        {panel === "ask" && aiLabel && <AskPanel id={doc.id} aiLabel={aiLabel} saveNow={saveNow} onClose={() => setPanel(null)} />}
      </div>

      {panel === "share" && user && (
        <ShareDialog
          id={doc.id}
          user={user}
          users={users}
          linkRole={linkRole}
          onLinkRole={setLinkRole}
          onClose={(count) => {
            if (count !== null) setSharedWith(count);
            setPanel(null);
          }}
        />
      )}
    </div>
  );
}

function Title({ id, initial, onSaved, canEdit, onError }: { id: string; initial: string; onSaved: (title: string) => void; canEdit: boolean; onError: (message: string) => void }) {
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
      onSaved(result.title);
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
