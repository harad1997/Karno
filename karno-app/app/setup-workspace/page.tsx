"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { setActiveWorkspaceId } from "@/lib/workspace-context";

export default function SetupWorkspacePage() {
  const router = useRouter();
  const [name, setName] = useState("کارگاه اطلس");
  const [isAddingWorkspace, setIsAddingWorkspace] = useState(false);
  const [tradeType, setTradeType] = useState("تولید درب و پنجره UPVC");
  const [busy, setBusy] = useState(false);
  const [checking, setChecking] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    async function checkWorkspace() {
      const adding = typeof window !== "undefined" && new URLSearchParams(window.location.search).get("new") === "1";
      if (adding) { setIsAddingWorkspace(true); setName("کارگاه جدید"); }
      const supabase = getSupabaseBrowserClient();
      if (!supabase) {
        if (active) {
          setError("اتصال پایگاه داده تنظیم نشده است. فایل .env.local را بررسی کن.");
          setChecking(false);
        }
        return;
      }
      const { data: userData, error: userError } = await supabase.auth.getUser();
      if (userError || !userData.user) {
        router.replace("/login");
        return;
      }
      const { data, error: queryError } = await supabase
        .from("workspace_members")
        .select("workspace_id")
        .eq("user_id", userData.user.id)
        .limit(1);
      if (!active) return;
      if (queryError) {
        setError("بررسی فضای کاری انجام نشد: " + queryError.message);
        setChecking(false);
        return;
      }
      if (data && data.length > 0 && !adding) {
        router.replace("/");
        return;
      }
      setChecking(false);
    }
    checkWorkspace();
    return () => { active = false; };
  }, [router]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      setError("اتصال پایگاه داده تنظیم نشده است.");
      return;
    }
    setBusy(true);
    const { data, error: createError } = await supabase.rpc("create_workspace", {
      p_name: name.trim(),
      p_trade_type: tradeType.trim(),
    });
    if (createError) {
      setError("ساخت فضای کاری انجام نشد: " + createError.message);
      setBusy(false);
      return;
    }
    if (!data) {
      setError("فضای کاری ساخته نشد. دوباره تلاش کن.");
      setBusy(false);
      return;
    }
    setActiveWorkspaceId(data as string);
    router.replace("/");
    router.refresh();
  }

  if (checking) {
    return <main dir="rtl" className="flex min-h-screen items-center justify-center bg-[#f3f5f9] text-sm text-slate-500">در حال بررسی فضای کاری...</main>;
  }

  return (
    <main dir="rtl" className="flex min-h-screen items-center justify-center bg-[#f3f5f9] px-4 py-8 text-[#26364b]">
      <section className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="text-center">
          <h1 className="text-xl font-black text-[#173452]">{isAddingWorkspace ? "افزودن کارگاه جدید" : "راه‌اندازی کارگاه در کارنو"}</h1>
          <p className="mt-2 text-sm leading-7 text-slate-500">{isAddingWorkspace ? "اطلاعات کارگاه جدید را وارد کن. اطلاعات کارگاه‌های قبلی بدون تغییر باقی می‌مانند." : "اطلاعات اولیه فضای کاری‌ات را ثبت کن. بعداً می‌توانی آن‌ها را تغییر بدهی."}</p>
        </div>
        <form onSubmit={handleSubmit} className="mt-7 space-y-4">
          <label className="block text-xs font-semibold text-slate-600">
            نام کارگاه
            <input required value={name} onChange={(e) => setName(e.target.value)} className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-3 text-sm outline-none focus:border-blue-500" />
          </label>
          <label className="block text-xs font-semibold text-slate-600">
            زمینه فعالیت
            <input value={tradeType} onChange={(e) => setTradeType(e.target.value)} className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-3 text-sm outline-none focus:border-blue-500" />
          </label>
          {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-xs leading-6 text-red-700">{error}</p>}
          <button type="submit" disabled={busy || !name.trim()} className="w-full rounded-xl bg-[#2871ca] px-4 py-3 text-sm font-bold text-white disabled:opacity-60">
            {busy ? "در حال ساخت..." : isAddingWorkspace ? "ساخت کارگاه و ورود به آن" : "ثبت و ورود به کارنو"}
          </button>
        </form>
      </section>
    </main>
  );
}
