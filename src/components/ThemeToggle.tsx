"use client";

import { Moon, Sun } from "lucide-react";

export function ThemeToggle() {
  function toggle() {
    const root = document.documentElement;
    const next = root.dataset.theme === "dark" ? "light" : "dark";
    root.dataset.theme = next;
    try {
      localStorage.setItem("theme", next);
    } catch {
      // Private browsing can block storage. The theme still changes for this visit.
    }
  }
  // CSS shows the right icon, so the server doesn't need to know the theme.
  return (
    <button
      className="icon-button"
      onClick={toggle}
      aria-label="Switch between light and dark theme"
      title="Light or dark theme"
    >
      <Moon className="show-light" size={18} />
      <Sun className="show-dark" size={18} />
    </button>
  );
}
