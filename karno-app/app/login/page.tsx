"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setMessage("");
    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      setError("تنظیمات اتصال به پایگاه داده هنوز انجام نشده است.");
      return;
    }
    setBusy(true);
    try {
      if (mode === "signup") {
        const { data, error: authError } = await supabase.auth.signUp({
          email: email.trim(),
          password,
        });
        if (authError) throw authError;
        if (data.session) {
          router.replace("/");
          router.refresh();
        } else {
          setMessage("حساب ساخته شد. ایمیلت را بررسی کن و پس از تأیید، وارد شو.");
        }
      } else {
        const { error: authError } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (authError) throw authError;
        router.replace("/");
        router.refresh();
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "مشکلی در ورود پیش آمد.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main dir="rtl" className="flex min-h-screen items-center justify-center bg-[#f3f5f9] px-4 py-8 text-[#26364b]">
      <section className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="mb-7 text-center">
          <div className="text-2xl font-black text-[#173452]">کارنو</div>
          <p className="mt-2 text-sm text-slate-500">مدیریت هوشمند کسب‌وکار</p>
        </div>

        <div className="mb-6 grid grid-cols-2 rounded-xl bg-slate-100 p-1 text-sm">
          <button type="button" onClick={() => { setMode("signin"); setError(""); setMessage(""); }}
            className={`rounded-lg px-3 py-2 font-semibold ${mode === "signin" ? "bg-white text-[#173452] shadow-sm" : "text-slate-500"}`}>
            ورود
          </button>
          <button type="button" onClick={() => { setMode("signup"); setError(""); setMessage(""); }}
            className={`rounded-lg px-3 py-2 font-semibold ${mode === "signup" ? "bg-white text-[#173452] shadow-sm" : "text-slate-500"}`}>
            ساخت حساب
          </button>
        </div>

        <h1 className="text-lg font-black">{mode === "signin" ? "ورود به کارنو" : "ساخت حساب کاربری"}</h1>
        <p className="mt-2 text-xs leading-6 text-slate-500">
          {mode === "signin" ? "برای ورود، ایمیل و رمز عبورت را وارد کن." : "برای شروع استفاده از کارنو، حساب خودت را بساز."}
        </p>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <label className="block text-xs font-semibold text-slate-600">
            ایمیل
            <input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)}
              className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3 py-3 text-left text-sm outline-none focus:border-blue-500" />
          </label>
          <label className="block text-xs font-semibold text-slate-600">
            رمز عبور
            <input type="password" required minLength={6} autoComplete={mode === "signin" ? "current-password" : "new-password"}
              value={password} onChange={(e) => setPassword(e.target.value)}
              className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3 py-3 text-left text-sm outline-none focus:border-blue-500" />
          </label>

          {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-xs leading-6 text-red-700">{error}</p>}
          {message && <p role="status" className="rounded-lg bg-emerald-50 p-3 text-xs leading-6 text-emerald-700">{message}</p>}

          <button disabled={busy} type="submit"
            className="w-full rounded-xl bg-[#2871ca] px-4 py-3 text-sm font-bold text-white disabled:opacity-60">
            {busy ? "لطفاً صبر کن..." : mode === "signin" ? "ورود به حساب" : "ایجاد حساب"}
          </button>
        </form>
        {mode === "signin" && <Link href="/forgot-password" className="mt-4 block text-center text-xs font-semibold text-[#2871ca]">رمز عبورم را فراموش کرده‌ام</Link>}
      </section>
    </main>
  );
}
