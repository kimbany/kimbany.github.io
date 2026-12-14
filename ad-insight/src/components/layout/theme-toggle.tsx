"use client";
import { Moon, Sun } from "lucide-react";

export function ThemeToggle() {
  return (
    <button
      aria-label="다크모드 전환"
      className="rounded p-1.5 text-muted hover:bg-subtle"
      onClick={() => {
        const dark = document.documentElement.classList.toggle("dark");
        localStorage.setItem("adi-theme", dark ? "dark" : "light");
      }}
    >
      <Moon className="h-4 w-4 dark:hidden" />
      <Sun className="hidden h-4 w-4 dark:block" />
    </button>
  );
}
