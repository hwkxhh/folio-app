"use client";

import type { JSONContent } from "@tiptap/core";
import { useCallback, useEffect, useRef, useState } from "react";
import { messageOf, RequestError, send } from "./request";

export type SaveState =
  | { kind: "saved" | "pending" | "saving" }
  | { kind: "offline"; message: string }
  /** Saving has stopped and the user has to choose what to do. */
  | { kind: "blocked"; conflict: boolean; message: string };

const DELAY = 800;
const RETRY = 4000;

/**
 * Saves shortly after typing stops, one request at a time. Every save names the version it
 * started from, so the server can refuse to overwrite someone else's newer work.
 */
export function useAutosave(id: string, initialVersion: number) {
  const [state, setState] = useState<SaveState>({ kind: "saved" });
  const version = useRef(initialVersion);
  const pending = useRef<JSONContent | null>(null);
  const running = useRef<Promise<void> | null>(null);
  const blocked = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const flush = useCallback((): Promise<void> => {
    clearTimeout(timer.current);
    running.current ??= (async () => {
      while (pending.current && !blocked.current) {
        const content = pending.current;
        pending.current = null;
        setState({ kind: "saving" });
        try {
          const saved = await send<{ version: number }>(`/api/documents/${id}`, "PATCH", {
            content,
            baseVersion: version.current,
          });
          version.current = saved.version;
        } catch (error) {
          pending.current ??= content; // keep the text unless something newer was typed meanwhile
          const status = error instanceof RequestError ? error.status : 0;
          if (status >= 400 && status < 500) {
            blocked.current = true;
            setState({ kind: "blocked", conflict: status === 409, message: messageOf(error) });
          } else {
            setState({ kind: "offline", message: messageOf(error) });
            timer.current = setTimeout(flush, RETRY);
          }
          return;
        }
      }
      if (!blocked.current) setState({ kind: "saved" });
    })().finally(() => {
      running.current = null;
    });
    return running.current;
  }, [id]);

  const change = useCallback(
    (content: JSONContent) => {
      pending.current = content;
      if (blocked.current) return;
      setState((current) => (current.kind === "offline" ? current : { kind: "pending" }));
      clearTimeout(timer.current);
      timer.current = setTimeout(flush, DELAY);
    },
    [flush],
  );

  /** Continue from a version just loaded from the server, dropping unsaved text. */
  const reset = useCallback((next: number) => {
    version.current = next;
    pending.current = null;
    blocked.current = false;
    setState({ kind: "saved" });
  }, []);

  /** Saves now. False means some text is still unsaved. */
  const saveNow = useCallback(async () => {
    await flush();
    return pending.current === null;
  }, [flush]);

  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if (pending.current || running.current) event.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => {
      window.removeEventListener("beforeunload", warn);
      if (pending.current) void flush(); // leaving through a link inside the app
    };
  }, [flush]);

  /** True when the server already has everything typed here, so newer content can replace it safely. */
  const isClean = useCallback(() => !pending.current && !running.current && !blocked.current, []);
  const currentVersion = useCallback(() => version.current, []);

  return { state, change, reset, saveNow, isClean, currentVersion };
}
