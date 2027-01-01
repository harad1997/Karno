"use client";

import { ReactNode, useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import MainNavigation from "./components/main-navigation";
import ThemePicker from "./components/theme-picker";

export default function AuthGate({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [configured, setConfigured] = useState(true);
  const isPublicPath = pathname === "/login" || pathname === "/forgot-password" || pathname === "/update-password";

  useEffect(() => {
    if (isPublicPath) {
      setReady(true);
      return;
    }

    setReady(false);
    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      setConfigured(false);
      setReady(true);
      return;
    }

    let alive = true;
    supabase.auth.getSession().then(({ data }) => {
      if (!alive) return;
      if (!data.session) router.replace("/login");
      else setReady(true);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!alive) return;
      if (!session && !isPublicPath) router.replace("/login");
      else setReady(true);
    });

    return () => {
      alive = false;
      listener.subscription.unsubscribe();
    };
  }, [isPublicPath, pathname, router]);

  if (isPublicPath) return <>{children}</>;
  if (!ready) {
    return <div dir="rtl" className="flex min-h-screen items-center justify-center text-sm text-slate-500">در حال بررسی ورود...</div>;
  }
  if (!configured) {
    return <div dir="rtl" className="flex min-h-screen items-center justify-center bg-slate-50 p-6 text-center text-sm leading-7 text-slate-600">اتصال کارنو به Supabase هنوز تنظیم نشده است. فایل تنظیمات محیطی را طبق راهنمای پروژه بساز و برنامه را دوباره اجرا کن.</div>;
  }
  const now = new Date();
  const persianDate = new Intl.DateTimeFormat("fa-IR-u-ca-persian", { day: "numeric", month: "long", year: "numeric" }).format(now);
  const weekday = new Intl.DateTimeFormat("fa-IR-u-ca-persian", { weekday: "long" }).format(now);
  const gregorian = new Intl.DateTimeFormat("fa-IR-u-ca-gregory", { day: "numeric", month: "long", year: "numeric" }).format(now);

  return (
    <div className="flex h-dvh flex-col overflow-hidden">
      <header dir="rtl" className="bg-[#142b45] text-white shadow-sm print:hidden">
        <div className="mx-auto flex min-h-[76px] max-w-[1500px] items-center justify-between px-4 py-3 sm:px-7">
          <div className="flex items-center gap-3">
            <img src="/karno-logo.svg" alt="لوگوی کارنو" className="h-14 w-14 shrink-0 object-contain" />
            <div><div className="text-xl font-black tracking-tight">کارنو</div><div className="mt-1 text-xs text-slate-300">مدیریت هوشمند کسب‌وکار</div></div>
          </div>
          <div className="flex items-center gap-2">
            <ThemePicker />
            <a
              href="/account"
              aria-label="تنظیمات حساب کاربری"
              title="تنظیمات حساب کاربری"
              className="group flex h-10 w-10 items-center justify-center rounded-xl border border-white/15 bg-white/10 text-white shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-white/30 hover:bg-[#2672ce] hover:shadow-md active:translate-y-0"
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="h-5 w-5"
                aria-hidden="true"
              >
                <circle cx="12" cy="12" r="3" />
                <path d="M19.4 15a1.7 1.7 0 0 0 .34 1.88l.06.06-1.8 1.8-.06-.06a1.7 1.7 0 0 0-1.88-.34 1.7 1.7 0 0 0-1.03 1.56V20h-2.55v-.1a1.7 1.7 0 0 0-1.03-1.56 1.7 1.7 0 0 0-1.88.34l-.06.06-1.8-1.8.06-.06A1.7 1.7 0 0 0 8.1 15a1.7 1.7 0 0 0-1.56-1.03H6v-2.55h.54A1.7 1.7 0 0 0 8.1 10a1.7 1.7 0 0 0-.34-1.88L7.7 8.06l1.8-1.8.06.06a1.7 1.7 0 0 0 1.88.34 1.7 1.7 0 0 0 1.03-1.56V5h2.55v.1a1.7 1.7 0 0 0 1.03 1.56 1.7 1.7 0 0 0 1.88-.34l.06-.06 1.8 1.8-.06.06A1.7 1.7 0 0 0 19.4 10a1.7 1.7 0 0 0 1.56 1.03h.04v2.55h-.04A1.7 1.7 0 0 0 19.4 15Z" />
              </svg>
            </a>
            <MainNavigation />
          </div>
        </div>
      </header>
      <div dir="rtl" className="karno-subheader border-b border-slate-200 bg-white print:hidden">
        <div className="mx-auto flex max-w-[1500px] flex-wrap items-center justify-between gap-3 px-4 py-2.5 text-xs sm:px-7">
          <div className="flex items-center gap-3 text-slate-500">
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-blue-50 text-blue-700">م</span><span className="text-slate-300">♧</span>
            <div className="flex flex-col gap-1"><span className="font-semibold text-slate-600">{weekday}، {persianDate}</span><span className="text-[10px] text-slate-400">{gregorian}</span></div><span className="text-slate-300">▦</span>
          </div>
          <div className="flex items-center gap-2 text-slate-500"><span>کارگاه من</span><span className="text-slate-300">|</span><span className="font-semibold text-[#26364b]">کارگاه اطلس</span><span>⌄</span></div>
        </div>
      </div>
      <main dir="rtl" className="min-h-0 flex-1 overflow-y-auto overscroll-contain lg:mr-60">{children}</main>
    </div>
  );
}
