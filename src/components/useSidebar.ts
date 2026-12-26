"use client";

import { useEffect, useState } from "react";

const KEY = "sidebar";

/** Whether the document list is open. Remembered in this browser, and closed at first on small screens. */
export function useSidebar(enabled: boolean) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!enabled) return;
    let saved: string | null = null;
    try {
      saved = localStorage.getItem(KEY);
    } catch {
      // Storage can be blocked. The screen size alone then decides.
    }
    if (window.innerWidth > 1100 && saved !== "closed") setOpen(true);
  }, [enabled]);

  function change(next: boolean) {
    setOpen(next);
    try {
      localStorage.setItem(KEY, next ? "open" : "closed");
    } catch {
      // The choice then lasts only until the next page.
    }
  }

  return [open, change] as const;
}
