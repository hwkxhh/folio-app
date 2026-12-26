import { route } from "@/lib/api";
import { createDocument } from "@/lib/documents";
import { AppError } from "@/lib/errors";
import { importFile } from "@/lib/import";

export const POST = route(async ({ db, user, request }) => {
  const file = (await request.formData().catch(() => null))?.get("file");
  if (!(file instanceof File)) throw new AppError(400, "no_file", "Choose a file to import.");
  return createDocument(db, user.id, importFile(file.name, new Uint8Array(await file.arrayBuffer())));
});
