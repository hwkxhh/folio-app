import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { getDb } from "./db";
import { findUser } from "./documents";
import { AppError } from "./errors";
import type { User } from "./types";

const COOKIE = "folio_session";

function sign(userId: string) {
  const secret = process.env.SESSION_SECRET;
  if (!secret && process.env.VERCEL) throw new Error("SESSION_SECRET is not set.");
  return createHmac("sha256", secret || "local-development-only")
    .update(userId)
    .digest("base64url");
}

export async function signIn(userId: unknown) {
  const user = typeof userId === "string" ? await findUser(await getDb(), userId) : null;
  if (!user) throw new AppError(400, "invalid_user", "Choose one of the demo accounts.");
  (await cookies()).set(COOKIE, `${user.id}.${sign(user.id)}`, {
    httpOnly: true,
    sameSite: "lax",
    secure: Boolean(process.env.VERCEL),
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });
}

export async function signOut() {
  (await cookies()).delete(COOKIE);
}

export async function currentUser(): Promise<User | null> {
  const [id, signature] = ((await cookies()).get(COOKIE)?.value ?? "").split(".");
  if (!id || !signature) return null;
  const expected = Buffer.from(sign(id));
  const actual = Buffer.from(signature);
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) return null;
  return findUser(await getDb(), id);
}
