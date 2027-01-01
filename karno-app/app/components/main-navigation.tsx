"use client";

import { useState } from "react";
import { createPortal } from "react-dom";
import { usePathname } from "next/navigation";

const sections = [
  { title: "خانه", href: "/", icon: "⌂" },
  { title: "مشتریان", href: "/customers", icon: "♙" },
  { title: "فروشندگان", href: "/suppliers", icon: "♧" },
  { title: "فروش و سفارش‌ها", href: "/orders", icon: "▤" },
  { title: "خرید", href: "/purchases", icon: "＋" },
  { title: "انبار", href: "/inventory", icon: "▦" },
  { title: "مالی و حسابداری", href: "/finance", icon: "ت" },
  { title: "هزینه‌های کارگاه", href: "/expenses", icon: "−" },
  { title: "کالاها و خدمات", href: "/items", icon: "◇" },
  { title: "مشخصات اجزا", href: "/component-prices", icon: "▧" },
  { title: "گزارش‌ها", href: "/reports", icon: "▥" },
  { title: "تنظیمات", href: "/account", icon: "⚙" },
];

export default function MainNavigation() {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const isActive = (href: string) => href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(href + "/");

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="باز کردن منوی اصلی"
        className="karno-menu-trigger relative z-[60] flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-cyan-200/35 bg-white/[0.07] text-white transition-all duration-300 hover:bg-cyan-400/15 lg:hidden"
      >
        <svg viewBox="0 0 24 24" width="23" height="23" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
          <path d="M4 6.5h16M4 12h16M4 17.5h16" />
        </svg>
      </button>

      <aside className="fixed bottom-0 right-0 top-[128px] z-40 hidden w-60 border-l border-slate-200 bg-white px-3 py-5 shadow-sm lg:block">
        <div className="mb-6 border-b border-slate-100 px-3 pb-4">
          <div className="text-base font-black text-[#142b45]">منوی کارنو</div>
          <div className="mt-1 text-[11px] text-slate-400">مدیریت بخش‌های کارگاه</div>
        </div>
        <nav className="space-y-1">
          {sections.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className={`flex items-center gap-3 rounded-lg px-3 py-3 text-xs font-semibold transition-colors ${isActive(item.href) ? "bg-blue-50 text-[#2469bd]" : "text-slate-600 hover:bg-slate-50 hover:text-[#2469bd]"}`}
            >
              <span className="flex h-7 w-7 items-center justify-center rounded-md bg-slate-100 text-sm">{item.icon}</span>
              {item.title}
            </a>
          ))}
        </nav>
      </aside>

      {open && typeof document !== "undefined" && createPortal(
        <div dir="rtl" className="fixed inset-0 z-[9998] lg:hidden">
          <button
            type="button"
            aria-label="بستن منو"
            onClick={() => setOpen(false)}
            className="absolute inset-0 bg-slate-950/40"
          />
          <aside dir="rtl" className="absolute bottom-0 right-0 top-0 z-[9999] w-[min(82vw,320px)] overflow-y-auto border-l border-slate-200 bg-white px-4 py-5 text-right text-slate-700 shadow-2xl">
            <div className="mb-5 flex items-center justify-between border-b border-slate-100 pb-4">
              <div>
                <div className="text-base font-black text-[#142b45]">منوی کارنو</div>
                <div className="mt-1 text-[11px] text-slate-400">مدیریت بخش‌های کارگاه</div>
              </div>
              <button type="button" onClick={() => setOpen(false)} className="rounded-lg bg-slate-100 px-3 py-2 text-slate-600">✕</button>
            </div>
            <nav className="space-y-1">
              {sections.map((item, index) => (
                <a
                  key={item.href}
                  href={item.href}
                  onClick={() => setOpen(false)}
                  className={`flex items-center gap-3 rounded-lg px-3 py-3 text-xs font-semibold ${isActive(item.href) ? "bg-blue-50 text-[#2469bd]" : "text-slate-600 hover:bg-slate-50"}`}
                >
                  <span className="flex h-7 w-7 items-center justify-center rounded-md bg-slate-100 text-sm">{item.icon}</span>
                  {item.title}
                </a>
              ))}
            </nav>
          </aside>
        </div>,
        document.body
      )}
    </>
  );
}
