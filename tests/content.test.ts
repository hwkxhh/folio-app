import { describe, expect, it } from "vitest";
import { parseContent, toPlainText } from "@/lib/content";
import { importFile } from "@/lib/import";

const file = (text: string) => new TextEncoder().encode(text);

describe("importing files", () => {
  it("turns Markdown into formatted content", () => {
    const { title, content } = importFile("Q1_launch-plan.md", file("# Plan\n\nBe **bold** and *kind*.\n\n- one\n  - nested\n- two\n\n3. three\n"));
    expect(title).toBe("Q1 launch plan");
    expect(content.content?.map((n) => n.type)).toEqual(["heading", "paragraph", "bulletList", "orderedList"]);
    expect(content.content?.[1].content?.[1]).toMatchObject({ text: "bold", marks: [{ type: "bold" }] });
  });

  it("keeps HTML as text and drops unsafe links", () => {
    const { content } = importFile("x.md", file("<script>alert(1)</script>\n\nhi <b>x</b> [click](javascript:alert(1))"));
    expect(toPlainText(content)).toContain("<script>alert(1)</script>");
    expect(JSON.stringify(content)).not.toContain('"link"');
  });

  it("keeps tables, with bold cells and empty cells", () => {
    const { content } = importFile("budget.md", file("| Line | Amount | Note |\n|---|---|---|\n| Travel | 480 | Visits |\n| **Total** | **4,800,000** | |\n"));
    const rows = content.content?.[0].content ?? [];
    expect(content.content?.[0].type).toBe("table");
    expect(rows.map((row) => row.content?.length)).toEqual([3, 3, 3]);
    expect(rows[2].content?.[1].content?.[0].content).toMatchObject([{ text: "4,800,000", marks: [{ type: "bold" }] }]);
    expect(toPlainText(content)).toBe("Line | Amount | Note\nTravel | 480 | Visits\nTotal | 4,800,000 |");
  });

  it("accepts awkward Markdown", () => {
    const source = "- # heading item\n-\n- [ ] task\n\n> \n\n| a | b |\n|---|---|\n| 1 | 2 |\n\n***both `code`***\n\n![alt](x.png)\n\n```\n```\n\n#\n";
    expect(() => importFile("x.md", file(source))).not.toThrow();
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
  const link = (href: string) => ({
    type: "doc",
    content: [{ type: "paragraph", content: [{ type: "text", text: "x", marks: [{ type: "link", attrs: { href } }] }] }],
  });

  it("rejects content the editor could not produce", () => {
    for (const bad of [null, "text", { type: "paragraph" }, { type: "doc", content: [{ type: "iframe" }] }, link("javascript:alert(1)")]) {
      expect(() => parseContent(bad)).toThrow(expect.objectContaining({ status: 400 }));
    }
    expect(() => parseContent(link("https://example.com"))).not.toThrow();
  });
});
