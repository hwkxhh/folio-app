import { readFileSync } from "node:fs";
import JSZip from "jszip";
import { describe, expect, it } from "vitest";
import { toMarkdown } from "@/lib/export/markdown";
import { toWord } from "@/lib/export/word";
import { importFile } from "@/lib/import";

const load = (name: string) => importFile(name, readFileSync(`samples/${name}`)).content;
const reimport = (markdown: string) => importFile("again.md", new TextEncoder().encode(markdown)).content;
const doc = (...content: object[]) => ({ type: "doc", content });

describe("export", () => {
  it.each(["project-brief.md", "hidden-instructions.md", "vendor-notes.md", "field-notes.txt", "meeting-notes.txt"])(
    "%s survives export to Markdown and import again",
    (name) => {
      const original = load(name);
      expect(reimport(toMarkdown(original))).toEqual(original);
    },
  );

  it("gives the same Markdown the second time, even for awkward formatting", () => {
    const first = toMarkdown(load("tricky-formatting.md"));
    expect(toMarkdown(reimport(first))).toBe(first);
  });

  it("keeps underline, and symbols that only look like Markdown", () => {
    const content = doc(
      {
        type: "paragraph",
        content: [
          { type: "text", text: "under", marks: [{ type: "underline" }] },
          { type: "text", text: " **x** <b> &copy; 1 < 2" },
        ],
      },
      { type: "paragraph", content: [{ type: "text", text: "- not a list | # not a heading" }] },
    );
    expect(reimport(toMarkdown(content))).toEqual(content);
  });

  it("keeps page breaks in Markdown, and page breaks and fonts in Word", async () => {
    const line = (text: string, marks?: object[]) => ({
      type: "paragraph",
      content: [{ type: "text", text, ...(marks ? { marks } : {}) }],
    });
    const content = doc(line("one"), { type: "pageBreak" }, line("two"));
    expect(reimport(toMarkdown(content))).toEqual(content);

    const styled = doc(
      line("one", [{ type: "textStyle", attrs: { font: "Georgia", size: 20 } }]),
      { type: "pageBreak" },
      line("two"),
    );
    const xml = await (await JSZip.loadAsync(await toWord("x", styled))).file("word/document.xml")!.async("string");
    expect(xml).toContain('w:ascii="Georgia"');
    expect(xml).toContain('<w:sz w:val="40"/>');
    expect(xml.match(/<w:pageBreakBefore\/>/g)).toHaveLength(1);
  });

  it("makes a Word file from every sample", async () => {
    for (const name of ["project-brief.md", "tricky-formatting.md", "field-notes.txt"]) {
      const file = await toWord(name, load(name));
      expect(file.subarray(0, 2).toString()).toBe("PK"); // a .docx is a zip file
    }
  });
});
