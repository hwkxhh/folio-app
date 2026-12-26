import { readJson, route } from "@/lib/api";
import { createDocument, listDocuments } from "@/lib/documents";

export const GET = route(({ db, user }) => listDocuments(db, user.id));

export const POST = route(async ({ db, user, request }) => createDocument(db, user.id, await readJson(request)));
