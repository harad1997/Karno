"use client";

import { ReactNode, useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import MainNavigation from "./components/main-navigation";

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
  return <><MainNavigation /><div className="lg:mr-60">{children}</div></>;
}
