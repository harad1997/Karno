"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { getActiveWorkspaceMembership } from "@/lib/workspace-context";
import Link from "next/link";
import { useParams } from "next/navigation";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

type Contact = { id: string; name: string; phone: string | null; address: string | null; is_customer: boolean; is_supplier: boolean };
type Order = { id: string; order_number: string; order_type: "sale" | "purchase"; total: number; order_date: string; created_at: string; notes: string | null };
type Payment = { id: string; order_id: string | null; direction: "received" | "paid"; amount: number; payment_method: string; paid_at: string; created_at: string; bank_name: string | null; tracking_number: string | null; cheque_sayad_number: string | null; cheque_due_date: string | null; notes: string | null };
type Entry = { id: string; date: string; registeredAt: string; title: string; detail: string; debit: number; credit: number };

const money = (value: number) => new Intl.NumberFormat("fa-IR").format(Math.round(value || 0));
const dateLabel = (value: string) => value ? new Intl.DateTimeFormat("fa-IR-u-ca-persian", { year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(value.slice(0, 10) + "T12:00:00")) : "—";
const methodLabel = (value: string) => ({ cash: "نقدی", bank_transfer: "واریز بانکی", card: "کارت‌خوان", cheque: "چک", other: "سایر" }[value] ?? value);

const jalaliParts = (date: Date) => {
  const parts = new Intl.DateTimeFormat("en-US-u-ca-persian", { year: "numeric", month: "numeric", day: "numeric", timeZone: "UTC" }).formatToParts(date);
  return { year: Number(parts.find(p => p.type === "year")?.value), month: Number(parts.find(p => p.type === "month")?.value), day: Number(parts.find(p => p.type === "day")?.value) };
};
const jalaliInput = (iso: string) => {
  if (!iso) return "";
  const [y,m,d] = iso.split("-").map(Number);
  const p = jalaliParts(new Date(Date.UTC(y,m-1,d)));
  return [p.year,p.month,p.day].map(n => String(n).padStart(2,"0")).join("/");
};
const jalaliToIso = (value: string) => {
  const match = value.match(/^(\d{4})\/(\d{1,2})\/(\d{1,2})$/);
  if (!match) return null;
  const y=Number(match[1]),m=Number(match[2]),d=Number(match[3]);
  let start: Date | null = null;
  for(let offset=18;offset<=23;offset++){const candidate=new Date(Date.UTC(y+621,2,offset));const p=jalaliParts(candidate);if(p.year===y&&p.month===1&&p.day===1){start=candidate;break;}}
  if(!start||m<1||m>12||d<1||d>(m<=6?31:m<=11?30:30)) return null;
  const result=new Date(start.getTime()+((m-1)*30+Math.min(m-1,6)+d-1)*86400000);
  const check=jalaliParts(result);
  return check.year===y&&check.month===m&&check.day===d?result.toISOString().slice(0,10):null;
};
const jalaliMonths = ["فروردین","اردیبهشت","خرداد","تیر","مرداد","شهریور","مهر","آبان","آذر","دی","بهمن","اسفند"];
function JalaliDatePicker({value,onChange,placeholder}:{value:string;onChange:(value:string)=>void;placeholder:string}) {
  const selected=value?jalaliParts(new Date(value+"T00:00:00Z")):jalaliParts(new Date());
  const [open,setOpen]=useState(false),[year,setYear]=useState(selected.year),[month,setMonth]=useState(selected.month);
  useEffect(()=>{if(!open){setYear(selected.year);setMonth(selected.month);}},[value,open,selected.year,selected.month]);
  const first=jalaliToIso(year+"/"+month+"/1"),firstDate=first?new Date(first+"T00:00:00Z"):new Date();
  const offset=(firstDate.getUTCDay()+1)%7,next=jalaliToIso(month===12?(year+1)+"/1/1":year+"/"+(month+1)+"/1");
  const days=next?Math.round((new Date(next+"T00:00:00Z").getTime()-firstDate.getTime())/86400000):30;
  const cells=Array.from({length:offset+days},(_,i)=>i<offset?null:new Date(firstDate.getTime()+(i-offset)*86400000));
  const move=(step:number)=>{const total=year*12+month-1+step;setYear(Math.floor(total/12));setMonth(total%12+1);};
  return <div className="relative mt-2"><div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2"><span className="flex-1 text-center text-sm font-bold" dir="ltr">{value?jalaliInput(value):<span className="font-normal text-slate-400">{placeholder}</span>}</span><button type="button" aria-label="انتخاب تاریخ" onClick={()=>setOpen(v=>!v)} className="rounded-lg bg-blue-50 p-1.5 text-blue-700">🗓️</button></div>
  {open&&<div className="absolute right-0 top-full z-50 mt-2 w-[min(19rem,calc(100vw-2.5rem))] rounded-2xl border border-slate-200 bg-white p-3 shadow-xl"><div className="mb-3 flex items-center justify-between"><button type="button" onClick={()=>move(-1)} className="rounded-lg border px-3 py-1">‹</button><b className="text-sm">{jalaliMonths[month-1]} {year.toLocaleString("fa-IR")}</b><button type="button" onClick={()=>move(1)} className="rounded-lg border px-3 py-1">›</button></div><div className="grid grid-cols-7 gap-1 text-center text-[10px] text-slate-400">{["ش","ی","د","س","چ","پ","ج"].map(d=><span key={d}>{d}</span>)}</div><div className="mt-2 grid grid-cols-7 gap-1 text-center">{cells.map((date,i)=>date?<button key={i} type="button" onClick={()=>{onChange(date.toISOString().slice(0,10));setOpen(false);}} className={"rounded-lg py-2 text-xs "+(value===date.toISOString().slice(0,10)?"bg-[#2871ca] text-white":"hover:bg-blue-50")}>{jalaliParts(date).day.toLocaleString("fa-IR")}</button>:<span key={i}/>)}</div><div className="mt-3 flex justify-between border-t pt-2"><button type="button" onClick={()=>{onChange(new Date().toISOString().slice(0,10));setOpen(false);}} className="text-xs text-blue-700">امروز</button><button type="button" onClick={()=>setOpen(false)} className="text-xs text-slate-500">بستن</button></div></div>}</div>;
}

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
    const { data: memberships, error: memberError } = await getActiveWorkspaceMembership(supabase, userData.user.id);
    const currentWorkspace = memberships?.[0]?.workspace_id;
    if (memberError || !currentWorkspace) { setError("اطلاعات کارگاه دریافت نشد."); setLoading(false); return; }
    setWorkspaceId(currentWorkspace);
    const [contactResult, orderResult, paymentResult] = await Promise.all([
      supabase.from("contacts").select("id,name,phone,address,is_customer,is_supplier").eq("id", contactId).eq("workspace_id", currentWorkspace).maybeSingle(),
      supabase.from("orders").select("id,order_number,order_type,total,order_date,created_at,notes").eq("workspace_id", currentWorkspace).eq("contact_id", contactId).order("order_date"),
      supabase.from("payments").select("id,order_id,direction,amount,payment_method,paid_at,created_at,bank_name,tracking_number,cheque_sayad_number,cheque_due_date,notes").eq("workspace_id", currentWorkspace).eq("contact_id", contactId).order("paid_at"),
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
      id: "order-" + o.id, date: o.order_date.slice(0,10), registeredAt: o.created_at, title: (isCustomer ? "سفارش فروش " : "سفارش خرید ") + o.order_number,
      detail: o.notes || "ثبت سفارش", debit: Number(o.total), credit: 0,
    }));
    payments.filter(p => p.direction === (isCustomer ? "received" : "paid")).forEach(p => rows.push({
      id: "payment-" + p.id, date: p.paid_at.slice(0,10), registeredAt: p.created_at, title: isCustomer ? "دریافت وجه" : "پرداخت وجه",
      detail: [methodLabel(p.payment_method), p.bank_name, p.tracking_number ? "پیگیری " + p.tracking_number : "", p.cheque_sayad_number ? "صیاد " + p.cheque_sayad_number : "", p.cheque_due_date ? "سررسید چک " + dateLabel(p.cheque_due_date) : "", p.notes].filter(Boolean).join(" · "),
      debit: 0, credit: Number(p.amount),
    }));
    return rows.sort((a,b) => a.date.localeCompare(b.date) || a.registeredAt.localeCompare(b.registeredAt) || a.id.localeCompare(b.id));
  }, [orders, payments, isCustomer]);

  const openingBalance = entries.filter(e => fromDate && e.date < fromDate).reduce((sum,e) => sum + e.debit - e.credit, 0);
  const visibleEntries = entries.filter(e => (!fromDate || e.date >= fromDate) && (!toDate || e.date <= toDate));
  const closingBalance = openingBalance + visibleEntries.reduce((sum,e) => sum + e.debit - e.credit, 0);
  const totalDebit = visibleEntries.reduce((sum,e) => sum + e.debit, 0);
  const totalCredit = visibleEntries.reduce((sum,e) => sum + e.credit, 0);
  const allBalance = entries.reduce((sum,e) => sum + e.debit - e.credit, 0);
  const orderCount = entries.filter(e => e.id.startsWith("order-")).length;
  const paymentCount = entries.filter(e => e.id.startsWith("payment-")).length;
  const printCreatedAt = new Intl.DateTimeFormat("fa-IR", { dateStyle: "long", timeStyle: "short" }).format(new Date());
  const relatedOrders = orders.filter(o => o.order_type === (isCustomer ? "sale" : "purchase"));

  function printStatement() { window.print(); }

  return <main dir="rtl" className="min-h-full bg-[#f3f5f9] px-3 py-5 text-[#26364b] sm:px-6 sm:py-7">
    <div className="mx-auto max-w-5xl">
      <div className="print:hidden"><Link href={isCustomer ? "/customers" : "/suppliers"} className="text-xs font-semibold text-[#2871ca]">← بازگشت به فهرست {isCustomer ? "مشتریان" : "فروشندگان"}</Link></div>
      <div className="mt-4 flex flex-wrap items-start justify-between gap-3 print:hidden">
        <div><h1 className="text-2xl font-black text-[#173452]">گردش حساب</h1><p className="mt-2 text-xs text-slate-500">{contact?.name ?? "در حال دریافت اطلاعات..."}</p>{contact?.phone && <p className="mt-1 text-xs text-slate-400" dir="ltr">{contact.phone}</p>}</div>
        <button type="button" onClick={printStatement} className="rounded-xl bg-[#2871ca] px-4 py-3 text-xs font-bold text-white print:hidden">چاپ / ذخیره PDF</button>
      </div>
      {error && <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">{error}</div>}
      {loading ? <p className="py-16 text-center text-xs text-slate-400">در حال دریافت صورتحساب...</p> : contact && <>
        <section className="mb-5 hidden rounded-xl border-2 border-slate-300 bg-white p-5 print:block print:border-slate-400">
          <div className="flex items-start justify-between gap-4 border-b-2 border-slate-700 pb-4">
            <div><h1 className="text-xl font-black text-slate-900">تولیدی درب و پنجره دوجداره UPVC اطلس</h1><p className="mt-2 text-sm font-bold text-slate-700">گزارش گردش حساب</p></div>
            <div className="text-left text-xs leading-6 text-slate-600"><div>تاریخ و ساعت چاپ</div><b>{printCreatedAt}</b></div>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-x-8 gap-y-3 text-xs">
            <div><span className="text-slate-500">{isCustomer ? "نام مشتری" : "نام فروشنده"}: </span><b>{contact.name}</b></div>
            <div><span className="text-slate-500">شماره تماس: </span><b>{contact.phone || "—"}</b></div>
            <div className="col-span-2"><span className="text-slate-500">نشانی: </span><b>{contact.address || "—"}</b></div>
          </div>
          <div className="mt-4 border-t border-slate-200 pt-3"><div className="mb-2 text-xs font-black text-slate-800">مشخصات سفارش‌ها</div>
            {relatedOrders.length ? <div className="grid grid-cols-2 gap-2">{relatedOrders.map(order => <div key={order.id} className="rounded-lg border border-slate-200 px-3 py-2 text-xs"><b>{isCustomer ? "سفارش فروش" : "سفارش خرید"} {order.order_number}</b><div className="mt-1 text-slate-600">تاریخ: {dateLabel(order.order_date)} · مبلغ: {money(Number(order.total))} تومان</div>{order.notes && <div className="mt-1 text-slate-500">{order.notes}</div>}</div>)}</div> : <p className="text-xs text-slate-500">سفارشی برای این شخص ثبت نشده است.</p>}
          </div>
        </section>
        <section className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4 print:hidden">
          <div className="rounded-2xl border border-slate-200 bg-white p-4"><div className="text-[11px] text-slate-500">مانده کل حساب</div><div className="mt-2 text-lg font-black text-[#173452]">{money(Math.abs(allBalance))}</div><div className="mt-1 text-[10px] text-slate-400">تومان · {isCustomer ? (allBalance > 0 ? "مشتری بدهکار است" : allBalance < 0 ? "مشتری بستانکار است" : "تسویه") : (allBalance > 0 ? "بدهی ما به فروشنده" : allBalance < 0 ? "بستانکاری ما نزد فروشنده" : "تسویه")}</div></div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4"><div className="text-[11px] text-slate-500">جمع بدهکار</div><div className="mt-2 text-lg font-black text-amber-700">{money(entries.reduce((s,e) => s + e.debit, 0))}</div><div className="mt-1 text-[10px] text-slate-400">تومان</div></div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4"><div className="text-[11px] text-slate-500">جمع بستانکار</div><div className="mt-2 text-lg font-black text-emerald-700">{money(entries.reduce((s,e) => s + e.credit, 0))}</div><div className="mt-1 text-[10px] text-slate-400">تومان</div></div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4"><div className="text-[11px] text-slate-500">تعداد اسناد</div><div className="mt-2 text-lg font-black text-[#173452]">{(orderCount + paymentCount).toLocaleString("fa-IR")}</div><div className="mt-1 text-[10px] text-slate-400">{orderCount.toLocaleString("fa-IR")} سفارش · {paymentCount.toLocaleString("fa-IR")} پرداخت</div></div>
        </section>
        <section className="mt-5 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm print:hidden">
          <h2 className="text-sm font-black text-[#173452]">فیلتر بازه زمانی</h2>
          <div className="mt-3 grid gap-3 sm:grid-cols-2"><label className="text-xs font-semibold text-slate-600">از تاریخ<JalaliDatePicker value={fromDate} onChange={setFromDate} placeholder="شروع بازه"/></label><label className="text-xs font-semibold text-slate-600">تا تاریخ<JalaliDatePicker value={toDate} onChange={setToDate} placeholder="پایان بازه"/></label></div>
          <button type="button" onClick={() => { setFromDate(""); setToDate(""); }} className="mt-3 text-xs font-semibold text-blue-700">پاک کردن فیلتر تاریخ</button>
        </section>
        <section className="mt-5 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm print:mt-0 print:rounded-none print:border-slate-400 print:shadow-none">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 p-4 print:border-slate-400 print:px-2 print:py-3"><div><h2 className="text-sm font-black text-[#173452]">گردش حساب</h2><p className="mt-1 text-[10px] text-slate-400">مبالغ به تومان · ترتیب از قدیمی به جدید</p></div><div className="text-[10px] text-slate-500">مانده ابتدای دوره: <b>{money(openingBalance)}</b></div></div>
          <div className="overflow-x-auto print:overflow-visible"><table className="w-full min-w-[700px] text-right text-xs print:min-w-0"><thead className="bg-slate-50 text-slate-500"><tr><th className="px-3 py-3">تاریخ و ساعت ثبت</th><th className="px-3 py-3">شرح</th><th className="px-3 py-3">بدهکار</th><th className="px-3 py-3">بستانکار</th><th className="px-3 py-3">مانده</th></tr></thead><tbody className="divide-y divide-slate-100">{visibleEntries.length ? visibleEntries.map((entry,index) => { const balance = openingBalance + visibleEntries.slice(0,index + 1).reduce((sum,e) => sum + e.debit - e.credit, 0); return <tr key={entry.id}><td className="whitespace-nowrap px-3 py-3">{dateLabel(entry.date)}<div className="mt-1 text-[10px] text-slate-400" dir="ltr">{new Intl.DateTimeFormat("fa-IR", { hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(entry.registeredAt))}</div></td><td className="max-w-[260px] px-3 py-3"><b>{entry.title}</b>{entry.detail && <div className="mt-1 break-words text-[10px] text-slate-400">{entry.detail}</div>}</td><td className="whitespace-nowrap px-3 py-3 text-amber-700">{entry.debit ? money(entry.debit) : "—"}</td><td className="whitespace-nowrap px-3 py-3 text-emerald-700">{entry.credit ? money(entry.credit) : "—"}</td><td className="whitespace-nowrap px-3 py-3 font-bold">{money(balance)}</td></tr>; }) : <tr><td colSpan={5} className="px-3 py-12 text-center text-slate-400">در این بازه گردش حسابی ثبت نشده است.</td></tr>}</tbody><tfoot className="bg-slate-50 font-bold"><tr><td colSpan={2} className="px-3 py-3">جمع بازه انتخابی</td><td className="px-3 py-3 text-amber-700">{money(totalDebit)}</td><td className="px-3 py-3 text-emerald-700">{money(totalCredit)}</td><td className="px-3 py-3">{money(closingBalance)}</td></tr></tfoot></table></div>
        </section>
        <p className="mt-4 text-[10px] text-slate-400 print:mt-5 print:border-t print:border-slate-300 print:pt-3 print:text-slate-600">این گزارش بر اساس سفارش‌ها و پرداخت‌های ثبت‌شده تهیه شده است.</p>
      </>}
    </div>
    <style jsx global>{`@media print { @page { size: A4 portrait; margin: 12mm; } body { background: white !important; color: #111827 !important; print-color-adjust: exact; -webkit-print-color-adjust: exact; } body > div { height: auto !important; overflow: visible !important; } header, body > div > div { } main { background: white !important; padding: 0 !important; overflow: visible !important; } button, input, a { display: none !important; } section { break-inside: avoid; box-shadow: none !important; } table { width: 100% !important; min-width: 0 !important; font-size: 10px !important; } th, td { padding: 7px 5px !important; border-color: #d1d5db !important; } }`}</style>
  </main>;
}
