import { route } from "@/lib/api";
import { getDocument } from "@/lib/documents";
import { AppError } from "@/lib/errors";
import { toMarkdown } from "@/lib/export/markdown";
import { toWord } from "@/lib/export/word";

// Anyone who can read a document can export it, viewers included: they could copy the text anyway.
export const GET = route(async ({ db, user, id, request }) => {
  const format = new URL(request.url).searchParams.get("format");
  if (format !== "md" && format !== "docx") throw new AppError(400, "invalid_format", "Choose Word or Markdown.");
  const doc = await getDocument(db, user.id, id);

  const word = format === "docx";
  const body = word ? new Uint8Array(await toWord(doc.title, doc.content)) : toMarkdown(doc.content);
  // Windows forbids these characters in file names.
  const name = `${
    doc.title
      .replace(/[\\/:*?"<>|\p{Cc}]+/gu, " ")
      .replace(/\s+/g, " ")
      .replace(/[. ]+$/, "")
      .trim() || "document"
  }.${format}`;
  return new Response(body, {
    headers: {
      "Content-Type": word
        ? "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        : "text/markdown; charset=utf-8",
      "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(name).replace(/['()]/g, (c) => `%${c.charCodeAt(0).toString(16)}`)}`,
      "Cache-Control": "no-store",
    },
  });
});
