"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { getActiveWorkspaceMembership } from "@/lib/workspace-context";

const VAPID_PUBLIC_KEY = "BHbLX9HHK6Qt5XM-90rUd-SRb4RC8yRxnKFVOu9LSfg_Slhzr4ct6j6rnhpR-akh1kcrGfFXI02NjK6mPJd2KJs";

function urlBase64ToUint8Array(value: string) {
  const padding = "=".repeat((4 - (value.length % 4)) % 4);
  const base64 = (value + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = window.atob(base64);
  return Uint8Array.from([...raw].map((char) => char.charCodeAt(0)));
}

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
  const [pushSupported, setPushSupported] = useState(false);
  const [pushEnabled, setPushEnabled] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);
  const [pushMessage, setPushMessage] = useState("");
  const [pushError, setPushError] = useState("");

  useEffect(() => {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return;
    supabase.auth.getUser().then(({ data }) => {
      if (data.user?.email) setEmail(data.user.email);
    });
    const supported = typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
    setPushSupported(supported);
    if (supported) {
      navigator.serviceWorker.register("/sw.js")
        .then((registration) => registration.pushManager.getSubscription())
        .then((subscription) => setPushEnabled(Boolean(subscription)))
        .catch(() => setPushError("مرورگر نتوانست سرویس اعلان کارنو را آماده کند."));
    }
  }, []);

  async function enablePush() {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return;
    setPushBusy(true); setPushError(""); setPushMessage("");
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") throw new Error(permission === "denied" ? "اجازه اعلان برای کارنو در مرورگر مسدود شده است. از تنظیمات سایت، اعلان‌ها را مجاز کن." : "برای فعال‌سازی باید اجازه نمایش اعلان را بدهی.");
      const { data: userData, error: userError } = await supabase.auth.getUser();
      if (userError || !userData.user) throw new Error("ابتدا دوباره وارد حساب کارنو شو.");
      const { data: membership, error: membershipError } = await supabase
        .from("workspace_members").select("workspace_id").eq("user_id", userData.user.id).limit(1).maybeSingle();
      if (membershipError || !membership?.workspace_id) throw new Error("کارگاه متصل به حساب پیدا نشد.");
      const registration = await navigator.serviceWorker.register("/sw.js");
      const subscription = await registration.pushManager.getSubscription() || await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY) as BufferSource,
      });
      const json = subscription.toJSON();
      const p256dh = json.keys?.p256dh;
      const auth = json.keys?.auth;
      if (!p256dh || !auth) throw new Error("اطلاعات اشتراک اعلان از مرورگر دریافت نشد.");
      const { error: saveError } = await supabase.from("push_subscriptions").upsert({
        user_id: userData.user.id,
        workspace_id: membership.workspace_id,
        endpoint: subscription.endpoint,
        p256dh,
        auth,
        subscription: json,
        updated_at: new Date().toISOString(),
      }, { onConflict: "endpoint" });
      if (saveError) throw saveError;
      setPushEnabled(true);
      setPushMessage("اعلان‌های کارنو روی این دستگاه فعال شد. یادآوری چک‌های فردا، امروز و سررسید گذشته هر روز ساعت ۸ صبح به وقت ایران ارسال می‌شود.");
    } catch (e) {
      setPushError(e instanceof Error ? e.message : "فعال‌سازی اعلان انجام نشد.");
    } finally { setPushBusy(false); }
  }

  async function disablePush() {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return;
    setPushBusy(true); setPushError(""); setPushMessage("");
    try {
      const registration = await navigator.serviceWorker.getRegistration("/");
      const subscription = await registration?.pushManager.getSubscription();
      if (subscription) {
        await supabase.from("push_subscriptions").delete().eq("endpoint", subscription.endpoint);
        await subscription.unsubscribe();
      }
      setPushEnabled(false);
      setPushMessage("اعلان‌های کارنو برای این دستگاه غیرفعال شد.");
    } catch (e) {
      setPushError(e instanceof Error ? e.message : "غیرفعال‌سازی اعلان انجام نشد.");
    } finally { setPushBusy(false); }
  }

  async function changeEmail(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(""); setEmailMessage("");
    if (newEmail.trim().toLowerCase() === email.toLowerCase()) { setError("ایمیل جدید با ایمیل فعلی یکسان است."); return; }
    const supabase = getSupabaseBrowserClient(); if (!supabase) return;
    setBusy(true);
    try {
      const { error: updateError } = await supabase.auth.updateUser({ email: newEmail.trim() });
      if (updateError) throw updateError;
      setEmailMessage("درخواست تغییر ایمیل ثبت شد. پیام تأیید را در صندوق ایمیل بررسی کن؛ ممکن است برای تأیید به ایمیل فعلی و جدید پیام ارسال شود.");
      setNewEmail("");
    } catch (e) { setError(e instanceof Error ? e.message : "تغییر ایمیل انجام نشد."); }
    finally { setBusy(false); }
  }

  async function changePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(""); setPasswordMessage("");
    if (newPassword.length < 8) { setError("رمز عبور جدید باید حداقل ۸ کاراکتر باشد."); return; }
    if (newPassword !== confirmPassword) { setError("تکرار رمز عبور با رمز جدید یکسان نیست."); return; }
    const supabase = getSupabaseBrowserClient(); if (!supabase) return;
    setBusy(true);
    try {
      const { error: signInError } = await supabase.auth.signInWithPassword({ email, password: currentPassword });
      if (signInError) throw new Error("رمز عبور فعلی درست نیست.");
      const { error: updateError } = await supabase.auth.updateUser({ password: newPassword });
      if (updateError) throw updateError;
      setCurrentPassword(""); setNewPassword(""); setConfirmPassword("");
      setPasswordMessage("رمز عبور با موفقیت تغییر کرد.");
    } catch (e) { setError(e instanceof Error ? e.message : "تغییر رمز عبور انجام نشد."); }
    finally { setBusy(false); }
  }

  async function signOut() {
    const supabase = getSupabaseBrowserClient(); if (!supabase) return;
    await supabase.auth.signOut(); router.replace("/login"); router.refresh();
  }

  return (
    <main dir="rtl" className="min-h-screen bg-[#f3f5f9] px-4 py-8 text-[#26364b]">
      <div className="mx-auto max-w-2xl">
        <Link href="/" className="text-xs font-semibold text-[#2871ca]">← بازگشت به داشبورد</Link>
        <h1 className="mt-5 text-2xl font-black text-[#173452]">تنظیمات حساب کاربری</h1>
        <p className="mt-2 text-sm text-slate-500">مدیریت حساب و روش‌های اطلاع‌رسانی کارنو</p>

        <section className="mt-6 rounded-2xl border border-blue-100 bg-white p-5 shadow-sm sm:p-6">
          <div className="flex items-center justify-between gap-3">
            <div><h2 className="text-base font-black">اعلان‌های کارنو</h2><p className="mt-1 text-xs leading-6 text-slate-500">دریافت یادآوری روی همین گوشی یا مرورگر، حتی وقتی صفحه کارنو باز نیست.</p></div>
            <span className={"shrink-0 rounded-full px-3 py-1 text-[11px] font-bold " + (pushEnabled ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500")}>{pushEnabled ? "فعال" : "غیرفعال"}</span>
          </div>
          {!pushSupported && <p className="mt-4 rounded-xl bg-amber-50 p-3 text-xs leading-6 text-amber-800">این مرورگر از اعلان‌های Push پشتیبانی نمی‌کند. از Chrome یا مرورگر به‌روز استفاده کن.</p>}
          {pushSupported && <button type="button" disabled={pushBusy} onClick={pushEnabled ? disablePush : enablePush} className={"mt-4 w-full rounded-xl px-4 py-3 text-sm font-bold text-white disabled:opacity-50 " + (pushEnabled ? "bg-slate-600" : "bg-[#2871ca]")}>{pushBusy ? "در حال انجام..." : pushEnabled ? "غیرفعال‌کردن اعلان این دستگاه" : "فعال‌کردن اعلان روی این دستگاه"}</button>}
          {pushMessage && <p role="status" className="mt-3 rounded-lg bg-emerald-50 p-3 text-xs leading-6 text-emerald-700">{pushMessage}</p>}
          {pushError && <p role="alert" className="mt-3 rounded-lg bg-red-50 p-3 text-xs leading-6 text-red-700">{pushError}</p>}
          <p className="mt-3 text-[11px] leading-5 text-slate-400">برای دریافت اعلان باید اجازه نمایش اعلان را در مرورگر تأیید کنی. در آیفون معمولاً لازم است کارنو ابتدا به صفحه اصلی (Home Screen) اضافه شود.</p>
        </section>

        <section className="mt-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <h2 className="text-base font-black">تغییر ایمیل</h2>
          <p className="mt-2 text-xs leading-6 text-slate-500">ایمیل فعلی حساب: <b dir="ltr">{email || "در حال دریافت..."}</b></p>
          <form onSubmit={changeEmail} className="mt-4 space-y-3">
            <label className="block text-xs font-semibold text-slate-600">ایمیل جدید<input type="email" required autoComplete="email" value={newEmail} onChange={(e) => setNewEmail(e.target.value)} className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-3 text-left text-sm outline-none focus:border-blue-500" /></label>
            <button disabled={busy || !email} type="submit" className="rounded-xl bg-[#2871ca] px-5 py-3 text-xs font-bold text-white disabled:opacity-50">ثبت درخواست تغییر ایمیل</button>
          </form>
          {emailMessage && <p role="status" className="mt-3 rounded-lg bg-emerald-50 p-3 text-xs leading-6 text-emerald-700">{emailMessage}</p>}
        </section>

        <section className="mt-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <h2 className="text-base font-black">تغییر رمز عبور</h2>
          <p className="mt-2 text-xs leading-6 text-slate-500">برای امنیت حساب، ابتدا رمز فعلی را وارد کن.</p>
          <form onSubmit={changePassword} className="mt-4 space-y-3">
            <label className="block text-xs font-semibold text-slate-600">رمز عبور فعلی<input type="password" required autoComplete="current-password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-3 text-left text-sm outline-none focus:border-blue-500" /></label>
            <label className="block text-xs font-semibold text-slate-600">رمز عبور جدید<input type="password" required minLength={8} autoComplete="new-password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-3 text-left text-sm outline-none focus:border-blue-500" /></label>
            <label className="block text-xs font-semibold text-slate-600">تکرار رمز عبور جدید<input type="password" required minLength={8} autoComplete="new-password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-3 text-left text-sm outline-none focus:border-blue-500" /></label>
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