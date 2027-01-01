"use client";

import { useEffect, useState } from "react";
import type { KarnoTheme } from "./theme-provider";

const choices: { id: KarnoTheme; title: string; swatch: string }[] = [
  { id: "light", title: "روشن", swatch: "#f4f6fa" },
  { id: "dark", title: "تاریک", swatch: "#263445" },
  { id: "cream", title: "کرمی", swatch: "#eee4d1" },
  { id: "turquoise", title: "فیروزه‌ای", swatch: "#ccefeb" },
];

export default function ThemePicker() {
  const [selected, setSelected] = useState<KarnoTheme>("light");
  useEffect(() => {
    const saved = localStorage.getItem("karno-app-theme") as KarnoTheme | null;
    if (saved && choices.some((item) => item.id === saved)) setSelected(saved);
  }, []);
  function choose(theme: KarnoTheme) {
    setSelected(theme);
    localStorage.setItem("karno-app-theme", theme);
    window.dispatchEvent(new CustomEvent("karno-theme-change", { detail: theme }));
  }
  return (
    <details className="relative">
      <summary title="انتخاب تم کارنو" aria-label="انتخاب تم کارنو" className="flex h-9 cursor-pointer list-none items-center justify-center rounded-lg border border-white/20 bg-white/10 px-3 text-sm text-white">◐ <span className="mr-1 hidden text-[11px] sm:inline">تم</span></summary>
      <div className="absolute left-0 top-11 z-[80] w-44 rounded-xl border border-slate-200 bg-white p-2 text-slate-700 shadow-xl">
        <p className="px-2 py-2 text-xs font-bold">رنگ محیط کارنو</p>
        {choices.map((item) => (
          <button key={item.id} type="button" onClick={() => choose(item.id)} className={"flex w-full items-center gap-2 rounded-lg px-2 py-2.5 text-xs hover:bg-slate-100 " + (selected === item.id ? "font-bold text-blue-700" : "")}>
            <span className="h-5 w-5 rounded-full border border-slate-300" style={{ backgroundColor: item.swatch }} />
            {item.title}{selected === item.id && <span className="mr-auto">✓</span>}
          </button>
        ))}
      </div>
    </details>
  );
}
