import { askDocument } from "@/lib/ai/ask";
import { getProvider } from "@/lib/ai/providers";
import { readJson, route } from "@/lib/api";

export const maxDuration = 60;

export const POST = route(async ({ db, user, id, request }) =>
  askDocument(db, user.id, id, await readJson(request), getProvider()),
);
