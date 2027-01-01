"use client";

import { ChangeEvent, FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { getActiveWorkspaceMembership } from "@/lib/workspace-context";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

type Contact = { id: string; name: string; phone: string | null; is_customer: boolean; is_supplier: boolean };
type Order = { id: string; order_number: string; order_type: "sale" | "purchase"; total: number; contact_id: string | null; order_date: string };
type PaymentAttachment = { id: string; file_name: string; storage_key: string; content_type: string | null; file_size_bytes: number | null; created_at: string; document_type: string };
type Installment = { id: string; workspace_id: string; order_id: string; contact_id: string | null; direction: "received" | "paid"; amount: number; due_date: string; notes: string | null; status: "scheduled" | "cancelled" };
type Payment = {
  id: string; contact_id: string | null; order_id: string | null; installment_id?: string | null; direction: "received" | "paid";
  amount: number; payment_method: "cash" | "bank_transfer" | "card" | "cheque" | "other";
  paid_at: string; tracking_number: string | null; cheque_sayad_number: string | null; cheque_due_date: string | null;
  cheque_status: "pending" | "settled" | "returned" | null; cheque_status_note: string | null;
  bank_name: string | null; notes: string | null;
};
type ChequeStatusHistory = { id: string; status: "pending" | "settled" | "returned"; note: string | null; changed_at: string };
const banks = ["بانک ملی", "بانک سپه", "بانک ملت", "بانک تجارت", "بانک صادرات", "بانک رفاه", "بانک کشاورزی", "بانک مسکن", "پست بانک", "بانک پارسیان", "بانک پاسارگاد", "بانک سامان", "بانک اقتصاد نوین", "بانک شهر", "بانک دی", "بانک گردشگری", "بانک ایران زمین", "بانک کارآفرین", "بانک سینا", "بانک سرمایه", "بانک خاورمیانه", "بانک قرض‌الحسنه مهر ایران", "بانک قرض‌الحسنه رسالت"];
const methods = [{ value: "cash", label: "نقدی" }, { value: "bank_transfer", label: "واریز بانکی" }, { value: "card", label: "کارت‌خوان" }, { value: "cheque", label: "چک" }, { value: "other", label: "سایر" }];
const normalizeDigits = (value: string) => value.replace(/[۰-۹]/g, d => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d))).replace(/[٠-٩]/g, d => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)));
const formatMoneyInput = (value: string) => {
  const digits = normalizeDigits(value).replace(/[^0-9]/g, "");
  return digits ? Number(digits).toLocaleString("en-US") : "";
};
const parseNumber = (value: string) => {
  const digits = normalizeDigits(value).replace(/[^0-9]/g, "");
  return digits ? Number(digits) : 0;
};
const money = (value: number) => new Intl.NumberFormat("fa-IR").format(Math.round(value || 0));
const jalaliParts = (date: Date) => {
  const parts = new Intl.DateTimeFormat("en-US-u-ca-persian", { year: "numeric", month: "numeric", day: "numeric", timeZone: "UTC" }).formatToParts(date);
  return { year: Number(parts.find(p => p.type === "year")?.value), month: Number(parts.find(p => p.type === "month")?.value), day: Number(parts.find(p => p.type === "day")?.value) };
};
const jalaliInput = (iso: string) => {
  if (!iso) return "";
  const [y, m, d] = iso.split("-").map(Number);
  const p = jalaliParts(new Date(Date.UTC(y, m - 1, d)));
  return [p.year, p.month, p.day].map(n => String(n).padStart(2, "0")).join("/");
};
const jalaliToIso = (value: string) => {
  const normalized = value.replace(/[۰-۹]/g, d => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d))).replace(/[٠-٩]/g, d => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).trim();
  const match = normalized.match(/^(\d{4})[\/.-](\d{1,2})[\/.-](\d{1,2})$/);
  if (!match) return null;
  const year = Number(match[1]), month = Number(match[2]), day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  let start: Date | null = null;
  for (let offset = 18; offset <= 23; offset++) {
    const candidate = new Date(Date.UTC(year + 621, 2, offset));
    const p = jalaliParts(candidate);
    if (p.year === year && p.month === 1 && p.day === 1) { start = candidate; break; }
  }
  if (!start) return null;
  const nextYear = jalaliParts(new Date(Date.UTC(year + 622, 2, 20))).year;
  const monthDays = month <= 6 ? 31 : month <= 11 ? 30 : (nextYear === year + 1 ? 29 : 30);
  if (day > monthDays) return null;
  const result = new Date(start.getTime() + ((month - 1) * 30 + Math.min(month - 1, 6) + day - 1) * 86400000);
  const check = jalaliParts(result);
  return check.year === year && check.month === month && check.day === day ? result.toISOString().slice(0, 10) : null;
};
const jalaliMonths = ["فروردین", "اردیبهشت", "خرداد", "تیر", "مرداد", "شهریور", "مهر", "آبان", "آذر", "دی", "بهمن", "اسفند"];
function JalaliDatePicker({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const selected = value ? jalaliParts(new Date(value + "T00:00:00Z")) : jalaliParts(new Date());
  const [open, setOpen] = useState(false);
  const [year, setYear] = useState(selected.year);
  const [month, setMonth] = useState(selected.month);
  useEffect(() => { if (!open) { setYear(selected.year); setMonth(selected.month); } }, [value, open, selected.year, selected.month]);
  const first = jalaliToIso(year + "/" + month + "/1");
  const firstDate = first ? new Date(first + "T00:00:00Z") : new Date();
  const offset = (firstDate.getUTCDay() + 1) % 7;
  const next = jalaliToIso(month === 12 ? (year + 1) + "/1/1" : year + "/" + (month + 1) + "/1");
  const days = next ? Math.round((new Date(next + "T00:00:00Z").getTime() - firstDate.getTime()) / 86400000) : 30;
  const cells = Array.from({ length: offset + days }, (_, i) => i < offset ? null : new Date(firstDate.getTime() + (i - offset) * 86400000));
  const move = (step: number) => { const total = year * 12 + month - 1 + step; setYear(Math.floor(total / 12)); setMonth(total % 12 + 1); };
  return <div className="relative mt-2">
    <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2"><span className="flex-1 text-center text-sm font-bold text-[#173452]" dir="ltr">{value ? jalaliInput(value) : "انتخاب تاریخ"}</span><button type="button" onClick={() => setOpen(v => !v)} className="rounded-lg bg-blue-50 p-1.5 text-blue-700">🗓️</button></div>
    {open && <div className="absolute right-0 top-full z-50 mt-2 w-[min(19rem,calc(100vw-2.5rem))] rounded-2xl border border-slate-200 bg-white p-3 shadow-xl">
      <div className="mb-3 flex items-center justify-between"><button type="button" onClick={() => move(-1)} className="rounded-lg border px-3 py-1">‹</button><b className="text-sm">{jalaliMonths[month - 1]} {year.toLocaleString("fa-IR")}</b><button type="button" onClick={() => move(1)} className="rounded-lg border px-3 py-1">›</button></div>
      <div className="grid grid-cols-7 gap-1 text-center text-[10px] text-slate-400">{["ش","ی","د","س","چ","پ","ج"].map(d => <span key={d}>{d}</span>)}</div>
      <div className="mt-2 grid grid-cols-7 gap-1 text-center">{cells.map((date, i) => date ? <button key={i} type="button" onClick={() => { onChange(date.toISOString().slice(0,10)); setOpen(false); }} className={"rounded-lg py-2 text-xs " + (value === date.toISOString().slice(0,10) ? "bg-[#2871ca] text-white" : "hover:bg-blue-50")}>{jalaliParts(date).day.toLocaleString("fa-IR")}</button> : <span key={i}/>)}</div>
      <div className="mt-3 flex justify-between border-t pt-2"><button type="button" onClick={() => { onChange(new Date().toISOString().slice(0,10)); setOpen(false); }} className="text-xs text-blue-700">امروز</button><button type="button" onClick={() => setOpen(false)} className="text-xs text-slate-500">بستن</button></div>
    </div>}
  </div>;
}
const solarDate = (iso: string) => iso ? new Intl.DateTimeFormat("fa-IR-u-ca-persian", { year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(iso.slice(0,10) + "T12:00:00")) : "—";

export default function FinancePage() {
  const [workspaceId, setWorkspaceId] = useState("");
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [installments, setInstallments] = useState<Installment[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Payment | null>(null);
  const [viewing, setViewing] = useState<Payment | null>(null);
  const [chequeStatusHistory, setChequeStatusHistory] = useState<ChequeStatusHistory[]>([]);
  const [chequeStatusNote, setChequeStatusNote] = useState("");
  const [chequeStatusSaving, setChequeStatusSaving] = useState(false);
  const [showAllCheques, setShowAllCheques] = useState(false);
  const [showInstallmentForm, setShowInstallmentForm] = useState(false);
  const [showAllInstallments, setShowAllInstallments] = useState(false);
  const [selectedInstallmentId, setSelectedInstallmentId] = useState<string | null>(null);
  const [editingInstallmentId, setEditingInstallmentId] = useState<string | null>(null);
  const [editInstallmentAmount, setEditInstallmentAmount] = useState("");
  const [editInstallmentDueDate, setEditInstallmentDueDate] = useState("");
  const [editInstallmentNotes, setEditInstallmentNotes] = useState("");
  const [installmentOrderId, setInstallmentOrderId] = useState("");
  const [installmentAmount, setInstallmentAmount] = useState("");
  const [installmentDueDate, setInstallmentDueDate] = useState("");
  const [installmentNotes, setInstallmentNotes] = useState("");
  const [installmentSaving, setInstallmentSaving] = useState(false);
  const [installmentId, setInstallmentId] = useState("");
  const [viewingContactId, setViewingContactId] = useState<string | null>(null);
  const [paymentAttachments, setPaymentAttachments] = useState<PaymentAttachment[]>([]);
  const [paymentAttachmentsLoading, setPaymentAttachmentsLoading] = useState(false);
  const [paymentAttachmentUploading, setPaymentAttachmentUploading] = useState(false);
  const [filter, setFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [direction, setDirection] = useState<"received" | "paid">("received");
  const [contactId, setContactId] = useState("");
  const [orderId, setOrderId] = useState("");
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState<Payment["payment_method"]>("bank_transfer");
  const [paidAt, setPaidAt] = useState(new Date().toISOString().slice(0,10));
  const [bank, setBank] = useState("");
  const [tracking, setTracking] = useState("");
  const [sayad, setSayad] = useState("");
  const [chequeDueDate, setChequeDueDate] = useState("");
  const [notes, setNotes] = useState("");
  const [receiptFiles, setReceiptFiles] = useState<File[]>([]);

  const loadData = useCallback(async () => {
    setLoading(true); setError("");
    const supabase = getSupabaseBrowserClient();
    if (!supabase) { setError("اتصال پایگاه داده تنظیم نشده است."); setLoading(false); return; }
    const { data: userData, error: userError } = await supabase.auth.getUser();
    if (userError || !userData.user) { setError("برای مشاهده امور مالی ابتدا وارد حساب کاربری شو."); setLoading(false); return; }
    const { data: memberships, error: memberError } = await getActiveWorkspaceMembership(supabase, userData.user.id);
    if (memberError || !memberships?.[0]?.workspace_id) { setError("اطلاعات کارگاه دریافت نشد: " + (memberError?.message ?? "کارگاهی برای این حساب پیدا نشد.")); setLoading(false); return; }
    const currentWorkspace = memberships[0].workspace_id; setWorkspaceId(currentWorkspace);
    const [contactResult, orderResult, paymentResult, installmentResult] = await Promise.all([
      supabase.from("contacts").select("id,name,phone,is_customer,is_supplier").eq("workspace_id", currentWorkspace).order("name"),
      supabase.from("orders").select("id,order_number,order_type,total,contact_id,order_date").eq("workspace_id", currentWorkspace).order("order_date", { ascending: false }),
      supabase.from("payments").select("*").eq("workspace_id", currentWorkspace).order("paid_at", { ascending: false }),
      supabase.from("order_installments").select("*").eq("workspace_id", currentWorkspace).order("due_date", { ascending: true }),
    ]);
    if (contactResult.error || orderResult.error || paymentResult.error || installmentResult.error) { setError("دریافت اطلاعات مالی انجام نشد: " + (contactResult.error?.message || orderResult.error?.message || paymentResult.error?.message || installmentResult.error?.message)); setLoading(false); return; }
    setContacts((contactResult.data ?? []) as Contact[]); setOrders((orderResult.data ?? []) as Order[]); setPayments((paymentResult.data ?? []) as Payment[]); setInstallments((installmentResult.data ?? []) as Installment[]); setLoading(false);
  }, []);
  useEffect(() => { loadData(); }, [loadData]);

  const contactMap = useMemo(() => new Map(contacts.map(c => [c.id, c])), [contacts]);
  const orderMap = useMemo(() => new Map(orders.map(o => [o.id, o])), [orders]);
  const eligibleContacts = useMemo(() => contacts.filter(c => direction === "received" ? c.is_customer : c.is_supplier), [contacts, direction]);
  const eligibleOrders = useMemo(() => orders
    .filter(o => o.contact_id === contactId && o.order_type === (direction === "received" ? "sale" : "purchase"))
    .map(o => {
      const linkedPayments = payments
        .filter(p => p.order_id === o.id && p.direction === direction)
        .reduce((sum, p) => sum + Number(p.amount), 0);
      return { ...o, remaining: Math.max(0, Number(o.total) - linkedPayments) };
    })
    .filter(o => o.remaining > 0 || (editing?.order_id === o.id)),
    [orders, payments, contactId, direction, editing]);
  const salesTotal = orders.filter(o => o.order_type === "sale").reduce((s,o) => s + Number(o.total), 0);
  const purchaseTotal = orders.filter(o => o.order_type === "purchase").reduce((s,o) => s + Number(o.total), 0);
  const receivedTotal = payments.filter(p => p.direction === "received").reduce((s,p) => s + Number(p.amount), 0);
  const paidTotal = payments.filter(p => p.direction === "paid").reduce((s,p) => s + Number(p.amount), 0);
  const localToday = (() => { const now = new Date(); return [now.getFullYear(), String(now.getMonth() + 1).padStart(2, "0"), String(now.getDate()).padStart(2, "0")].join("-"); })();
  const tomorrowDate = new Date(); tomorrowDate.setDate(tomorrowDate.getDate() + 1);
  const localTomorrow = [tomorrowDate.getFullYear(), String(tomorrowDate.getMonth() + 1).padStart(2, "0"), String(tomorrowDate.getDate()).padStart(2, "0")].join("-");
  const chequeReminders = payments
    .filter(p => p.payment_method === "cheque" && p.cheque_due_date && (p.cheque_status === "pending" || p.cheque_status == null))
    .map(p => ({ ...p, dueDay: p.cheque_due_date!.slice(0, 10) }))
    .filter(p => p.dueDay <= localTomorrow)
    .sort((a, b) => a.dueDay.localeCompare(b.dueDay));
  const allCheques = payments.filter(p => p.payment_method === "cheque").sort((a, b) => (b.cheque_due_date ?? b.paid_at).localeCompare(a.cheque_due_date ?? a.paid_at));
  const installmentRows = installments.map(item => {
    const paid = payments.filter(p => p.installment_id === item.id && p.direction === item.direction).reduce((sum,p) => sum + Number(p.amount), 0);
    const remaining = Math.max(0, Number(item.amount) - paid);
    return { ...item, paid, remaining, dueDay: item.due_date.slice(0,10) };
  });
  const activeInstallments = installmentRows.filter(item => item.status === "scheduled" && item.remaining > 0);
  const selectedInstallment = installmentRows.find(item => item.id === selectedInstallmentId) ?? null;
  const selectedInstallmentPayments = selectedInstallment ? payments.filter(p => p.installment_id === selectedInstallment.id).sort((a,b) => new Date(b.paid_at).getTime() - new Date(a.paid_at).getTime()) : [];
  const installmentReminders = activeInstallments.filter(item => item.dueDay <= localTomorrow).sort((a,b) => a.dueDay.localeCompare(b.dueDay));
  const overdueInstallments = installmentReminders.filter(item => item.dueDay < localToday);
  const todayInstallments = installmentReminders.filter(item => item.dueDay === localToday);
  const tomorrowInstallments = installmentReminders.filter(item => item.dueDay === localTomorrow);
  const allInstallments = [...installmentRows].sort((a,b) => b.dueDay.localeCompare(a.dueDay));
  const eligibleInstallments = installments.filter(item => item.status === "scheduled" && item.order_id === orderId && item.direction === direction && payments.filter(p => p.installment_id === item.id && p.direction === direction).reduce((sum,p) => sum + Number(p.amount),0) < Number(item.amount));
  const overdueCheques = chequeReminders.filter(p => p.dueDay < localToday);
  const todayCheques = chequeReminders.filter(p => p.dueDay === localToday);
  const tomorrowCheques = chequeReminders.filter(p => p.dueDay === localTomorrow);

  const filteredPayments = payments.filter(p => {
    if (filter !== "all" && p.direction !== filter) return false;
    const c = p.contact_id ? contactMap.get(p.contact_id) : null;
    const o = p.order_id ? orderMap.get(p.order_id) : null;
    const term = search.trim().toLocaleLowerCase();
    return !term || [c?.name ?? "", c?.phone ?? "", o?.order_number ?? "", p.tracking_number ?? "", p.cheque_sayad_number ?? "", p.notes ?? ""].some(v => v.toLocaleLowerCase().includes(term));
  });

  function resetForm() {
    setEditing(null); setDirection("received"); setContactId(""); setOrderId(""); setInstallmentId(""); setAmount(""); setMethod("bank_transfer"); setPaidAt(new Date().toISOString().slice(0,10)); setBank(""); setTracking(""); setSayad(""); setChequeDueDate(""); setNotes(""); setReceiptFiles([]);
  }
  function startEdit(payment: Payment) {
    setEditing(payment); setDirection(payment.direction); setContactId(payment.contact_id ?? ""); setOrderId(payment.order_id ?? ""); setInstallmentId(payment.installment_id ?? ""); setAmount(formatMoneyInput(String(payment.amount))); setMethod(payment.payment_method); setPaidAt(payment.paid_at.slice(0,10)); setBank(payment.bank_name ?? ""); setTracking(payment.tracking_number ?? ""); setSayad(payment.cheque_sayad_number ?? ""); setChequeDueDate(payment.cheque_due_date ?? ""); setNotes(payment.notes ?? ""); setShowForm(true); setViewing(null); setError(""); setMessage("");
  }
  async function savePayment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(""); setMessage("");
    const value = parseNumber(amount);
    if (!contactId) { setError("مشتری یا فروشنده را انتخاب کن."); return; }
    if (!Number.isFinite(value) || value <= 0) { setError("مبلغ باید بیشتر از صفر باشد."); return; }
    if (!paidAt) { setError("تاریخ پرداخت را انتخاب کن."); return; }
    if (method === "cheque" && !sayad.trim()) { setError("شماره صیاد چک را وارد کن."); return; }
    if (method === "cheque" && !chequeDueDate) { setError("تاریخ سررسید چک را انتخاب کن."); return; }
    const supabase = getSupabaseBrowserClient(); if (!supabase || !workspaceId) { setError("اطلاعات اتصال یا کارگاه در دسترس نیست."); return; }
    const selectedInstallment = installmentId ? installmentRows.find(item => item.id === installmentId) : null;
    if (selectedInstallment && value > selectedInstallment.remaining + (editing?.installment_id === installmentId ? Number(editing.amount) : 0)) { setError("مبلغ پرداخت از مانده این قسط بیشتر است."); return; }
    const payload = { workspace_id: workspaceId, contact_id: contactId, order_id: orderId || null, installment_id: installmentId || null, direction, amount: value, payment_method: method, paid_at: new Date(paidAt + "T12:00:00").toISOString(), bank_name: bank || null, tracking_number: tracking.trim() || null, cheque_sayad_number: method === "cheque" ? sayad.trim() : null, cheque_due_date: method === "cheque" ? chequeDueDate : null, cheque_status: method === "cheque" ? (editing?.cheque_status ?? "pending") : null, notes: notes.trim() || null };
    setSaving(true);
    let paymentId = editing?.id ?? "";
    if (editing) {
      const result = await supabase.from("payments").update(payload).eq("id", editing.id).eq("workspace_id", workspaceId);
      if (result.error) { setError("ثبت اطلاعات مالی انجام نشد: " + result.error.message); setSaving(false); return; }
    } else {
      const result = await supabase.from("payments").insert(payload).select("id").single();
      if (result.error || !result.data?.id) { setError("ثبت اطلاعات مالی انجام نشد: " + (result.error?.message ?? "شناسه تراکنش دریافت نشد.")); setSaving(false); return; }
      paymentId = result.data.id;
    }
    let receiptError = "";
    if (!editing && receiptFiles.length) {
      const allowedTypes = ["image/jpeg", "image/png", "image/webp", "application/pdf"];
      const invalid = receiptFiles.find(file => !allowedTypes.includes(file.type) || file.size > 20 * 1024 * 1024);
      if (invalid) {
        receiptError = "تراکنش ثبت شد، اما فایل رسید نامعتبر بود. فقط JPG، PNG، WEBP و PDF تا ۲۰ مگابایت قابل بارگذاری است.";
      } else {
        for (const file of receiptFiles) {
          const ext = (file.name.split(".").pop() || "file").toLowerCase().replace(/[^a-z0-9]/g, "") || "file";
          const key = workspaceId + "/payment-" + paymentId + "/" + crypto.randomUUID() + "." + ext;
          const { error: uploadError } = await supabase.storage.from("karno-attachments").upload(key, file, { contentType: file.type, upsert: false });
          if (uploadError) { receiptError = "تراکنش ثبت شد، اما بارگذاری رسید انجام نشد: " + uploadError.message; break; }
          const { error: insertError } = await supabase.from("attachments").insert({
            workspace_id: workspaceId, payment_id: paymentId, file_name: file.name,
            storage_key: key, content_type: file.type, file_size_bytes: file.size, document_type: "رسید پرداخت",
          });
          if (insertError) {
            await supabase.storage.from("karno-attachments").remove([key]);
            receiptError = "تراکنش ثبت شد، اما ثبت مشخصات رسید انجام نشد: " + insertError.message;
            break;
          }
        }
      }
    }
    setMessage(receiptError || (editing ? "تراکنش مالی ویرایش شد." : "تراکنش مالی و رسیدهای آن ثبت شد."));
    setShowForm(false); resetForm(); await loadData(); setSaving(false);
  }
  async function saveInstallment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(""); setMessage("");
    const value = parseNumber(installmentAmount);
    const order = orders.find(item => item.id === installmentOrderId && item.order_type === "sale");
    if (!order) { setError("سفارش مشتری را انتخاب کن."); return; }
    if (!installmentDueDate) { setError("تاریخ سررسید قسط را انتخاب کن."); return; }
    if (value <= 0) { setError("مبلغ قسط باید بیشتر از صفر باشد."); return; }
    const alreadyPaid = payments.filter(p => p.order_id === order.id && p.direction === "received").reduce((sum,p) => sum + Number(p.amount),0);
    const alreadyPlanned = installments.filter(item => item.order_id === order.id && item.direction === "received" && item.status === "scheduled").reduce((sum,item) => sum + Number(item.amount) - payments.filter(p => p.installment_id === item.id && p.direction === "received").reduce((paid,p) => paid + Number(p.amount),0),0);
    const available = Math.max(0, Number(order.total) - alreadyPaid - alreadyPlanned);
    if (value > available) { setError("مبلغ قسط از مانده برنامه‌ریزی‌نشده سفارش بیشتر است. حداکثر قابل برنامه‌ریزی: " + money(available) + " تومان."); return; }
    const supabase = getSupabaseBrowserClient(); if (!supabase || !workspaceId) { setError("اتصال پایگاه داده در دسترس نیست."); return; }
    setInstallmentSaving(true);
    const { error: insertError } = await supabase.from("order_installments").insert({ workspace_id: workspaceId, order_id: order.id, contact_id: order.contact_id, direction: "received", amount: value, due_date: installmentDueDate, notes: installmentNotes.trim() || null });
    if (insertError) { setError("ثبت قسط انجام نشد: " + insertError.message); setInstallmentSaving(false); return; }
    setMessage("قسط مشتری ثبت شد و در یادآوری‌ها قرار گرفت."); setInstallmentOrderId(""); setInstallmentAmount(""); setInstallmentDueDate(""); setInstallmentNotes(""); setShowInstallmentForm(false); await loadData(); setInstallmentSaving(false);
  }

  function startEditInstallment(item: Installment) {
    setEditingInstallmentId(item.id);
    setEditInstallmentAmount(formatMoneyInput(String(item.amount)));
    setEditInstallmentDueDate(item.due_date.slice(0,10));
    setEditInstallmentNotes(item.notes ?? "");
  }

  async function saveInstallmentEdit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(""); setMessage("");
    const item = installments.find(row => row.id === editingInstallmentId);
    if (!item || !workspaceId) return;
    const value = parseNumber(editInstallmentAmount);
    if (value <= 0) { setError("مبلغ قسط باید بیشتر از صفر باشد."); return; }
    if (!editInstallmentDueDate) { setError("تاریخ سررسید را وارد کن."); return; }
    const paid = payments.filter(p => p.installment_id === item.id && p.direction === item.direction).reduce((sum,p) => sum + Number(p.amount),0);
    if (value < paid) { setError("مبلغ قسط نمی‌تواند از پرداخت‌های ثبت‌شده آن کمتر باشد."); return; }
    const order = orders.find(row => row.id === item.order_id);
    if (!order) { setError("سفارش مرتبط با این قسط پیدا نشد."); return; }
    const orderPayments = payments.filter(p => p.order_id === item.order_id && p.direction === item.direction).reduce((sum,p) => sum + Number(p.amount),0);
    const otherPlanned = installments.filter(row => row.id !== item.id && row.order_id === item.order_id && row.direction === item.direction && row.status === "scheduled").reduce((sum,row) => sum + Math.max(0, Number(row.amount) - payments.filter(p => p.installment_id === row.id && p.direction === row.direction).reduce((v,p) => v + Number(p.amount),0)),0);
    const maxAllowed = paid + Math.max(0, Number(order.total) - orderPayments - otherPlanned);
    if (item.status === "scheduled" && value > maxAllowed) { setError("مبلغ قسط از مانده قابل برنامه‌ریزی سفارش بیشتر است. حداکثر مبلغ مجاز: " + money(maxAllowed) + " تومان."); return; }
    const supabase = getSupabaseBrowserClient();
    if (!supabase) { setError("اتصال پایگاه داده در دسترس نیست."); return; }
    setInstallmentSaving(true);
    const { error: updateError } = await supabase.from("order_installments").update({ amount: value, due_date: editInstallmentDueDate, notes: editInstallmentNotes.trim() || null }).eq("id", item.id).eq("workspace_id", workspaceId);
    if (updateError) { setError("ویرایش قسط انجام نشد: " + updateError.message); setInstallmentSaving(false); return; }
    setMessage("اطلاعات قسط ویرایش شد."); setEditingInstallmentId(null); await loadData(); setInstallmentSaving(false);
  }

  async function cancelInstallment(item: Installment) {
    const paid = payments.filter(p => p.installment_id === item.id).reduce((sum,p) => sum + Number(p.amount),0);
    if (paid > 0) { setError("برای قسطی که پرداخت ثبت‌شده دارد، لغو مستقیم مجاز نیست."); return; }
    if (!window.confirm("این قسط از برنامه پرداخت حذف شود؟")) return;
    const supabase = getSupabaseBrowserClient(); if (!supabase || !workspaceId) return;
    const { error: updateError } = await supabase.from("order_installments").update({ status: "cancelled" }).eq("id", item.id).eq("workspace_id", workspaceId);
    if (updateError) { setError("لغو قسط انجام نشد: " + updateError.message); return; }
    setMessage("قسط لغو شد."); await loadData();
  }

  async function openPayment(payment: Payment) {
    setViewing(payment);
    setChequeStatusHistory([]);
    setChequeStatusNote("");
    setPaymentAttachments([]);
    setPaymentAttachmentsLoading(true);
    const supabase = getSupabaseBrowserClient();
    if (!supabase) { setPaymentAttachmentsLoading(false); return; }
    if (payment.payment_method === "cheque") {
      const { data: history, error: historyError } = await supabase.from("payment_cheque_status_history")
        .select("id,status,note,changed_at").eq("payment_id", payment.id).order("changed_at", { ascending: false });
      if (historyError) setError("دریافت سابقه وضعیت چک انجام نشد: " + historyError.message);
      else setChequeStatusHistory((history ?? []) as ChequeStatusHistory[]);
    }
    const { data, error: attachmentError } = await supabase.from("attachments")
      .select("id, file_name, storage_key, content_type, file_size_bytes, created_at, document_type")
      .eq("payment_id", payment.id).order("created_at", { ascending: false });
    if (attachmentError) setError("دریافت رسیدهای تراکنش انجام نشد: " + attachmentError.message);
    else setPaymentAttachments((data ?? []) as PaymentAttachment[]);
    setPaymentAttachmentsLoading(false);
  }

  async function updateChequeStatus(nextStatus: "pending" | "settled" | "returned") {
    if (!viewing || viewing.payment_method !== "cheque" || !workspaceId) return;
    if (viewing.cheque_status === nextStatus) return;
    const supabase = getSupabaseBrowserClient();
    if (!supabase) { setError("اتصال پایگاه داده در دسترس نیست."); return; }
    setChequeStatusSaving(true); setError("");
    const { error: updateError } = await supabase.from("payments").update({
      cheque_status: nextStatus, cheque_status_note: chequeStatusNote.trim() || null,
    }).eq("id", viewing.id).eq("workspace_id", workspaceId);
    if (updateError) {
      setError("تغییر وضعیت چک انجام نشد: " + updateError.message);
      setChequeStatusSaving(false); return;
    }
    const updated = { ...viewing, cheque_status: nextStatus, cheque_status_note: chequeStatusNote.trim() || null };
    setViewing(updated);
    setPayments(current => current.map(p => p.id === viewing.id ? updated : p));
    const { data: history, error: historyError } = await supabase.from("payment_cheque_status_history")
      .select("id,status,note,changed_at").eq("payment_id", viewing.id).order("changed_at", { ascending: false });
    if (historyError) setError("وضعیت تغییر کرد، اما دریافت سابقه انجام نشد: " + historyError.message);
    else setChequeStatusHistory((history ?? []) as ChequeStatusHistory[]);
    setChequeStatusNote("");
    setMessage("وضعیت چک تغییر کرد و سابقه آن ثبت شد.");
    setChequeStatusSaving(false);
  }

  async function uploadPaymentAttachment(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []);
    if (!files.length || !viewing || !workspaceId) return;
    const allowedTypes = ["image/jpeg", "image/png", "image/webp", "application/pdf"];
    const invalid = files.find(file => !allowedTypes.includes(file.type) || file.size > 20 * 1024 * 1024);
    if (invalid) {
      setError("فقط JPG، PNG، WEBP و PDF تا حجم ۲۰ مگابایت برای هر فایل قابل بارگذاری است.");
      event.target.value = "";
      return;
    }
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return;
    setError(""); setMessage(""); setPaymentAttachmentUploading(true);
    const added: PaymentAttachment[] = [];
    try {
      for (const file of files) {
        const ext = (file.name.split(".").pop() || "file").toLowerCase().replace(/[^a-z0-9]/g, "") || "file";
        const key = workspaceId + "/payment-" + viewing.id + "/" + crypto.randomUUID() + "." + ext;
        const { error: uploadError } = await supabase.storage.from("karno-attachments")
          .upload(key, file, { contentType: file.type, upsert: false });
        if (uploadError) throw uploadError;
        const { data, error: insertError } = await supabase.from("attachments").insert({
          workspace_id: workspaceId,
          payment_id: viewing.id,
          file_name: file.name,
          storage_key: key,
          content_type: file.type,
          file_size_bytes: file.size,
          document_type: "رسید پرداخت",
        }).select("id, file_name, storage_key, content_type, file_size_bytes, created_at, document_type").single();
        if (insertError) {
          await supabase.storage.from("karno-attachments").remove([key]);
          throw insertError;
        }
        added.push(data as PaymentAttachment);
      }
      setPaymentAttachments(current => [...added, ...current]);
      setMessage("رسید تراکنش با موفقیت بارگذاری شد.");
    } catch (failure) {
      setError("بارگذاری رسید انجام نشد: " + (failure instanceof Error ? failure.message : "خطای نامشخص"));
      if (added.length) setPaymentAttachments(current => [...added, ...current]);
    } finally {
      setPaymentAttachmentUploading(false);
      event.target.value = "";
    }
  }

  async function downloadPaymentAttachment(attachment: PaymentAttachment) {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return;
    const { data, error: linkError } = await supabase.storage.from("karno-attachments")
      .createSignedUrl(attachment.storage_key, 60);
    if (linkError || !data?.signedUrl) {
      setError("دریافت فایل انجام نشد: " + (linkError?.message ?? "لینک ساخته نشد."));
      return;
    }
    window.open(data.signedUrl, "_blank", "noopener,noreferrer");
  }

  async function deletePaymentAttachment(attachment: PaymentAttachment) {
    if (!window.confirm("این رسید از تراکنش حذف شود؟")) return;
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return;
    const { error: storageError } = await supabase.storage.from("karno-attachments").remove([attachment.storage_key]);
    if (storageError) { setError("حذف فایل انجام نشد: " + storageError.message); return; }
    const { error: rowError } = await supabase.from("attachments").delete().eq("id", attachment.id);
    if (rowError) { setError("فایل حذف شد اما رکورد آن پاک نشد: " + rowError.message); return; }
    setPaymentAttachments(current => current.filter(item => item.id !== attachment.id));
  }

  async function deletePayment(payment: Payment) {
    if (!window.confirm("این تراکنش مالی حذف شود؟ مانده حساب دوباره محاسبه خواهد شد.")) return;
    const supabase = getSupabaseBrowserClient(); if (!supabase || !workspaceId) return;
    const { data: linkedFiles, error: filesError } = await supabase.from("attachments").select("storage_key").eq("payment_id", payment.id);
    if (filesError) { setError("بررسی رسیدهای تراکنش انجام نشد: " + filesError.message); return; }
    const keys = (linkedFiles ?? []).map(item => item.storage_key);
    if (keys.length) {
      const { error: storageError } = await supabase.storage.from("karno-attachments").remove(keys);
      if (storageError) { setError("رسیدهای تراکنش حذف نشدند: " + storageError.message); return; }
    }
    const { error: deleteError } = await supabase.from("payments").delete().eq("id", payment.id).eq("workspace_id", workspaceId);
    if (deleteError) { setError("حذف تراکنش انجام نشد: " + deleteError.message); return; }
    setMessage("تراکنش حذف شد و مانده حساب دوباره محاسبه شد."); setViewing(null); await loadData();
  }

  return <main dir="rtl" className="min-h-full bg-[#f3f5f9] px-3 py-5 text-[#26364b] sm:px-6 sm:py-7">
    <div className="mx-auto max-w-6xl">
      <div className="flex flex-wrap items-center justify-between gap-3"><div><h1 className="text-2xl font-black text-[#173452]">مالی و حسابداری</h1><p className="mt-2 text-xs text-slate-500">ثبت دریافت‌ها و پرداخت‌ها و پیگیری مانده حساب‌ها</p></div><button type="button" onClick={() => { if (showForm) { setShowForm(false); resetForm(); } else { resetForm(); setShowForm(true); } setError(""); setMessage(""); }} className="rounded-xl bg-[#2871ca] px-4 py-3 text-xs font-bold text-white">{showForm ? "بستن فرم" : "+ ثبت دریافت / پرداخت"}</button></div>
      {error && <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">{error}</div>}
      {message && <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-700">{message}</div>}
      <section className="mt-4 rounded-2xl border border-amber-200 bg-amber-50/70 p-3 shadow-sm sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2"><h2 className="text-sm font-black text-[#173452]">یادآوری چک‌ها</h2><span className="rounded-full bg-amber-100 px-2 py-1 text-[10px] font-bold text-amber-800">{chequeReminders.length.toLocaleString("fa-IR")} نیازمند پیگیری</span></div>
        </div>
        <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {[{ title: "سررسید گذشته", items: overdueCheques, tone: "border-red-200 bg-red-50 text-red-800", empty: "چکی نیست" }, { title: "سررسید امروز", items: todayCheques, tone: "border-amber-200 bg-white text-amber-800", empty: "چکی نیست" }, { title: "سررسید فردا", items: tomorrowCheques, tone: "border-blue-200 bg-blue-50 text-blue-800", empty: "چکی نیست" }].map(group => <div key={group.title} className={"rounded-xl border p-2.5 " + group.tone}>
            <div className="flex items-center justify-between gap-2"><b className="text-[11px]">{group.title}</b><span className="text-[10px] font-bold">{group.items.length.toLocaleString("fa-IR")}</span></div>
            {group.items.length ? <div className="mt-1.5 space-y-1">{group.items.map(p => <button key={p.id} type="button" onClick={() => void openPayment(p)} className="flex w-full items-center justify-between gap-2 rounded-lg border border-current/10 bg-white/80 px-2 py-1.5 text-right text-[10px] hover:bg-white"><span className="min-w-0"><b className="block truncate">{p.contact_id ? contactMap.get(p.contact_id)?.name ?? "طرف حساب" : "بدون طرف حساب"}</b><span className="block opacity-75">{p.direction === "received" ? "دریافتی" : "پرداختی"} · {solarDate(p.dueDay)}</span></span><b className="shrink-0">{money(Number(p.amount))} تومان</b></button>)}</div> : <p className="mt-1.5 text-[10px] opacity-70">{group.empty}</p>}
          </div>)}
          <button type="button" onClick={() => setShowAllCheques(v => !v)} className="flex min-h-[76px] flex-col items-center justify-center rounded-xl border border-[#173452]/20 bg-white p-2.5 text-[#173452] hover:bg-slate-50"><b className="text-[11px]">{showAllCheques ? "بستن فهرست چک‌ها" : "همه چک‌ها"}</b><span className="mt-1 text-[10px]">{allCheques.length.toLocaleString("fa-IR")} چک</span></button>
        </div>
        {showAllCheques && <div className="mt-2 rounded-xl border border-slate-200 bg-white p-2.5">
          <div className="mb-2 flex items-center justify-between"><b className="text-xs text-[#173452]">تمام چک‌های ثبت‌شده</b><span className="text-[10px] text-slate-500">دریافتی و پرداختی</span></div>
          {allCheques.length ? <div className="max-h-72 space-y-1 overflow-y-auto">{allCheques.map(p => <button key={p.id} type="button" onClick={() => void openPayment(p)} className="flex w-full flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-lg border border-slate-100 px-2.5 py-2 text-right text-[10px] hover:bg-slate-50"><span className="min-w-0 flex-1"><b className="block truncate text-[11px] text-slate-800">{p.contact_id ? contactMap.get(p.contact_id)?.name ?? "طرف حساب" : "بدون طرف حساب"}</b><span className="text-slate-500">{p.direction === "received" ? "چک دریافتی" : "چک پرداختی"} · سررسید: {p.cheque_due_date ? solarDate(p.cheque_due_date) : "ثبت نشده"}</span></span><span className="shrink-0 text-left"><b className="block text-slate-800">{money(Number(p.amount))} تومان</b><span className={p.cheque_status === "settled" ? "text-emerald-700" : p.cheque_status === "returned" ? "text-red-700" : "text-amber-700"}>{p.cheque_status === "settled" ? (p.direction === "received" ? "وصول‌شده" : "پاس‌شده") : p.cheque_status === "returned" ? "برگشتی" : "در انتظار"}</span></span></button>)}</div> : <p className="py-3 text-center text-xs text-slate-500">هنوز چکی ثبت نشده است.</p>}
        </div>}
      </section>
      <section className="mt-4 rounded-2xl border border-emerald-200 bg-emerald-50/60 p-3 shadow-sm sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2"><h2 className="text-sm font-black text-[#173452]">اقساط مشتریان</h2><span className="rounded-full bg-emerald-100 px-2 py-1 text-[10px] font-bold text-emerald-800">{installmentReminders.length.toLocaleString("fa-IR")} نیازمند پیگیری</span></div>
          <button type="button" onClick={() => setShowInstallmentForm(v => !v)} className="rounded-lg bg-[#2871ca] px-3 py-2 text-[10px] font-bold text-white">{showInstallmentForm ? "بستن فرم" : "+ ثبت قسط"}</button>
        </div>
        <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {[{title:"سررسید گذشته",items:overdueInstallments,tone:"border-red-200 bg-red-50 text-red-800"},{title:"سررسید امروز",items:todayInstallments,tone:"border-amber-200 bg-white text-amber-800"},{title:"سررسید فردا",items:tomorrowInstallments,tone:"border-blue-200 bg-blue-50 text-blue-800"}].map(group => <div key={group.title} className={"rounded-xl border p-2.5 "+group.tone}>
            <div className="flex items-center justify-between gap-2"><b className="text-[11px]">{group.title}</b><span className="text-[10px] font-bold">{group.items.length.toLocaleString("fa-IR")}</span></div>
            {group.items.length ? <div className="mt-1.5 space-y-1">{group.items.map(item => <div key={item.id} className="rounded-lg border border-current/10 bg-white/80 px-2 py-1.5 text-[10px]"><b className="block truncate">{item.contact_id ? contactMap.get(item.contact_id)?.name ?? "مشتری" : "مشتری"}</b><span className="block opacity-75">سفارش {orderMap.get(item.order_id)?.order_number ?? "—"} · {solarDate(item.dueDay)}</span><b className="mt-1 block">{money(item.remaining)} تومان مانده قسط</b></div>)}</div> : <p className="mt-1.5 text-[10px] opacity-70">قسطی نیست</p>}
          </div>)}
          <button type="button" onClick={() => setShowAllInstallments(v => !v)} className="flex min-h-[76px] flex-col items-center justify-center rounded-xl border border-[#173452]/20 bg-white p-2.5 text-[#173452] hover:bg-slate-50"><b className="text-[11px]">{showAllInstallments ? "بستن فهرست اقساط" : "همه اقساط"}</b><span className="mt-1 text-[10px]">{allInstallments.length.toLocaleString("fa-IR")} قسط</span></button>
        </div>
        {showAllInstallments && <div className="mt-2 rounded-xl border border-slate-200 bg-white p-2.5"><b className="text-xs text-[#173452]">تمام اقساط ثبت‌شده</b>
          {allInstallments.length ? <div className="mt-2 max-h-72 space-y-1 overflow-y-auto">{allInstallments.map(item => <div key={item.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-100 px-2.5 py-2 text-[10px]"><button type="button" onClick={() => setSelectedInstallmentId(item.id)} className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-2 text-right hover:text-blue-700"><span className="min-w-0 flex-1"><b className="block truncate text-[11px]">{item.contact_id ? contactMap.get(item.contact_id)?.name ?? "مشتری" : "مشتری"}</b><span className="text-slate-500">سفارش {orderMap.get(item.order_id)?.order_number ?? "—"} · سررسید {solarDate(item.dueDay)}</span></span><span className="text-left"><b className="block">{money(item.remaining)} تومان مانده</b><span className={item.status === "cancelled" ? "text-slate-400" : item.remaining === 0 ? "text-emerald-700" : item.dueDay < localToday ? "text-red-700" : "text-amber-700"}>{item.status === "cancelled" ? "لغوشده" : item.remaining === 0 ? "تسویه‌شده" : item.dueDay < localToday ? "معوق" : "در انتظار پرداخت"}</span></span></button>{item.status === "scheduled" && item.paid === 0 && <button type="button" onClick={() => void cancelInstallment(item)} className="rounded-lg border border-red-200 px-2 py-1 text-red-700">لغو</button>}</div>)}</div> : <p className="py-3 text-center text-xs text-slate-500">هنوز قسطی ثبت نشده است.</p>}
        </div>}
        {showInstallmentForm && <form onSubmit={saveInstallment} className="mt-3 grid gap-3 rounded-xl border border-emerald-200 bg-white p-3 sm:grid-cols-2">
          <label className="text-xs font-semibold text-slate-600 sm:col-span-2">سفارش مشتری<select required value={installmentOrderId} onChange={e => setInstallmentOrderId(e.target.value)} className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm"><option value="">انتخاب سفارش دارای مانده</option>{orders.filter(o => o.order_type === "sale" && o.contact_id).map(o => { const paid = payments.filter(p => p.order_id === o.id && p.direction === "received").reduce((sum,p) => sum + Number(p.amount),0); const planned = installments.filter(i => i.order_id === o.id && i.status === "scheduled").reduce((sum,i) => sum + Number(i.amount) - payments.filter(p => p.installment_id === i.id && p.direction === "received").reduce((v,p) => v + Number(p.amount),0),0); const available = Number(o.total) - paid - planned; return available > 0 ? <option key={o.id} value={o.id}>{o.order_number} · {contactMap.get(o.contact_id!)?.name ?? "مشتری"} · مانده برنامه‌ریزی‌نشده {money(available)} تومان</option> : null; })}</select></label>
          <label className="text-xs font-semibold text-slate-600">مبلغ قسط (تومان)<input required inputMode="numeric" dir="ltr" value={installmentAmount} onChange={e => setInstallmentAmount(formatMoneyInput(e.target.value))} placeholder="مثلاً ۳۰,۰۰۰,۰۰۰" className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-3 text-left text-sm"/></label>
          <label className="text-xs font-semibold text-slate-600">تاریخ سررسید<JalaliDatePicker value={installmentDueDate} onChange={setInstallmentDueDate}/></label>
          <label className="text-xs font-semibold text-slate-600 sm:col-span-2">توضیحات (اختیاری)<input value={installmentNotes} onChange={e => setInstallmentNotes(e.target.value)} className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-3 text-sm"/></label>
          <div className="flex flex-wrap gap-2 sm:col-span-2"><button disabled={installmentSaving} type="submit" className="rounded-xl bg-[#2871ca] px-5 py-3 text-xs font-bold text-white disabled:opacity-50">{installmentSaving ? "در حال ثبت..." : "ثبت قسط"}</button><button type="button" onClick={() => setShowInstallmentForm(false)} className="rounded-xl border border-slate-200 px-4 py-3 text-xs">انصراف</button></div>
        </form>}
      </section>
      {showForm && <section className="mt-5 rounded-2xl border border-blue-100 bg-white p-4 shadow-sm sm:p-6">
        <h2 className="text-sm font-black text-[#173452]">{editing ? "ویرایش تراکنش مالی" : "ثبت تراکنش جدید"}</h2>
        <form onSubmit={savePayment} className="mt-4 grid gap-3 sm:grid-cols-2">
          <label className="text-xs font-semibold text-slate-600">نوع تراکنش<select value={direction} onChange={e => { setDirection(e.target.value as "received" | "paid"); setContactId(""); setOrderId(""); setInstallmentId(""); }} className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm"><option value="received">دریافت از مشتری</option><option value="paid">پرداخت به فروشنده</option></select></label>
          <label className="text-xs font-semibold text-slate-600">{direction === "received" ? "مشتری" : "فروشنده"}<select required value={contactId} onChange={e => { setContactId(e.target.value); setOrderId(""); setInstallmentId(""); }} className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm"><option value="">انتخاب {direction === "received" ? "مشتری" : "فروشنده"}</option>{eligibleContacts.map(c => <option key={c.id} value={c.id}>{c.name}{c.phone ? " - " + c.phone : ""}</option>)}</select></label>
          {contactId && (() => {
            const selected = contactMap.get(contactId);
            const balance = direction === "received"
              ? orders.filter(o => o.order_type === "sale" && o.contact_id === contactId).reduce((sum, o) => sum + Number(o.total), 0) - payments.filter(p => p.direction === "received" && p.contact_id === contactId).reduce((sum, p) => sum + Number(p.amount), 0)
              : orders.filter(o => o.order_type === "purchase" && o.contact_id === contactId).reduce((sum, o) => sum + Number(o.total), 0) - payments.filter(p => p.direction === "paid" && p.contact_id === contactId).reduce((sum, p) => sum + Number(p.amount), 0);
            return <div className="sm:col-span-2 -mt-1 rounded-xl border border-blue-100 bg-blue-50/60 px-3 py-2 text-xs">
              <span className="text-slate-600">مانده حساب {selected?.name}: </span>
              <span dir="rtl" className="inline-flex flex-wrap items-baseline gap-x-1 text-slate-600">
                <b dir="ltr" style={{ unicodeBidi: "isolate" }} className={balance > 0 ? "text-amber-700" : balance < 0 ? "text-emerald-700" : "text-slate-700"}>{money(Math.abs(balance))}</b>
                <span>تومان</span>
                <span className="text-slate-500">{balance > 0 ? (direction === "received" ? "بدهکار است." : "بدهکاریم.") : balance < 0 ? (direction === "received" ? "بستانکار است." : "بستانکاریم.") : "تسویه است."}</span>
              </span>
            </div>;
          })()}
          <label className="text-xs font-semibold text-slate-600">ارتباط با سفارش (اختیاری)<select value={orderId} onChange={e => { setOrderId(e.target.value); setInstallmentId(""); }} className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm"><option value="">بدون اتصال به سفارش</option>{eligibleOrders.map(o => <option key={o.id} value={o.id}>{o.order_number} · مانده: {money(o.remaining)} تومان</option>)}</select></label>
          {orderId && eligibleInstallments.length > 0 && <label className="text-xs font-semibold text-slate-600">اختصاص پرداخت به قسط (اختیاری)<select value={installmentId} onChange={e => setInstallmentId(e.target.value)} className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm"><option value="">بدون تخصیص به قسط</option>{eligibleInstallments.map(item => { const paid = payments.filter(p => p.installment_id === item.id && p.direction === direction).reduce((sum,p) => sum + Number(p.amount),0); return <option key={item.id} value={item.id}>سررسید {solarDate(item.due_date)} · مانده {money(Number(item.amount)-paid)} تومان</option>; })}</select></label>}
          <label className="text-xs font-semibold text-slate-600">مبلغ (تومان)<input required type="text" inputMode="numeric" dir="ltr" autoComplete="off" value={amount} onChange={e => setAmount(formatMoneyInput(e.target.value))} placeholder="مثلاً 15,000,000" className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-3 text-left text-sm" /></label>
          <label className="text-xs font-semibold text-slate-600">روش پرداخت<select value={method} onChange={e => setMethod(e.target.value as Payment["payment_method"])} className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm">{methods.map(m => <option key={m.value} value={m.value}>{m.label}</option>)}</select></label>
          <label className="text-xs font-semibold text-slate-600">تاریخ تراکنش<JalaliDatePicker value={paidAt} onChange={setPaidAt}/></label>
          {(method === "bank_transfer" || method === "card" || method === "cheque") && <label className="text-xs font-semibold text-slate-600">بانک<select value={bank} onChange={e => setBank(e.target.value)} className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm"><option value="">انتخاب بانک (اختیاری)</option>{banks.map(b => <option key={b}>{b}</option>)}</select></label>}
          {(method === "bank_transfer" || method === "card") && <label className="text-xs font-semibold text-slate-600">شماره پیگیری / مرجع<input value={tracking} onChange={e => setTracking(e.target.value)} className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-3 text-sm" /></label>}
          {method === "cheque" && <><label className="text-xs font-semibold text-slate-600">شماره صیاد چک<input required value={sayad} onChange={e => setSayad(e.target.value)} className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-3 text-sm" /></label><label className="text-xs font-semibold text-slate-600">تاریخ سررسید چک<JalaliDatePicker value={chequeDueDate} onChange={setChequeDueDate}/></label></>}
          <label className="text-xs font-semibold text-slate-600 sm:col-span-2">توضیحات (اختیاری)<textarea rows={2} value={notes} onChange={e => setNotes(e.target.value)} className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-3 text-sm" /></label>
          {!editing && <label className="text-xs font-semibold text-slate-600 sm:col-span-2">بارگذاری رسید پرداخت / دریافت
            <input type="file" multiple accept="image/jpeg,image/png,image/webp,application/pdf" onChange={e => setReceiptFiles(Array.from(e.target.files ?? []))} className="mt-2 block w-full rounded-xl border border-slate-200 bg-white px-3 py-3 text-xs" />
            <span className="mt-1 block text-[10px] font-normal text-slate-400">امکان انتخاب چند فایل؛ JPG، PNG، WEBP یا PDF تا ۲۰ مگابایت برای هر فایل.</span>
            {receiptFiles.length > 0 && <span className="mt-2 block text-[11px] text-blue-700">{receiptFiles.length.toLocaleString("fa-IR")} فایل انتخاب شده: {receiptFiles.map(file => file.name).join("، ")}</span>}
          </label>}
          <div className="flex flex-wrap gap-2 sm:col-span-2"><button disabled={saving} type="submit" className="rounded-xl bg-[#2871ca] px-5 py-3 text-xs font-bold text-white disabled:opacity-50">{saving ? "در حال ذخیره..." : "ذخیره تراکنش"}</button><button type="button" onClick={() => { setShowForm(false); resetForm(); }} className="rounded-xl border border-slate-200 px-4 py-3 text-xs font-semibold text-slate-600">انصراف</button></div>
        </form>
      </section>}
      <section className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[{label:"کل فروش ثبت‌شده",value:salesTotal,color:"text-blue-700"},{label:"کل خرید ثبت‌شده",value:purchaseTotal,color:"text-violet-700"},{label:"دریافتی از مشتریان",value:receivedTotal,color:"text-emerald-700"},{label:"پرداختی به فروشندگان",value:paidTotal,color:"text-amber-700"}].map(card => <div key={card.label} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"><div className="text-[11px] text-slate-500">{card.label}</div><div className={"mt-2 text-lg font-black " + card.color}>{money(card.value)}</div><div className="mt-1 text-[10px] text-slate-400">تومان</div></div>)}
      </section>
      <section className="mt-5 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-sm font-black text-[#173452]">فهرست حساب مشتریان و فروشندگان</h2><p className="mt-1 text-[11px] text-slate-400">هر شخص فقط یک‌بار نمایش داده می‌شود؛ برای دیدن گردش حساب روی نام او بزن.</p></div><input value={search} onChange={e => setSearch(e.target.value)} placeholder="جست‌وجوی نام، سفارش یا شماره پیگیری..." className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-xs sm:max-w-xs"/></div>
        <div className="mt-3 flex flex-wrap gap-2">{[{v:"all",l:"همه"},{v:"received",l:"دریافت‌ها"},{v:"paid",l:"پرداخت‌ها"}].map(x => <button key={x.v} type="button" onClick={() => setFilter(x.v)} className={"rounded-lg px-4 py-2 text-xs font-semibold " + (filter === x.v ? "bg-[#173452] text-white" : "bg-slate-100 text-slate-600")}>{x.l}</button>)}</div>
        {loading ? <p className="py-10 text-center text-xs text-slate-400">در حال دریافت اطلاعات مالی...</p> : (() => {
          const grouped = new Map<string, Payment[]>(contacts.filter(c => orders.some(o => o.contact_id === c.id)).map(c => [c.id, []]));
          filteredPayments.forEach(p => { if (!p.contact_id) return; const list = grouped.get(p.contact_id) ?? []; list.push(p); grouped.set(p.contact_id, list); });
          const rows = [...grouped.entries()].sort((a,b) => (contactMap.get(a[0])?.name ?? "").localeCompare(contactMap.get(b[0])?.name ?? "", "fa"));
          return rows.length === 0 ? <p className="py-10 text-center text-xs text-slate-400">تراکنشی برای نمایش وجود ندارد.</p> : <div className="mt-3 divide-y divide-slate-100">{rows.map(([id, personPayments]) => {
            const person = contactMap.get(id);
            const personOrders = orders.filter(o => o.contact_id === id && o.order_type === (person?.is_customer ? "sale" : "purchase"));
            const allPersonPayments = payments.filter(p => p.contact_id === id);
            const orderTotal = personOrders.reduce((sum,o) => sum + Number(o.total), 0);
            const received = allPersonPayments.filter(p => p.direction === "received").reduce((sum,p) => sum + Number(p.amount), 0);
            const paid = allPersonPayments.filter(p => p.direction === "paid").reduce((sum,p) => sum + Number(p.amount), 0);
            const balance = orderTotal - (person?.is_customer ? received : paid);
            return <button key={id} type="button" onClick={() => setViewingContactId(id)} className="flex w-full flex-wrap items-center justify-between gap-3 py-4 text-right hover:bg-slate-50">
              <span className="min-w-0"><b className="block text-sm text-[#173452]">{person?.name ?? "شخص حذف‌شده"}</b><span className="mt-1 block text-[10px] text-slate-400">{personOrders.length.toLocaleString("fa-IR")} سفارش · {personPayments.length.toLocaleString("fa-IR")} تراکنش مالی</span></span>
              <span className="flex flex-wrap items-center gap-3 text-[11px]"><span className="text-violet-700">سفارش‌ها: {money(orderTotal)} تومان</span><span className="text-emerald-700">دریافت: {money(received)} تومان</span><span className="text-amber-700">پرداخت: {money(paid)} تومان</span><b className={balance > 0 ? "text-amber-700" : "text-emerald-700"}>مانده: {money(Math.abs(balance))} تومان</b><b className="text-blue-700">مشاهده گردش حساب ←</b></span>
            </button>;
          })}</div>;
        })()}
      </section>
      {selectedInstallment && <div className="fixed inset-0 z-[75] flex items-center justify-center bg-slate-950/50 p-3" onClick={() => setSelectedInstallmentId(null)}><section role="dialog" aria-modal="true" onClick={e => e.stopPropagation()} className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white p-5 shadow-xl">
        <div className="flex items-center justify-between gap-3"><h2 className="text-base font-black text-[#173452]">جزئیات قسط</h2><button type="button" onClick={() => setSelectedInstallmentId(null)} className="text-slate-500">✕</button></div>
        <div className="mt-4 space-y-3 text-xs">
          <div>شخص: <b>{selectedInstallment.contact_id ? contactMap.get(selectedInstallment.contact_id)?.name ?? "مشتری" : "—"}</b></div>
          <div>شماره سفارش: <b>{orderMap.get(selectedInstallment.order_id)?.order_number ?? "—"}</b></div>
          <div>مبلغ کل قسط: <b>{money(Number(selectedInstallment.amount))} تومان</b></div>
          <div>مبلغ پرداخت‌شده: <b className="text-emerald-700">{money(selectedInstallment.paid)} تومان</b></div>
          <div>مانده قسط: <b className="text-amber-700">{money(selectedInstallment.remaining)} تومان</b></div>
          <div>تاریخ سررسید: <b>{solarDate(selectedInstallment.dueDay)}</b></div>
          <div>وضعیت: <b className={selectedInstallment.status === "cancelled" ? "text-slate-500" : selectedInstallment.remaining === 0 ? "text-emerald-700" : selectedInstallment.dueDay < localToday ? "text-red-700" : "text-amber-700"}>{selectedInstallment.status === "cancelled" ? "لغوشده" : selectedInstallment.remaining === 0 ? "تسویه‌شده" : selectedInstallment.dueDay < localToday ? "سررسید گذشته" : "در انتظار پرداخت"}</b></div>
          <div>توضیحات: <b>{selectedInstallment.notes || "—"}</b></div>
        </div>
        <div className="mt-5 rounded-xl border border-blue-100 bg-slate-50 p-3">
          <div className="flex items-center justify-between gap-2"><h3 className="text-xs font-black text-[#173452]">پرداخت‌های این قسط</h3><span className="text-[10px] text-slate-500">{selectedInstallmentPayments.length.toLocaleString("fa-IR")} پرداخت</span></div>
          {selectedInstallmentPayments.length ? <div className="mt-2 divide-y divide-slate-200">{selectedInstallmentPayments.map(p => <div key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-[11px]"><span><b>{money(Number(p.amount))} تومان</b><span className="mt-1 block text-slate-500">{solarDate(p.paid_at)} · {methods.find(m => m.value === p.payment_method)?.label ?? "—"}</span></span><button type="button" onClick={() => { setSelectedInstallmentId(null); void openPayment(p); }} className="rounded-lg border border-blue-200 px-3 py-2 text-[10px] font-bold text-blue-700">جزئیات و رسید</button></div>)}</div> : <p className="py-4 text-center text-xs text-slate-400">هنوز پرداختی برای این قسط ثبت نشده است.</p>}
        </div>
        {editingInstallmentId === selectedInstallment.id && <form onSubmit={saveInstallmentEdit} className="mt-4 grid gap-3 rounded-xl border border-blue-100 bg-slate-50 p-3">
          <h3 className="text-xs font-black text-[#173452]">ویرایش اطلاعات قسط</h3>
          <label className="text-xs font-semibold text-slate-600">مبلغ قسط (تومان)<input required inputMode="numeric" value={editInstallmentAmount} onChange={e => setEditInstallmentAmount(formatMoneyInput(e.target.value))} className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm"/></label>
          <label className="text-xs font-semibold text-slate-600">تاریخ سررسید<JalaliDatePicker value={editInstallmentDueDate} onChange={setEditInstallmentDueDate}/></label>
          <label className="text-xs font-semibold text-slate-600">توضیحات<textarea value={editInstallmentNotes} onChange={e => setEditInstallmentNotes(e.target.value)} rows={2} className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm"/></label>
          <div className="flex justify-end gap-2"><button type="button" onClick={() => setEditingInstallmentId(null)} className="rounded-lg border px-3 py-2 text-xs">انصراف</button><button type="submit" disabled={installmentSaving} className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-bold text-white">{installmentSaving ? "در حال ذخیره..." : "ذخیره تغییرات"}</button></div>
        </form>}
        <div className="mt-5 flex flex-wrap justify-end gap-2">{selectedInstallment.status === "scheduled" && selectedInstallment.remaining > 0 && <button type="button" onClick={() => { setDirection("received"); setContactId(selectedInstallment.contact_id ?? ""); setOrderId(selectedInstallment.order_id); setInstallmentId(selectedInstallment.id); setAmount(""); setMethod("bank_transfer"); setPaidAt(new Date().toISOString().slice(0,10)); setBank(""); setTracking(""); setSayad(""); setChequeDueDate(""); setNotes(""); setReceiptFiles([]); setSelectedInstallmentId(null); setShowForm(true); }} className="rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white">ثبت پرداخت برای این قسط</button>}<button type="button" onClick={() => startEditInstallment(selectedInstallment)} className="rounded-xl border border-blue-200 px-4 py-2.5 text-xs font-bold text-blue-700">ویرایش قسط</button><button type="button" onClick={() => { setEditingInstallmentId(null); setSelectedInstallmentId(null); }} className="rounded-xl border px-4 py-2.5 text-xs">بستن</button></div>
      </section></div>}
      {viewingContactId && (() => {
        const person = contactMap.get(viewingContactId);
        const personPayments = payments.filter(p => p.contact_id === viewingContactId).sort((a,b) => new Date(b.paid_at).getTime() - new Date(a.paid_at).getTime());
        return <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/50 p-3" onClick={() => setViewingContactId(null)}><section role="dialog" aria-modal="true" onClick={e => e.stopPropagation()} className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-5 shadow-xl">
          <div className="flex items-center justify-between gap-3"><div><h2 className="font-black text-[#173452]">گردش حساب {person?.name ?? "شخص حذف‌شده"}</h2><p className="mt-1 text-[10px] text-slate-400">{personPayments.length.toLocaleString("fa-IR")} تراکنش</p></div><button type="button" onClick={() => setViewingContactId(null)} className="text-slate-500">✕</button></div>
          <div className="mt-4 space-y-2">{personPayments.length ? personPayments.map(p => <details key={p.id} className="rounded-xl border border-slate-200 bg-white"><summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-2 px-3 py-3"><span><b className="text-xs">{p.direction === "received" ? "دریافت از مشتری" : "پرداخت به فروشنده"} · {money(Number(p.amount))} تومان</b><span className="mt-1 block text-[10px] text-slate-500">{solarDate(p.paid_at)}{p.order_id ? " · سفارش " + (orderMap.get(p.order_id)?.order_number ?? "") : " · بدون اتصال به سفارش"}</span></span><span className="text-xs text-blue-700">مشاهده جزئیات⌄</span></summary><div className="border-t border-slate-100 px-3 py-3 text-xs"><div className="grid gap-2 sm:grid-cols-2"><div>روش پرداخت: <b>{methods.find(m => m.value === p.payment_method)?.label}</b></div><div>بانک: <b>{p.bank_name || "—"}</b></div><div>شماره پیگیری: <b>{p.tracking_number || "—"}</b></div><div>شماره صیاد: <b>{p.cheque_sayad_number || "—"}</b></div><div>سررسید چک: <b>{p.cheque_due_date ? solarDate(p.cheque_due_date) : "—"}</b></div></div>{p.notes && <p className="mt-2 text-slate-500">توضیحات: {p.notes}</p>}<div className="mt-3 flex flex-wrap gap-2">{p.payment_method === "cheque" && <button type="button" onClick={() => { setViewingContactId(null); void openPayment(p); }} className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-[10px] font-bold text-amber-800">پیگیری وضعیت چک</button>}<button type="button" onClick={() => { setViewingContactId(null); startEdit(p); }} className="rounded-lg border border-slate-200 px-3 py-2 text-[10px]">ویرایش تراکنش</button></div></div></details>) : <p className="py-8 text-center text-xs text-slate-400">تراکنشی برای این شخص وجود ندارد.</p>}</div>
          <div id="account-statement-print" className="hidden">
            <div className="statement-brand"><div><strong>تولیدی درب و پنجره دوجداره UPVC اطلس</strong><span>گزارش رسمی گردش حساب</span></div><b>اطلس</b></div>
            <div className="statement-title"><h1>صورتحساب گردش حساب</h1><span>تاریخ تهیه: {solarDate(new Date().toISOString())}</span></div>
            <div className="statement-person"><div><small>طرف حساب</small><strong>{person?.name ?? "شخص حذف‌شده"}</strong></div><div><small>شماره تماس</small><strong>{person?.phone || "—"}</strong></div><div><small>تعداد تراکنش‌ها</small><strong>{personPayments.length.toLocaleString("fa-IR")}</strong></div></div>
            <table><thead><tr><th>تاریخ</th><th>نوع تراکنش</th><th>شماره سفارش</th><th>مشخصات پرداخت</th><th>مبلغ (تومان)</th><th>توضیحات</th></tr></thead><tbody>{personPayments.map(p => <tr key={p.id}><td>{solarDate(p.paid_at)}</td><td>{p.direction === "received" ? "دریافت از مشتری" : "پرداخت به فروشنده"}</td><td>{p.order_id ? orderMap.get(p.order_id)?.order_number ?? "—" : "بدون اتصال"}</td><td>{[methods.find(m => m.value === p.payment_method)?.label, p.bank_name, p.tracking_number ? "پیگیری: " + p.tracking_number : "", p.cheque_sayad_number ? "صیاد: " + p.cheque_sayad_number : "", p.cheque_due_date ? "سررسید: " + solarDate(p.cheque_due_date) : ""].filter(Boolean).join(" | ")}</td><td className="statement-amount">{money(Number(p.amount))}</td><td>{p.notes || "—"}</td></tr>)}</tbody></table>
            <div className="statement-totals"><div><small>جمع دریافت‌ها</small><strong>{money(personPayments.filter(p => p.direction === "received").reduce((sum,p) => sum + Number(p.amount),0))} تومان</strong></div><div><small>جمع پرداخت‌ها</small><strong>{money(personPayments.filter(p => p.direction === "paid").reduce((sum,p) => sum + Number(p.amount),0))} تومان</strong></div><div><small>مانده حساب</small><strong>{money(Math.abs(personPayments.filter(p => p.direction === "received").reduce((sum,p) => sum + Number(p.amount),0) - personPayments.filter(p => p.direction === "paid").reduce((sum,p) => sum + Number(p.amount),0)))} تومان</strong></div></div>
            <div className="statement-footer"><span>این گزارش بر اساس تراکنش‌های ثبت‌شده در کارنو تهیه شده است.</span><span>مهر و امضای تولیدی اطلس</span></div>
          </div>
          <div className="mt-4 flex flex-wrap justify-end gap-2"><button type="button" onClick={() => window.print()} className="rounded-xl bg-[#2871ca] px-4 py-2 text-xs font-bold text-white">چاپ / ذخیره PDF</button><button type="button" onClick={() => setViewingContactId(null)} className="rounded-xl border px-4 py-2 text-xs">بستن</button></div>
          <style jsx global>{`#account-statement-print{display:none}@media print{body *{visibility:hidden!important}#account-statement-print,#account-statement-print *{visibility:visible!important}#account-statement-print{display:block!important;position:absolute;top:0;right:0;width:100%;box-sizing:border-box;padding:8mm;background:#fff;color:#243247;direction:rtl;font-family:Arial,sans-serif;font-size:10px}.statement-brand{display:flex;align-items:center;justify-content:space-between;border-bottom:3px solid #173452;padding:0 0 12px}.statement-brand strong{display:block;font-size:17px;color:#173452}.statement-brand span{display:block;margin-top:5px;color:#64748b;font-size:10px}.statement-brand>b{display:flex;align-items:center;justify-content:center;width:42px;height:42px;border:2px solid #2871ca;border-radius:12px;color:#173452;font-size:17px}.statement-title{display:flex;justify-content:space-between;align-items:center;margin:18px 0 12px}.statement-title h1{font-size:18px;color:#173452;margin:0}.statement-title span{color:#64748b}.statement-person{display:grid;grid-template-columns:2fr 1fr 1fr;gap:8px;padding:12px;background:#f1f5f9;border:1px solid #dbe3ec;border-radius:8px;margin-bottom:14px}.statement-person small,.statement-totals small{display:block;color:#64748b;margin-bottom:5px}.statement-person strong{font-size:11px}.statement-person div:first-child strong{font-size:13px;color:#173452}#account-statement-print table{width:100%;border-collapse:collapse;margin:12px 0;font-size:9px;table-layout:auto}#account-statement-print th,#account-statement-print td{border:1px solid #cbd5e1;padding:7px 5px;text-align:right;vertical-align:top;overflow-wrap:anywhere}#account-statement-print th{background:#173452;color:#fff;font-weight:bold}#account-statement-print tbody tr:nth-child(even){background:#f8fafc}.statement-amount{font-weight:bold;white-space:nowrap;color:#173452}.statement-totals{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-top:16px}.statement-totals>div{border:1px solid #dbe3ec;border-radius:8px;padding:10px;background:#f8fafc}.statement-totals strong{font-size:11px;color:#173452}.statement-footer{display:flex;justify-content:space-between;align-items:end;border-top:1px solid #cbd5e1;margin-top:28px;padding-top:12px;color:#64748b;font-size:9px}.statement-footer span:last-child{min-width:130px;text-align:center;padding-top:25px;border-top:1px dashed #94a3b8} @page{size:A4;margin:10mm}}`}</style>
        </section></div>;
      })()}
      {viewing && <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/50 p-3" onClick={() => setViewing(null)}><section role="dialog" aria-modal="true" onClick={e => e.stopPropagation()} className="max-h-[92vh] w-full max-w-md overflow-y-auto rounded-2xl bg-white p-5 shadow-xl"><div className="flex items-center justify-between"><h2 className="font-black text-[#173452]">جزئیات تراکنش</h2><button type="button" onClick={() => setViewing(null)} className="text-slate-500">✕</button></div><div className="mt-4 space-y-3 text-xs"><div>شخص: <b>{viewing.contact_id ? contactMap.get(viewing.contact_id)?.name : "—"}</b></div><div>نوع: <b>{viewing.direction === "received" ? "دریافت از مشتری" : "پرداخت به فروشنده"}</b></div><div>مبلغ: <b>{money(Number(viewing.amount))} تومان</b></div><div>تاریخ: <b>{solarDate(viewing.paid_at)}</b></div><div>سفارش: <b>{viewing.order_id ? orderMap.get(viewing.order_id)?.order_number : "بدون اتصال"}</b></div><div>روش: <b>{methods.find(m => m.value === viewing.payment_method)?.label}</b></div><div>بانک: <b>{viewing.bank_name || "—"}</b></div><div>شماره پیگیری: <b>{viewing.tracking_number || "—"}</b></div><div>شماره صیاد: <b>{viewing.cheque_sayad_number || "—"}</b></div><div>سررسید چک: <b>{viewing.cheque_due_date ? solarDate(viewing.cheque_due_date) : "—"}</b></div><div>توضیحات: <b>{viewing.notes || "—"}</b></div></div>
        {viewing.payment_method === "cheque" && <div className="mt-5 rounded-xl border border-amber-200 bg-amber-50/50 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="text-xs font-black text-[#173452]">وضعیت و پیگیری چک</h3><span className={"rounded-full px-3 py-1 text-[10px] font-bold " + (viewing.cheque_status === "settled" ? "bg-emerald-100 text-emerald-700" : viewing.cheque_status === "returned" ? "bg-red-100 text-red-700" : "bg-amber-100 text-amber-700")}>{viewing.cheque_status === "settled" ? (viewing.direction === "received" ? "وصول‌شده" : "پاس‌شده") : viewing.cheque_status === "returned" ? "برگشتی" : (viewing.direction === "received" ? "در انتظار وصول" : "در انتظار پاس شدن")}</span></div>
          <label className="mt-3 block text-[10px] font-semibold text-slate-600">یادداشت تغییر وضعیت (اختیاری)<textarea value={chequeStatusNote} onChange={e => setChequeStatusNote(e.target.value)} rows={2} placeholder="مثلاً چک در تاریخ امروز وصول شد..." className="mt-1 w-full rounded-lg border border-slate-200 bg-white p-2 text-xs"/></label>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" disabled={chequeStatusSaving || viewing.cheque_status === "settled"} onClick={() => updateChequeStatus("settled")} className="rounded-lg bg-emerald-600 px-3 py-2 text-[10px] font-bold text-white disabled:opacity-40">{viewing.direction === "received" ? "ثبت وصول‌شده" : "ثبت پاس‌شده"}</button>
            <button type="button" disabled={chequeStatusSaving || viewing.cheque_status === "returned"} onClick={() => updateChequeStatus("returned")} className="rounded-lg bg-red-600 px-3 py-2 text-[10px] font-bold text-white disabled:opacity-40">ثبت برگشتی</button>
            <button type="button" disabled={chequeStatusSaving || viewing.cheque_status === "pending"} onClick={() => updateChequeStatus("pending")} className="rounded-lg border border-amber-300 px-3 py-2 text-[10px] font-bold text-amber-800 disabled:opacity-40">بازگشت به حالت انتظار</button>
          </div>
          <div className="mt-4 border-t border-amber-200 pt-3"><b className="text-[10px] text-slate-700">سابقه تغییر وضعیت</b>
            {chequeStatusHistory.length ? <div className="mt-2 space-y-2">{chequeStatusHistory.map(item => <div key={item.id} className="rounded-lg bg-white px-3 py-2 text-[10px]"><div className="flex justify-between gap-2"><b>{item.status === "settled" ? (viewing.direction === "received" ? "وصول‌شده" : "پاس‌شده") : item.status === "returned" ? "برگشتی" : (viewing.direction === "received" ? "در انتظار وصول" : "در انتظار پاس شدن")}</b><span className="text-slate-400">{solarDate(item.changed_at)}</span></div>{item.note && <p className="mt-1 text-slate-500">{item.note}</p>}</div>)}</div> : <p className="mt-2 text-[10px] text-slate-400">سابقه‌ای ثبت نشده است.</p>}
          </div>
        </div>}
        <div className="mt-5 rounded-xl border border-blue-100 bg-slate-50 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2"><div><h3 className="text-xs font-black text-[#173452]">رسیدهای این تراکنش</h3><p className="mt-1 text-[10px] text-slate-500">هر پرداخت رسید مستقل خودش را دارد.</p></div><label className={`cursor-pointer rounded-lg bg-[#2871ca] px-3 py-2 text-[10px] font-bold text-white ${paymentAttachmentUploading ? "pointer-events-none opacity-50" : ""}`}>{paymentAttachmentUploading ? "در حال بارگذاری..." : "+ افزودن رسید"}<input type="file" multiple accept="image/jpeg,image/png,image/webp,application/pdf" className="hidden" disabled={paymentAttachmentUploading} onChange={uploadPaymentAttachment}/></label></div>
          {paymentAttachmentsLoading ? <p className="py-4 text-center text-xs text-slate-400">در حال دریافت رسیدها...</p> : paymentAttachments.length === 0 ? <p className="py-4 text-center text-xs text-slate-400">برای این تراکنش هنوز رسیدی ثبت نشده است.</p> : <div className="mt-2 divide-y divide-slate-200">{paymentAttachments.map(file => <div key={file.id} className="flex items-center justify-between gap-2 py-2"><div className="min-w-0 flex-1"><div className="truncate text-[11px] font-bold">{file.file_name}</div><div className="mt-1 text-[10px] text-slate-400">{file.file_size_bytes ? (file.file_size_bytes / 1024 / 1024).toFixed(1) + " مگابایت" : "—"} · {solarDate(file.created_at.slice(0,10))}</div></div><div className="flex gap-1"><button type="button" onClick={() => downloadPaymentAttachment(file)} className="rounded-lg border border-blue-200 px-2 py-1.5 text-[10px] text-blue-700">دریافت</button><button type="button" onClick={() => deletePaymentAttachment(file)} className="rounded-lg border border-red-200 px-2 py-1.5 text-[10px] text-red-600">حذف</button></div></div>)}</div>}
        </div>
        <div className="mt-5 flex flex-wrap gap-2"><button type="button" onClick={() => startEdit(viewing)} className="rounded-xl bg-[#2871ca] px-4 py-2.5 text-xs font-bold text-white">ویرایش</button><button type="button" onClick={() => void deletePayment(viewing)} className="rounded-xl border border-red-200 px-4 py-2.5 text-xs font-bold text-red-700">حذف تراکنش</button><button type="button" onClick={() => setViewing(null)} className="rounded-xl border px-4 py-2.5 text-xs">بستن</button></div></section></div>}
    </div>
  </main>;
}
