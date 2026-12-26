"use client";

import { useEffect, useRef, useState } from "react";
import { MAX_TITLE_CHARS } from "@/lib/content";
import { messageOf, send } from "./request";

/** The title in the header. It saves on Enter or when the reader clicks away. */
export function DocumentTitle({
  id,
  initial,
  canEdit,
  onSaved,
  onError,
}: {
  id: string;
  initial: string;
  canEdit: boolean;
  onSaved: (title: string) => void;
  onError: (message: string) => void;
}) {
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
