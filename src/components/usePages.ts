"use client";

import type { Editor } from "@tiptap/react";
import { useEffect } from "react";

const PAGE_HEIGHT = 1103; // A4 proportions for the 780px wide sheet
const PADDING = 64 + 80; // above and below the text, as in globals.css

/**
 * Makes each sheet between page breaks a full page. A sheet with more text than fits grows
 * instead of splitting; Word and the PDF export do the exact page layout.
 */
export function usePages(editor: Editor | null) {
  useEffect(() => {
    if (!editor) return;
    const page = editor.view.dom;
    const holder = page.parentElement!; // the editor watches its own element, so set the last value outside it

    const measure = () => {
      const breaks = [...page.querySelectorAll<HTMLElement>(":scope > .page-break")];
      let start = 64;
      for (const element of breaks) {
        const fill = parseFloat(element.style.getPropertyValue("--fill")) || 0;
        const text = element.offsetTop - 80 - fill - start;
        const next = Math.max(0, PAGE_HEIGHT - PADDING - text);
        if (Math.abs(next - fill) > 0.5) element.style.setProperty("--fill", `${next}px`);
        start = element.offsetTop + element.offsetHeight + 64;
      }
      const last = page.lastElementChild as HTMLElement | null;
      const text = last ? last.offsetTop + last.offsetHeight - start : 0;
      holder.style.setProperty("--last-fill", `${Math.max(0, PAGE_HEIGHT - PADDING - text)}px`);
    };

    // Runs when text, width, fonts or zoom change the height.
    const observer = new ResizeObserver(measure);
    observer.observe(page);
    editor.on("transaction", measure);
    measure();
    return () => {
      observer.disconnect();
      editor.off("transaction", measure);
    };
  }, [editor]);
}
