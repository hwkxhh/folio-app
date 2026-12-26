"use client";

import { useEditorState, type Editor } from "@tiptap/react";
import {
  Bold,
  Italic,
  List,
  ListOrdered,
  Minus,
  Plus,
  Quote,
  Redo2,
  SeparatorHorizontal,
  Strikethrough,
  Table,
  Underline,
  Undo2,
} from "lucide-react";
import { DEFAULT_SIZES, FONTS, insertPageBreak, MAX_SIZE, MIN_SIZE } from "@/lib/look";

export function Toolbar({ editor }: { editor: Editor }) {
  const active = useEditorState({
    editor,
    selector: ({ editor }) => ({
      block: [1, 2, 3].find((level) => editor.isActive("heading", { level })) ?? 0,
      bold: editor.isActive("bold"),
      italic: editor.isActive("italic"),
      underline: editor.isActive("underline"),
      strike: editor.isActive("strike"),
      bullet: editor.isActive("bulletList"),
      ordered: editor.isActive("orderedList"),
      quote: editor.isActive("blockquote"),
      table: editor.isActive("table"),
      font: (editor.getAttributes("textStyle").font as string | null) ?? "",
      size: editor.getAttributes("textStyle").size as number | null,
      nested: editor.state.selection.$from.depth > 1,
      undo: editor.can().undo(),
      redo: editor.can().redo(),
    }),
  });
  const chain = () => editor.chain().focus();

  const size = active.size ?? DEFAULT_SIZES[active.block];

  // Empty values are removed, so plain text doesn't keep an invisible style.
  const setLook = (look: { font?: string | null; size?: number }) =>
    chain().setMark("textStyle", look).removeEmptyTextStyle().run();

  const button = (label: string, Icon: typeof Bold, run: () => void, pressed?: boolean, disabled = false) => (
    <button
      type="button"
      className="tool"
      aria-label={label}
      title={label}
      aria-pressed={pressed}
      disabled={disabled}
      onMouseDown={(event) => event.preventDefault()} // keep the text selection
      onClick={run}
    >
      <Icon size={18} />
    </button>
  );

  const textButton = (label: string, run: () => void) => (
    <button type="button" className="tool text" onMouseDown={(event) => event.preventDefault()} onClick={run}>
      {label}
    </button>
  );

  return (
    <div className="toolbar" role="toolbar" aria-label="Formatting">
      {button("Undo (Ctrl+Z)", Undo2, () => chain().undo().run(), undefined, !active.undo)}
      {button("Redo (Ctrl+Shift+Z)", Redo2, () => chain().redo().run(), undefined, !active.redo)}
      <span className="tool-gap" />
      <select
        aria-label="Text style"
        value={active.block}
        onChange={(event) => {
          const level = Number(event.target.value) as 0 | 1 | 2 | 3;
          if (level) chain().setHeading({ level }).run();
          else chain().setParagraph().run();
        }}
      >
        <option value={0}>Body text</option>
        <option value={1}>Heading 1</option>
        <option value={2}>Heading 2</option>
        <option value={3}>Heading 3</option>
      </select>
      <select
        aria-label="Font"
        className="font"
        value={active.font}
        onChange={(event) => setLook({ font: event.target.value || null })}
      >
        <option value="">Default font</option>
        {FONTS.map((font) => (
          <option key={font.name} value={font.name} style={{ fontFamily: font.css }}>
            {font.name}
          </option>
        ))}
      </select>
      {button("Smaller text", Minus, () => setLook({ size: size - 1 }), undefined, size <= MIN_SIZE)}
      <output className="size" aria-label="Text size in points">
        {size}
      </output>
      {button("Larger text", Plus, () => setLook({ size: size + 1 }), undefined, size >= MAX_SIZE)}
      <span className="tool-gap" />
      {button("Bold (Ctrl+B)", Bold, () => chain().toggleBold().run(), active.bold)}
      {button("Italic (Ctrl+I)", Italic, () => chain().toggleItalic().run(), active.italic)}
      {button("Underline (Ctrl+U)", Underline, () => chain().toggleUnderline().run(), active.underline)}
      {button("Strikethrough", Strikethrough, () => chain().toggleStrike().run(), active.strike)}
      <span className="tool-gap" />
      {button("Bulleted list", List, () => chain().toggleBulletList().run(), active.bullet)}
      {button("Numbered list", ListOrdered, () => chain().toggleOrderedList().run(), active.ordered)}
      {button("Quote", Quote, () => chain().toggleBlockquote().run(), active.quote)}
      {button(
        "Insert table",
        Table,
        () => chain().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run(),
        undefined,
        active.table,
      )}
      {button("Page break (Ctrl+Enter)", SeparatorHorizontal, () => insertPageBreak(editor), undefined, active.nested)}
      {active.table && (
        <>
          <span className="tool-gap" />
          {textButton("Add row", () => chain().addRowAfter().run())}
          {textButton("Add column", () => chain().addColumnAfter().run())}
          {textButton("Delete row", () => chain().deleteRow().run())}
          {textButton("Delete column", () => chain().deleteColumn().run())}
          {textButton("Delete table", () => chain().deleteTable().run())}
        </>
      )}
    </div>
  );
}
