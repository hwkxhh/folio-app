import { MAX_TITLE_CHARS, parseContent } from "./content";
import { AppError } from "./errors";
import { markdownToDoc, textToDoc } from "./markdown";

const MAX_TEXT_BYTES = 500_000;
const MAX_FILE_BYTES = 4_000_000; // Vercel refuses requests above 4.5 MB

/** Windows Notepad can save "Unicode" files, which are UTF-16 and start with a two-byte mark. */
function encodingOf(bytes: Uint8Array) {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return "utf-16le";
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return "utf-16be";
  return "utf-8";
}

const extensionOf = (name: string) => name.toLowerCase().match(/\.([a-z0-9]+)$/)?.[1];

function titleFrom(name: string) {
  return (
    name
      .replace(/\.[^.]+$/, "")
      .replace(/[\s_-]+/g, " ")
      .trim()
      .slice(0, MAX_TITLE_CHARS) || "Imported document"
  );
}

/** Any file the app accepts. The Word and PDF readers are large, so they load only when needed. */
export async function importUpload(name: string, bytes: Uint8Array) {
  const extension = extensionOf(name);
  if (extension !== "docx" && extension !== "pdf") return importFile(name, bytes);
  if (bytes.byteLength > MAX_FILE_BYTES) throw new AppError(413, "too_large", "That file is over the 4 MB limit.");
  const content =
    extension === "docx"
      ? await (await import("./import-word")).wordToDoc(bytes)
      : await (await import("./import-pdf")).pdfToDoc(bytes);
  return { title: titleFrom(name), content: parseContent(content) };
}

/** .txt and .md files. */
export function importFile(name: string, bytes: Uint8Array) {
  const extension = extensionOf(name);
  if (extension !== "txt" && extension !== "md") {
    throw new AppError(415, "unsupported_file", "Only .docx, .pdf, .md and .txt files can be imported.");
  }
  if (bytes.byteLength > MAX_TEXT_BYTES) {
    throw new AppError(413, "too_large", "Text files can be up to 500 KB.");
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

  return {
    title: titleFrom(name),
    content: parseContent(extension === "md" ? readMarkdown(text) : textToDoc(text)),
  };
}

function readMarkdown(text: string) {
  try {
    return markdownToDoc(text);
  } catch (error) {
    // Thousands of nested quotes or lists exhaust the stack. No real document does that.
    if (error instanceof RangeError)
      throw new AppError(400, "too_nested", "That file has too many levels inside each other.");
    throw error;
  }
}
