"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { getActiveWorkspaceMembership } from "@/lib/workspace-context";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

type Expense = { id: string; workspace_id: string; title: string; category: string; amount: number; occurred_at: string; notes: string | null };
const categories = ["حقوق و دستمزد", "اجاره کارگاه", "آب، برق و گاز", "حمل‌ونقل", "تعمیرات و نگهداری", "ابزار و لوازم", "هزینه اداری", "سایر"];
const faMoney = (value: number) => new Intl.NumberFormat("fa-IR").format(Math.round(value || 0));
const digits = (value: string) => value.replace(/[۰-۹]/g, d => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d))).replace(/[٠-٩]/g, d => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)));
const parseMoney = (value: string) => Number(digits(value).replace(/[٬,\s]/g, ""));
const formatMoneyInput = (value: string) => {
  const clean = digits(value).replace(/[^0-9]/g, "");
  return clean ? new Intl.NumberFormat("en-US").format(Number(clean)) : "";
};
const jalaliParts = (date: Date) => {
  const parts = new Intl.DateTimeFormat("en-US-u-ca-persian", { year: "numeric", month: "numeric", day: "numeric", timeZone: "UTC" }).formatToParts(date);
  return { year: Number(parts.find(p => p.type === "year")?.value), month: Number(parts.find(p => p.type === "month")?.value), day: Number(parts.find(p => p.type === "day")?.value) };
};
const jalaliToIso = (value: string) => {
  const match = value.match(/^(\d{4})[\/.-](\d{1,2})[\/.-](\d{1,2})$/);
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
  const maxDay = month <= 6 ? 31 : month <= 11 ? 30 : nextYear === year + 1 ? 29 : 30;
  if (day > maxDay) return null;
  const result = new Date(start.getTime() + ((month - 1) * 30 + Math.min(month - 1, 6) + day - 1) * 86400000);
  const check = jalaliParts(result);
  return check.year === year && check.month === month && check.day === day ? result.toISOString().slice(0, 10) : null;
};
const jalaliDisplay = (iso: string) => iso ? new Intl.DateTimeFormat("fa-IR-u-ca-persian", { year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(iso + "T12:00:00Z")) : "—";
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
    <button type="button" onClick={() => setOpen(v => !v)} className="flex w-full items-center justify-between rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm font-bold text-[#173452]"><span>{jalaliDisplay(value)}</span><span className="text-blue-600">🗓️</span></button>
    {open && <div className="absolute right-0 top-full z-50 mt-2 w-[min(19rem,calc(100vw-2.5rem))] rounded-2xl border border-slate-200 bg-white p-3 shadow-xl">
      <div className="mb-3 flex items-center justify-between"><button type="button" onClick={() => move(-1)} className="rounded-lg border px-3 py-1">‹</button><b className="text-sm">{jalaliMonths[month - 1]} {year.toLocaleString("fa-IR")}</b><button type="button" onClick={() => move(1)} className="rounded-lg border px-3 py-1">›</button></div>
      <div className="grid grid-cols-7 gap-1 text-center text-[10px] text-slate-400">{["ش","ی","د","س","چ","پ","ج"].map(d => <span key={d}>{d}</span>)}</div>
      <div className="mt-2 grid grid-cols-7 gap-1 text-center">{cells.map((date, i) => date ? <button key={i} type="button" onClick={() => { onChange(date.toISOString().slice(0,10)); setOpen(false); }} className={"rounded-lg py-2 text-xs " + (value === date.toISOString().slice(0,10) ? "bg-[#2871ca] text-white" : "hover:bg-blue-50")}>{jalaliParts(date).day.toLocaleString("fa-IR")}</button> : <span key={i}/>)}</div>
      <div className="mt-3 flex justify-between border-t pt-2"><button type="button" onClick={() => { onChange(new Date().toISOString().slice(0,10)); setOpen(false); }} className="text-xs text-blue-700">امروز</button><button type="button" onClick={() => setOpen(false)} className="text-xs text-slate-500">بستن</button></div>
    </div>}
  </div>;
}

export default function ExpensesPage() {
  const [workspaceId, setWorkspaceId] = useState("");
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Expense | null>(null);
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("سایر");
  const [customCategory, setCustomCategory] = useState("");
  const [amount, setAmount] = useState("");
  const [occurredAt, setOccurredAt] = useState(new Date().toISOString().slice(0,10));
  const [notes, setNotes] = useState("");
  const [search, setSearch] = useState("");
  const [filterCategory, setFilterCategory] = useState("همه");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const loadData = useCallback(async () => {
    setLoading(true); setError("");
    const supabase = getSupabaseBrowserClient();
    if (!supabase) { setError("اتصال پایگاه داده تنظیم نشده است."); setLoading(false); return; }
    const { data: userData, error: userError } = await supabase.auth.getUser();
    if (userError || !userData.user) { setError("برای ثبت هزینه ابتدا وارد حساب کاربری شو."); setLoading(false); return; }
    const { data: memberships, error: memberError } = await getActiveWorkspaceMembership(supabase, userData.user.id);
    if (memberError || !memberships?.[0]?.workspace_id) { setError("اطلاعات کارگاه دریافت نشد: " + (memberError?.message ?? "کارگاهی پیدا نشد.")); setLoading(false); return; }
    const currentWorkspace = memberships[0].workspace_id;
    setWorkspaceId(currentWorkspace);
    const result = await supabase.from("expenses").select("*").eq("workspace_id", currentWorkspace).order("occurred_at", { ascending: false });
    if (result.error) { setError("دریافت هزینه‌ها انجام نشد: " + result.error.message); setLoading(false); return; }
    setExpenses((result.data ?? []) as Expense[]);
    setLoading(false);
  }, []);
  useEffect(() => { loadData(); }, [loadData]);

  const total = useMemo(() => expenses.reduce((sum, item) => sum + Number(item.amount), 0), [expenses]);
  const allCategories = useMemo(() => [...new Set([...categories, ...expenses.map(item => item.category)])], [expenses]);
  const filtered = useMemo(() => {
    const term = search.trim().toLocaleLowerCase();
    return expenses.filter(item => (filterCategory === "همه" || item.category === filterCategory) &&
      (!term || [item.title, item.category, item.notes ?? ""].some(v => v.toLocaleLowerCase().includes(term))));
  }, [expenses, filterCategory, search]);

  function resetForm() {
    setEditing(null); setTitle(""); setCategory("سایر"); setCustomCategory(""); setAmount("");
    setOccurredAt(new Date().toISOString().slice(0,10)); setNotes("");
  }
  function startEdit(item: Expense) {
    setEditing(item); setTitle(item.title); setCategory(categories.includes(item.category) ? item.category : "سایر");
    setCustomCategory(categories.includes(item.category) ? "" : item.category); setAmount(formatMoneyInput(String(item.amount)));
    setOccurredAt(item.occurred_at.slice(0,10)); setNotes(item.notes ?? ""); setShowForm(true); setError(""); setMessage("");
  }
  async function saveExpense(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(""); setMessage("");
    const value = parseMoney(amount);
    const finalCategory = category === "سایر" && customCategory.trim() ? customCategory.trim() : category;
    if (!title.trim()) { setError("عنوان هزینه را وارد کن."); return; }
    if (!Number.isFinite(value) || value <= 0) { setError("مبلغ هزینه باید بیشتر از صفر باشد."); return; }
    if (!occurredAt) { setError("تاریخ هزینه را انتخاب کن."); return; }
    const supabase = getSupabaseBrowserClient();
    if (!supabase || !workspaceId) { setError("اتصال یا اطلاعات کارگاه در دسترس نیست."); return; }
    const payload = { workspace_id: workspaceId, title: title.trim(), category: finalCategory, amount: value, occurred_at: new Date(occurredAt + "T12:00:00").toISOString(), notes: notes.trim() || null, updated_at: new Date().toISOString() };
    setSaving(true);
    const result = editing
      ? await supabase.from("expenses").update(payload).eq("id", editing.id).eq("workspace_id", workspaceId)
      : await supabase.from("expenses").insert(payload);
    if (result.error) { setError("ثبت هزینه انجام نشد: " + result.error.message); setSaving(false); return; }
    setMessage(editing ? "هزینه ویرایش شد." : "هزینه با موفقیت ثبت شد.");
    setShowForm(false); resetForm(); await loadData(); setSaving(false);
  }
  async function deleteExpense(item: Expense) {
    if (!window.confirm("این هزینه حذف شود؟")) return;
    const supabase = getSupabaseBrowserClient(); if (!supabase || !workspaceId) return;
    const result = await supabase.from("expenses").delete().eq("id", item.id).eq("workspace_id", workspaceId);
    if (result.error) { setError("حذف هزینه انجام نشد: " + result.error.message); return; }
    setMessage("هزینه حذف شد."); await loadData();
  }

  return <main dir="rtl" className="min-h-full bg-[#f3f5f9] px-3 py-5 text-[#26364b] sm:px-6 sm:py-7">
    <div className="mx-auto max-w-5xl">
      <div className="flex flex-wrap items-center justify-between gap-3"><div><h1 className="text-2xl font-black text-[#173452]">هزینه‌های کارگاه</h1><p className="mt-2 text-xs text-slate-500">ثبت و پیگیری هزینه‌های جاری برای محاسبه دقیق سود و زیان</p></div><button type="button" onClick={() => { if (showForm) { setShowForm(false); resetForm(); } else { resetForm(); setShowForm(true); } setError(""); setMessage(""); }} className="rounded-xl bg-[#2871ca] px-4 py-3 text-xs font-bold text-white">{showForm ? "بستن فرم" : "+ ثبت هزینه جدید"}</button></div>
      {error && <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">{error}</div>}
      {message && <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-700">{message}</div>}
      <section className="mt-5 grid grid-cols-2 gap-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"><div className="text-[11px] text-slate-500">مجموع هزینه‌های ثبت‌شده</div><div className="mt-2 text-lg font-black text-amber-700">{faMoney(total)}</div><div className="mt-1 text-[10px] text-slate-400">تومان</div></div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"><div className="text-[11px] text-slate-500">تعداد هزینه‌ها</div><div className="mt-2 text-lg font-black text-[#173452]">{faMoney(expenses.length)}</div><div className="mt-1 text-[10px] text-slate-400">مورد ثبت‌شده</div></div>
      </section>
      {showForm && <section className="mt-5 rounded-2xl border border-blue-100 bg-white p-4 shadow-sm sm:p-6">
        <h2 className="text-sm font-black text-[#173452]">{editing ? "ویرایش هزینه" : "ثبت هزینه جدید"}</h2>
        <form onSubmit={saveExpense} className="mt-4 grid gap-3 sm:grid-cols-2">
          <label className="text-xs font-semibold text-slate-600">عنوان هزینه<input required value={title} onChange={e => setTitle(e.target.value)} placeholder="مثلاً قبض برق کارگاه" className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-3 text-sm" /></label>
          <label className="text-xs font-semibold text-slate-600">دسته‌بندی<select value={category} onChange={e => setCategory(e.target.value)} className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm">{categories.map(c => <option key={c}>{c}</option>)}</select></label>
          {category === "سایر" && <label className="text-xs font-semibold text-slate-600">عنوان دسته‌بندی (اختیاری)<input value={customCategory} onChange={e => setCustomCategory(e.target.value)} placeholder="مثلاً بیمه" className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-3 text-sm" /></label>}
          <label className="text-xs font-semibold text-slate-600">مبلغ (تومان)<input required inputMode="numeric" value={amount} onChange={e => setAmount(formatMoneyInput(e.target.value))} placeholder="مثلاً ۵۰۰۰۰۰۰" className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-3 text-sm" /></label>
          <label className="text-xs font-semibold text-slate-600">تاریخ هزینه<JalaliDatePicker value={occurredAt} onChange={setOccurredAt}/></label>
          <label className="text-xs font-semibold text-slate-600 sm:col-span-2">توضیحات (اختیاری)<textarea rows={2} value={notes} onChange={e => setNotes(e.target.value)} placeholder="توضیحات بیشتر..." className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-3 text-sm" /></label>
          <div className="flex flex-wrap gap-2 sm:col-span-2"><button disabled={saving} type="submit" className="rounded-xl bg-[#2871ca] px-5 py-3 text-xs font-bold text-white disabled:opacity-50">{saving ? "در حال ذخیره..." : "ذخیره هزینه"}</button><button type="button" onClick={() => { setShowForm(false); resetForm(); }} className="rounded-xl border border-slate-200 px-4 py-3 text-xs font-semibold text-slate-600">انصراف</button></div>
        </form>
      </section>}
      <section className="mt-5 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-sm font-black text-[#173452]">فهرست هزینه‌ها</h2><p className="mt-1 text-[11px] text-slate-400">{faMoney(filtered.length)} مورد</p></div><input value={search} onChange={e => setSearch(e.target.value)} placeholder="جست‌وجوی عنوان یا توضیحات..." className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-xs sm:max-w-xs"/></div>
        <div className="mt-3 flex flex-wrap gap-2"><button type="button" onClick={() => setFilterCategory("همه")} className={"rounded-lg px-3 py-2 text-[10px] font-semibold " + (filterCategory === "همه" ? "bg-[#173452] text-white" : "bg-slate-100 text-slate-600")}>همه</button>{allCategories.map(c => <button key={c} type="button" onClick={() => setFilterCategory(c)} className={"rounded-lg px-3 py-2 text-[10px] font-semibold " + (filterCategory === c ? "bg-[#173452] text-white" : "bg-slate-100 text-slate-600")}>{c}</button>)}</div>
        {loading ? <p className="py-10 text-center text-xs text-slate-400">در حال دریافت هزینه‌ها...</p> : filtered.length === 0 ? <p className="py-10 text-center text-xs text-slate-400">هزینه‌ای برای نمایش وجود ندارد.</p> : <div className="mt-3 divide-y divide-slate-100">{filtered.map(item => <article key={item.id} className="flex flex-wrap items-center justify-between gap-3 py-3"><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><b className="text-sm">{item.title}</b><span className="rounded-lg bg-slate-100 px-2 py-1 text-[10px] text-slate-600">{item.category}</span></div><div className="mt-1 text-[11px] text-slate-500">{jalaliDisplay(item.occurred_at.slice(0,10))}</div>{item.notes && <div className="mt-1 text-[11px] text-slate-400">{item.notes}</div>}</div><div className="flex items-center gap-2"><b className="text-sm text-amber-700">{faMoney(Number(item.amount))} تومان</b><button type="button" onClick={() => startEdit(item)} className="rounded-lg border border-blue-200 px-3 py-2 text-[10px] font-semibold text-blue-700">ویرایش</button><button type="button" onClick={() => deleteExpense(item)} className="rounded-lg border border-red-200 px-3 py-2 text-[10px] font-semibold text-red-600">حذف</button></div></article>)}</div>}
      </section>
    </div>
  </main>;
}
