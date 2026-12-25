"use client";

import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toPng } from "html-to-image";
import Link from "next/link";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

type Customer = { id: string; name: string; phone: string | null };
type OrderLine = {
  key: number;
  description: string;
  quantity: string;
  unit: string;
  width: string;
  height: string;
  unitPrice: string;
};
type Order = {
  id: string;
  order_number: string;
  order_date: string;
  due_date: string | null;
  status: string;
  production_stage: string;
  total: number;
  notes: string | null;
  contact_id: string | null;
  customer_name?: string;
};

const productOptions = ["درب UPVC", "پنجره UPVC", "درب ضد سرقت", "شیشه", "گالوانیزه", "یراق آلات", "پنجره سرویس", "فریم فلزی", "حفاظ فلزی"];
const statusLabels: Record<string, string> = {
  draft: "پیش‌نویس",
  pending: "در انتظار تأیید",
  confirmed: "تأییدشده",
  in_production: "در حال تولید",
  ready: "آماده تحویل",
  completed: "تکمیل‌شده",
  cancelled: "لغوشده",
};

const productionStages = [
  { value: "registered", label: "ثبت سفارش", color: "bg-slate-100 text-slate-700" },
  { value: "waiting_production", label: "در انتظار تولید", color: "bg-amber-50 text-amber-700" },
  { value: "in_production", label: "در حال تولید", color: "bg-blue-50 text-blue-700" },
  { value: "ready_for_installation", label: "آماده نصب", color: "bg-violet-50 text-violet-700" },
  { value: "installing", label: "در حال نصب", color: "bg-orange-50 text-orange-700" },
  { value: "delivered", label: "تحویل‌شده", color: "bg-emerald-50 text-emerald-700" },
];
const stageInfo = (value: string) => productionStages.find((stage) => stage.value === value) ?? productionStages[0];

const numberValue = (value: string) => {
  const normalized = value.replace(/[۰-۹]/g, (digit) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(digit))).replace(/[٠-٩]/g, (digit) => String("٠١٢٣٤٥٦٧٨٩".indexOf(digit))).replace(/,/g, "").replace(/٬/g, "").trim();
  return Number(normalized);
};

const jalaliParts = (date: Date) => {
  const parts = new Intl.DateTimeFormat("en-US-u-ca-persian", {
    year: "numeric", month: "numeric", day: "numeric", timeZone: "UTC",
  }).formatToParts(date);
  return {
    year: Number(parts.find((part) => part.type === "year")?.value),
    month: Number(parts.find((part) => part.type === "month")?.value),
    day: Number(parts.find((part) => part.type === "day")?.value),
  };
};
const jalaliInput = (iso: string) => {
  if (!iso) return "";
  const [year, month, day] = iso.split("-").map(Number);
  const parts = jalaliParts(new Date(Date.UTC(year, month - 1, day)));
  return [parts.year, parts.month, parts.day].map((part) => String(part).padStart(2, "0")).join("/");
};
const jalaliToIso = (value: string) => {
  const normalized = value.replace(/[۰-۹]/g, (digit) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(digit)))
    .replace(/[٠-٩]/g, (digit) => String("٠١٢٣٤٥٦٧٨٩".indexOf(digit))).trim();
  const match = normalized.match(/^(\d{4})[\/.-](\d{1,2})[\/.-](\d{1,2})$/);
  if (!match) return null;
  const year = Number(match[1]), month = Number(match[2]), day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  let start: Date | null = null;
  for (let offset = 18; offset <= 23; offset++) {
    const candidate = new Date(Date.UTC(year + 621, 2, offset));
    const parts = jalaliParts(candidate);
    if (parts.year === year && parts.month === 1 && parts.day === 1) { start = candidate; break; }
  }
  if (!start) return null;
  const monthDays = month <= 6 ? 31 : month <= 11 ? 30 : (jalaliParts(new Date(Date.UTC(year + 622, 2, 20))).year === year + 1 ? 29 : 30);
  if (day > monthDays) return null;
  const dayOffset = (month - 1) * 30 + Math.min(month - 1, 6) + day - 1;
  const result = new Date(start.getTime() + dayOffset * 86400000);
  const check = jalaliParts(result);
  if (check.year !== year || check.month !== month || check.day !== day) return null;
  return result.toISOString().slice(0, 10);
};


const jalaliMonths = ["فروردین", "اردیبهشت", "خرداد", "تیر", "مرداد", "شهریور", "مهر", "آبان", "آذر", "دی", "بهمن", "اسفند"];
function JalaliDatePicker({ value, onChange, placeholder = "انتخاب تاریخ" }: { value: string; onChange: (value: string) => void; placeholder?: string }) {
  const selected = value ? jalaliParts(new Date(value + "T00:00:00Z")) : jalaliParts(new Date());
  const [open, setOpen] = useState(false);
  const [shownYear, setShownYear] = useState(selected.year);
  const [shownMonth, setShownMonth] = useState(selected.month);
  useEffect(() => {
    if (!open) {
      setShownYear(selected.year);
      setShownMonth(selected.month);
    }
  }, [value, open, selected.year, selected.month]);
  const firstIso = jalaliToIso(`${shownYear}/${shownMonth}/1`);
  const firstDate = firstIso ? new Date(firstIso + "T00:00:00Z") : new Date();
  const offset = (firstDate.getUTCDay() + 1) % 7;
  const nextMonthIso = jalaliToIso(shownMonth === 12 ? `${shownYear + 1}/1/1` : `${shownYear}/${shownMonth + 1}/1`);
  const daysInMonth = nextMonthIso ? Math.round((new Date(nextMonthIso + "T00:00:00Z").getTime() - firstDate.getTime()) / 86400000) : 30;
  const cells = Array.from({ length: offset + daysInMonth }, (_, index) => {
    if (index < offset) return null;
    const date = new Date(firstDate.getTime() + (index - offset) * 86400000);
    return { day: jalaliParts(date).day, iso: date.toISOString().slice(0, 10) };
  });
  const moveMonth = (step: number) => {
    const total = shownYear * 12 + shownMonth - 1 + step;
    setShownYear(Math.floor(total / 12));
    setShownMonth((total % 12) + 1);
  };
  return (
    <div className="relative mt-2">
      <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-gradient-to-l from-white to-blue-50/70 px-3 py-1.5 shadow-sm transition focus-within:border-blue-500 focus-within:ring-4 focus-within:ring-blue-100">
        <span className="flex-1 text-center text-sm font-bold tracking-wider text-[#173452]" dir="ltr">{value ? jalaliInput(value) : <span className="font-normal text-slate-400">{placeholder}</span>}</span>
        <button type="button" aria-label="انتخاب تاریخ از تقویم" onClick={() => setOpen((current) => !current)} className="rounded-lg bg-blue-50 p-1.5 text-base text-blue-700 transition hover:bg-blue-100">🗓️</button>
      </div>
      {open && (
        <div className="absolute right-0 top-full z-40 mt-2 w-[min(19rem,calc(100vw-2.5rem))] rounded-2xl border border-slate-200 bg-white p-3 shadow-xl">
          <div className="mb-3 flex items-center justify-between">
            <button type="button" onClick={() => moveMonth(-1)} className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm text-slate-600 hover:bg-slate-50">‹</button>
            <div className="text-sm font-black text-[#173452]">{jalaliMonths[shownMonth - 1]} {shownYear.toLocaleString("fa-IR")}</div>
            <button type="button" onClick={() => moveMonth(1)} className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm text-slate-600 hover:bg-slate-50">›</button>
          </div>
          <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-bold text-slate-400">
            {["ش", "ی", "د", "س", "چ", "پ", "ج"].map((day) => <span key={day} className="py-2">{day}</span>)}
          </div>
          <div className="grid grid-cols-7 gap-1 text-center">
            {cells.map((cell, index) => cell ? (
              <button key={cell.iso} type="button" onClick={() => { onChange(cell.iso); setOpen(false); }}
                className={`rounded-lg py-2 text-xs font-semibold transition hover:bg-blue-100 ${value === cell.iso ? "bg-[#2871ca] text-white hover:bg-[#2871ca]" : "text-slate-700"}`}>
                {cell.day.toLocaleString("fa-IR")}
              </button>
            ) : <span key={`blank-${index}`} />)}
          </div>
          <div className="mt-3 flex justify-between border-t border-slate-100 pt-2">
            <button type="button" onClick={() => { onChange(new Date().toISOString().slice(0, 10)); setOpen(false); }} className="text-xs font-semibold text-blue-700">امروز</button>
            <button type="button" onClick={() => setOpen(false)} className="text-xs text-slate-500">بستن</button>
          </div>
        </div>
      )}
    </div>
  );
}

const money = (value: number) => new Intl.NumberFormat("fa-IR").format(value || 0);
const formatMoneyInput = (value: string) => {
  const normalized = value.replace(/[۰-۹]/g, (digit) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(digit))).replace(/[٠-٩]/g, (digit) => String("٠١٢٣٤٥٦٧٨٩".indexOf(digit))).replace(/[^0-9]/g, "");
  return normalized ? new Intl.NumberFormat("fa-IR").format(Number(normalized)) : "";
};
const solarDate = (value: string) => {
  if (!value) return "—";
  const [year, month, day] = value.split("-").map(Number);
  if (!year || !month || !day) return value;
  return new Intl.DateTimeFormat("fa-IR-u-ca-persian", { year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(year, month - 1, day));
};

export default function OrdersPage() {
  const [workspaceId, setWorkspaceId] = useState("");
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [search, setSearch] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [editingOrderId, setEditingOrderId] = useState<string | null>(null);
  const [customerId, setCustomerId] = useState("");
  const [orderDate, setOrderDate] = useState(new Date().toISOString().slice(0, 10));
  const [dueDate, setDueDate] = useState("");
  const [orderDateText, setOrderDateText] = useState(jalaliInput(new Date().toISOString().slice(0, 10)));
  const [dueDateText, setDueDateText] = useState("");
  const [notes, setNotes] = useState("");
  const [lines, setLines] = useState<OrderLine[]>([{ key: 1, description: "پنجره UPVC", quantity: "1", unit: "عدد", width: "", height: "", unitPrice: "" }]);
  const [nextKey, setNextKey] = useState(2);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [viewingOrder, setViewingOrder] = useState<Order | null>(null);
  const [viewingLines, setViewingLines] = useState<Array<{description:string;quantity:number;unit:string;width_mm:number|null;height_mm:number|null;unit_price:number;line_total:number}>>([]);
  const [viewLoading, setViewLoading] = useState(false);
  const invoiceRef = useRef<HTMLDivElement>(null);
  const [imageSaving, setImageSaving] = useState(false);

  const loadData = useCallback(async () => {
    setError("");
    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      setError("اتصال پایگاه داده تنظیم نشده است.");
      setLoading(false);
      return;
    }
    const { data: userData, error: userError } = await supabase.auth.getUser();
    if (userError || !userData.user) {
      setError("برای مشاهده سفارش‌ها ابتدا وارد حساب کاربری شو.");
      setLoading(false);
      return;
    }
    const { data: memberships, error: membershipError } = await supabase
      .from("workspace_members").select("workspace_id").eq("user_id", userData.user.id).limit(1);
    if (membershipError) {
      setError("دریافت اطلاعات کارگاه انجام نشد: " + membershipError.message);
      setLoading(false);
      return;
    }
    const currentWorkspaceId = memberships?.[0]?.workspace_id;
    if (!currentWorkspaceId) {
      setError("برای این حساب هنوز کارگاهی ثبت نشده است.");
      setLoading(false);
      return;
    }
    setWorkspaceId(currentWorkspaceId);

    const [customerResult, orderResult] = await Promise.all([
      supabase.from("contacts").select("id, name, phone").eq("workspace_id", currentWorkspaceId).eq("is_customer", true).order("name"),
      supabase.from("orders").select("id, order_number, order_date, due_date, status, production_stage, total, notes, contact_id").eq("workspace_id", currentWorkspaceId).eq("order_type", "sale").order("created_at", { ascending: false }),
    ]);
    if (customerResult.error) {
      setError("دریافت فهرست مشتریان انجام نشد: " + customerResult.error.message);
      setLoading(false);
      return;
    }
    if (orderResult.error) {
      setError("دریافت سفارش‌ها انجام نشد: " + orderResult.error.message);
      setLoading(false);
      return;
    }
    const customerList = (customerResult.data ?? []) as Customer[];
    setCustomers(customerList);
    const customerNames = new Map(customerList.map((customer) => [customer.id, customer.name]));
    setOrders((orderResult.data ?? []).map((order) => ({
      ...order,
      total: Number(order.total),
      customer_name: order.contact_id ? customerNames.get(order.contact_id) : undefined,
    })) as Order[]);
    setLoading(false);
  }, []);

  useEffect(() => { loadData(); }, [loadData]);

  const filteredOrders = useMemo(() => {
    const term = search.trim().toLocaleLowerCase();
    if (!term) return orders;
    return orders.filter((order) => [order.order_number, order.customer_name ?? "", statusLabels[order.status] ?? order.status]
      .some((value) => value.toLocaleLowerCase().includes(term)));
  }, [orders, search]);

  const grandTotal = lines.reduce((sum, line) => {
    const quantity = numberValue(line.quantity);
    const price = numberValue(line.unitPrice);
    return sum + (Number.isFinite(quantity) && Number.isFinite(price) ? quantity * price : 0);
  }, 0);

  function updateLine(key: number, field: keyof Omit<OrderLine, "key">, value: string) {
    setLines((current) => current.map((line) => line.key === key ? { ...line, [field]: value } : line));
  }

  function addLine() {
    setLines((current) => [...current, { key: nextKey, description: "", quantity: "1", unit: "عدد", width: "", height: "", unitPrice: "" }]);
    setNextKey((value) => value + 1);
  }


  async function viewOrder(order: Order) {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return;
    setViewingOrder(order);
    setViewingLines([]);
    setViewLoading(true);
    const { data, error: viewError } = await supabase.from("order_lines")
      .select("description, quantity, unit, width_mm, height_mm, unit_price, line_total")
      .eq("order_id", order.id).order("created_at", { ascending: true });
    if (viewError) setError("نمایش جزئیات سفارش انجام نشد: " + viewError.message);
    else setViewingLines((data ?? []) as typeof viewingLines);
    setViewLoading(false);
  }

  async function downloadOrderImage() {
    if (!invoiceRef.current) return;
    setImageSaving(true);
    try {
      await document.fonts.ready;
      const dataUrl = await toPng(invoiceRef.current, { cacheBust: true, pixelRatio: 2, backgroundColor: "#ffffff" });
      const link = document.createElement("a");
      link.download = `فاکتور-فروش-${viewingOrder?.order_number ?? "karno"}.png`;
      link.href = dataUrl;
      link.click();
    } catch (error) {
      setError("ساخت تصویر فاکتور انجام نشد. دوباره تلاش کن.");
    } finally {
      setImageSaving(false);
    }
  }

  function printOrderInvoice() { window.print(); }

  async function editOrder(order: Order) {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return;
    setError(""); setMessage("");
    const { data: savedLines, error: linesError } = await supabase.from("order_lines")
      .select("description, quantity, unit, width_mm, height_mm, unit_price")
      .eq("order_id", order.id).order("created_at", { ascending: true });
    if (linesError) { setError("دریافت اقلام سفارش برای ویرایش انجام نشد: " + linesError.message); return; }
    setEditingOrderId(order.id);
    setCustomerId(order.contact_id ?? "");
    setOrderDate(order.order_date);
    setOrderDateText(jalaliInput(order.order_date));
    setDueDate(order.due_date ?? "");
    setDueDateText(order.due_date ? jalaliInput(order.due_date) : "");
    setNotes(order.notes ?? "");
    setLines((savedLines ?? []).map((line, index) => ({
      key: index + 1, description: line.description, quantity: String(line.quantity), unit: line.unit,
      width: line.width_mm == null ? "" : String(line.width_mm),
      height: line.height_mm == null ? "" : String(line.height_mm),
      unitPrice: String(line.unit_price),
    })));
    setNextKey((savedLines?.length ?? 0) + 1);
    setShowForm(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function updateProductionStage(order: Order, production_stage: string) {
    const supabase = getSupabaseBrowserClient();
    if (!supabase || !workspaceId) return;
    setError(""); setMessage("");
    const { error: updateError } = await supabase.from("orders").update({ production_stage })
      .eq("id", order.id).eq("workspace_id", workspaceId);
    if (updateError) { setError("تغییر مرحله سفارش انجام نشد: " + updateError.message); return; }
    setOrders((current) => current.map((item) => item.id === order.id ? { ...item, production_stage } : item));
    setMessage("مرحله سفارش به‌روزرسانی شد.");
  }

  async function deleteOrder(id: string) {
    if (!window.confirm("از حذف این سفارش مطمئنی؟")) return;
    const supabase = getSupabaseBrowserClient();
    if (!supabase || !workspaceId) return;
    const { error: deleteError } = await supabase.from("orders").delete().eq("id", id).eq("workspace_id", workspaceId);
    if (deleteError) { setError("حذف سفارش انجام نشد: " + deleteError.message); return; }
    setMessage("سفارش حذف شد."); await loadData();
  }

  async function saveOrder(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setMessage("");
    if (!customerId) { setError("ابتدا مشتری سفارش را انتخاب کن."); return; }
    const selectedOrderDate = jalaliToIso(orderDateText);
    const selectedDueDate = dueDateText.trim() ? jalaliToIso(dueDateText) : null;
    if (!selectedOrderDate) { setError("تاریخ سفارش را به‌صورت شمسی و با قالب سال/ماه/روز وارد کن."); return; }
    if (dueDateText.trim() && !selectedDueDate) { setError("تاریخ تحویل معتبر نیست؛ آن را به‌صورت شمسی و با قالب سال/ماه/روز وارد کن."); return; }
    if (!lines.length || lines.some((line) => !line.description.trim() || !(numberValue(line.quantity) > 0) || !(numberValue(line.unitPrice) >= 0))) {
      setError("شرح کالا، تعداد معتبر و قیمت واحد را برای همه ردیف‌ها وارد کن.");
      return;
    }
    if (lines.some((line) => (line.width !== "" && numberValue(line.width) <= 0) || (line.height !== "" && numberValue(line.height) <= 0))) {
      setError("ابعاد واردشده باید عددی بزرگ‌تر از صفر باشند.");
      return;
    }
    const supabase = getSupabaseBrowserClient();
    if (!supabase || !workspaceId) { setError("اطلاعات اتصال یا کارگاه در دسترس نیست."); return; }

    setSaving(true);
    const orderYear = jalaliParts(new Date(selectedOrderDate + "T00:00:00Z")).year;
    let orderNumber = orders.find((order) => order.id === editingOrderId)?.order_number ?? "";
    if (!editingOrderId) {
      const prefix = `S-${orderYear}-`;
      const { data: existingNumbers, error: numberError } = await supabase.from("orders")
        .select("order_number").eq("workspace_id", workspaceId).eq("order_type", "sale")
        .like("order_number", `${prefix}%`);
      if (numberError) {
        setError("تولید شماره سفارش انجام نشد: " + numberError.message);
        setSaving(false);
        return;
      }
      const highest = (existingNumbers ?? []).reduce((max, row) => {
        const match = String(row.order_number).match(new RegExp(`^S-${orderYear}-(\\d{4})"use client";

import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toPng } from "html-to-image";
import Link from "next/link";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

type Customer = { id: string; name: string; phone: string | null };
type OrderLine = {
  key: number;
  description: string;
  quantity: string;
  unit: string;
  width: string;
  height: string;
  unitPrice: string;
};
type Order = {
  id: string;
  order_number: string;
  order_date: string;
  due_date: string | null;
  status: string;
  production_stage: string;
  total: number;
  notes: string | null;
  contact_id: string | null;
  customer_name?: string;
};

const productOptions = ["درب UPVC", "پنجره UPVC", "درب ضد سرقت", "شیشه", "گالوانیزه", "یراق آلات", "پنجره سرویس", "فریم فلزی", "حفاظ فلزی"];
const statusLabels: Record<string, string> = {
  draft: "پیش‌نویس",
  pending: "در انتظار تأیید",
  confirmed: "تأییدشده",
  in_production: "در حال تولید",
  ready: "آماده تحویل",
  completed: "تکمیل‌شده",
  cancelled: "لغوشده",
};

const productionStages = [
  { value: "registered", label: "ثبت سفارش", color: "bg-slate-100 text-slate-700" },
  { value: "waiting_production", label: "در انتظار تولید", color: "bg-amber-50 text-amber-700" },
  { value: "in_production", label: "در حال تولید", color: "bg-blue-50 text-blue-700" },
  { value: "ready_for_installation", label: "آماده نصب", color: "bg-violet-50 text-violet-700" },
  { value: "installing", label: "در حال نصب", color: "bg-orange-50 text-orange-700" },
  { value: "delivered", label: "تحویل‌شده", color: "bg-emerald-50 text-emerald-700" },
];
const stageInfo = (value: string) => productionStages.find((stage) => stage.value === value) ?? productionStages[0];

const numberValue = (value: string) => {
  const normalized = value.replace(/[۰-۹]/g, (digit) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(digit))).replace(/[٠-٩]/g, (digit) => String("٠١٢٣٤٥٦٧٨٩".indexOf(digit))).replace(/,/g, "").replace(/٬/g, "").trim();
  return Number(normalized);
};

const jalaliParts = (date: Date) => {
  const parts = new Intl.DateTimeFormat("en-US-u-ca-persian", {
    year: "numeric", month: "numeric", day: "numeric", timeZone: "UTC",
  }).formatToParts(date);
  return {
    year: Number(parts.find((part) => part.type === "year")?.value),
    month: Number(parts.find((part) => part.type === "month")?.value),
    day: Number(parts.find((part) => part.type === "day")?.value),
  };
};
const jalaliInput = (iso: string) => {
  if (!iso) return "";
  const [year, month, day] = iso.split("-").map(Number);
  const parts = jalaliParts(new Date(Date.UTC(year, month - 1, day)));
  return [parts.year, parts.month, parts.day].map((part) => String(part).padStart(2, "0")).join("/");
};
const jalaliToIso = (value: string) => {
  const normalized = value.replace(/[۰-۹]/g, (digit) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(digit)))
    .replace(/[٠-٩]/g, (digit) => String("٠١٢٣٤٥٦٧٨٩".indexOf(digit))).trim();
  const match = normalized.match(/^(\d{4})[\/.-](\d{1,2})[\/.-](\d{1,2})$/);
  if (!match) return null;
  const year = Number(match[1]), month = Number(match[2]), day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  let start: Date | null = null;
  for (let offset = 18; offset <= 23; offset++) {
    const candidate = new Date(Date.UTC(year + 621, 2, offset));
    const parts = jalaliParts(candidate);
    if (parts.year === year && parts.month === 1 && parts.day === 1) { start = candidate; break; }
  }
  if (!start) return null;
  const monthDays = month <= 6 ? 31 : month <= 11 ? 30 : (jalaliParts(new Date(Date.UTC(year + 622, 2, 20))).year === year + 1 ? 29 : 30);
  if (day > monthDays) return null;
  const dayOffset = (month - 1) * 30 + Math.min(month - 1, 6) + day - 1;
  const result = new Date(start.getTime() + dayOffset * 86400000);
  const check = jalaliParts(result);
  if (check.year !== year || check.month !== month || check.day !== day) return null;
  return result.toISOString().slice(0, 10);
};


const jalaliMonths = ["فروردین", "اردیبهشت", "خرداد", "تیر", "مرداد", "شهریور", "مهر", "آبان", "آذر", "دی", "بهمن", "اسفند"];
function JalaliDatePicker({ value, onChange, placeholder = "انتخاب تاریخ" }: { value: string; onChange: (value: string) => void; placeholder?: string }) {
  const selected = value ? jalaliParts(new Date(value + "T00:00:00Z")) : jalaliParts(new Date());
  const [open, setOpen] = useState(false);
  const [shownYear, setShownYear] = useState(selected.year);
  const [shownMonth, setShownMonth] = useState(selected.month);
  useEffect(() => {
    if (!open) {
      setShownYear(selected.year);
      setShownMonth(selected.month);
    }
  }, [value, open, selected.year, selected.month]);
  const firstIso = jalaliToIso(`${shownYear}/${shownMonth}/1`);
  const firstDate = firstIso ? new Date(firstIso + "T00:00:00Z") : new Date();
  const offset = (firstDate.getUTCDay() + 1) % 7;
  const nextMonthIso = jalaliToIso(shownMonth === 12 ? `${shownYear + 1}/1/1` : `${shownYear}/${shownMonth + 1}/1`);
  const daysInMonth = nextMonthIso ? Math.round((new Date(nextMonthIso + "T00:00:00Z").getTime() - firstDate.getTime()) / 86400000) : 30;
  const cells = Array.from({ length: offset + daysInMonth }, (_, index) => {
    if (index < offset) return null;
    const date = new Date(firstDate.getTime() + (index - offset) * 86400000);
    return { day: jalaliParts(date).day, iso: date.toISOString().slice(0, 10) };
  });
  const moveMonth = (step: number) => {
    const total = shownYear * 12 + shownMonth - 1 + step;
    setShownYear(Math.floor(total / 12));
    setShownMonth((total % 12) + 1);
  };
  return (
    <div className="relative mt-2">
      <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-gradient-to-l from-white to-blue-50/70 px-3 py-1.5 shadow-sm transition focus-within:border-blue-500 focus-within:ring-4 focus-within:ring-blue-100">
        <span className="flex-1 text-center text-sm font-bold tracking-wider text-[#173452]" dir="ltr">{value ? jalaliInput(value) : <span className="font-normal text-slate-400">{placeholder}</span>}</span>
        <button type="button" aria-label="انتخاب تاریخ از تقویم" onClick={() => setOpen((current) => !current)} className="rounded-lg bg-blue-50 p-1.5 text-base text-blue-700 transition hover:bg-blue-100">🗓️</button>
      </div>
      {open && (
        <div className="absolute right-0 top-full z-40 mt-2 w-[min(19rem,calc(100vw-2.5rem))] rounded-2xl border border-slate-200 bg-white p-3 shadow-xl">
          <div className="mb-3 flex items-center justify-between">
            <button type="button" onClick={() => moveMonth(-1)} className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm text-slate-600 hover:bg-slate-50">‹</button>
            <div className="text-sm font-black text-[#173452]">{jalaliMonths[shownMonth - 1]} {shownYear.toLocaleString("fa-IR")}</div>
            <button type="button" onClick={() => moveMonth(1)} className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm text-slate-600 hover:bg-slate-50">›</button>
          </div>
          <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-bold text-slate-400">
            {["ش", "ی", "د", "س", "چ", "پ", "ج"].map((day) => <span key={day} className="py-2">{day}</span>)}
          </div>
          <div className="grid grid-cols-7 gap-1 text-center">
            {cells.map((cell, index) => cell ? (
              <button key={cell.iso} type="button" onClick={() => { onChange(cell.iso); setOpen(false); }}
                className={`rounded-lg py-2 text-xs font-semibold transition hover:bg-blue-100 ${value === cell.iso ? "bg-[#2871ca] text-white hover:bg-[#2871ca]" : "text-slate-700"}`}>
                {cell.day.toLocaleString("fa-IR")}
              </button>
            ) : <span key={`blank-${index}`} />)}
          </div>
          <div className="mt-3 flex justify-between border-t border-slate-100 pt-2">
            <button type="button" onClick={() => { onChange(new Date().toISOString().slice(0, 10)); setOpen(false); }} className="text-xs font-semibold text-blue-700">امروز</button>
            <button type="button" onClick={() => setOpen(false)} className="text-xs text-slate-500">بستن</button>
          </div>
        </div>
      )}
    </div>
  );
}

const money = (value: number) => new Intl.NumberFormat("fa-IR").format(value || 0);
const formatMoneyInput = (value: string) => {
  const normalized = value.replace(/[۰-۹]/g, (digit) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(digit))).replace(/[٠-٩]/g, (digit) => String("٠١٢٣٤٥٦٧٨٩".indexOf(digit))).replace(/[^0-9]/g, "");
  return normalized ? new Intl.NumberFormat("fa-IR").format(Number(normalized)) : "";
};
const solarDate = (value: string) => {
  if (!value) return "—";
  const [year, month, day] = value.split("-").map(Number);
  if (!year || !month || !day) return value;
  return new Intl.DateTimeFormat("fa-IR-u-ca-persian", { year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(year, month - 1, day));
};

export default function OrdersPage() {
  const [workspaceId, setWorkspaceId] = useState("");
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [search, setSearch] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [editingOrderId, setEditingOrderId] = useState<string | null>(null);
  const [customerId, setCustomerId] = useState("");
  const [orderDate, setOrderDate] = useState(new Date().toISOString().slice(0, 10));
  const [dueDate, setDueDate] = useState("");
  const [orderDateText, setOrderDateText] = useState(jalaliInput(new Date().toISOString().slice(0, 10)));
  const [dueDateText, setDueDateText] = useState("");
  const [notes, setNotes] = useState("");
  const [lines, setLines] = useState<OrderLine[]>([{ key: 1, description: "پنجره UPVC", quantity: "1", unit: "عدد", width: "", height: "", unitPrice: "" }]);
  const [nextKey, setNextKey] = useState(2);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [viewingOrder, setViewingOrder] = useState<Order | null>(null);
  const [viewingLines, setViewingLines] = useState<Array<{description:string;quantity:number;unit:string;width_mm:number|null;height_mm:number|null;unit_price:number;line_total:number}>>([]);
  const [viewLoading, setViewLoading] = useState(false);
  const invoiceRef = useRef<HTMLDivElement>(null);
  const [imageSaving, setImageSaving] = useState(false);

  const loadData = useCallback(async () => {
    setError("");
    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      setError("اتصال پایگاه داده تنظیم نشده است.");
      setLoading(false);
      return;
    }
    const { data: userData, error: userError } = await supabase.auth.getUser();
    if (userError || !userData.user) {
      setError("برای مشاهده سفارش‌ها ابتدا وارد حساب کاربری شو.");
      setLoading(false);
      return;
    }
    const { data: memberships, error: membershipError } = await supabase
      .from("workspace_members").select("workspace_id").eq("user_id", userData.user.id).limit(1);
    if (membershipError) {
      setError("دریافت اطلاعات کارگاه انجام نشد: " + membershipError.message);
      setLoading(false);
      return;
    }
    const currentWorkspaceId = memberships?.[0]?.workspace_id;
    if (!currentWorkspaceId) {
      setError("برای این حساب هنوز کارگاهی ثبت نشده است.");
      setLoading(false);
      return;
    }
    setWorkspaceId(currentWorkspaceId);

    const [customerResult, orderResult] = await Promise.all([
      supabase.from("contacts").select("id, name, phone").eq("workspace_id", currentWorkspaceId).eq("is_customer", true).order("name"),
      supabase.from("orders").select("id, order_number, order_date, due_date, status, production_stage, total, notes, contact_id").eq("workspace_id", currentWorkspaceId).eq("order_type", "sale").order("created_at", { ascending: false }),
    ]);
    if (customerResult.error) {
      setError("دریافت فهرست مشتریان انجام نشد: " + customerResult.error.message);
      setLoading(false);
      return;
    }
    if (orderResult.error) {
      setError("دریافت سفارش‌ها انجام نشد: " + orderResult.error.message);
      setLoading(false);
      return;
    }
    const customerList = (customerResult.data ?? []) as Customer[];
    setCustomers(customerList);
    const customerNames = new Map(customerList.map((customer) => [customer.id, customer.name]));
    setOrders((orderResult.data ?? []).map((order) => ({
      ...order,
      total: Number(order.total),
      customer_name: order.contact_id ? customerNames.get(order.contact_id) : undefined,
    })) as Order[]);
    setLoading(false);
  }, []);

  useEffect(() => { loadData(); }, [loadData]);

  const filteredOrders = useMemo(() => {
    const term = search.trim().toLocaleLowerCase();
    if (!term) return orders;
    return orders.filter((order) => [order.order_number, order.customer_name ?? "", statusLabels[order.status] ?? order.status]
      .some((value) => value.toLocaleLowerCase().includes(term)));
  }, [orders, search]);

  const grandTotal = lines.reduce((sum, line) => {
    const quantity = numberValue(line.quantity);
    const price = numberValue(line.unitPrice);
    return sum + (Number.isFinite(quantity) && Number.isFinite(price) ? quantity * price : 0);
  }, 0);

  function updateLine(key: number, field: keyof Omit<OrderLine, "key">, value: string) {
    setLines((current) => current.map((line) => line.key === key ? { ...line, [field]: value } : line));
  }

  function addLine() {
    setLines((current) => [...current, { key: nextKey, description: "", quantity: "1", unit: "عدد", width: "", height: "", unitPrice: "" }]);
    setNextKey((value) => value + 1);
  }


  async function viewOrder(order: Order) {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return;
    setViewingOrder(order);
    setViewingLines([]);
    setViewLoading(true);
    const { data, error: viewError } = await supabase.from("order_lines")
      .select("description, quantity, unit, width_mm, height_mm, unit_price, line_total")
      .eq("order_id", order.id).order("created_at", { ascending: true });
    if (viewError) setError("نمایش جزئیات سفارش انجام نشد: " + viewError.message);
    else setViewingLines((data ?? []) as typeof viewingLines);
    setViewLoading(false);
  }

  async function downloadOrderImage() {
    if (!invoiceRef.current) return;
    setImageSaving(true);
    try {
      await document.fonts.ready;
      const dataUrl = await toPng(invoiceRef.current, { cacheBust: true, pixelRatio: 2, backgroundColor: "#ffffff" });
      const link = document.createElement("a");
      link.download = `فاکتور-فروش-${viewingOrder?.order_number ?? "karno"}.png`;
      link.href = dataUrl;
      link.click();
    } catch (error) {
      setError("ساخت تصویر فاکتور انجام نشد. دوباره تلاش کن.");
    } finally {
      setImageSaving(false);
    }
  }

  function printOrderInvoice() { window.print(); }

  async function editOrder(order: Order) {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return;
    setError(""); setMessage("");
    const { data: savedLines, error: linesError } = await supabase.from("order_lines")
      .select("description, quantity, unit, width_mm, height_mm, unit_price")
      .eq("order_id", order.id).order("created_at", { ascending: true });
    if (linesError) { setError("دریافت اقلام سفارش برای ویرایش انجام نشد: " + linesError.message); return; }
    setEditingOrderId(order.id);
    setCustomerId(order.contact_id ?? "");
    setOrderDate(order.order_date);
    setOrderDateText(jalaliInput(order.order_date));
    setDueDate(order.due_date ?? "");
    setDueDateText(order.due_date ? jalaliInput(order.due_date) : "");
    setNotes(order.notes ?? "");
    setLines((savedLines ?? []).map((line, index) => ({
      key: index + 1, description: line.description, quantity: String(line.quantity), unit: line.unit,
      width: line.width_mm == null ? "" : String(line.width_mm),
      height: line.height_mm == null ? "" : String(line.height_mm),
      unitPrice: String(line.unit_price),
    })));
    setNextKey((savedLines?.length ?? 0) + 1);
    setShowForm(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function updateProductionStage(order: Order, production_stage: string) {
    const supabase = getSupabaseBrowserClient();
    if (!supabase || !workspaceId) return;
    setError(""); setMessage("");
    const { error: updateError } = await supabase.from("orders").update({ production_stage })
      .eq("id", order.id).eq("workspace_id", workspaceId);
    if (updateError) { setError("تغییر مرحله سفارش انجام نشد: " + updateError.message); return; }
    setOrders((current) => current.map((item) => item.id === order.id ? { ...item, production_stage } : item));
    setMessage("مرحله سفارش به‌روزرسانی شد.");
  }

  async function deleteOrder(id: string) {
    if (!window.confirm("از حذف این سفارش مطمئنی؟")) return;
    const supabase = getSupabaseBrowserClient();
    if (!supabase || !workspaceId) return;
    const { error: deleteError } = await supabase.from("orders").delete().eq("id", id).eq("workspace_id", workspaceId);
    if (deleteError) { setError("حذف سفارش انجام نشد: " + deleteError.message); return; }
    setMessage("سفارش حذف شد."); await loadData();
  }

  async function saveOrder(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setMessage("");
    if (!customerId) { setError("ابتدا مشتری سفارش را انتخاب کن."); return; }
    const selectedOrderDate = jalaliToIso(orderDateText);
    const selectedDueDate = dueDateText.trim() ? jalaliToIso(dueDateText) : null;
    if (!selectedOrderDate) { setError("تاریخ سفارش را به‌صورت شمسی و با قالب سال/ماه/روز وارد کن."); return; }
    if (dueDateText.trim() && !selectedDueDate) { setError("تاریخ تحویل معتبر نیست؛ آن را به‌صورت شمسی و با قالب سال/ماه/روز وارد کن."); return; }
    if (!lines.length || lines.some((line) => !line.description.trim() || !(numberValue(line.quantity) > 0) || !(numberValue(line.unitPrice) >= 0))) {
      setError("شرح کالا، تعداد معتبر و قیمت واحد را برای همه ردیف‌ها وارد کن.");
      return;
    }
    if (lines.some((line) => (line.width !== "" && numberValue(line.width) <= 0) || (line.height !== "" && numberValue(line.height) <= 0))) {
      setError("ابعاد واردشده باید عددی بزرگ‌تر از صفر باشند.");
      return;
    }
    const supabase = getSupabaseBrowserClient();
    if (!supabase || !workspaceId) { setError("اطلاعات اتصال یا کارگاه در دسترس نیست."); return; }

));
        return match ? Math.max(max, Number(match[1])) : max;
      }, 0);
      orderNumber = prefix + String(highest + 1).padStart(4, "0");
    }
    const preparedLines = lines.map((line) => {
      const quantity = numberValue(line.quantity);
      const unitPrice = numberValue(line.unitPrice);
      return {
        description: line.description.trim(),
        quantity,
        unit: line.unit,
        unit_price: unitPrice,
        line_total: quantity * unitPrice,
        width_mm: line.width ? Math.round(numberValue(line.width)) : null,
        height_mm: line.height ? Math.round(numberValue(line.height)) : null,
      };
    });
    const subtotal = preparedLines.reduce((sum, line) => sum + line.line_total, 0);
    const orderPayload = {
      workspace_id: workspaceId,
      contact_id: customerId,
      order_number: editingOrderId ? (orders.find((order) => order.id === editingOrderId)?.order_number ?? orderNumber) : orderNumber,
      order_type: "sale",
      status: editingOrderId ? (orders.find((order) => order.id === editingOrderId)?.status ?? "draft") : "draft",
      production_stage: editingOrderId ? (orders.find((order) => order.id === editingOrderId)?.production_stage ?? "registered") : "registered",
      order_date: selectedOrderDate,
      due_date: selectedDueDate,
      notes: notes.trim() || null,
      subtotal,
      discount: 0,
      total: subtotal,
    };
    let orderId = editingOrderId;
    let orderError = null as { message: string } | null;
    if (editingOrderId) {
      const { error } = await supabase.from("orders").update(orderPayload).eq("id", editingOrderId).eq("workspace_id", workspaceId);
      orderError = error;
      if (!error) {
        const { error: removeLinesError } = await supabase.from("order_lines").delete().eq("order_id", editingOrderId);
        if (removeLinesError) orderError = removeLinesError;
      }
    } else {
      const { data: createdOrder, error } = await supabase.from("orders").insert(orderPayload).select("id").single();
      orderError = error;
      orderId = createdOrder?.id ?? null;
    }

    if (orderError || !orderId) {
      setError("ثبت سفارش انجام نشد: " + (orderError?.message ?? "پاسخی از پایگاه داده دریافت نشد."));
      setSaving(false);
      return;
    }

    const { error: linesError } = await supabase.from("order_lines").insert(
      preparedLines.map((line) => ({ ...line, order_id: orderId }))
    );
    if (linesError) {
      setError("سفارش ایجاد شد، اما ثبت ردیف‌های آن کامل نشد. شماره سفارش: " + orderNumber + "؛ " + linesError.message);
      setSaving(false);
      await loadData();
      return;
    }

    setEditingOrderId(null);
    setCustomerId("");
    const todayIso = new Date().toISOString().slice(0, 10);
    setOrderDate(todayIso);
    setOrderDateText(jalaliInput(todayIso));
    setDueDate("");
    setDueDateText("");
    setNotes("");
    setLines([{ key: 1, description: "پنجره UPVC", quantity: "1", unit: "عدد", width: "", height: "", unitPrice: "" }]);
    setNextKey(2);
    setShowForm(false);
    setMessage(editingOrderId ? "تغییرات سفارش ذخیره شد." : "سفارش " + orderNumber + " با موفقیت ثبت شد.");
    await loadData();
    setSaving(false);
  }

  return (
    <main dir="rtl" className="min-h-screen bg-[#f3f5f9] px-3 py-5 text-[#26364b] sm:px-6 sm:py-7">
      <div className="mx-auto max-w-5xl">
        <Link href="/" className="text-xs font-semibold text-[#2871ca]">← بازگشت به داشبورد</Link>
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-black text-[#173452]">فروش و سفارش‌ها</h1>
            <p className="mt-2 text-xs text-slate-500">ثبت سفارش مشتری و پیگیری وضعیت تولید و تحویل</p>
          </div>
          <button type="button" onClick={() => { setShowForm((value) => !value); setError(""); setMessage(""); }}
            className="rounded-xl bg-[#2871ca] px-4 py-3 text-xs font-bold text-white">
            {showForm ? "بستن فرم" : "+ ثبت سفارش جدید"}
          </button>
        </div>

        {showForm && (
          <section className="mt-5 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
            <h2 className="text-sm font-black">{editingOrderId ? "ویرایش سفارش" : "اطلاعات سفارش جدید"}</h2>
            <form onSubmit={saveOrder} className="mt-4 space-y-5">
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="text-xs font-semibold text-slate-600">
                  مشتری <span className="text-red-500">*</span>
                  <select required value={customerId} onChange={(event) => setCustomerId(event.target.value)}
                    className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm outline-none focus:border-blue-500">
                    <option value="">انتخاب مشتری</option>
                    {customers.map((customer) => <option key={customer.id} value={customer.id}>{customer.name}{customer.phone ? " - " + customer.phone : ""}</option>)}
                  </select>
                  {customers.length === 0 && <span className="mt-1 block text-[11px] text-amber-600">هنوز مشتری ثبت نکرده‌ای؛ ابتدا از بخش مشتریان یک مشتری اضافه کن.</span>}
                </label>
                <label className="text-xs font-semibold text-slate-600">
                  تاریخ سفارش
                  <JalaliDatePicker value={orderDate} onChange={(value) => { setOrderDate(value); setOrderDateText(jalaliInput(value)); }} placeholder="انتخاب تاریخ سفارش" />
                </label>
                <label className="text-xs font-semibold text-slate-600">
                  تاریخ تحویل (اختیاری)
                  <JalaliDatePicker value={dueDate} onChange={(value) => { setDueDate(value); setDueDateText(jalaliInput(value)); }} placeholder="انتخاب تاریخ تحویل" />
                </label>
              </div>

              <div>
                <div className="mb-3 flex items-center justify-between">
                  <h3 className="text-sm font-black">اقلام سفارش</h3>
                  <button type="button" onClick={addLine} className="rounded-lg border border-blue-200 px-3 py-2 text-xs font-bold text-[#2871ca]">+ افزودن ردیف</button>
                </div>
                <div className="space-y-3">
                  {lines.map((line, index) => (
                    <div key={line.key} className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                      <div className="mb-3 flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-600">ردیف {index + 1}</span>
                        {lines.length > 1 && <button type="button" onClick={() => setLines((current) => current.filter((item) => item.key !== line.key))} className="text-xs text-red-600">حذف ردیف</button>}
                      </div>
                      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                        <label className="text-xs font-semibold text-slate-600 sm:col-span-2 lg:col-span-1">
                          شرح کالا یا خدمت
                          <div className="relative mt-2">
                            <select value={line.description} onChange={(event) => updateLine(line.key, "description", event.target.value)}
                              className="w-full appearance-none rounded-xl border border-slate-200 bg-gradient-to-l from-white to-slate-50 px-4 py-3.5 pl-11 text-sm font-bold text-[#173452] shadow-sm outline-none transition hover:border-blue-300 focus:border-blue-500 focus:ring-4 focus:ring-blue-100">
                              <option value="">انتخاب کالا یا خدمت...</option>
                              {productOptions.map((option, optionIndex) => <option key={option} value={option}>{String(optionIndex + 1).padStart(2, "۰")}  ·  {option}</option>)}
                            </select>
                            <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 rounded-lg bg-blue-50 px-2 py-1 text-sm text-blue-700">⌄</span>
                          </div>
                        </label>
                        <label className="text-xs font-semibold text-slate-600">
                          تعداد
                          <input inputMode="decimal" value={line.quantity} onChange={(event) => updateLine(line.key, "quantity", event.target.value)}
                            className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm outline-none focus:border-blue-500" />
                        </label>
                        <label className="text-xs font-semibold text-slate-600">
                          واحد
                          <select value={line.unit} onChange={(event) => updateLine(line.key, "unit", event.target.value)}
                            className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm">
                            {["عدد", "متر", "متر مربع", "بسته", "شاخه", "کیلوگرم"].map((unit) => <option key={unit}>{unit}</option>)}
                          </select>
                        </label>
                        <label className="text-xs font-semibold text-slate-600">
                          عرض (میلی‌متر)
                          <input inputMode="numeric" value={line.width} onChange={(event) => updateLine(line.key, "width", event.target.value)} placeholder="اختیاری"
                            className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm outline-none focus:border-blue-500" />
                        </label>
                        <label className="text-xs font-semibold text-slate-600">
                          ارتفاع (میلی‌متر)
                          <input inputMode="numeric" value={line.height} onChange={(event) => updateLine(line.key, "height", event.target.value)} placeholder="اختیاری"
                            className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm outline-none focus:border-blue-500" />
                        </label>
                        <label className="text-xs font-semibold text-slate-600">
                          قیمت واحد (تومان)
                          <input inputMode="numeric" value={line.unitPrice} onChange={(event) => updateLine(line.key, "unitPrice", formatMoneyInput(event.target.value))} placeholder="مثلاً ۱۵۰۰۰۰۰"
                            className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm outline-none focus:border-blue-500" />
                        </label>
                      </div>
                      <div className="mt-3 text-left text-xs font-bold text-slate-600">جمع ردیف: {money((numberValue(line.quantity) || 0) * (numberValue(line.unitPrice) || 0))} تومان</div>
                    </div>
                  ))}
                </div>
                <div className="mt-4 rounded-xl bg-blue-50 p-4 text-left">
                  <div className="text-xs text-slate-500">جمع کل سفارش</div>
                  <div className="mt-1 text-lg font-black text-[#173452]">{money(grandTotal)} تومان</div>
                </div>
              </div>

              <label className="block text-xs font-semibold text-slate-600">
                توضیحات سفارش
                <textarea rows={2} value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="توضیحات تکمیلی (اختیاری)"
                  className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-3 text-sm outline-none focus:border-blue-500" />
              </label>
              <div className="flex flex-wrap gap-2">
                <button type="submit" disabled={saving || customers.length === 0} className="rounded-xl bg-[#2871ca] px-5 py-3 text-xs font-bold text-white disabled:opacity-50">
                  {saving ? "در حال ذخیره..." : editingOrderId ? "ذخیره تغییرات" : "ثبت سفارش"}
                </button>
                <button type="button" onClick={() => { setShowForm(false); setEditingOrderId(null); }} className="rounded-xl border border-slate-200 px-5 py-3 text-xs font-semibold text-slate-600">انصراف</button>
              </div>
            </form>
          </section>
        )}

        {viewingOrder && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-2 sm:p-4" onClick={() => setViewingOrder(null)}>
            <section role="dialog" aria-modal="true" className="max-h-[94vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-slate-100 p-3 shadow-2xl sm:p-5" onClick={(event) => event.stopPropagation()}>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2 print:hidden">
                <h2 className="text-sm font-black text-[#173452]">فاکتور فروش {viewingOrder.order_number}</h2>
                <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={printOrderInvoice} className="rounded-lg bg-[#173452] px-3 py-2 text-xs font-bold text-white">چاپ فاکتور</button>
                  <button type="button" onClick={downloadOrderImage} disabled={imageSaving || viewLoading} className="rounded-lg bg-[#2871ca] px-3 py-2 text-xs font-bold text-white disabled:opacity-50">{imageSaving ? "در حال ساخت تصویر..." : "دانلود تصویر"}</button>
                  <button type="button" onClick={() => setViewingOrder(null)} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs">بستن</button>
                </div>
              </div>
              <div id="sale-invoice-print" ref={invoiceRef} dir="rtl" className="mx-auto rounded-xl border border-slate-200 bg-white p-4 text-slate-800 shadow-sm sm:p-7">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b-2 border-[#173452] pb-4">
                  <div><h1 className="text-lg font-black text-[#173452]">تولیدی درب و پنجره دوجداره UPVC اطلس</h1><p className="mt-2 text-sm font-bold text-slate-600">فاکتور فروش</p></div>
                  <div className="rounded-lg border border-slate-200 px-3 py-2 text-left text-xs leading-6"><div className="text-slate-500">شماره فاکتور</div><b dir="ltr">{viewingOrder.order_number}</b></div>
                </div>
                <div className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 rounded-lg bg-slate-50 p-3 text-xs sm:grid-cols-3">
                  <div><span className="text-slate-500">مشتری: </span><b>{viewingOrder.customer_name ?? "مشتری حذف‌شده"}</b></div>
                  <div><span className="text-slate-500">تاریخ سفارش: </span><b>{solarDate(viewingOrder.order_date)}</b></div>
                  <div><span className="text-slate-500">تاریخ تحویل: </span><b>{viewingOrder.due_date ? solarDate(viewingOrder.due_date) : "تعیین نشده"}</b></div>
                  <div><span className="text-slate-500">وضعیت ثبت: </span><b>{statusLabels[viewingOrder.status] ?? viewingOrder.status}</b></div>
                  <div><span className="text-slate-500">مرحله انجام سفارش: </span><b>{stageInfo(viewingOrder.production_stage).label}</b></div>
                  <div><span className="text-slate-500">تاریخ تهیه فاکتور: </span><b>{new Intl.DateTimeFormat("fa-IR", { dateStyle: "short" }).format(new Date())}</b></div>
                </div>
                <h3 className="mb-2 mt-5 text-sm font-black text-[#173452]">مشخصات اقلام فروش</h3>
                {viewLoading ? <p className="py-8 text-center text-xs text-slate-400">در حال دریافت اقلام...</p> : (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[560px] border-collapse text-right text-xs">
                      <thead><tr className="bg-[#173452] text-white"><th className="border border-slate-300 px-2 py-3">ردیف</th><th className="border border-slate-300 px-2 py-3">شرح کالا / خدمت</th><th className="border border-slate-300 px-2 py-3">تعداد</th><th className="border border-slate-300 px-2 py-3">ابعاد (میلی‌متر)</th><th className="border border-slate-300 px-2 py-3">قیمت واحد (تومان)</th><th className="border border-slate-300 px-2 py-3">جمع (تومان)</th></tr></thead>
                      <tbody>{viewingLines.map((line,index) => <tr key={index}><td className="border border-slate-200 px-2 py-3 text-center">{(index+1).toLocaleString("fa-IR")}</td><td className="border border-slate-200 px-2 py-3 font-bold">{line.description}</td><td className="border border-slate-200 px-2 py-3 whitespace-nowrap">{money(Number(line.quantity))} {line.unit}</td><td className="border border-slate-200 px-2 py-3 whitespace-nowrap">{line.width_mm || line.height_mm ? (line.width_mm ? line.width_mm+" × " : "")+(line.height_mm || "") : "—"}</td><td className="border border-slate-200 px-2 py-3 whitespace-nowrap">{money(Number(line.unit_price))}</td><td className="border border-slate-200 px-2 py-3 whitespace-nowrap font-bold">{money(Number(line.line_total ?? Number(line.quantity)*Number(line.unit_price)))}</td></tr>)}</tbody>
                      {viewingLines.length === 0 && <tbody><tr><td colSpan={6} className="border border-slate-200 px-3 py-8 text-center text-slate-400">برای این سفارش قلمی ثبت نشده است.</td></tr></tbody>}
                    </table>
                  </div>
                )}
                <div className="mt-4 flex justify-end"><div className="min-w-52 rounded-lg border-2 border-[#173452] px-4 py-3 text-left"><div className="text-xs text-slate-500">مبلغ کل فروش</div><div className="mt-1 text-lg font-black text-[#173452]">{money(viewingOrder.total)} تومان</div></div></div>
                {viewingOrder.notes && <div className="mt-4 rounded-lg border border-slate-200 p-3 text-xs leading-6"><b>توضیحات: </b>{viewingOrder.notes}</div>}
                <div className="mt-8 grid grid-cols-2 gap-8 border-t border-slate-200 pt-4 text-center text-xs text-slate-500"><div>مهر و امضای کارگاه</div><div>امضای مشتری</div></div>
                <div className="mt-5 text-center text-[10px] text-slate-400">تولیدی درب و پنجره دوجداره UPVC اطلس · بندرعباس، حسن لنگی</div>
              </div>
            </section>
          </div>
        )}
        <style jsx global>{`@media print {
          @page { size: A4 portrait; margin: 10mm; }
          body * { visibility: hidden !important; }
          #sale-invoice-print, #sale-invoice-print * { visibility: visible !important; }
          #sale-invoice-print { position: absolute !important; top: 0 !important; right: 0 !important; width: 100% !important; max-width: none !important; border: 0 !important; box-shadow: none !important; }
          #sale-invoice-print table { min-width: 0 !important; width: 100% !important; }
        }`}</style>


        {error && <p role="alert" className="mt-4 rounded-xl bg-red-50 p-3 text-xs leading-6 text-red-700">{error}</p>}
        {message && <p role="status" className="mt-4 rounded-xl bg-emerald-50 p-3 text-xs leading-6 text-emerald-700">{message}</p>}

        <section className="mt-5 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-black">فهرست سفارش‌های فروش</h2>
              <p className="mt-1 text-[11px] text-slate-400">{orders.length.toLocaleString("fa-IR")} سفارش ثبت‌شده</p>
            </div>
            <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="جست‌وجوی شماره سفارش یا مشتری..."
              className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-xs outline-none focus:border-blue-500 sm:max-w-xs" />
          </div>
          {loading ? (
            <p className="py-12 text-center text-xs text-slate-400">در حال دریافت سفارش‌ها...</p>
          ) : filteredOrders.length === 0 ? (
            <div className="py-12 text-center">
              <div className="text-sm font-bold text-slate-600">{search ? "سفارشی با این مشخصات پیدا نشد." : "هنوز سفارشی ثبت نشده است."}</div>
              <p className="mt-2 text-xs text-slate-400">{search ? "عبارت جست‌وجو را تغییر بده." : "برای شروع، روی «ثبت سفارش جدید» بزن."}</p>
            </div>
          ) : (
            <div className="mt-4 divide-y divide-slate-100">
              {filteredOrders.map((order) => (
                <article key={order.id} className="py-4 first:pt-2"> 
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="font-bold text-sm text-[#173452]">{order.order_number}</div>
                    <span className={`rounded-full px-3 py-1 text-[11px] font-bold ${stageInfo(order.production_stage).color}`}>{stageInfo(order.production_stage).label}</span>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-x-5 gap-y-2 text-xs text-slate-500">
                    <span>مشتری: {order.customer_name ?? "مشتری حذف‌شده"}</span>
                    <span>تاریخ سفارش: {solarDate(order.order_date)}</span>
                    <span className="font-bold text-[#2871ca]">{money(order.total)} تومان</span>
                  </div>
                  {order.due_date && <div className="mt-2 text-[11px] text-slate-400">تاریخ تحویل: {solarDate(order.due_date)}</div>}
                  {order.notes && <p className="mt-2 text-xs leading-6 text-slate-400">{order.notes}</p>}

                    </div>
                    <div className="flex shrink-0 flex-wrap items-center justify-end gap-1.5">
                      <select aria-label="مرحله انجام سفارش" title="مرحله انجام سفارش" value={order.production_stage ?? "registered"} onChange={(event) => updateProductionStage(order, event.target.value)}
                        className="max-w-[112px] rounded-lg border border-slate-200 bg-white px-2 py-2 text-[10px] font-semibold text-[#173452] outline-none focus:border-blue-500">
                        {productionStages.map((stage) => <option key={stage.value} value={stage.value}>{stage.label}</option>)}
                      </select>
                      <button type="button" onClick={() => viewOrder(order)} className="rounded-lg border border-slate-200 px-2.5 py-2 text-[11px] font-semibold text-slate-700">نمایش</button>
                      <button type="button" onClick={() => editOrder(order)} className="rounded-lg border border-blue-200 px-2.5 py-2 text-[11px] font-semibold text-blue-700">ویرایش</button>
                      <button type="button" onClick={() => deleteOrder(order.id)} className="rounded-lg border border-red-200 px-2.5 py-2 text-[11px] font-semibold text-red-600">حذف</button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
