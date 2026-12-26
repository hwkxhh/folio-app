import type { Metadata } from "next";
import { SignIn } from "@/components/SignIn";
import { ThemeToggle } from "@/components/ThemeToggle";
import { getDb } from "@/lib/db";
import { listUsers } from "@/lib/documents";

export const metadata: Metadata = { title: "Sign in" };
export const dynamic = "force-dynamic";

export default async function LoginPage() {
  const users = await listUsers(await getDb());
  return (
    <main className="login">
      <div className="login-theme"><ThemeToggle /></div>
      <div className="login-box">
        <p className="wordmark">Folio</p>
        <h1>Who&rsquo;s writing today?</h1>
        <p className="muted">These are demo accounts, so there&rsquo;s no password. Pick one, then switch to another to see how sharing looks from their side.</p>
        <SignIn users={users} />
      </div>
    </main>
  );
}
