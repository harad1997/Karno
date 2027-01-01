"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { getActiveWorkspaceMembership } from "@/lib/workspace-context";
import Link from "next/link";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

type Order = { id: string; order_number: string; order_type: "sale" | "purchase"; status: string; production_stage: string; order_date: string; total: number; contact_id: string | null };
type Contact = { id: string; name: string };
type Payment = { id: string; order_id: string | null; direction: "received" | "paid"; amount: number; paid_at: string };
type Item = { id: string; name: string; unit: string };
type Movement = { item_id: string; quantity: number; movement_type: string; notes: string | null };

const money = (value: number) => new Intl.NumberFormat("fa-IR").format(Math.round(value || 0));
const dateFa = (value: string) => value ? new Intl.DateTimeFormat("fa-IR-u-ca-persian", { year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(value + "T12:00:00")) : "—";
const statusText: Record<string, string> = { draft: "پیش‌نویس", pending: "در انتظار تأیید", confirmed: "تأییدشده", in_production: "در حال تولید", ready: "آماده تحویل", completed: "تکمیل‌شده", cancelled: "لغوشده" };
const stageText: Record<string, string> = { registered: "ثبت سفارش", waiting_production: "در انتظار تولید", in_production: "در حال تولید", ready_for_installation: "آماده نصب", installing: "در حال نصب", delivered: "تحویل‌شده", in_transit: "در مسیر", received: "دریافت‌شده" };

type DashboardStatIconKind = "orders" | "received" | "balance" | "paid";

function DashboardStatIcon({ kind }: { kind: DashboardStatIconKind }) {
  const common = { fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  return (
    <svg viewBox="0 0 32 32" width="27" height="27" aria-hidden="true" className={`karno-stat-icon-svg karno-stat-icon-${kind}`} {...common}>
      {kind === "orders" && <>
        <rect x="8" y="5.5" width="16" height="21" rx="3" />
        <path d="M12 5.5V4.8A1.8 1.8 0 0 1 13.8 3h4.4A1.8 1.8 0 0 1 20 4.8v.7M12.5 13h7M12.5 18h7M12.5 23h4" />
        <path d="m10.5 13 .8.8 1.5-1.6M10.5 18l.8.8 1.5-1.6" />
      </>}
      {kind === "received" && <>
        <path d="M5 13.5h22v11a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2z" />
        <path d="M5 13.5 8 7h16l3 6.5M20.5 19h6.5" />
        <path d="M16 3v12m-4-4 4 4 4-4" />
        <circle cx="22.5" cy="19" r="1" fill="currentColor" stroke="none" />
      </>}
      {kind === "balance" && <>
        <rect x="4.5" y="8" width="23" height="19" rx="3" />
        <path d="M5 12h22M9 8V6.5A2.5 2.5 0 0 1 11.5 4H24" />
        <path d="M17 19h7m-3.5-3.5v7" />
        <circle cx="10" cy="20" r="1.5" fill="currentColor" stroke="none" />
      </>}
      {kind === "paid" && <>
        <path d="M5 13.5h22v11a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2z" />
        <path d="M5 13.5 8 7h16l3 6.5M20.5 19h6.5" />
        <path d="M16 16V4m-4 4 4-4 4 4" />
        <circle cx="22.5" cy="19" r="1" fill="currentColor" stroke="none" />
      </>}
    </svg>
  );
}

export default function Home() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [items, setItems] = useState<Item[]>([]);
  const [movements, setMovements] = useState<Movement[]>([]);
  const [workspaceName, setWorkspaceName] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError("");
    const supabase = getSupabaseBrowserClient();
    if (!supabase) { setError("اتصال پایگاه داده در دسترس نیست."); setLoading(false); return; }
    const { data: auth, error: authError } = await supabase.auth.getUser();
    if (authError || !auth.user) { setError("برای مشاهده داشبورد وارد حساب کاربری شو."); setLoading(false); return; }
    const { data: memberships, error: memberError } = await getActiveWorkspaceMembership(supabase, auth.user.id);
    if (memberError || !memberships?.[0]?.workspace_id) { setError("اطلاعات کارگاه پیدا نشد."); setLoading(false); return; }
    const workspaceId = memberships[0].workspace_id;
    const [workspaceResult, orderResult, contactResult, paymentResult, itemResult, movementResult] = await Promise.all([
      supabase.from("workspaces").select("name").eq("id", workspaceId).maybeSingle(),
      supabase.from("orders").select("id,order_number,order_type,status,production_stage,order_date,total,contact_id").eq("workspace_id", workspaceId).order("created_at", { ascending: false }),
      supabase.from("contacts").select("id,name").eq("workspace_id", workspaceId),
      supabase.from("payments").select("id,order_id,direction,amount,paid_at").eq("workspace_id", workspaceId).order("paid_at", { ascending: false }),
      supabase.from("items").select("id,name,unit").eq("workspace_id", workspaceId).eq("is_active", true),
      supabase.from("stock_movements").select("item_id,quantity,movement_type,notes").eq("workspace_id", workspaceId),
    ]);
    const failure = workspaceResult.error || orderResult.error || contactResult.error || paymentResult.error || itemResult.error || movementResult.error;
    if (failure) { setError("دریافت اطلاعات داشبورد کامل نشد: " + failure.message); setLoading(false); return; }
    setWorkspaceName(workspaceResult.data?.name ?? "");
    setOrders((orderResult.data ?? []) as Order[]);
    setContacts((contactResult.data ?? []) as Contact[]);
    setPayments((paymentResult.data ?? []) as Payment[]);
    setItems((itemResult.data ?? []) as Item[]);
    setMovements((movementResult.data ?? []) as Movement[]);
    setLoading(false);
  }, []);

  useEffect(() => { void loadDashboard(); }, [loadDashboard]);

  const todayIso = new Date().toLocaleDateString("en-CA");
  const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString();
  const todayLabel = new Intl.DateTimeFormat("fa-IR-u-ca-persian", { weekday: "long", year: "numeric", month: "long", day: "numeric" }).format(new Date());
  const gregorianLabel = new Intl.DateTimeFormat("fa-IR-u-ca-gregory", { year: "numeric", month: "long", day: "numeric" }).format(new Date());
  const contactsById = useMemo(() => new Map(contacts.map((contact) => [contact.id, contact.name])), [contacts]);
  const sales = useMemo(() => orders.filter((order) => order.order_type === "sale" && order.status !== "cancelled"), [orders]);
  const purchases = useMemo(() => orders.filter((order) => order.order_type === "purchase" && order.status !== "cancelled"), [orders]);
  const receivedThisMonth = payments.filter((payment) => payment.direction === "received" && payment.paid_at >= monthStart).reduce((sum, payment) => sum + Number(payment.amount), 0);
  const paidThisMonth = payments.filter((payment) => payment.direction === "paid" && payment.paid_at >= monthStart).reduce((sum, payment) => sum + Number(payment.amount), 0);
  const saleOrderIds = new Set(sales.map((order) => order.id));
  const receivedForSales = payments.filter((payment) => payment.direction === "received" && payment.order_id && saleOrderIds.has(payment.order_id)).reduce((sum, payment) => sum + Number(payment.amount), 0);
  const outstanding = Math.max(0, sales.reduce((sum, order) => sum + Number(order.total), 0) - receivedForSales);
  const todayOrders = sales.filter((order) => order.order_date === todayIso).length;
  const activeOrders = sales.filter((order) => !["completed", "cancelled"].includes(order.status));
  const productionCount = sales.filter((order) => ["waiting_production", "in_production"].includes(order.production_stage)).length;
  const installationCount = sales.filter((order) => ["ready_for_installation", "installing"].includes(order.production_stage)).length;
  const completedCount = sales.filter((order) => ["delivered", "received"].includes(order.production_stage) || order.status === "completed").length;
  const stockSummary = useMemo(() => {
    const totals = new Map<string, number>();
    movements.forEach((row) => {
      const increase = row.movement_type === "adjustment" && (row.notes ?? "").startsWith("__karno_count_increase__");
      const decrease = row.movement_type === "adjustment" && (row.notes ?? "").startsWith("__karno_count_decrease__");
      const sign = ["receipt", "return"].includes(row.movement_type) || increase ? 1 : ["consumption", "waste"].includes(row.movement_type) || decrease ? -1 : 0;
      totals.set(row.item_id, (totals.get(row.item_id) ?? 0) + sign * Number(row.quantity));
    });
    return items.map((item) => ({ ...item, balance: totals.get(item.id) ?? 0 })).filter((item) => item.balance > 0).sort((a, b) => a.name.localeCompare(b.name, "fa")).slice(0, 5);
  }, [items, movements]);
  const recentOrders = sales.slice(0, 5);
  const netCash = receivedThisMonth - paidThisMonth;

  return (
    <main dir="rtl" className="karno-home-page min-h-screen px-3 py-5 text-[#26364b] sm:px-6 sm:py-7">
      <div className="mx-auto max-w-[1500px]">
        <section className="karno-home-heading mb-5 flex flex-wrap items-center justify-between gap-4 rounded-2xl border p-4 shadow-sm sm:p-5">
          <div>
            <div className="mb-2 text-[11px] opacity-70">داشبورد کارگاه</div>
            <h1 className="text-xl font-black sm:text-2xl">سلام، روزت بخیر 👋</h1>
            <p className="mt-1 text-xs opacity-75">{workspaceName ? "کارگاه " + workspaceName + " · " : ""}{todayLabel}</p>
            <p className="mt-1 text-[10px] opacity-60">تاریخ میلادی: {gregorianLabel}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href="/orders" className="rounded-lg border px-4 py-2.5 text-xs font-bold">فهرست سفارش‌ها</Link>
            <Link href="/orders" className="rounded-lg bg-[#2871ca] px-4 py-2.5 text-xs font-bold text-white shadow-sm">+ سفارش جدید</Link>
          </div>
        </section>

        {error && <div role="alert" className="mb-4 rounded-xl border border-red-300 bg-red-50 p-3 text-xs text-red-800">{error}</div>}
        {loading ? <div className="rounded-xl border p-8 text-center text-sm">در حال دریافت آمار واقعی کارگاه…</div> : <>
          <section className="karno-home-stats mb-5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { title: "سفارش‌های امروز", value: money(todayOrders), note: "سفارش فروش ثبت‌شده امروز", icon: "orders" as const },
              { title: "دریافتی این ماه", value: money(receivedThisMonth), note: "بر اساس تراکنش‌های ثبت‌شده", icon: "received" as const },
              { title: "مانده حساب فروش", value: money(outstanding), note: "مبلغ سفارش‌ها منهای دریافتی‌ها", icon: "balance" as const },
              { title: "پرداختی این ماه", value: money(paidThisMonth), note: "بر اساس تراکنش‌های ثبت‌شده", icon: "paid" as const },
            ].map((item) => <article key={item.title} className="karno-home-stat flex min-h-[112px] items-start justify-between rounded-xl border p-4 shadow-sm">
              <div><div className="text-xs opacity-70">{item.title}</div><strong className="mt-3 block break-all text-lg font-black tracking-tight">{item.value}</strong><div className="mt-2 text-[10px] opacity-60">{item.note}</div></div>
              <span className={`karno-stat-icon-shell karno-stat-icon-shell-${item.icon}`}><span className="karno-stat-icon-glow" /><DashboardStatIcon kind={item.icon} /></span>
            </article>)}
          </section>

          <section className="karno-home-card mb-5 rounded-xl border p-4 shadow-sm sm:p-5">
            <div className="mb-4 flex items-center justify-between gap-3"><div><h2 className="text-sm font-black">آخرین سفارش‌های فروش</h2><p className="mt-1 text-[10px] opacity-65">بر اساس سفارش‌های ثبت‌شده در کارنو</p></div><Link href="/orders" className="text-[11px] font-semibold text-blue-600">مشاهده همه</Link></div>
            {recentOrders.length ? <><div className="karno-home-table-head hidden grid-cols-[1fr_1.4fr_1fr_1.2fr_1fr] gap-3 border-b pb-3 text-[10px] opacity-60 sm:grid"><span>کد سفارش</span><span>مشتری</span><span>تاریخ</span><span>مبلغ کل</span><span>وضعیت</span></div>
              <div className="karno-home-order-list divide-y">{recentOrders.map((order) => <div key={order.id} className="karno-home-order-row grid grid-cols-2 gap-3 py-3 text-xs sm:grid-cols-[1fr_1.4fr_1fr_1.2fr_1fr] sm:items-center">
                <span className="font-semibold">{order.order_number}</span><span className="font-bold">{order.contact_id ? contactsById.get(order.contact_id) ?? "مشتری ثبت‌نشده" : "بدون مشتری"}<span className="mt-1 block text-[10px] font-normal opacity-65">{statusText[order.status] ?? order.status}</span></span><span className="text-[10px] opacity-70">{dateFa(order.order_date)}</span><span className="font-semibold">{money(Number(order.total))} تومان</span><span className="w-fit rounded-full bg-blue-50 px-2.5 py-1 text-[10px] text-blue-700">{stageText[order.production_stage] ?? order.production_stage}</span>
              </div>)}</div></> : <p className="py-6 text-center text-xs opacity-65">هنوز سفارش فروشی ثبت نشده است.</p>}
          </section>

          <section className="karno-home-card mb-5 rounded-xl border p-4 shadow-sm sm:p-5">
            <div className="flex items-center justify-between"><div><h2 className="text-sm font-black">نمای کلی مالی</h2><p className="mt-1 text-[10px] opacity-65">خلاصه تراکنش‌های ثبت‌شده در ماه جاری</p></div><Link href="/finance" className="text-[11px] font-semibold text-blue-600">رفتن به مالی</Link></div>
            <div className="karno-home-inset mt-4 rounded-lg border p-4"><div className="text-[10px] opacity-70">خالص جریان نقدی ماه جاری</div><div className="mt-2 text-lg font-black">{netCash >= 0 ? "+" : "−"}{money(Math.abs(netCash))} تومان</div><span className="mt-2 inline-block rounded-full bg-emerald-50 px-2.5 py-1 text-[10px] text-emerald-700">{netCash >= 0 ? "مثبت" : "منفی"}</span></div>
            <div className="mt-4 grid grid-cols-2 gap-4 text-xs sm:grid-cols-4"><div><div className="text-[10px] opacity-60">دریافتی‌ها</div><strong className="mt-2 block">{money(receivedThisMonth)}</strong></div><div><div className="text-[10px] opacity-60">پرداختی‌ها</div><strong className="mt-2 block">{money(paidThisMonth)}</strong></div><div><div className="text-[10px] opacity-60">تعداد سفارش فروش</div><strong className="mt-2 block">{money(sales.length)}</strong></div><div><div className="text-[10px] opacity-60">تعداد سفارش خرید</div><strong className="mt-2 block">{money(purchases.length)}</strong></div></div>
          </section>

          <section className="karno-home-bottom grid gap-4 sm:grid-cols-2">
            <article className="karno-home-card rounded-xl border p-4 shadow-sm sm:p-5"><h2 className="text-sm font-black">موجودی فعلی انبار</h2><p className="mt-1 text-[10px] opacity-65">موجودی محاسبه‌شده از ورود، خروج، برگشت و اصلاح موجودی</p>
              {stockSummary.length ? <div className="mt-4 space-y-3">{stockSummary.map((item) => <div key={item.id} className="flex items-center justify-between gap-3 border-b pb-2 text-xs last:border-0"><span className="font-semibold">{item.name}</span><strong>{money(item.balance)} {item.unit}</strong></div>)}</div> : <p className="py-5 text-center text-xs opacity-65">هنوز گردش موجودی ثبت نشده است.</p>}
              <Link href="/inventory" className="mt-4 inline-block text-[11px] font-semibold text-blue-600">مشاهده انبار ←</Link>
            </article>
            <article className="karno-home-card rounded-xl border p-4 shadow-sm sm:p-5"><h2 className="text-sm font-black">وضعیت تولید و نصب</h2><p className="mt-1 text-[10px] opacity-65">بر اساس مرحله ثبت‌شده برای سفارش‌های فروش</p>
              <div className="mt-5 grid grid-cols-3 gap-2"><div className="karno-home-status karno-home-status-amber rounded-xl p-3 text-center"><strong className="block text-xl">{money(productionCount)}</strong><span className="mt-1 block text-[10px]">در انتظار/حال تولید</span></div><div className="karno-home-status karno-home-status-blue rounded-xl p-3 text-center"><strong className="block text-xl">{money(installationCount)}</strong><span className="mt-1 block text-[10px]">آماده/در حال نصب</span></div><div className="karno-home-status karno-home-status-green rounded-xl p-3 text-center"><strong className="block text-xl">{money(completedCount)}</strong><span className="mt-1 block text-[10px]">تحویل‌شده</span></div></div><p className="mt-4 text-[10px] opacity-60">سفارش‌های فعال: {money(activeOrders.length)}</p>
            </article>
          </section>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-[10px] opacity-60"><span>آمار از اطلاعات ثبت‌شده کارگاه خوانده می‌شود.</span><button type="button" onClick={() => void loadDashboard()} className="rounded-lg border px-3 py-2">به‌روزرسانی آمار</button></div>
        </>}
      </div>
    </main>
  );
}
