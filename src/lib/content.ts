import { getSchema, type JSONContent } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import { AppError } from "./errors";

export const MAX_CONTENT_CHARS = 1_000_000;
export const MAX_TITLE_CHARS = 120;
export const EMPTY_DOC: JSONContent = { type: "doc", content: [{ type: "paragraph" }] };

const SAFE_LINK = /^(https?:|mailto:)/i;
export const isSafeLink = (href: unknown) => typeof href === "string" && SAFE_LINK.test(href.trim());

/** Used by the browser editor AND the server check, so both accept the same documents. */
export const extensions = [
  StarterKit.configure({
    heading: { levels: [1, 2, 3] },
    link: { openOnClick: false, isAllowedUri: (url) => isSafeLink(url) },
  }),
];

const schema = getSchema(extensions);

/** Rejects anything the editor could not have produced. Never trust the browser's JSON. */
export function parseContent(input: unknown): JSONContent {
  const invalid = () => new AppError(400, "invalid_content", "The document content isn't valid.");
  if (!input || typeof input !== "object") throw invalid();
  if (JSON.stringify(input).length > MAX_CONTENT_CHARS) {
    throw new AppError(413, "too_large", "This document is too large to save.");
  }
  try {
    const node = schema.nodeFromJSON(input);
    node.check();
    if (node.type.name !== "doc") throw invalid();
    node.descendants((child) => {
      for (const mark of child.marks) {
        if (mark.type.name === "link" && !isSafeLink(mark.attrs.href)) throw invalid();
      }
    });
    return node.toJSON() as JSONContent;
  } catch {
    throw invalid();
  }
}

export function parseTitle(input: unknown): string {
  const title = typeof input === "string" ? input.trim().replace(/\s+/g, " ") : "";
  if (!title) throw new AppError(400, "invalid_title", "Give the document a title.");
  if (title.length > MAX_TITLE_CHARS) {
    throw new AppError(400, "invalid_title", `Keep the title under ${MAX_TITLE_CHARS} characters.`);
  }
  return title;
}

/** Plain text for the AI: one line per block. */
export function toPlainText(content: JSONContent): string {
  const node = schema.nodeFromJSON(content);
  return node.textBetween(0, node.content.size, "\n", " ").replace(/\n{2,}/g, "\n").trim();
}
