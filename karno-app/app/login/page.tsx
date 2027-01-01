"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [loginTheme, setLoginTheme] = useState<"light" | "dark">("light");

  useEffect(() => {
    const saved = localStorage.getItem("karno-login-theme");
    if (saved === "dark" || saved === "light") setLoginTheme(saved);
  }, []);

  function changeLoginTheme(next: "light" | "dark") {
    setLoginTheme(next);
    localStorage.setItem("karno-login-theme", next);
  }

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
          router.replace("/setup-workspace");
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
        router.replace("/setup-workspace");
        router.refresh();
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "مشکلی در ورود پیش آمد.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main dir="rtl" data-login-screen data-login-theme={loginTheme} className="relative flex min-h-screen items-center justify-center bg-[#f3f5f9] px-4 py-8 text-[#26364b]">
      <div className="absolute left-4 top-4 flex items-center gap-1 rounded-xl border border-slate-200 bg-white/90 p-1 shadow-sm">
        <button type="button" onClick={() => changeLoginTheme("light")} aria-label="تم روشن صفحه ورود" className={"rounded-lg px-3 py-2 text-xs " + (loginTheme === "light" ? "bg-blue-100 font-bold text-blue-800" : "text-slate-500")}>☀ روشن</button>
        <button type="button" onClick={() => changeLoginTheme("dark")} aria-label="تم تیره صفحه ورود" className={"rounded-lg px-3 py-2 text-xs " + (loginTheme === "dark" ? "bg-slate-700 font-bold text-white" : "text-slate-500")}>☾ تیره</button>
      </div>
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
            <span className="relative mt-2 block">
              <input type={showPassword ? "text" : "password"} required minLength={6} autoComplete={mode === "signin" ? "current-password" : "new-password"}
                value={password} onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-3 pl-12 text-left text-sm outline-none focus:border-blue-500" />
              <button type="button" onClick={() => setShowPassword((value) => !value)}
                aria-label={showPassword ? "مخفی کردن رمز عبور" : "نمایش رمز عبور"}
                title={showPassword ? "مخفی کردن رمز عبور" : "نمایش رمز عبور"}
                className="absolute left-3 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-500 hover:bg-slate-100 hover:text-[#173452]">
                {showPassword ? (
                  <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M3 3l18 18" />
                    <path d="M10.6 10.6a2 2 0 002.8 2.8" />
                    <path d="M9.9 5.2A10.8 10.8 0 0112 5c5.2 0 9 5.2 9 7a9.8 9.8 0 01-2.1 3.2M6.2 6.2C3.9 7.7 3 10.1 3 12c0 1.8 3.8 7 9 7 1.2 0 2.3-.3 3.3-.8" />
                  </svg>
                ) : (
                  <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M3 12s3.2-7 9-7 9 7 9 7-3.2 7-9 7-9-7-9-7z" />
                    <circle cx="12" cy="12" r="2.5" />
                  </svg>
                )}
              </button>
            </span>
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
