import type { JSONContent } from "@tiptap/core";
import { getDocumentProxy } from "unpdf";
import { AppError } from "./errors";

const MAX_PAGES = 100;

interface Line {
  text: string;
  size: number;
  y: number;
  /** Where the text stops, from the left edge of the page. */
  end: number;
}

/**
 * PDF to editor JSON. A PDF stores positioned letters, not paragraphs or tables, so this
 * rebuilds paragraphs, headings and lists from sizes and gaps, and keeps each page separate.
 */
export async function pdfToDoc(bytes: Uint8Array): Promise<JSONContent> {
  let pages: Line[][];
  try {
    const pdf = await getDocumentProxy(new Uint8Array(bytes)); // the reader takes over its copy
    if (pdf.numPages > MAX_PAGES)
      throw new AppError(413, "too_large", `Only PDFs of up to ${MAX_PAGES} pages can be imported.`);
    pages = [];
    for (let number = 1; number <= pdf.numPages; number++) {
      const { items } = await (await pdf.getPage(number)).getTextContent();
      pages.push(toLines(items as PdfItem[]));
    }
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw new AppError(
      415,
      "not_pdf",
      "That file couldn't be read as a PDF. It may be damaged or locked with a password.",
    );
  }
  if (!pages.some((lines) => lines.length)) {
    throw new AppError(415, "no_text", "That PDF has no readable text. It's probably a scan or a picture.");
  }

  const body = commonSize(pages.flat());
  const content = pages.flatMap((lines, index) => [
    ...(index ? [{ type: "pageBreak" }] : []),
    ...toBlocks(lines, body),
  ]);
  if (content.at(-1)?.type === "pageBreak") content.push({ type: "paragraph" });
  return { type: "doc", content };
}

type PdfItem = { str?: string; transform: number[]; width: number; height: number };

function toLines(items: PdfItem[]): Line[] {
  const lines: Line[] = [];
  for (const item of items) {
    if (!item.str) continue;
    const [, , , , x, y] = item.transform;
    const size = Math.hypot(item.transform[2], item.transform[3]) || item.height;
    const last = lines.at(-1);
    if (last && Math.abs(last.y - y) < size * 0.5) {
      const gap = x - last.end;
      // A wide gap usually separates table columns.
      const joint =
        gap > size * 1.8
          ? " | "
          : gap > size * 0.15 && !last.text.endsWith(" ") && !item.str.startsWith(" ")
            ? " "
            : "";
      last.text += (item.str.trim() ? joint : "") + item.str;
      if (item.str.trim()) last.size = Math.max(last.size, size);
      last.end = Math.max(last.end, x + (item.str.trim() ? item.width : 0));
    } else if (item.str.trim()) {
      lines.push({ text: item.str, size, y, end: x + item.width });
    }
  }
  return lines.map((line) => ({ ...line, text: line.text.replace(/\s+/g, " ").trim() }));
}

/** The size used for the most letters is the body text. */
function commonSize(lines: Line[]): number {
  const letters = new Map<number, number>();
  for (const line of lines)
    letters.set(Math.round(line.size), (letters.get(Math.round(line.size)) ?? 0) + line.text.length);
  return [...letters].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 12;
}

const BULLET = /^[\u2022\u25cf\u25aa\u25e6\u2023\u00b7]\s*/;
const NUMBER = /^\d{1,3}[.)]\s+/;

function toBlocks(lines: Line[], body: number): JSONContent[] {
  const result: JSONContent[] = [];
  let open: { node: JSONContent; line: Line } | null = null; // the text that the next line may continue
  const right = Math.max(0, ...lines.map((line) => line.end));
  const textNode = (text: string) => [{ type: "text", text }];

  for (const line of lines) {
    const gap = open ? open.line.y - line.y : Infinity;
    const level = line.size >= body * 1.7 ? 1 : line.size >= body * 1.3 ? 2 : line.size >= body * 1.12 ? 3 : 0;
    const list = level ? null : BULLET.test(line.text) ? "bulletList" : NUMBER.test(line.text) ? "orderedList" : null;
    // If the next word would have fitted on the line above, the writer ended that line on purpose.
    const firstWord = line.text.split(" ")[0].length * line.size * 0.55;
    const endedEarly = open !== null && open.line.end + firstWord < right - line.size * 1.5;
    const continues: boolean =
      open !== null &&
      !list &&
      !endedEarly &&
      gap > 0 &&
      gap < line.size * 1.75 &&
      Math.abs(open.line.size - line.size) < 1 &&
      !line.text.includes(" | ") &&
      !open.line.text.includes(" | ");

    if (continues && open) {
      const text = open.node.content![0];
      // "low-" then "income": joined without a space. Most hyphens at a line end belong to the word.
      text.text += (/[a-z]-$/.test(text.text!) ? "" : " ") + line.text;
      open.line = line;
      continue;
    }

    const node: JSONContent = level
      ? { type: "heading", attrs: { level }, content: textNode(line.text) }
      : { type: "paragraph", content: textNode(line.text) };
    if (list) {
      const text = line.text.replace(list === "bulletList" ? BULLET : NUMBER, "") || "\u2022";
      node.content = textNode(text);
      const item = { type: "listItem", content: [node] };
      const previous = result.at(-1);
      if (previous?.type === list) previous.content!.push(item);
      else
        result.push({
          type: list,
          ...(list === "orderedList" ? { attrs: { start: parseInt(line.text, 10) } } : {}),
          content: [item],
        });
    } else {
      result.push(node);
    }
    open = { node, line };
  }
  return result.length ? result : [{ type: "paragraph" }];
}
