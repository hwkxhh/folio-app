import { redirect } from "next/navigation";
import { Library } from "@/components/Library";
import { getDb } from "@/lib/db";
import { listDocuments, listUsers } from "@/lib/documents";
import { currentUser } from "@/lib/session";

export default async function HomePage() {
  const user = await currentUser();
  if (!user) redirect("/login");
  const db = await getDb();
  const [documents, users] = await Promise.all([listDocuments(db, user.id), listUsers(db)]);
  // Through JSON, so dates reach the browser as text exactly as they do from the API.
  return <Library user={user} users={users} documents={JSON.parse(JSON.stringify(documents))} />;
}
