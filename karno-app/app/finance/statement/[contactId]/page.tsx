"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

type Contact = { id: string; name: string; phone: string | null; address: string | null; is_customer: boolean; is_supplier: boolean };
type Order = { id: string; order_number: string; order_type: "sale" | "purchase"; total: number; order_date: string; notes: string | null };
type Payment = { id: string; order_id: string | null; direction: "received" | "paid"; amount: number; payment_method: string; paid_at: string; bank_name: string | null; tracking_number: string | null; cheque_sayad_number: string | null; notes: string | null };
type Entry = { id: string; date: string; title: string; detail: string; debit: number; credit: number; sort: number };

const money = (value: number) => new Intl.NumberFormat("fa-IR").format(Math.round(value || 0));
const dateLabel = (value: string) => value ? new Intl.DateTimeFormat("fa-IR-u-ca-persian", { year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(value.slice(0, 10) + "T12:00:00")) : "—";
const methodLabel = (value: string) => ({ cash: "نقدی", bank_transfer: "واریز بانکی", card: "کارت‌خوان", cheque: "چک", other: "سایر" }[value] ?? value);

export default function ContactStatementPage() {
  const params = useParams<{ contactId: string }>();
  const contactId = params.contactId;
  const [workspaceId, setWorkspaceId] = useState("");
  const [contact, setContact] = useState<Contact | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadStatement = useCallback(async () => {
    setLoading(true); setError("");
    const supabase = getSupabaseBrowserClient();
    if (!supabase) { setError("اتصال پایگاه داده تنظیم نشده است."); setLoading(false); return; }
    const { data: userData, error: userError } = await supabase.auth.getUser();
    if (userError || !userData.user) { setError("برای مشاهده صورتحساب ابتدا وارد حساب کاربری شو."); setLoading(false); return; }
    const { data: memberships, error: memberError } = await supabase.from("workspace_members").select("workspace_id").eq("user_id", userData.user.id).limit(1);
    const currentWorkspace = memberships?.[0]?.workspace_id;
    if (memberError || !currentWorkspace) { setError("اطلاعات کارگاه دریافت نشد."); setLoading(false); return; }
    setWorkspaceId(currentWorkspace);
    const [contactResult, orderResult, paymentResult] = await Promise.all([
      supabase.from("contacts").select("id,name,phone,address,is_customer,is_supplier").eq("id", contactId).eq("workspace_id", currentWorkspace).maybeSingle(),
      supabase.from("orders").select("id,order_number,order_type,total,order_date,notes").eq("workspace_id", currentWorkspace).eq("contact_id", contactId).order("order_date"),
      supabase.from("payments").select("id,order_id,direction,amount,payment_method,paid_at,bank_name,tracking_number,cheque_sayad_number,notes").eq("workspace_id", currentWorkspace).eq("contact_id", contactId).order("paid_at"),
    ]);
    if (contactResult.error || orderResult.error || paymentResult.error) { setError("دریافت صورتحساب انجام نشد: " + (contactResult.error?.message || orderResult.error?.message || paymentResult.error?.message)); setLoading(false); return; }
    if (!contactResult.data) { setError("این شخص در فهرست مشتریان یا فروشندگان این کارگاه پیدا نشد."); setLoading(false); return; }
    setContact(contactResult.data as Contact); setOrders((orderResult.data ?? []) as Order[]); setPayments((paymentResult.data ?? []) as Payment[]); setLoading(false);
  }, [contactId]);

  useEffect(() => { if (contactId) loadStatement(); }, [contactId, loadStatement]);

  const isCustomer = Boolean(contact?.is_customer);
  const entries = useMemo<Entry[]>(() => {
    const rows: Entry[] = [];
    orders.filter(o => o.order_type === (isCustomer ? "sale" : "purchase")).forEach(o => rows.push({
      id: "order-" + o.id, date: o.order_date.slice(0,10), title: (isCustomer ? "سفارش فروش " : "سفارش خرید ") + o.order_number,
      detail: o.notes || "ثبت سفارش", debit: Number(o.total), credit: 0, sort: 0,
    }));
    payments.filter(p => p.direction === (isCustomer ? "received" : "paid")).forEach(p => rows.push({
      id: "payment-" + p.id, date: p.paid_at.slice(0,10), title: isCustomer ? "دریافت وجه" : "پرداخت وجه",
      detail: [methodLabel(p.payment_method), p.bank_name, p.tracking_number ? "پیگیری " + p.tracking_number : "", p.cheque_sayad_number ? "صیاد " + p.cheque_sayad_number : "", p.notes].filter(Boolean).join(" · "),
      debit: 0, credit: Number(p.amount), sort: 1,
    }));
    return rows.sort((a,b) => a.date.localeCompare(b.date) || a.sort - b.sort || a.id.localeCompare(b.id));
  }, [orders, payments, isCustomer]);

  const openingBalance = entries.filter(e => fromDate && e.date < fromDate).reduce((sum,e) => sum + e.debit - e.credit, 0);
  const visibleEntries = entries.filter(e => (!fromDate || e.date >= fromDate) && (!toDate || e.date <= toDate));
  const closingBalance = openingBalance + visibleEntries.reduce((sum,e) => sum + e.debit - e.credit, 0);
  const totalDebit = visibleEntries.reduce((sum,e) => sum + e.debit, 0);
  const totalCredit = visibleEntries.reduce((sum,e) => sum + e.credit, 0);
  const allBalance = entries.reduce((sum,e) => sum + e.debit - e.credit, 0);
  const orderCount = entries.filter(e => e.id.startsWith("order-")).length;
  const paymentCount = entries.filter(e => e.id.startsWith("payment-")).length;

  function printStatement() { window.print(); }

  return <main dir="rtl" className="min-h-full bg-[#f3f5f9] px-3 py-5 text-[#26364b] sm:px-6 sm:py-7">
    <div className="mx-auto max-w-5xl">
      <div className="print:hidden"><Link href={isCustomer ? "/customers" : "/suppliers"} className="text-xs font-semibold text-[#2871ca]">← بازگشت به فهرست {isCustomer ? "مشتریان" : "فروشندگان"}</Link></div>
      <div className="mt-4 flex flex-wrap items-start justify-between gap-3">
        <div><h1 className="text-2xl font-black text-[#173452]">صورتحساب تفصیلی</h1><p className="mt-2 text-xs text-slate-500">{contact?.name ?? "در حال دریافت اطلاعات..."}</p>{contact?.phone && <p className="mt-1 text-xs text-slate-400" dir="ltr">{contact.phone}</p>}</div>
        <button type="button" onClick={printStatement} className="rounded-xl bg-[#2871ca] px-4 py-3 text-xs font-bold text-white print:hidden">چاپ / ذخیره PDF</button>
      </div>
      {error && <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">{error}</div>}
      {loading ? <p className="py-16 text-center text-xs text-slate-400">در حال دریافت صورتحساب...</p> : contact && <>
        <section className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-4"><div className="text-[11px] text-slate-500">مانده کل حساب</div><div className="mt-2 text-lg font-black text-[#173452]">{money(Math.abs(allBalance))}</div><div className="mt-1 text-[10px] text-slate-400">تومان · {isCustomer ? (allBalance > 0 ? "مشتری بدهکار است" : allBalance < 0 ? "مشتری بستانکار است" : "تسویه") : (allBalance > 0 ? "بدهی ما به فروشنده" : allBalance < 0 ? "بستانکاری ما نزد فروشنده" : "تسویه")}</div></div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4"><div className="text-[11px] text-slate-500">جمع بدهکار</div><div className="mt-2 text-lg font-black text-amber-700">{money(entries.reduce((s,e) => s + e.debit, 0))}</div><div className="mt-1 text-[10px] text-slate-400">تومان</div></div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4"><div className="text-[11px] text-slate-500">جمع بستانکار</div><div className="mt-2 text-lg font-black text-emerald-700">{money(entries.reduce((s,e) => s + e.credit, 0))}</div><div className="mt-1 text-[10px] text-slate-400">تومان</div></div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4"><div className="text-[11px] text-slate-500">تعداد اسناد</div><div className="mt-2 text-lg font-black text-[#173452]">{(orderCount + paymentCount).toLocaleString("fa-IR")}</div><div className="mt-1 text-[10px] text-slate-400">{orderCount.toLocaleString("fa-IR")} سفارش · {paymentCount.toLocaleString("fa-IR")} پرداخت</div></div>
        </section>
        <section className="mt-5 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm print:hidden">
          <h2 className="text-sm font-black text-[#173452]">فیلتر بازه زمانی</h2>
          <div className="mt-3 grid gap-3 sm:grid-cols-2"><label className="text-xs font-semibold text-slate-600">از تاریخ<input type="date" value={fromDate} onChange={e => setFromDate(e.target.value)} className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-3 text-sm"/></label><label className="text-xs font-semibold text-slate-600">تا تاریخ<input type="date" value={toDate} min={fromDate || undefined} onChange={e => setToDate(e.target.value)} className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-3 text-sm"/></label></div>
          <button type="button" onClick={() => { setFromDate(""); setToDate(""); }} className="mt-3 text-xs font-semibold text-blue-700">پاک کردن فیلتر تاریخ</button>
        </section>
        <section className="mt-5 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 p-4"><div><h2 className="text-sm font-black text-[#173452]">گردش حساب</h2><p className="mt-1 text-[10px] text-slate-400">مبالغ به تومان · ترتیب از قدیمی به جدید</p></div><div className="text-[10px] text-slate-500">مانده ابتدای دوره: <b>{money(openingBalance)}</b></div></div>
          <div className="overflow-x-auto"><table className="w-full min-w-[700px] text-right text-xs"><thead className="bg-slate-50 text-slate-500"><tr><th className="px-3 py-3">تاریخ</th><th className="px-3 py-3">شرح</th><th className="px-3 py-3">بدهکار</th><th className="px-3 py-3">بستانکار</th><th className="px-3 py-3">مانده</th></tr></thead><tbody className="divide-y divide-slate-100">{visibleEntries.length ? visibleEntries.map((entry,index) => { const balance = openingBalance + visibleEntries.slice(0,index + 1).reduce((sum,e) => sum + e.debit - e.credit, 0); return <tr key={entry.id}><td className="whitespace-nowrap px-3 py-3">{dateLabel(entry.date)}</td><td className="max-w-[260px] px-3 py-3"><b>{entry.title}</b>{entry.detail && <div className="mt-1 break-words text-[10px] text-slate-400">{entry.detail}</div>}</td><td className="whitespace-nowrap px-3 py-3 text-amber-700">{entry.debit ? money(entry.debit) : "—"}</td><td className="whitespace-nowrap px-3 py-3 text-emerald-700">{entry.credit ? money(entry.credit) : "—"}</td><td className="whitespace-nowrap px-3 py-3 font-bold">{money(balance)}</td></tr>; }) : <tr><td colSpan={5} className="px-3 py-12 text-center text-slate-400">در این بازه گردش حسابی ثبت نشده است.</td></tr>}</tbody><tfoot className="bg-slate-50 font-bold"><tr><td colSpan={2} className="px-3 py-3">جمع بازه انتخابی</td><td className="px-3 py-3 text-amber-700">{money(totalDebit)}</td><td className="px-3 py-3 text-emerald-700">{money(totalCredit)}</td><td className="px-3 py-3">{money(closingBalance)}</td></tr></tfoot></table></div>
        </section>
        <p className="mt-4 text-[10px] text-slate-400 print:mt-8">صورتحساب از اطلاعات سفارش‌ها و تراکنش‌های ثبت‌شده در کارنو تهیه شده است.</p>
      </>}
    </div>
    <style jsx global>{`@media print { body { background: white !important; } main { background: white !important; padding: 0 !important; } button, input, a { display: none !important; } section { break-inside: avoid; box-shadow: none !important; } }`}</style>
  </main>;
}
