import type { JSONContent } from "@tiptap/core";
import { decodeHTML } from "entities";
import { marked, type Token, type Tokens } from "marked";
import { isSafeLink } from "./content";

type Mark = NonNullable<JSONContent["marks"]>[number];

/**
 * Markdown to editor JSON, straight from the parser's tokens. HTML is never rendered on
 * the way, so tags inside an uploaded file stay as visible text and cannot run.
 */
export function markdownToDoc(source: string): JSONContent {
  // Settings that some tools put above the text ("front matter"). Keep them, but not as a heading.
  const settings = source.match(/^---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/);
  const content = [
    ...(settings?.[1].trim() ? [{ type: "codeBlock", content: [{ type: "text", text: settings[1] }] }] : []),
    ...blocks(marked.lexer(settings ? source.slice(settings[0].length) : source)),
  ];
  return { type: "doc", content: content.length ? content : [{ type: "paragraph" }] };
}

/** Plain text: a blank line starts a paragraph, a single line break stays a line break. */
export function textToDoc(source: string): JSONContent {
  const content = source
    .replace(/\r\n?/g, "\n")
    .split(/\n{2,}/)
    .map((part) => part.replace(/^\n+|\n+$/g, ""))
    .filter((part) => part.trim())
    .map((part) => paragraph(withBreaks(part, [])));
  return { type: "doc", content: content.length ? content : [{ type: "paragraph" }] };
}

const paragraph = (content: JSONContent[]): JSONContent =>
  content.length ? { type: "paragraph", content } : { type: "paragraph" };

function withBreaks(text: string, marks: Mark[]): JSONContent[] {
  return text
    .split("\n")
    .flatMap((line, index) => [
      ...(index ? [{ type: "hardBreak" }] : []),
      ...(line ? [{ type: "text", text: line, ...(marks.length ? { marks } : {}) }] : []),
    ]);
}

function blocks(tokens: Token[]): JSONContent[] {
  return tokens.flatMap((token): JSONContent[] => {
    switch (token.type) {
      case "space":
      case "def":
        return [];
      case "heading":
        return [{ type: "heading", attrs: { level: Math.min(token.depth, 3) }, content: inline(token.tokens ?? []) }];
      case "hr":
        return [{ type: "horizontalRule" }];
      case "code":
        return [{ type: "codeBlock", ...(token.text ? { content: [{ type: "text", text: token.text }] } : {}) }];
      case "blockquote": {
        const inner = blocks(token.tokens ?? []);
        return [{ type: "blockquote", content: inner.length ? inner : [paragraph([])] }];
      }
      case "list":
        return [list(token as Tokens.List)];
      case "html":
        if (/^<!--\s*pagebreak\s*-->\s*$/i.test(token.raw)) return [{ type: "pageBreak" }];
        return [paragraph(withBreaks(token.raw.trim(), []))];
      case "table":
        return [table(token as Tokens.Table)];
      default: {
        let tokens = "tokens" in token ? token.tokens : undefined;
        // Markdown joins neighbouring lines, which ruins a block such as "Donor: X" above "Date: Y".
        const lines = token.type === "paragraph" ? token.text.split("\n") : [];
        const joined = lines.length > 1 && !tokens?.some((child: Token) => child.type === "br");
        if (joined && lines.every((line: string) => /^[^\s:][^:]{0,40}:\s/.test(line))) {
          tokens = marked
            .lexer(lines.map((line: string) => line.trim()).join("  \n"))
            .flatMap((t) => ("tokens" in t && t.tokens) || []);
        }
        const content = tokens ? inline(tokens) : withBreaks(token.raw.trim(), []);
        return content.length ? [paragraph(content)] : [];
      }
    }
  });
}

function table(token: Tokens.Table): JSONContent {
  const row = (cells: Tokens.TableCell[], type: "tableHeader" | "tableCell"): JSONContent => ({
    type: "tableRow",
    content: cells.map((cell) => ({ type, content: [paragraph(inline(cell.tokens))] })),
  });
  return {
    type: "table",
    content: [row(token.header, "tableHeader"), ...token.rows.map((cells) => row(cells, "tableCell"))],
  };
}

function list(token: Tokens.List): JSONContent {
  const items = token.items.map((item) => {
    const content = blocks(item.tokens.filter((child) => child.type !== "checkbox"));
    // The editor requires a list item to begin with a paragraph.
    if (content[0]?.type !== "paragraph") content.unshift(paragraph([]));
    if (item.task)
      content[0].content = [
        { type: "text", text: item.checked ? "\u2611 " : "\u2610 " },
        ...(content[0].content ?? []),
      ];
    return { type: "listItem", content };
  });
  return token.ordered
    ? { type: "orderedList", attrs: { start: Number(token.start) || 1 }, content: items }
    : { type: "bulletList", content: items };
}

function inline(tokens: Token[], marks: Mark[] = []): JSONContent[] {
  const add = (token: Token, mark: Mark) =>
    inline(
      ("tokens" in token && token.tokens) || [],
      marks.some((m) => m.type === mark.type) ? marks : [...marks, mark],
    );

  const outer = marks;
  return tokens.flatMap((token): JSONContent[] => {
    // The two HTML tags we understand: Markdown has no other way to write them.
    if (token.type === "html" && /^<br\s*\/?>$/i.test(token.raw)) return [{ type: "hardBreak" }];
    if (token.type === "html" && /^<\/?u>$/i.test(token.raw)) {
      marks = token.raw[1] === "/" ? outer : [...outer, { type: "underline" }];
      return [];
    }
    switch (token.type) {
      case "strong":
        return add(token, { type: "bold" });
      case "em":
        return add(token, { type: "italic" });
      case "del":
        return add(token, { type: "strike" });
      case "link":
        return isSafeLink(token.href)
          ? add(token, { type: "link", attrs: { href: token.href } })
          : inline(token.tokens ?? [], marks);
      case "codespan":
        return withBreaks(token.text, [{ type: "code" }]); // code cannot combine with other marks
      case "br":
        return [{ type: "hardBreak" }];
      case "image":
        return withBreaks(token.text || token.href, marks);
      case "checkbox":
        return [];
      case "text":
        if ("tokens" in token && token.tokens) return inline(token.tokens, marks);
        return withBreaks(decodeHTML(token.text).replace(/\n/g, " "), marks);
      default: // "escape" has its character in text; "html" is kept exactly as written
        return withBreaks(token.type === "html" ? token.raw : "text" in token ? token.text : token.raw, marks);
    }
  });
}
