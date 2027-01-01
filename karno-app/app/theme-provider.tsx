"use client";

import { useEffect, useState } from "react";
import type { ReactNode } from "react";

export type KarnoTheme = "light" | "dark" | "cream" | "turquoise";
export const themeNames: Record<KarnoTheme, string> = {
  light: "روشن", dark: "تاریک", cream: "کرمی", turquoise: "فیروزه‌ای",
};

export default function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<KarnoTheme>("light");
  useEffect(() => {
    const saved = localStorage.getItem("karno-app-theme") as KarnoTheme | null;
    const valid = saved && Object.prototype.hasOwnProperty.call(themeNames, saved) ? saved : "light";
    setTheme(valid);
    document.documentElement.dataset.karnoTheme = valid;
    const sync = (event: Event) => {
      const next = (event as CustomEvent<KarnoTheme>).detail;
      if (Object.prototype.hasOwnProperty.call(themeNames, next)) {
        setTheme(next);
        document.documentElement.dataset.karnoTheme = next;
      }
    };
    window.addEventListener("karno-theme-change", sync);
    return () => window.removeEventListener("karno-theme-change", sync);
  }, []);
  return <>{children}</>;
}
