"use client";

import { EditorContent, useEditor } from "@tiptap/react";
import { ArrowLeft, PanelLeft, Sparkles, UserPlus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type CSSProperties } from "react";
import { extensions, MAX_TITLE_CHARS } from "@/lib/content";
import type { FullDocument, User } from "@/lib/types";
import { AccountMenu } from "./AccountMenu";
import { AskPanel } from "./AskPanel";
import { DocumentTitle } from "./DocumentTitle";
import { ExportMenu } from "./ExportMenu";
import { messageOf, send } from "./request";
import { PeopleHere } from "./PeopleHere";
import { ShareDialog } from "./ShareDialog";
import { Sidebar } from "./Sidebar";
import { ThemeToggle } from "./ThemeToggle";
import { Toolbar } from "./Toolbar";
import { useAutosave, type SaveState } from "./useAutosave";
import { usePages } from "./usePages";
import { useSharedUpdates } from "./useSharedUpdates";
import { useSidebar } from "./useSidebar";
import { Zoom } from "./Zoom";

const STATUS: Record<SaveState["kind"], string> = {
  saved: "Saved",
  pending: "Saving…",
  saving: "Saving…",
  offline: "Not saved, retrying",
  blocked: "Not saved",
};

/** `user` is null for a visitor reading through a public link. */
export function Workspace({
  user,
  users,
  document: doc,
  aiLabel,
}: {
  user: User | null;
  users: User[];
  document: FullDocument;
  aiLabel: string | null;
}) {
  const router = useRouter();
  const canEdit = doc.role !== "viewer";
  const autosave = useAutosave(doc.id, doc.version);
  const { state, change, reset, saveNow } = autosave;
  const [panel, setPanel] = useState<"share" | "ask" | null>(null);
  const [sharedWith, setSharedWith] = useState(doc.sharedWith);
  const [linkRole, setLinkRole] = useState(doc.linkRole);
  const [title, setTitle] = useState(doc.title);
  const [zoom, setZoom] = useState(100);
  const [sidebar, toggleSidebar] = useSidebar(user !== null);
  const [error, setError] = useState("");

  const editor = useEditor({
    extensions,
    content: doc.content,
    editable: canEdit,
    immediatelyRender: false, // the server can't render the editor
    editorProps: {
      attributes: {
        class: "prose",
        "aria-label": "Document text",
        ...(canEdit ? { role: "textbox", "aria-multiline": "true" } : {}),
      },
    },
    onUpdate: ({ editor }) => change(editor.getJSON()),
  });

  const { people, news, loadLatest } = useSharedUpdates({ id: doc.id, user, editor, autosave, onError: setError });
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

  const status = (state.kind === "saved" && news) || (canEdit ? STATUS[state.kind] : "View only");
  const shareLabel = linkRole !== "none" ? "Share (link on)" : sharedWith ? `Share (${sharedWith})` : "Share";

  return (
    <div className="workspace">
      <header className="topbar">
        {user && (
          <>
            <Link className="icon-button" href="/" aria-label="Back to documents" title="Back to documents">
              <ArrowLeft size={19} />
            </Link>
            <button
              className="icon-button"
              aria-pressed={sidebar}
              aria-label="Document list"
              title="Document list"
              onClick={() => toggleSidebar(!sidebar)}
            >
              <PanelLeft size={19} />
            </button>
          </>
        )}
        <DocumentTitle id={doc.id} initial={doc.title} onSaved={setTitle} canEdit={canEdit} onError={setError} />
        <span className={`status ${state.kind}`} role="status">
          {status}
        </span>
        <div className="topbar-end">
          <PeopleHere people={people} />
          {aiLabel && (
            <button
              className="button"
              aria-label="Ask"
              aria-pressed={panel === "ask"}
              onClick={() => setPanel(panel === "ask" ? null : "ask")}
            >
              <Sparkles size={17} />
              <span className="label">Ask</span>
            </button>
          )}
          {user && <ExportMenu id={doc.id} saveNow={saveNow} onError={setError} />}
          {doc.role === "owner" ? (
            <button className="button primary" onClick={() => setPanel("share")}>
              <UserPlus size={17} />
              <span className="label">{shareLabel}</span>
            </button>
          ) : (
            <span className="tag shared">Shared by {doc.ownerName}</span>
          )}
          <ThemeToggle />
          {user ? (
            <AccountMenu user={user} users={users} beforeSwitch={saveNow} />
          ) : (
            <Link className="button primary" href={`/login?next=/d/${doc.id}`}>
              {linkRole === "editor" ? "Sign in to edit" : "Sign in"}
            </Link>
          )}
        </div>
      </header>

      {canEdit && editor && <Toolbar editor={editor} />}

      {state.kind === "blocked" && (
        <div className="notice" role="alert">
          <p>
            <strong>{state.message}</strong> Your text is still here, but it can&rsquo;t be saved over this document.
          </p>
          <div>
            <button className="button primary" onClick={saveAsCopy}>
              Keep mine as a copy
            </button>
            {state.conflict && (
              <button className="button" onClick={loadLatest}>
                Discard mine and load theirs
              </button>
            )}
          </div>
        </div>
      )}
      {error && (
        <p className="error bar" role="alert">
          {error}
        </p>
      )}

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
        {panel === "ask" && aiLabel && (
          <AskPanel id={doc.id} aiLabel={aiLabel} saveNow={saveNow} onClose={() => setPanel(null)} />
        )}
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
