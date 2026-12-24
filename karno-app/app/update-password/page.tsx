"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

export default function UpdatePasswordPage() {
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [checking, setChecking] = useState(true);
  const [hasSession, setHasSession] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      setError("اتصال به پایگاه داده تنظیم نشده است.");
      setChecking(false);
      return;
    }
    supabase.auth.getSession().then(({ data, error: sessionError }) => {
      if (sessionError) setError("لینک بازیابی معتبر نیست یا منقضی شده است. دوباره درخواست بازیابی بده.");
      setHasSession(Boolean(data.session));
      setChecking(false);
    });
  }, []);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setMessage("");
    if (password.length < 8) {
      setError("رمز عبور باید حداقل ۸ کاراکتر باشد.");
      return;
    }
    if (password !== confirmPassword) {
      setError("تکرار رمز عبور با رمز جدید یکسان نیست.");
      return;
    }
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return;
    setBusy(true);
    try {
      const { error: updateError } = await supabase.auth.updateUser({ password });
      if (updateError) throw updateError;
      setMessage("رمز عبور با موفقیت تغییر کرد. حالا می‌توانی وارد کارنو شوی.");
      setHasSession(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "تغییر رمز عبور انجام نشد.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main dir="rtl" className="flex min-h-screen items-center justify-center bg-[#f3f5f9] px-4 py-8 text-[#26364b]">
      <section className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <h1 className="text-center text-2xl font-black text-[#173452]">تنظیم رمز عبور جدید</h1>
        {checking ? <p className="mt-6 text-center text-sm text-slate-500">در حال بررسی لینک بازیابی...</p> :
          hasSession ? (
            <form onSubmit={handleSubmit} className="mt-7 space-y-4">
              <label className="block text-xs font-semibold text-slate-600">
                رمز عبور جدید
                <input type="password" required minLength={8} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)}
                  className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-3 text-left text-sm outline-none focus:border-blue-500" />
              </label>
              <label className="block text-xs font-semibold text-slate-600">
                تکرار رمز عبور جدید
                <input type="password" required minLength={8} autoComplete="new-password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)}
                  className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-3 text-left text-sm outline-none focus:border-blue-500" />
              </label>
              {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-xs leading-6 text-red-700">{error}</p>}
              <button disabled={busy} type="submit" className="w-full rounded-xl bg-[#2871ca] px-4 py-3 text-sm font-bold text-white disabled:opacity-60">
                {busy ? "در حال ذخیره..." : "ثبت رمز عبور جدید"}
              </button>
            </form>
          ) : <p className="mt-6 text-center text-sm leading-7 text-slate-600">نشست بازیابی پیدا نشد یا لینک منقضی شده است. از صفحه ورود دوباره درخواست بازیابی بده.</p>}
        {message && <p role="status" className="mt-4 rounded-lg bg-emerald-50 p-3 text-xs leading-6 text-emerald-700">{message}</p>}
        {error && !hasSession && <p role="alert" className="mt-4 rounded-lg bg-red-50 p-3 text-xs leading-6 text-red-700">{error}</p>}
        {!checking && <Link href="/login" className="mt-5 block text-center text-xs font-semibold text-[#2871ca]">رفتن به صفحه ورود</Link>}
      </section>
    </main>
  );
}
