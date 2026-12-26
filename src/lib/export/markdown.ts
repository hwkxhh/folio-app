import type { JSONContent } from "@tiptap/core";
import { defaultMarkdownSerializer, MarkdownSerializer } from "prosemirror-markdown";
import type { Node } from "@tiptap/pm/model";
import { schema } from "../content";

const base = defaultMarkdownSerializer;

const serializer: MarkdownSerializer = new MarkdownSerializer(
  {
    paragraph: base.nodes.paragraph,
    heading: base.nodes.heading,
    blockquote: base.nodes.blockquote,
    text: base.nodes.text,
    horizontalRule: base.nodes.horizontal_rule,
    hardBreak: base.nodes.hard_break,
    listItem: (state, node) => {
      // Skip the empty paragraph that the editor needs in front of, say, a heading in a list.
      const skip = node.childCount > 1 && node.child(0).childCount === 0;
      node.forEach((child, _, index) => {
        if (index || !skip) state.render(child, node, index);
      });
    },
    bulletList: (state, node) => state.renderList(node, "  ", () => "- "),
    orderedList: (state, node) => {
      const start = Number(node.attrs.start) || 1;
      const width = String(start + node.childCount - 1).length + 2;
      state.renderList(node, " ".repeat(width), (index) => `${start + index}. `.padStart(width));
    },
    codeBlock: (state, node) => {
      // The fence has to be longer than any run of backticks inside the code.
      const longest = Math.max(2, ...(node.textContent.match(/`+/g) ?? []).map((run) => run.length));
      const fence = "`".repeat(longest + 1);
      state.write(`${fence}${node.attrs.language ?? ""}\n`);
      state.text(node.textContent, false);
      state.ensureNewLine();
      state.write(fence);
      state.closeBlock(node);
    },
    pageBreak: (state, node) => {
      state.write("<!-- pagebreak -->");
      state.closeBlock(node);
    },
    table: (state, node) => {
      node.forEach((row, _, index) => {
        const cells: string[] = [];
        row.forEach((cell) => cells.push(tableCell(cell)));
        state.write(`| ${cells.join(" | ")} |\n`);
        if (index === 0) state.write(`|${" --- |".repeat(cells.length)}\n`);
      });
      state.closeBlock(node);
    },
  },
  {
    bold: base.marks.strong,
    italic: base.marks.em,
    link: base.marks.link,
    code: base.marks.code,
    strike: { open: "~~", close: "~~", mixable: true, expelEnclosingWhitespace: true },
    textStyle: { open: "", close: "", mixable: true }, // Markdown has no fonts or sizes
    underline: { open: "<u>", close: "</u>", mixable: true },
  },
  // Only where the text would otherwise read as an HTML tag or a code such as &copy;
  { escapeExtraCharacters: /<(?=[a-z/!?])|&(?=#?[a-z0-9]+;)/gi },
);

/** A Markdown cell must fit on one line, so line breaks become <br>. */
function tableCell(cell: Node): string {
  return serializer
    .serialize(schema.node("doc", null, cell.content), { tightLists: true })
    .trim()
    .replace(/\\?\n+/g, "<br>")
    .replace(/\|/g, "\\|");
}

export const toMarkdown = (content: JSONContent) =>
  `${serializer.serialize(schema.nodeFromJSON(content), { tightLists: true }).trimEnd()}\n`;
