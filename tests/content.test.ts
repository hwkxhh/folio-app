import { describe, expect, it } from "vitest";
import { parseContent, toPlainText } from "@/lib/content";
import { importFile } from "@/lib/import";
import { createTestDb } from "@/lib/db";
import { createDocument, getDocument, renameDocument, saveContent } from "@/lib/documents";

const file = (text: string) => new TextEncoder().encode(text);

describe("importing files", () => {
  it("turns Markdown into formatted content", () => {
    const { title, content } = importFile(
      "Q1_launch-plan.md",
      file("# Plan\n\nBe **bold** and *kind*.\n\n- one\n  - nested\n- two\n\n3. three\n"),
    );
    expect(title).toBe("Q1 launch plan");
    expect(content.content?.map((n) => n.type)).toEqual(["heading", "paragraph", "bulletList", "orderedList"]);
    expect(content.content?.[1].content?.[1]).toMatchObject({ text: "bold", marks: [{ type: "bold" }] });
  });

  it("keeps HTML as text and drops unsafe links", () => {
    const { content } = importFile(
      "x.md",
      file("<script>alert(1)</script>\n\nhi <b>x</b> [click](javascript:alert(1))"),
    );
    expect(toPlainText(content)).toContain("<script>alert(1)</script>");
    expect(JSON.stringify(content)).not.toContain('"link"');
  });

  it("keeps tables, with bold cells and empty cells", () => {
    const { content } = importFile(
      "budget.md",
      file("| Line | Amount | Note |\n|---|---|---|\n| Travel | 480 | Visits |\n| **Total** | **4,800,000** | |\n"),
    );
    const rows = content.content?.[0].content ?? [];
    expect(content.content?.[0].type).toBe("table");
    expect(rows.map((row) => row.content?.length)).toEqual([3, 3, 3]);
    expect(rows[2].content?.[1].content?.[0].content).toMatchObject([{ text: "4,800,000", marks: [{ type: "bold" }] }]);
    expect(toPlainText(content)).toBe("Line | Amount | Note\nTravel | 480 | Visits\nTotal | 4,800,000 |");
  });

  it("accepts awkward Markdown", () => {
    const source =
      "- # heading item\n-\n- [ ] task\n\n> \n\n| a | b |\n|---|---|\n| 1 | 2 |\n\n***both `code`***\n\n![alt](x.png)\n\n```\n```\n\n#\n";
    expect(() => importFile("x.md", file(source))).not.toThrow();
  });

  it("reads symbols, tasks, line breaks and settings the way people expect", () => {
    const source =
      "---\ntitle: x\n---\n\nR&amp;D &copy; <u>under</u>\n\n- [x] done\n- [ ] open\n\n| a |\n|---|\n| one<br>two |\n";
    const { content } = importFile("x.md", file(source));
    expect(content.content?.[0].type).toBe("codeBlock");
    expect(toPlainText(content)).toBe("title: x\nR&D © under\n☑ done\n☐ open\na\none two");
    expect(JSON.stringify(content)).toContain('"underline"');
  });

  it("keeps a block of labelled lines apart, but joins ordinary wrapped text", () => {
    const { content } = importFile(
      "x.md",
      file("Donor: Northlight\nAmount: NPR 5\n\nThis sentence was\nwrapped by hand."),
    );
    expect(toPlainText(content)).toBe("Donor: Northlight\nAmount: NPR 5\nThis sentence was wrapped by hand.");
  });

  it("reads files saved as Unicode by Windows Notepad", () => {
    const bytes = new Uint8Array(Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from("नमस्ते", "utf16le")]));
    expect(toPlainText(importFile("x.txt", bytes).content)).toBe("नमस्ते");
  });

  it("refuses extreme nesting instead of crashing", () => {
    for (const depth of [500, 20_000]) {
      expect(() => importFile("x.md", file(">".repeat(depth) + "x"))).toThrow(expect.objectContaining({ status: 400 }));
    }
  });

  it.each([
    ["report.pdf", file("x"), 415],
    ["empty.txt", file("  \n"), 400],
    ["binary.txt", new Uint8Array([0xff, 0xfe, 0x00]), 415],
    ["nul.txt", file("a\0b"), 415],
    ["big.txt", new Uint8Array(500_001).fill(97), 413],
  ])("rejects %s", (name, bytes, status) => {
    expect(() => importFile(name, bytes)).toThrow(expect.objectContaining({ status }));
  });
});

describe("saving content", () => {
  it("saves characters the database can't store by replacing them", async () => {
    const db = await createTestDb();
    const { id } = await createDocument(db, "asha");
    const text = (value: string) => ({
      type: "doc",
      content: [{ type: "paragraph", content: [{ type: "text", text: value }] }],
    });
    await saveContent(db, "asha", id, text("a\0b\ud800c"), 1);
    expect((await getDocument(db, "asha", id)).content).toEqual(text("a\ufffdb\ufffdc"));
    await expect(renameDocument(db, "asha", id, "a\0b")).resolves.toEqual({ title: "a\ufffdb" });
    await expect(saveContent(db, "asha", id, text("x"), 99_999_999_999)).rejects.toMatchObject({ status: 400 });
  });

  const link = (href: string) => ({
    type: "doc",
    content: [
      { type: "paragraph", content: [{ type: "text", text: "x", marks: [{ type: "link", attrs: { href } }] }] },
    ],
  });

  it("accepts only the fonts and sizes we offer", () => {
    const styled = (attrs: object) => ({
      type: "doc",
      content: [{ type: "paragraph", content: [{ type: "text", text: "x", marks: [{ type: "textStyle", attrs }] }] }],
    });
    expect(() => parseContent(styled({ font: "Georgia", size: 20 }))).not.toThrow();
    for (const bad of [{ font: "x; background: url(//evil.test)" }, { size: 5000 }, { size: "20pt; color: red" }]) {
      expect(() => parseContent(styled(bad))).toThrow(expect.objectContaining({ status: 400 }));
    }
  });

  it("rejects content the editor could not produce", () => {
    for (const bad of [
      null,
      "text",
      { type: "paragraph" },
      { type: "doc", content: [{ type: "iframe" }] },
      link("javascript:alert(1)"),
    ]) {
      expect(() => parseContent(bad)).toThrow(expect.objectContaining({ status: 400 }));
    }
    expect(() => parseContent(link("https://example.com"))).not.toThrow();
  });
});
