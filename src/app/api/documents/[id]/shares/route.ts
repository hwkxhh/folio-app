import { readJson, route } from "@/lib/api";
import { listShares, setLinkRole, shareDocument, unshareDocument } from "@/lib/documents";

export const GET = route(({ db, user, id }) => listShares(db, user.id, id));

export const PUT = route(async ({ db, user, id, request }) => {
  const body = await readJson(request);
  return shareDocument(db, user.id, id, body.userId, body.role);
});

export const PATCH = route(async ({ db, user, id, request }) =>
  setLinkRole(db, user.id, id, (await readJson(request)).linkRole),
);

export const DELETE = route(({ db, user, id, request }) =>
  unshareDocument(db, user.id, id, new URL(request.url).searchParams.get("userId") ?? ""),
);
