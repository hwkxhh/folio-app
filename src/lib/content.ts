import { getSchema, type JSONContent } from "@tiptap/core";
import { TableKit } from "@tiptap/extension-table";
import { TextStyle } from "@tiptap/extension-text-style";
import StarterKit from "@tiptap/starter-kit";
import { AppError } from "./errors";
import { fontByName, isFontSize, PageBreak, PageBreakShortcut, TextLook } from "./look";

export const MAX_CONTENT_BYTES = 3_500_000; // Vercel refuses requests above 4.5 MB
const MAX_DEPTH = 100;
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
  TableKit.configure({ table: { resizable: false, renderWrapper: true } }),
  TextStyle,
  TextLook,
  PageBreak,
  PageBreakShortcut,
];

export const schema = getSchema(extensions);

/** Postgres can't store NUL or half of an emoji, so show the standard "unknown character" sign instead. */
const storable = (text: string) => text.replaceAll("\0", "\uFFFD").toWellFormed();

function depth(node: JSONContent): number {
  return 1 + Math.max(0, ...(node.content ?? []).map(depth));
}

/** Rejects anything the editor could not have produced. Never trust the browser's JSON. */
export function parseContent(input: unknown): JSONContent {
  const invalid = () => new AppError(400, "invalid_content", "The document content isn't valid.");
  if (!input || typeof input !== "object") throw invalid();
  try {
    const text = JSON.stringify(input);
    if (new TextEncoder().encode(text).length > MAX_CONTENT_BYTES) {
      throw new AppError(413, "too_large", "This document is too large to save.");
    }
    const clean = JSON.parse(text, (_, value) => (typeof value === "string" ? storable(value) : value));
    if (depth(clean) > MAX_DEPTH)
      throw new AppError(400, "too_nested", "This document has too many levels inside each other.");
    const node = schema.nodeFromJSON(clean);
    node.check();
    if (node.type.name !== "doc") throw invalid();
    node.descendants((child) => {
      for (const mark of child.marks) {
        if (mark.type.name === "link" && !isSafeLink(mark.attrs.href)) throw invalid();
        if (mark.type.name === "textStyle") {
          const { font, size } = mark.attrs;
          if ((font !== null && !fontByName(font)) || (size !== null && !isFontSize(size))) throw invalid();
        }
      }
    });
    return node.toJSON() as JSONContent;
  } catch (error) {
    throw error instanceof AppError ? error : invalid(); // also covers nesting deep enough to exhaust the stack
  }
}

export function parseTitle(input: unknown): string {
  const title = typeof input === "string" ? storable(input).trim().replace(/\s+/g, " ") : "";
  if (!title) throw new AppError(400, "invalid_title", "Give the document a title.");
  if (title.length > MAX_TITLE_CHARS) {
    throw new AppError(400, "invalid_title", `Keep the title under ${MAX_TITLE_CHARS} characters.`);
  }
  return title;
}

/** Plain text for the AI: one line per block, and one line per table row so its cells stay together. */
export function toPlainText(content: JSONContent): string {
  const lines: string[] = [];
  schema.nodeFromJSON(content).descendants((node) => {
    if (node.type.name === "tableRow") {
      const cells: string[] = [];
      node.forEach((cell) => cells.push(cell.textBetween(0, cell.content.size, " ", " ").trim()));
      lines.push(cells.join(" | "));
      return false;
    }
    if (!node.isTextblock) return true;
    lines.push(node.textBetween(0, node.content.size, "\n", "\n"));
    return false;
  });
  return lines
    .filter((line) => line.trim())
    .join("\n")
    .trim();
}
