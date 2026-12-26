import type { Db } from "./db";
import { getDb } from "./db";
import { AppError } from "./errors";
import { currentUser } from "./session";
import type { User } from "./types";

export function errorResponse(error: unknown) {
  if (error instanceof AppError) {
    return Response.json({ error: error.code, message: error.message, ...error.details }, { status: error.status });
  }
  console.error(error); // details stay in the server log
  return Response.json(
    { error: "server_error", message: "Something went wrong on our side. Try again." },
    { status: 500 },
  );
}

type Params = { params: Promise<{ id?: string }> };

/** Wraps a route: requires a signed-in user and turns errors into JSON. */
export function route(run: (context: { user: User; db: Db; id: string; request: Request }) => Promise<unknown>) {
  return async (request: Request, context: Params) => {
    try {
      const user = await currentUser();
      if (!user) throw new AppError(401, "signed_out", "Your session ended. Sign in again.");
      const id = (await context.params)?.id ?? "";
      const result = await run({ user, db: await getDb(), id, request });
      return result instanceof Response ? result : Response.json(result ?? { ok: true });
    } catch (error) {
      return errorResponse(error);
    }
  };
}

export async function readJson(request: Request): Promise<Record<string, unknown>> {
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") throw new AppError(400, "invalid_json", "The request wasn't valid.");
  return body as Record<string, unknown>;
}
