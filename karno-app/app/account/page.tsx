"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

export default function AccountPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [emailMessage, setEmailMessage] = useState("");
  const [passwordMessage, setPasswordMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return;
    supabase.auth.getUser().then(({ data }) => {
      if (data.user?.email) setEmail(data.user.email);
    });
  }, []);

  async function changeEmail(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setEmailMessage("");
    if (newEmail.trim().toLowerCase() === email.toLowerCase()) {
      setError("ایمیل جدید با ایمیل فعلی یکسان است.");
      return;
    }
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return;
    setBusy(true);
    try {
      const { error: updateError } = await supabase.auth.updateUser({ email: newEmail.trim() });
      if (updateError) throw updateError;
      setEmailMessage("درخواست تغییر ایمیل ثبت شد. پیام تأیید را در صندوق ایمیل بررسی کن؛ ممکن است برای تأیید به ایمیل فعلی و جدید پیام ارسال شود.");
      setNewEmail("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "تغییر ایمیل انجام نشد.");
    } finally {
      setBusy(false);
    }
  }

  async function changePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setPasswordMessage("");
    if (newPassword.length < 8) {
      setError("رمز عبور جدید باید حداقل ۸ کاراکتر باشد.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("تکرار رمز عبور با رمز جدید یکسان نیست.");
      return;
    }
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return;
    setBusy(true);
    try {
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email,
        password: currentPassword,
      });
      if (signInError) throw new Error("رمز عبور فعلی درست نیست.");
      const { error: updateError } = await supabase.auth.updateUser({ password: newPassword });
      if (updateError) throw updateError;
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setPasswordMessage("رمز عبور با موفقیت تغییر کرد.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "تغییر رمز عبور انجام نشد.");
    } finally {
      setBusy(false);
    }
  }

  async function signOut() {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return;
    await supabase.auth.signOut();
    router.replace("/login");
    router.refresh();
  }

  return (
    <main dir="rtl" className="min-h-screen bg-[#f3f5f9] px-4 py-8 text-[#26364b]">
      <div className="mx-auto max-w-2xl">
        <Link href="/" className="text-xs font-semibold text-[#2871ca]">← بازگشت به داشبورد</Link>
        <h1 className="mt-5 text-2xl font-black text-[#173452]">تنظیمات حساب کاربری</h1>
        <p className="mt-2 text-sm text-slate-500">مدیریت ایمیل ورود و رمز عبور حساب کارنو</p>

        <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <h2 className="text-base font-black">تغییر ایمیل</h2>
          <p className="mt-2 text-xs leading-6 text-slate-500">ایمیل فعلی حساب: <b dir="ltr">{email || "در حال دریافت..."}</b></p>
          <form onSubmit={changeEmail} className="mt-4 space-y-3">
            <label className="block text-xs font-semibold text-slate-600">
              ایمیل جدید
              <input type="email" required autoComplete="email" value={newEmail} onChange={(e) => setNewEmail(e.target.value)}
                className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-3 text-left text-sm outline-none focus:border-blue-500" />
            </label>
            <button disabled={busy || !email} type="submit" className="rounded-xl bg-[#2871ca] px-5 py-3 text-xs font-bold text-white disabled:opacity-50">ثبت درخواست تغییر ایمیل</button>
          </form>
          {emailMessage && <p role="status" className="mt-3 rounded-lg bg-emerald-50 p-3 text-xs leading-6 text-emerald-700">{emailMessage}</p>}
        </section>

        <section className="mt-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <h2 className="text-base font-black">تغییر رمز عبور</h2>
          <p className="mt-2 text-xs leading-6 text-slate-500">برای امنیت حساب، ابتدا رمز فعلی را وارد کن.</p>
          <form onSubmit={changePassword} className="mt-4 space-y-3">
            <label className="block text-xs font-semibold text-slate-600">
              رمز عبور فعلی
              <input type="password" required autoComplete="current-password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)}
                className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-3 text-left text-sm outline-none focus:border-blue-500" />
            </label>
            <label className="block text-xs font-semibold text-slate-600">
              رمز عبور جدید
              <input type="password" required minLength={8} autoComplete="new-password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)}
                className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-3 text-left text-sm outline-none focus:border-blue-500" />
            </label>
            <label className="block text-xs font-semibold text-slate-600">
              تکرار رمز عبور جدید
              <input type="password" required minLength={8} autoComplete="new-password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)}
                className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-3 text-left text-sm outline-none focus:border-blue-500" />
            </label>
            <button disabled={busy || !email} type="submit" className="rounded-xl bg-[#2871ca] px-5 py-3 text-xs font-bold text-white disabled:opacity-50">ذخیره رمز عبور جدید</button>
          </form>
          {passwordMessage && <p role="status" className="mt-3 rounded-lg bg-emerald-50 p-3 text-xs leading-6 text-emerald-700">{passwordMessage}</p>}
        </section>

        {error && <p role="alert" className="mt-4 rounded-lg bg-red-50 p-3 text-xs leading-6 text-red-700">{error}</p>}
        <button onClick={signOut} className="mt-5 rounded-xl border border-red-200 bg-white px-5 py-3 text-xs font-bold text-red-600">خروج از حساب</button>
      </div>
    </main>
  );
}
