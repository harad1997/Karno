"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setMessage("");
    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      setError("تنظیمات اتصال به پایگاه داده انجام نشده است.");
      return;
    }
    setBusy(true);
    try {
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: `${window.location.origin}/update-password`,
      });
      if (resetError) throw resetError;
      setMessage("اگر حسابی با این ایمیل وجود داشته باشد، لینک بازیابی رمز عبور برایت ارسال می‌شود. صندوق ورودی و پوشه هرزنامه را بررسی کن.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "ارسال درخواست بازیابی انجام نشد.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main dir="rtl" className="flex min-h-screen items-center justify-center bg-[#f3f5f9] px-4 py-8 text-[#26364b]">
      <section className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="mb-7 text-center">
          <div className="text-2xl font-black text-[#173452]">بازیابی رمز عبور</div>
          <p className="mt-2 text-sm text-slate-500">ایمیل حساب کاربری‌ات را وارد کن.</p>
        </div>
        <form onSubmit={handleSubmit} className="space-y-4">
          <label className="block text-xs font-semibold text-slate-600">
            ایمیل
            <input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)}
              className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-3 text-left text-sm outline-none focus:border-blue-500" />
          </label>
          {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-xs leading-6 text-red-700">{error}</p>}
          {message && <p role="status" className="rounded-lg bg-emerald-50 p-3 text-xs leading-6 text-emerald-700">{message}</p>}
          <button disabled={busy} type="submit" className="w-full rounded-xl bg-[#2871ca] px-4 py-3 text-sm font-bold text-white disabled:opacity-60">
            {busy ? "در حال ارسال..." : "ارسال لینک بازیابی"}
          </button>
        </form>
        <Link href="/login" className="mt-5 block text-center text-xs font-semibold text-[#2871ca]">بازگشت به ورود</Link>
      </section>
    </main>
  );
}
