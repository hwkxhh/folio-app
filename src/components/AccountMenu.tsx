"use client";

import { useState } from "react";
import type { User } from "@/lib/types";
import { Avatar } from "./Avatar";
import { messageOf, send } from "./request";
import { useMenu } from "./useMenu";

/** Switching accounts is one click because trying out sharing depends on it. */
export function AccountMenu({
  user,
  users,
  beforeSwitch,
}: {
  user: User;
  users: User[];
  beforeSwitch?: () => Promise<boolean>;
}) {
  const { open, setOpen, box } = useMenu();
  const [error, setError] = useState("");

  async function change(userId: string | null) {
    setError("");
    try {
      if (beforeSwitch && !(await beforeSwitch())) return setError("Your last change isn't saved yet.");
      if (userId) await send("/api/session", "POST", { userId });
      else await send("/api/session", "DELETE");
      location.assign(userId ? "/" : "/login");
    } catch (cause) {
      setError(messageOf(cause));
    }
  }

  return (
    <div className="menu-box" ref={box}>
      <button
        className="avatar-button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        aria-label={`Account: ${user.name}`}
      >
        <Avatar {...user} />
      </button>
      {open && (
        <div className="menu">
          <p className="menu-head">
            <strong>{user.name}</strong>
            <small>{user.email}</small>
          </p>
          {users
            .filter((other) => other.id !== user.id)
            .map((other) => (
              <button key={other.id} onClick={() => change(other.id)}>
                <Avatar {...other} />
                Switch to {other.name}
              </button>
            ))}
          <button className="menu-last" onClick={() => change(null)}>
            Sign out
          </button>
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
