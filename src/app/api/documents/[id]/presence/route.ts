import { route } from "@/lib/api";
import { checkIn } from "@/lib/documents";

export const POST = route(({ db, user, id }) => checkIn(db, user.id, id));
