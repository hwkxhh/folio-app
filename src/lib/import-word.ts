import type { JSONContent } from "@tiptap/core";
import { parseDocument } from "htmlparser2";
import JSZip from "jszip";
import mammoth from "mammoth";
import { isSafeLink } from "./content";
import { AppError } from "./errors";

type HtmlNode = ReturnType<typeof parseDocument>["children"][number];
type Mark = NonNullable<JSONContent["marks"]>[number];

const MAX_UNPACKED = 40_000_000;
const PAGE = '<w:r><w:br w:type="page"/></w:r>';

/** Word to editor JSON. mammoth reads the file; the walker below keeps only what our editor supports. */
export async function wordToDoc(bytes: Uint8Array): Promise<JSONContent> {
  let html: string;
  try {
    const zip = await JSZip.loadAsync(bytes);
    const part = zip.file("word/document.xml");
    if (!part) throw new Error("No document inside the file");
    // A tiny zip can unpack to gigabytes, so check the declared sizes first.
    const unpacked = Object.values(zip.files).reduce(
      (sum, file) =>
        sum + ((file as unknown as { _data?: { uncompressedSize?: number } })._data?.uncompressedSize ?? 0),
      0,
    );
    if (unpacked > MAX_UNPACKED) throw new AppError(413, "too_large", "That Word file is too large once unpacked.");

    zip.file("word/document.xml", markPageBreaks(await part.async("string")));
    const result = await mammoth.convertToHtml(
      { buffer: await zip.generateAsync({ type: "nodebuffer" }) },
      {
        styleMap: ["u => u", "strike => s", "br[type='page'] => hr.page"],
        convertImage: mammoth.images.imgElement(async () => ({ src: "" })), // pictures aren't supported
      },
    );
    html = result.value;
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw new AppError(
      415,
      "not_word",
      "That file couldn't be read as a Word document. It may be damaged or locked with a password.",
    );
  }
  return { type: "doc", content: blocks(parseDocument(html, { xmlMode: true }).children, true) };
}

/** mammoth sees only one of the three ways Word starts a new page, so turn the other two into that one. */
function markPageBreaks(xml: string) {
  return xml.replace(/<w:p(?: [^>]*)?>\s*<w:pPr>((?:(?!<\/w:pPr>)[\s\S])*)<\/w:pPr>/g, (start, properties: string) => {
    if (/<w:pageBreakBefore\s*(?:w:val="(?:1|true|on)")?\s*\/>/.test(properties)) return `<w:p>${PAGE}</w:p>${start}`;
    const section = /<w:sectPr[\s>]/.test(properties) && !/<w:type w:val="continuous"/.test(properties);
    return section ? start + PAGE : start;
  });
}

const INLINE = new Set(["strong", "b", "em", "i", "u", "s", "a", "br", "sup", "sub", "span", "img"]);
const MARKS: Record<string, string> = {
  strong: "bold",
  b: "bold",
  em: "italic",
  i: "italic",
  u: "underline",
  s: "strike",
};

function blocks(nodes: HtmlNode[], top = false): JSONContent[] {
  const result: JSONContent[] = [];
  let loose: JSONContent[] = []; // text that isn't inside a paragraph, such as in a list item
  const flush = () => {
    if (loose.length) result.push({ type: "paragraph", content: loose });
    loose = [];
  };

  for (const node of nodes) {
    if (node.type === "text") {
      if (node.data.trim() || loose.length) loose.push(...inline([node], []));
      continue;
    }
    if (!("attribs" in node)) continue;
    if (INLINE.has(node.name)) {
      loose.push(...inline([node], []));
      continue;
    }
    flush();
    const heading = node.name.match(/^h([1-6])$/);
    if (heading || node.name === "p") {
      // A page break can sit in the middle of a paragraph: end the paragraph there.
      const make = (part: HtmlNode[]): JSONContent => {
        const content = inline(part, []);
        return {
          type: heading ? "heading" : "paragraph",
          ...(heading ? { attrs: { level: Math.min(3, Number(heading[1])) } } : {}),
          ...(content.length ? { content } : {}),
        };
      };
      const parts = splitAtPageBreaks(node.children as HtmlNode[]);
      parts.forEach((part, index) => {
        if (index && top) result.push({ type: "pageBreak" });
        if (parts.length === 1 || hasText(part)) result.push(make(part));
      });
    } else if (node.name === "ul" || node.name === "ol") {
      const items = (node.children as HtmlNode[]).flatMap((item) => {
        if (!("attribs" in item) || item.name !== "li") return [];
        const content = blocks(item.children as HtmlNode[]);
        if (content[0]?.type !== "paragraph") content.unshift({ type: "paragraph" });
        return [{ type: "listItem", content }];
      });
      if (items.length) result.push({ type: node.name === "ol" ? "orderedList" : "bulletList", content: items });
    } else if (node.name === "table") {
      const rows = tableRows(node.children as HtmlNode[]);
      if (rows.length) result.push({ type: "table", content: rows });
    } else if (node.name === "hr") {
      if (top) result.push({ type: "pageBreak" });
    } else {
      result.push(...blocks(node.children as HtmlNode[], top));
    }
  }
  flush();
  return result.length ? result : [{ type: "paragraph" }];
}

function tableRows(nodes: HtmlNode[]): JSONContent[] {
  return nodes.flatMap((node) => {
    if (!("attribs" in node)) return [];
    if (node.name !== "tr") return tableRows(node.children as HtmlNode[]);
    const cells = (node.children as HtmlNode[]).flatMap((cell) => {
      if (!("attribs" in cell) || (cell.name !== "td" && cell.name !== "th")) return [];
      const span = (name: string) => Math.min(100, Math.max(1, Number(cell.attribs[name]) || 1));
      return [
        {
          type: cell.name === "th" ? "tableHeader" : "tableCell",
          attrs: { colspan: span("colspan"), rowspan: span("rowspan") },
          content: blocks(cell.children as HtmlNode[]),
        },
      ];
    });
    return cells.length ? [{ type: "tableRow", content: cells }] : [];
  });
}

const isPageBreak = (node: HtmlNode) => "attribs" in node && node.name === "hr";
const hasText = (nodes: HtmlNode[]): boolean =>
  nodes.some((node) =>
    node.type === "text" ? node.data.trim() !== "" : "children" in node && hasText(node.children as HtmlNode[]),
  );

/** The break may be wrapped in bold or a link, so look inside those too. */
function splitAtPageBreaks(nodes: HtmlNode[]): HtmlNode[][] {
  const parts: HtmlNode[][] = [[]];
  for (const node of nodes) {
    if (isPageBreak(node)) parts.push([]);
    else if ("attribs" in node && node.children.length) {
      splitAtPageBreaks(node.children as HtmlNode[]).forEach((children, index) => {
        if (index) parts.push([]);
        parts.at(-1)!.push(Object.assign(Object.create(node), { children }));
      });
    } else parts.at(-1)!.push(node);
  }
  return parts;
}

function inline(nodes: HtmlNode[], marks: Mark[]): JSONContent[] {
  return nodes.flatMap((node): JSONContent[] => {
    if (node.type === "text") {
      return node.data ? [{ type: "text", text: node.data, ...(marks.length ? { marks } : {}) }] : [];
    }
    if (!("attribs" in node)) return [];
    if (node.name === "br") return [{ type: "hardBreak" }];
    let next = marks;
    const type = MARKS[node.name];
    if (type && !marks.some((mark) => mark.type === type)) next = [...marks, { type }];
    if (node.name === "a" && isSafeLink(node.attribs.href))
      next = [...marks, { type: "link", attrs: { href: node.attribs.href } }];
    return inline(node.children as HtmlNode[], next);
  });
}
