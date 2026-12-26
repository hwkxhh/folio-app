import { Extension, Node, type Editor } from "@tiptap/core";

/** Each stack ends with something every device has, because phones lack most of these fonts. */
export const FONTS = [
  { name: "Arial", css: "Arial, Helvetica, sans-serif" },
  { name: "Calibri", css: "Calibri, Carlito, sans-serif" },
  { name: "Cambria", css: "Cambria, Caladea, serif" },
  { name: "Courier New", css: "'Courier New', Courier, monospace" },
  { name: "Garamond", css: "Garamond, 'EB Garamond', serif" },
  { name: "Georgia", css: "Georgia, serif" },
  { name: "Tahoma", css: "Tahoma, Geneva, sans-serif" },
  { name: "Times New Roman", css: "'Times New Roman', Times, serif" },
  { name: "Trebuchet MS", css: "'Trebuchet MS', sans-serif" },
  { name: "Verdana", css: "Verdana, Geneva, sans-serif" },
];
export const MIN_SIZE = 8;
export const MAX_SIZE = 96;
/** Points, matching globals.css and the Word export. Index 0 is body text. */
export const DEFAULT_SIZES = [12, 24, 18, 14];

export const fontByName = (name: unknown) => FONTS.find((font) => font.name === name);
export const isFontSize = (size: unknown) => typeof size === "number" && size >= MIN_SIZE && size <= MAX_SIZE;

/** Pasted text can carry any font or size. Keep the ones we offer and drop the rest. */
function readFont(element: HTMLElement) {
  const first = element.style.fontFamily.split(",")[0].replace(/["']/g, "").trim().toLowerCase();
  return FONTS.find((font) => font.name.toLowerCase() === first)?.name ?? null;
}

function readSize(element: HTMLElement) {
  const [, number, unit] = element.style.fontSize.match(/^([\d.]+)(pt|px)$/) ?? [];
  if (!number) return null;
  return Math.min(MAX_SIZE, Math.max(MIN_SIZE, Math.round(Number(number) * (unit === "px" ? 0.75 : 1))));
}

/** Font and size, stored on TipTap's textStyle mark as a font name and a number of points. */
export const TextLook = Extension.create({
  name: "textLook",
  addGlobalAttributes() {
    return [
      {
        types: ["textStyle"],
        attributes: {
          font: {
            default: null,
            parseHTML: readFont,
            renderHTML: ({ font }) => (fontByName(font) ? { style: `font-family: ${fontByName(font)!.css}` } : {}),
          },
          size: {
            default: null,
            parseHTML: readSize,
            renderHTML: ({ size }) => (isFontSize(size) ? { style: `font-size: ${size}pt` } : {}),
          },
        },
      },
    ];
  },
});

/**
 * Puts a break in front of the cursor, so typing continues on the new page. Works only between
 * paragraphs: a page can't break inside a list, a quote or a table cell.
 */
export function insertPageBreak(editor: Editor): boolean {
  const { $from } = editor.state.selection;
  if ($from.depth !== 1) return false;
  const chain = editor.chain().focus();
  if ($from.parentOffset > 0) chain.splitBlock();
  return chain
    .command(({ tr }) => {
      tr.insert(tr.selection.$from.before(1), editor.schema.nodes.pageBreak.create());
      return true;
    })
    .run();
}

export const PageBreak = Node.create({
  name: "pageBreak",
  group: "block",
  atom: true,
  parseHTML: () => [{ tag: "div[data-page-break]" }],
  renderHTML: () => ["div", { "data-page-break": "", class: "page-break" }],
  // usePages sets the spacing on this element, which must not count as an edit.
  addNodeView() {
    return () => {
      const dom = document.createElement("div");
      dom.className = "page-break";
      dom.contentEditable = "false";
      dom.append(document.createElement("span"));
      return { dom, ignoreMutation: () => true };
    };
  },
});

// Separate from the node: a high priority there would make a page break the editor's default block.
export const PageBreakShortcut = Extension.create({
  name: "pageBreakShortcut",
  priority: 1001, // Ctrl+Enter must reach this before the line break extension
  addKeyboardShortcuts() {
    return { "Mod-Enter": ({ editor }) => insertPageBreak(editor) };
  },
});
