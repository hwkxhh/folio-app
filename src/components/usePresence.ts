"use client";

import { useEffect, useRef, useState } from "react";
import type { Presence } from "@/lib/types";
import { messageOf, RequestError, send } from "./request";

const EVERY = 4000;
const IDLE = 5 * 60_000;

/**
 * Asks every few seconds who else is here and whether there is a newer version. It stops while
 * the tab is hidden or unused, so a forgotten tab doesn't keep the database awake.
 */
export function usePresence(
  id: string,
  enabled: boolean,
  onCheck: (latest: Presence) => void,
  onLost: (message: string) => void,
) {
  const [people, setPeople] = useState<Presence["people"]>([]);
  const handlers = useRef({ onCheck, onLost });
  useEffect(() => {
    handlers.current = { onCheck, onLost };
  });

  useEffect(() => {
    if (!enabled) return;
    let stopped = false;
    let active = Date.now();
    let timer: ReturnType<typeof setTimeout>;

    async function check() {
      if (document.visibilityState === "visible" && Date.now() - active < IDLE) {
        try {
          const latest = await send<Presence>(`/api/documents/${id}/presence`, "POST");
          if (stopped) return;
          setPeople(latest.people);
          handlers.current.onCheck(latest);
        } catch (error) {
          if (stopped) return;
          setPeople([]);
          if (error instanceof RequestError && error.status >= 400 && error.status < 500) {
            handlers.current.onLost(messageOf(error));
            return; // access was removed or the session ended: asking again won't help
          }
        }
      } else {
        setPeople([]);
      }
      timer = setTimeout(check, EVERY);
    }

    const wake = () => {
      const wasIdle = Date.now() - active >= IDLE;
      active = Date.now();
      if (wasIdle) {
        clearTimeout(timer);
        void check();
      }
    };
    window.addEventListener("pointermove", wake);
    window.addEventListener("keydown", wake);
    void check();
    return () => {
      stopped = true;
      clearTimeout(timer);
      window.removeEventListener("pointermove", wake);
      window.removeEventListener("keydown", wake);
    };
  }, [id, enabled]);

  return people;
}
