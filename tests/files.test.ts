import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { toPlainText } from "@/lib/content";
import { toWord } from "@/lib/export/word";
import { importFile, importUpload } from "@/lib/import";

const types = (content: { content?: { type?: string }[] }) => content.content?.map((node) => node.type);
const paragraph = (text: string) => ({ type: "paragraph", content: [{ type: "text", text }] });

describe("Word files", () => {
  it("keep headings, bold, nested lists, tables and links after export and import", async () => {
    const original = importFile("project-brief.md", readFileSync("samples/project-brief.md")).content;
    const { title, content } = await importUpload("Project_brief.docx", await toWord("x", original));
    expect(title).toBe("Project brief");
    expect(types(content)).toEqual(expect.arrayContaining(["heading", "orderedList", "bulletList", "table"]));
    const json = JSON.stringify(content);
    for (const part of ['"bold"', '"italic"', '"strike"', '"tableHeader"', "https://example.com"])
      expect(json).toContain(part);
    expect(toPlainText(content)).toContain("Design | Ben | 120,000");
  });

  it("keep page breaks", async () => {
    const source = { type: "doc", content: [paragraph("one"), { type: "pageBreak" }, paragraph("two")] };
    const { content } = await importUpload("x.docx", await toWord("x", source));
    expect(types(content)).toEqual(["paragraph", "pageBreak", "paragraph"]);
  });
});

describe("PDF files", () => {
  it("become text with a break between pages", async () => {
    const { content } = await importUpload("sample.pdf", readFileSync("samples/two-pages.pdf"));
    expect(types(content)?.filter((type) => type === "pageBreak")).toHaveLength(1);
    expect(content.content?.[0]).toMatchObject({ type: "heading", content: [{ text: "Clinic visit report" }] });
    expect(types(content)).toContain("orderedList");
    expect(toPlainText(content)).toContain("reminder message\nThe time list"); // separate lines stay separate
  });
});

it("Markdown files have no pages unless they mark one", () => {
  const read = (text: string) => types(importFile("x.md", new TextEncoder().encode(text)).content);
  expect(read("one\n\n---\n\ntwo")).not.toContain("pageBreak");
  expect(read("one\n\n<!-- pagebreak -->\n\ntwo")).toContain("pageBreak");
});

it.each(["broken.docx", "broken.pdf"])("%s gets a clear message", async (name) => {
  await expect(importUpload(name, new TextEncoder().encode("not really"))).rejects.toMatchObject({ status: 415 });
});
