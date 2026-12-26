import { readJson, route } from "@/lib/api";
import { deleteDocument, getDocument, renameDocument, saveContent } from "@/lib/documents";

export const GET = route(({ db, user, id }) => getDocument(db, user.id, id));

// Either { title } or { content, baseVersion }.
export const PATCH = route(async ({ db, user, id, request }) => {
  const body = await readJson(request);
  return "title" in body
    ? renameDocument(db, user.id, id, body.title)
    : saveContent(db, user.id, id, body.content, body.baseVersion);
});

export const DELETE = route(({ db, user, id }) => deleteDocument(db, user.id, id));
