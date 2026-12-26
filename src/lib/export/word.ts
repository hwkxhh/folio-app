import type { JSONContent } from "@tiptap/core";
import {
  AlignmentType,
  BorderStyle,
  Document,
  ExternalHyperlink,
  HeadingLevel,
  LevelFormat,
  Packer,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
  type IParagraphOptions,
  type ParagraphChild,
} from "docx";
import { DEFAULT_SIZES, fontByName } from "../look";

const HEADINGS = [HeadingLevel.HEADING_1, HeadingLevel.HEADING_2, HeadingLevel.HEADING_3];
const PAGE_WIDTH = 9026; // A4 between one-inch margins, in twentieths of a point
const INDENT = 500;
const MAX_LIST_LEVEL = 8; // Word's limit

type Place = { indent: number; level: number; italic?: boolean; bold?: boolean; after?: number };

export async function toWord(title: string, content: JSONContent): Promise<Buffer> {
  // Each numbered list gets its own numbering, or Word would continue counting from the previous one.
  const numbering: { reference: string; levels: object[] }[] = [];

  // A page break belongs to the paragraph after it. On its own it would leave an empty line there.
  let breakNext = false;
  function paragraph(options: IParagraphOptions) {
    const result = new Paragraph({ ...options, pageBreakBefore: breakNext });
    breakNext = false;
    return result;
  }

  function blocks(nodes: JSONContent[], place: Place): (Paragraph | Table)[] {
    return nodes.flatMap((node): (Paragraph | Table)[] => {
      const children = node.content ?? [];
      const indent = place.indent ? { left: place.indent } : undefined;
      switch (node.type) {
        case "heading":
          return [
            paragraph({ heading: HEADINGS[(node.attrs?.level ?? 1) - 1], indent, children: inline(children, place) }),
          ];
        case "blockquote":
          return blocks(children, { ...place, indent: place.indent + INDENT, italic: true });
        case "horizontalRule":
          return [paragraph({ border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: "B9C3BD", space: 1 } } })];
        case "codeBlock": {
          const lines = (children[0]?.text ?? "").split("\n");
          return [
            paragraph({
              indent,
              shading: { type: ShadingType.CLEAR, fill: "EEF2F0" },
              children: lines.map(
                (text, index) => new TextRun({ text, font: "Consolas", size: 20, break: index ? 1 : 0 }),
              ),
            }),
          ];
        }
        case "bulletList":
        case "orderedList":
          return list(node, place);
        case "pageBreak": {
          const blank = breakNext ? [paragraph({})] : []; // two breaks in a row leave an empty page
          breakNext = true;
          return blank;
        }
        case "table":
          return [table(node), new Paragraph({})]; // Word joins tables that touch
        default:
          return [
            paragraph({
              indent,
              spacing: place.after === undefined ? undefined : { after: place.after },
              children: inline(children, place),
            }),
          ];
      }
    });
  }

  function list(node: JSONContent, place: Place): (Paragraph | Table)[] {
    const level = Math.min(place.level + 1, MAX_LIST_LEVEL);
    const left = place.indent + INDENT;
    const reference = `list-${numbering.length}`;
    const ordered = node.type === "orderedList";
    numbering.push({
      reference,
      levels: [
        {
          level,
          format: ordered ? LevelFormat.DECIMAL : LevelFormat.BULLET,
          text: ordered ? `%${level + 1}.` : "\u2022",
          start: Number(node.attrs?.start) || 1,
          alignment: AlignmentType.LEFT,
          style: { paragraph: { indent: { left, hanging: 360 } } },
        },
      ],
    });
    return (node.content ?? []).flatMap((item) => {
      const [first, ...rest] = item.content ?? [];
      const options: IParagraphOptions = {
        numbering: { reference, level },
        spacing: { after: 60 },
        children: inline(first?.content ?? [], place),
      };
      return [paragraph(options), ...blocks(rest, { ...place, indent: left, level })];
    });
  }

  function table(node: JSONContent) {
    const rows = node.content ?? [];
    const columns = Math.max(
      1,
      ...rows.map((row) => (row.content ?? []).reduce((sum, cell) => sum + (cell.attrs?.colspan ?? 1), 0)),
    );
    const width = Math.floor(PAGE_WIDTH / columns);
    return new Table({
      width: { size: width * columns, type: WidthType.DXA },
      columnWidths: Array(columns).fill(width),
      rows: rows.map(
        (row, index) =>
          new TableRow({
            cantSplit: true,
            tableHeader: index === 0 && (row.content ?? []).every((cell) => cell.type === "tableHeader"),
            children: (row.content ?? []).map(
              (cell) =>
                new TableCell({
                  columnSpan: cell.attrs?.colspan ?? 1,
                  rowSpan: cell.attrs?.rowspan ?? 1,
                  width: { size: width * (cell.attrs?.colspan ?? 1), type: WidthType.DXA },
                  margins: { top: 80, bottom: 60, left: 110, right: 110 },
                  shading: cell.type === "tableHeader" ? { type: ShadingType.CLEAR, fill: "D5E6DE" } : undefined,
                  children: blocks(cell.content ?? [], {
                    indent: 0,
                    level: -1,
                    after: 0,
                    bold: cell.type === "tableHeader",
                  }),
                }),
            ),
          }),
      ),
    });
  }

  const children = blocks(content.content ?? [], { indent: 0, level: -1 });
  if (breakNext) children.push(paragraph({}));
  return Packer.toBuffer(
    new Document({
      title,
      creator: "Folio",
      styles: {
        default: {
          document: {
            run: { font: "Calibri", size: DEFAULT_SIZES[0] * 2 },
            paragraph: { spacing: { after: 140, line: 276 } },
          },
          heading1: {
            run: { size: DEFAULT_SIZES[1] * 2, bold: true, color: "1D5C49" },
            paragraph: { spacing: { before: 280, after: 120 }, keepNext: true },
          },
          heading2: {
            run: { size: DEFAULT_SIZES[2] * 2, bold: true, color: "1D5C49" },
            paragraph: { spacing: { before: 260, after: 100 }, keepNext: true },
          },
          heading3: {
            run: { size: DEFAULT_SIZES[3] * 2, bold: true, color: "1D5C49" },
            paragraph: { spacing: { before: 220, after: 80 }, keepNext: true },
          },
        },
      },
      numbering: { config: numbering as never },
      sections: [{ properties: { page: { size: { width: 11906, height: 16838 } } }, children }],
    }),
  );
}

function inline(nodes: JSONContent[], place: Place): ParagraphChild[] {
  return nodes.map((node) => {
    if (node.type === "hardBreak") return new TextRun({ break: 1 });
    const mark = (type: string) => node.marks?.find((item) => item.type === type);
    const link = mark("link");
    const look = mark("textStyle")?.attrs;
    const run = new TextRun({
      text: node.text ?? "",
      bold: mark("bold") || place.bold ? true : undefined,
      italics: mark("italic") || place.italic ? true : undefined,
      strike: mark("strike") ? true : undefined,
      underline: mark("underline") || link ? {} : undefined,
      color: link ? "1D5C49" : undefined,
      font: fontByName(look?.font)?.name,
      size: look?.size ? look.size * 2 : undefined,
      ...(mark("code") ? { font: "Consolas", shading: { type: ShadingType.CLEAR, fill: "EEF2F0" } } : {}),
    });
    return link ? new ExternalHyperlink({ link: String(link.attrs?.href), children: [run] }) : run;
  });
}
