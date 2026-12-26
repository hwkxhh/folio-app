"use client";

import type { Editor } from "@tiptap/react";
import { useEffect, useState } from "react";
import type { FullDocument, Presence, User } from "@/lib/types";
import { messageOf, send } from "./request";
import type { useAutosave } from "./useAutosave";
import { usePresence } from "./usePresence";

/** Shows who else is here and brings in their saved changes, but never over text that isn't saved yet. */
export function useSharedUpdates({
  id,
  user,
  editor,
  autosave,
  onError,
}: {
  id: string;
  user: User | null;
  editor: Editor | null;
  autosave: ReturnType<typeof useAutosave>;
  onError: (message: string) => void;
}) {
  const { isClean, currentVersion, reset } = autosave;
  const [news, setNews] = useState("");
  const people = usePresence(id, user !== null, showNewer, onError);

  useEffect(() => {
    if (!news) return;
    const timer = setTimeout(() => setNews(""), 5000);
    return () => clearTimeout(timer);
  }, [news]);

  async function showNewer(latest: Presence) {
    if (!editor || latest.version <= currentVersion() || !isClean()) return;
    try {
      const next = await send<FullDocument>(`/api/documents/${id}`);
      if (!isClean() || next.version <= currentVersion()) return; // typing started while it loaded
      replaceContent(next);
      const author =
        next.updatedByName === user?.name ? "your changes from another tab" : `${next.updatedByName}'s changes`;
      setNews(`Updated with ${author}`);
    } catch {
      // The next check tries again.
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

  /** Drops unsaved text and loads the saved version. Used only when the user chooses it. */
  async function loadLatest() {
    onError("");
    try {
      replaceContent(await send<FullDocument>(`/api/documents/${id}`));
    } catch (cause) {
      onError(messageOf(cause));
    }
  }

  return { people, news, loadLatest };
}
