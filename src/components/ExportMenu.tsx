"use client";

import { Download } from "lucide-react";
import { useState } from "react";
import { messageOf, RequestError } from "./request";
import { useMenu } from "./useMenu";

export function ExportMenu({
  id,
  saveNow,
  onError,
}: {
  id: string;
  saveNow: () => Promise<boolean>;
  onError: (message: string) => void;
}) {
  const { open, setOpen, box } = useMenu();
  const [busy, setBusy] = useState(false);

  async function download(format: "docx" | "md") {
    setOpen(false);
    setBusy(true);
    onError("");
    try {
      // The file is made from the saved copy, so an unsaved change would be missing from it.
      if (!(await saveNow())) throw new RequestError(0, "Your last change isn't saved yet, so nothing was exported.");
      const response = await fetch(`/api/documents/${id}/export?format=${format}`);
      if (!response.ok)
        throw new RequestError(
          response.status,
          (await response.json().catch(() => null))?.message ?? "The export failed. Try again.",
        );
      const name = response.headers.get("Content-Disposition")?.match(/filename\*=UTF-8''([^;]+)/)?.[1];
      const link = document.createElement("a");
      link.href = URL.createObjectURL(await response.blob());
      link.download = name ? decodeURIComponent(name) : `document.${format}`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
    } catch (cause) {
      onError(messageOf(cause));
    } finally {
      setBusy(false);
    }
  }

  function print() {
    setOpen(false);
    // Browsers suggest the page title as the PDF's file name.
    const title = document.title;
    document.title = title.replace(/ - Folio$/, "");
    window.addEventListener("afterprint", () => (document.title = title), { once: true });
    setTimeout(() => window.print()); // after the menu has closed
  }

  return (
    <div className="menu-box" ref={box}>
      <button
        className="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        aria-label="Export"
        disabled={busy}
      >
        <Download size={17} />
        <span className="label">{busy ? "Exporting…" : "Export"}</span>
      </button>
      {open && (
        <div className="menu">
          <button onClick={() => download("docx")}>Word (.docx)</button>
          <button onClick={() => download("md")}>Markdown (.md)</button>
          <button onClick={print}>PDF, using the print window</button>
        </div>
      )}
    </div>
  );
}
