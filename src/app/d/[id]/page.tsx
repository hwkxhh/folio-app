import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Workspace } from "@/components/Workspace";
import { getProvider } from "@/lib/ai/providers";
import { getDb } from "@/lib/db";
import { getDocument, listUsers } from "@/lib/documents";
import { AppError } from "@/lib/errors";
import { currentUser } from "@/lib/session";

export const metadata: Metadata = { title: "Document" };

export default async function DocumentPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  if (!user) redirect("/login");
  const db = await getDb();
  const { id } = await params;

  const document = await getDocument(db, user.id, id).catch((error) => {
    if (error instanceof AppError) return null;
    throw error;
  });
  if (!document) {
    return (
      <main className="message-page">
        <h1>You can&rsquo;t open this document</h1>
        <p className="muted">It doesn&rsquo;t exist, or it isn&rsquo;t shared with {user.name}. Ask the owner for access, or switch accounts.</p>
        <Link className="button primary" href="/">Back to your documents</Link>
      </main>
    );
  }
  return (
    <Workspace
      key={document.id}
      user={user}
      users={await listUsers(db)}
      document={JSON.parse(JSON.stringify(document))}
      aiLabel={getProvider()?.label ?? null}
    />
  );
}
