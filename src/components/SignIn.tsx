"use client";

import { useState } from "react";
import type { User } from "@/lib/types";
import { Avatar } from "./Avatar";
import { messageOf, send } from "./request";

export function SignIn({ users, next }: { users: User[]; next: string }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");

  async function choose(userId: string) {
    setBusy(userId);
    setError("");
    try {
      await send("/api/session", "POST", { userId });
      location.assign(next); // a full load, so nothing from the previous account stays in memory
    } catch (cause) {
      setError(messageOf(cause));
      setBusy(null);
    }
  }

  return (
    <>
      <ul className="account-list">
        {users.map((user) => (
          <li key={user.id}>
            <button onClick={() => choose(user.id)} disabled={busy !== null}>
              <Avatar {...user} />
              <span>
                <strong>{user.name}</strong>
                <small>{user.email}</small>
              </span>
              <span className="account-action">{busy === user.id ? "Signing in…" : "Sign in"}</span>
            </button>
          </li>
        ))}
      </ul>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </>
  );
}
