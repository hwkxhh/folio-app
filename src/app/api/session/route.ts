import { errorResponse, readJson } from "@/lib/api";
import { signIn, signOut } from "@/lib/session";

export async function POST(request: Request) {
  try {
    await signIn((await readJson(request)).userId);
    return Response.json({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE() {
  await signOut();
  return Response.json({ ok: true });
}
