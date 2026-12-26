import { MAX_TITLE_CHARS, parseContent } from "./content";
import { AppError } from "./errors";
import { markdownToDoc, textToDoc } from "./markdown";

export const MAX_UPLOAD_BYTES = 500_000;

/** Windows Notepad can save "Unicode" files, which are UTF-16 and start with a two-byte mark. */
function encodingOf(bytes: Uint8Array) {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return "utf-16le";
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return "utf-16be";
  return "utf-8";
}

export function importFile(name: string, bytes: Uint8Array) {
  const extension = name.toLowerCase().match(/\.([a-z0-9]+)$/)?.[1];
  if (extension !== "txt" && extension !== "md") {
    throw new AppError(415, "unsupported_file", "Only .txt and .md files can be imported.");
  }
  if (bytes.byteLength > MAX_UPLOAD_BYTES) {
    throw new AppError(413, "too_large", "That file is over the 500 KB limit.");
  }

  let text: string;
  try {
    text = new TextDecoder(encodingOf(bytes), { fatal: true }).decode(bytes);
  } catch {
    throw new AppError(415, "not_text", "That file isn't readable text. Save it as UTF-8 and try again.");
  }
  // A renamed binary can still decode, but real text has no NUL characters (and Postgres rejects them).
  if (text.includes("\0")) throw new AppError(415, "not_text", "That file isn't a text file.");
  if (!text.trim()) throw new AppError(400, "empty_file", "That file is empty.");

  const title = name.replace(/\.[^.]+$/, "").replace(/[\s_-]+/g, " ").trim().slice(0, MAX_TITLE_CHARS);
  return {
    title: title || "Imported document",
    content: parseContent(extension === "md" ? readMarkdown(text) : textToDoc(text)),
  };
}

function readMarkdown(text: string) {
  try {
    return markdownToDoc(text);
  } catch (error) {
    // Thousands of nested quotes or lists exhaust the stack. No real document does that.
    if (error instanceof RangeError) throw new AppError(400, "too_nested", "That file has too many levels inside each other.");
    throw error;
  }
}
