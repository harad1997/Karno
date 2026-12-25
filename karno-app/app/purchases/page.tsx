"use client";

import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toPng } from "html-to-image";
import Link from "next/link";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

type Supplier = { id: string; name: string; phone: string | null };
type Item = { id: string; name: string; unit: string };
type PurchaseLine = {
  key: number;
  itemId: string;
  description: string;
  quantity: string;
  unit: string;
  width: string;
  height: string;
  unitPrice: string;
};
type ReceiptDraft = { itemId: string; name: string; unit: string; ordered: number; received: number; quantity: string };
type Purchase = {
  id: string;
  order_number: string;
  order_date: string;
  due_date: string | null;
  status: string;
  production_stage: string;
  total: number;
  notes: string | null;
  contact_id: string | null;
  supplier_name?: string;
};

 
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
  { value: "registered", label: "ثبت سفارش خرید", color: "bg-slate-100 text-slate-700" },
  { value: "in_transit", label: "در حال ارسال", color: "bg-blue-50 text-blue-700" },
  { value: "received", label: "تحویل گرفته شده", color: "bg-emerald-50 text-emerald-700" },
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

export default function PurchasesPage() {
  const [workspaceId, setWorkspaceId] = useState("");
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [items, setItems] = useState<Item[]>([]);
  const [purchases, setPurchases] = useState<Purchase[]>([]);
  const [search, setSearch] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [editingPurchaseId, setEditingPurchaseId] = useState<string | null>(null);
  const [supplierId, setSupplierId] = useState("");
  const [purchaseDate, setPurchaseDate] = useState(new Date().toISOString().slice(0, 10));
  const [dueDate, setDueDate] = useState("");
  const [purchaseDateText, setPurchaseDateText] = useState(jalaliInput(new Date().toISOString().slice(0, 10)));
  const [dueDateText, setDueDateText] = useState("");
  const [notes, setNotes] = useState("");
  const [lines, setLines] = useState<PurchaseLine[]>([{ key: 1, itemId: "", description: "", quantity: "1", unit: "عدد", width: "", height: "", unitPrice: "" }]);
  const [nextKey, setNextKey] = useState(2);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [viewingPurchase, setViewingPurchase] = useState<Purchase | null>(null);
  const [viewingLines, setViewingLines] = useState<Array<{description:string;quantity:number;unit:string;width_mm:number|null;height_mm:number|null;unit_price:number;line_total:number}>>([]);
  const [viewingReceiptSummary, setViewingReceiptSummary] = useState<Array<{itemId:string;description:string;unit:string;ordered:number;received:number}>>([]);
  const [viewLoading, setViewLoading] = useState(false);
  const purchaseInvoiceRef = useRef<HTMLDivElement>(null);
  const [imageSaving, setImageSaving] = useState(false);
  const [receiptOrder, setReceiptOrder] = useState<Purchase | null>(null);
  const [receiptDrafts, setReceiptDrafts] = useState<ReceiptDraft[]>([]);
  const [receiptLoading, setReceiptLoading] = useState(false);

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
      setError("برای مشاهده سفارش‌های خرید ابتدا وارد حساب کاربری شو.");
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

    const [supplierResult, purchaseResult, itemResult] = await Promise.all([
      supabase.from("contacts").select("id, name, phone").eq("workspace_id", currentWorkspaceId).eq("is_supplier", true).order("name"),
      supabase.from("orders").select("id, order_number, order_date, due_date, status, production_stage, total, notes, contact_id").eq("workspace_id", currentWorkspaceId).eq("order_type", "purchase").order("created_at", { ascending: false }),
      supabase.from("items").select("id,name,unit").eq("workspace_id", currentWorkspaceId).eq("is_active", true).order("name"),
    ]);
    if (supplierResult.error) {
      setError("دریافت فهرست فروشندگان انجام نشد: " + supplierResult.error.message);
      setLoading(false);
      return;
    }
    if (purchaseResult.error) {
      setError("دریافت سفارش‌ها انجام نشد: " + purchaseResult.error.message);
      setLoading(false);
      return;
    }
    if (itemResult.error) {
      setError("دریافت فهرست مرکزی کالاها انجام نشد: " + itemResult.error.message);
      setLoading(false);
      return;
    }
    setItems((itemResult.data ?? []) as Item[]);
    const supplierList = (supplierResult.data ?? []) as Supplier[];
    setSuppliers(supplierList);
    const supplierNames = new Map(supplierList.map((supplier) => [supplier.id, supplier.name]));
    setPurchases((purchaseResult.data ?? []).map((order) => ({
      ...order,
      total: Number(order.total),
      supplier_name: order.contact_id ? supplierNames.get(order.contact_id) : undefined,
    })) as Purchase[]);
    setLoading(false);
  }, []);

  useEffect(() => { loadData(); }, [loadData]);

  const filteredPurchases = useMemo(() => {
    const term = search.trim().toLocaleLowerCase();
    if (!term) return purchases;
    return purchases.filter((order) => [order.order_number, order.supplier_name ?? "", statusLabels[order.status] ?? order.status]
      .some((value) => value.toLocaleLowerCase().includes(term)));
  }, [purchases, search]);

  const grandTotal = lines.reduce((sum, line) => {
    const quantity = numberValue(line.quantity);
    const price = numberValue(line.unitPrice);
    return sum + (Number.isFinite(quantity) && Number.isFinite(price) ? quantity * price : 0);
  }, 0);

  function updateLine(key: number, field: keyof Omit<PurchaseLine, "key">, value: string) {
    setLines((current) => current.map((line) => line.key === key ? { ...line, [field]: value } : line));
  }

  function addLine() {
    setLines((current) => [{ key: nextKey, itemId: "", description: "", quantity: "1", unit: "عدد", width: "", height: "", unitPrice: "" }, ...current]);
    setNextKey((value) => value + 1);
  }


  async function viewPurchase(order: Purchase) {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return;
    setViewingPurchase(order);
    setViewingLines([]);
    setViewingReceiptSummary([]);
    setViewLoading(true);
    const [{ data: linesData, error: linesError }, { data: movements, error: movementError }] = await Promise.all([
      supabase.from("order_lines")
        .select("item_id, description, quantity, unit, width_mm, height_mm, unit_price, line_total")
        .eq("order_id", order.id).order("created_at", { ascending: true }),
      supabase.from("stock_movements").select("item_id, quantity")
        .eq("workspace_id", workspaceId).eq("order_id", order.id).eq("movement_type", "receipt"),
    ]);
    if (linesError || movementError) {
      setError("نمایش جزئیات سفارش خرید انجام نشد: " + (linesError?.message ?? movementError?.message ?? "خطای نامشخص"));
    } else {
      setViewingLines((linesData ?? []) as typeof viewingLines);
      const grouped = new Map<string, {itemId:string;description:string;unit:string;ordered:number;received:number}>();
      for (const line of linesData ?? []) {
        const key = line.item_id ?? line.description;
        const row = grouped.get(key);
        if (row) row.ordered += Number(line.quantity);
        else grouped.set(key, { itemId: line.item_id ?? key, description: line.description, unit: line.unit, ordered: Number(line.quantity), received: 0 });
      }
      for (const movement of movements ?? []) {
        const row = grouped.get(movement.item_id);
        if (row) row.received += Number(movement.quantity);
      }
      setViewingReceiptSummary([...grouped.values()]);
    }
    setViewLoading(false);
  }

  async function downloadPurchaseImage() {
    if (!purchaseInvoiceRef.current) return;
    setImageSaving(true);
    try {
      await document.fonts.ready;
      const dataUrl = await toPng(purchaseInvoiceRef.current, { cacheBust: true, pixelRatio: 2, backgroundColor: "#ffffff" });
      const link = document.createElement("a");
      link.download = `فاکتور-خرید-${viewingPurchase?.order_number ?? "karno"}.png`;
      link.href = dataUrl;
      link.click();
    } catch (error) {
      setError("ساخت تصویر فاکتور انجام نشد. دوباره تلاش کن.");
    } finally {
      setImageSaving(false);
    }
  }

  function printPurchaseInvoice() { window.print(); }

  async function editPurchase(order: Purchase) {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return;
    setError(""); setMessage("");
    const { data: linkedReceipts, error: receiptCheckError } = await supabase.from("stock_movements").select("id").eq("workspace_id", workspaceId).eq("order_id", order.id).eq("movement_type", "receipt").limit(1);
    if (receiptCheckError) { setError("بررسی رسیدهای انبار سفارش انجام نشد: " + receiptCheckError.message); return; }
    if (linkedReceipts?.length) { setError("این سفارش رسید انبار دارد؛ برای حفظ سوابق، ابتدا رسید مرتبط را از بخش انبار اصلاح یا حذف کن."); return; }
    const { data: savedLines, error: linesError } = await supabase.from("order_lines")
      .select("item_id, description, quantity, unit, width_mm, height_mm, unit_price")
      .eq("order_id", order.id).order("created_at", { ascending: true });
    if (linesError) { setError("دریافت اقلام خرید برای ویرایش انجام نشد: " + linesError.message); return; }
    setEditingPurchaseId(order.id);
    setSupplierId(order.contact_id ?? "");
    setPurchaseDate(order.order_date);
    setPurchaseDateText(jalaliInput(order.order_date));
    setDueDate(order.due_date ?? "");
    setDueDateText(order.due_date ? jalaliInput(order.due_date) : "");
    setNotes(order.notes ?? "");
    setLines((savedLines ?? []).map((line, index) => ({
      key: index + 1, itemId: line.item_id ?? "", description: line.description, quantity: String(line.quantity), unit: line.unit,
      width: line.width_mm == null ? "" : String(line.width_mm),
      height: line.height_mm == null ? "" : String(line.height_mm),
      unitPrice: String(line.unit_price),
    })));
    setNextKey((savedLines?.length ?? 0) + 1);
    setShowForm(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function openReceiptForm(order: Purchase) {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return;
    setError(""); setMessage(""); setReceiptOrder(order); setReceiptDrafts([]); setReceiptLoading(true);
    const [{ data: orderLines, error: lineError }, { data: movements, error: movementError }] = await Promise.all([
      supabase.from("order_lines").select("item_id, description, quantity, unit").eq("order_id", order.id),
      supabase.from("stock_movements").select("item_id, quantity").eq("workspace_id", workspaceId).eq("order_id", order.id).eq("movement_type", "receipt"),
    ]);
    if (lineError || movementError) {
      setError("دریافت اطلاعات رسید سفارش انجام نشد: " + (lineError?.message ?? movementError?.message ?? "خطای نامشخص"));
      setReceiptOrder(null); setReceiptLoading(false); return;
    }
    if ((orderLines ?? []).some((line) => !line.item_id)) {
      setError("برای ثبت رسید انبار، ابتدا سفارش را ویرایش کن و تمام ردیف‌های آن را به کالاهای فهرست مرکزی متصل و ذخیره کن.");
      setReceiptOrder(null); setReceiptLoading(false); return;
    }
    const grouped = new Map<string, ReceiptDraft>();
    for (const line of orderLines ?? []) {
      if (!line.item_id) continue;
      const existing = grouped.get(line.item_id);
      if (existing) existing.ordered += Number(line.quantity);
      else grouped.set(line.item_id, { itemId: line.item_id, name: line.description, unit: line.unit, ordered: Number(line.quantity), received: 0, quantity: "" });
    }
    for (const movement of movements ?? []) {
      const row = grouped.get(movement.item_id);
      if (row) row.received += Number(movement.quantity);
    }
    setReceiptDrafts([...grouped.values()].map((row) => ({ ...row, quantity: String(Math.max(0, row.ordered - row.received)) })));
    setReceiptLoading(false);
  }

  async function savePurchaseReceipt(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!receiptOrder || !workspaceId) return;
    setError(""); setMessage("");
    const prepared = receiptDrafts.map((row) => ({ ...row, amount: numberValue(row.quantity) }));
    if (prepared.some((row) => !Number.isFinite(row.amount) || row.amount < 0 || row.amount > Math.max(0, row.ordered - row.received))) {
      setError("مقدار رسید باید صفر یا بیشتر باشد و از مانده سفارش بیشتر نشود."); return;
    }
    const receiving = prepared.filter((row) => row.amount > 0);
    if (!receiving.length) { setError("حداقل مقدار یک کالا را برای ثبت رسید وارد کن."); return; }
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return;
    setSaving(true);
    const { error: insertError } = await supabase.from("stock_movements").insert(receiving.map((row) => ({
      workspace_id: workspaceId, item_id: row.itemId, order_id: receiptOrder.id,
      movement_type: "receipt", quantity: row.amount, unit: row.unit,
      occurred_at: new Date().toISOString(), notes: "رسید سفارش خرید " + receiptOrder.order_number,
    })));
    if (insertError) { setError("ثبت رسید انبار انجام نشد: " + insertError.message); setSaving(false); return; }
    setMessage("رسید انبار ثبت شد و موجودی کالاها افزایش یافت.");
    setReceiptOrder(null); setReceiptDrafts([]); await loadData(); setSaving(false);
  }

  async function updatePurchaseStage(order: Purchase, production_stage: string) {
    const supabase = getSupabaseBrowserClient();
    if (!supabase || !workspaceId) return;
    setError(""); setMessage("");
    const { error: updateError } = await supabase.from("orders").update({ production_stage })
      .eq("id", order.id).eq("workspace_id", workspaceId);
    if (updateError) { setError("تغییر مرحله سفارش خرید انجام نشد: " + updateError.message); return; }
    setPurchases((current) => current.map((item) => item.id === order.id ? { ...item, production_stage } : item));
    setMessage("مرحله سفارش خرید به‌روزرسانی شد.");
  }

  async function deletePurchase(id: string) {
    if (!window.confirm("از حذف این سفارش خرید مطمئنی؟")) return;
    const supabase = getSupabaseBrowserClient();
    if (!supabase || !workspaceId) return;
    const { data: linkedReceipts, error: receiptCheckError } = await supabase.from("stock_movements").select("id").eq("workspace_id", workspaceId).eq("order_id", id).eq("movement_type", "receipt").limit(1);
    if (receiptCheckError) { setError("بررسی رسیدهای انبار سفارش انجام نشد: " + receiptCheckError.message); return; }
    if (linkedReceipts?.length) { setError("این سفارش دارای رسید انبار است و برای حفظ سوابق قابل حذف نیست."); return; }
    const { error: deleteError } = await supabase.from("orders").delete().eq("id", id).eq("workspace_id", workspaceId);
    if (deleteError) { setError("حذف سفارش انجام نشد: " + deleteError.message); return; }
    setMessage("سفارش خرید حذف شد."); await loadData();
  }

  async function savePurchase(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setMessage("");
    if (!supplierId) { setError("ابتدا فروشنده سفارش را انتخاب کن."); return; }
    const selectedPurchaseDate = jalaliToIso(purchaseDateText);
    const selectedDueDate = dueDateText.trim() ? jalaliToIso(dueDateText) : null;
    if (!selectedPurchaseDate) { setError("تاریخ سفارش خرید را به‌صورت شمسی و با قالب سال/ماه/روز وارد کن."); return; }
    if (dueDateText.trim() && !selectedDueDate) { setError("تاریخ تحویل از فروشنده معتبر نیست؛ آن را به‌صورت شمسی و با قالب سال/ماه/روز وارد کن."); return; }
    if (!lines.length || lines.some((line) => !line.itemId || !line.description.trim() || !(numberValue(line.quantity) > 0) || !(numberValue(line.unitPrice) >= 0))) {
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
    const orderYear = jalaliParts(new Date(selectedPurchaseDate + "T00:00:00Z")).year;
    let purchaseNumber = purchases.find((order) => order.id === editingPurchaseId)?.order_number ?? "";
    if (!editingPurchaseId) {
      const prefix = `P-${orderYear}-`;
      const { data: existingNumbers, error: numberError } = await supabase.from("orders")
        .select("order_number").eq("workspace_id", workspaceId).eq("order_type", "purchase")
        .like("order_number", `${prefix}%`);
      if (numberError) {
        setError("تولید شماره سفارش خرید انجام نشد: " + numberError.message);
        setSaving(false);
        return;
      }
      const highest = (existingNumbers ?? []).reduce((max, row) => {
        const match = String(row.order_number).match(new RegExp(`^P-${orderYear}-(\\d{4})"use client";

import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toPng } from "html-to-image";
import Link from "next/link";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

type Supplier = { id: string; name: string; phone: string | null };
type Item = { id: string; name: string; unit: string };
type PurchaseLine = {
  key: number;
  itemId: string;
  description: string;
  quantity: string;
  unit: string;
  width: string;
  height: string;
  unitPrice: string;
};
type ReceiptDraft = { itemId: string; name: string; unit: string; ordered: number; received: number; quantity: string };
type Purchase = {
  id: string;
  order_number: string;
  order_date: string;
  due_date: string | null;
  status: string;
  production_stage: string;
  total: number;
  notes: string | null;
  contact_id: string | null;
  supplier_name?: string;
};

 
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
  { value: "registered", label: "ثبت سفارش خرید", color: "bg-slate-100 text-slate-700" },
  { value: "in_transit", label: "در حال ارسال", color: "bg-blue-50 text-blue-700" },
  { value: "received", label: "تحویل گرفته شده", color: "bg-emerald-50 text-emerald-700" },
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

export default function PurchasesPage() {
  const [workspaceId, setWorkspaceId] = useState("");
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [items, setItems] = useState<Item[]>([]);
  const [purchases, setPurchases] = useState<Purchase[]>([]);
  const [search, setSearch] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [editingPurchaseId, setEditingPurchaseId] = useState<string | null>(null);
  const [supplierId, setSupplierId] = useState("");
  const [purchaseDate, setPurchaseDate] = useState(new Date().toISOString().slice(0, 10));
  const [dueDate, setDueDate] = useState("");
  const [purchaseDateText, setPurchaseDateText] = useState(jalaliInput(new Date().toISOString().slice(0, 10)));
  const [dueDateText, setDueDateText] = useState("");
  const [notes, setNotes] = useState("");
  const [lines, setLines] = useState<PurchaseLine[]>([{ key: 1, itemId: "", description: "", quantity: "1", unit: "عدد", width: "", height: "", unitPrice: "" }]);
  const [nextKey, setNextKey] = useState(2);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [viewingPurchase, setViewingPurchase] = useState<Purchase | null>(null);
  const [viewingLines, setViewingLines] = useState<Array<{description:string;quantity:number;unit:string;width_mm:number|null;height_mm:number|null;unit_price:number;line_total:number}>>([]);
  const [viewingReceiptSummary, setViewingReceiptSummary] = useState<Array<{itemId:string;description:string;unit:string;ordered:number;received:number}>>([]);
  const [viewLoading, setViewLoading] = useState(false);
  const purchaseInvoiceRef = useRef<HTMLDivElement>(null);
  const [imageSaving, setImageSaving] = useState(false);
  const [receiptOrder, setReceiptOrder] = useState<Purchase | null>(null);
  const [receiptDrafts, setReceiptDrafts] = useState<ReceiptDraft[]>([]);
  const [receiptLoading, setReceiptLoading] = useState(false);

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
      setError("برای مشاهده سفارش‌های خرید ابتدا وارد حساب کاربری شو.");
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

    const [supplierResult, purchaseResult, itemResult] = await Promise.all([
      supabase.from("contacts").select("id, name, phone").eq("workspace_id", currentWorkspaceId).eq("is_supplier", true).order("name"),
      supabase.from("orders").select("id, order_number, order_date, due_date, status, production_stage, total, notes, contact_id").eq("workspace_id", currentWorkspaceId).eq("order_type", "purchase").order("created_at", { ascending: false }),
      supabase.from("items").select("id,name,unit").eq("workspace_id", currentWorkspaceId).eq("is_active", true).order("name"),
    ]);
    if (supplierResult.error) {
      setError("دریافت فهرست فروشندگان انجام نشد: " + supplierResult.error.message);
      setLoading(false);
      return;
    }
    if (purchaseResult.error) {
      setError("دریافت سفارش‌ها انجام نشد: " + purchaseResult.error.message);
      setLoading(false);
      return;
    }
    if (itemResult.error) {
      setError("دریافت فهرست مرکزی کالاها انجام نشد: " + itemResult.error.message);
      setLoading(false);
      return;
    }
    setItems((itemResult.data ?? []) as Item[]);
    const supplierList = (supplierResult.data ?? []) as Supplier[];
    setSuppliers(supplierList);
    const supplierNames = new Map(supplierList.map((supplier) => [supplier.id, supplier.name]));
    setPurchases((purchaseResult.data ?? []).map((order) => ({
      ...order,
      total: Number(order.total),
      supplier_name: order.contact_id ? supplierNames.get(order.contact_id) : undefined,
    })) as Purchase[]);
    setLoading(false);
  }, []);

  useEffect(() => { loadData(); }, [loadData]);

  const filteredPurchases = useMemo(() => {
    const term = search.trim().toLocaleLowerCase();
    if (!term) return purchases;
    return purchases.filter((order) => [order.order_number, order.supplier_name ?? "", statusLabels[order.status] ?? order.status]
      .some((value) => value.toLocaleLowerCase().includes(term)));
  }, [purchases, search]);

  const grandTotal = lines.reduce((sum, line) => {
    const quantity = numberValue(line.quantity);
    const price = numberValue(line.unitPrice);
    return sum + (Number.isFinite(quantity) && Number.isFinite(price) ? quantity * price : 0);
  }, 0);

  function updateLine(key: number, field: keyof Omit<PurchaseLine, "key">, value: string) {
    setLines((current) => current.map((line) => line.key === key ? { ...line, [field]: value } : line));
  }

  function addLine() {
    setLines((current) => [{ key: nextKey, itemId: "", description: "", quantity: "1", unit: "عدد", width: "", height: "", unitPrice: "" }, ...current]);
    setNextKey((value) => value + 1);
  }


  async function viewPurchase(order: Purchase) {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return;
    setViewingPurchase(order);
    setViewingLines([]);
    setViewingReceiptSummary([]);
    setViewLoading(true);
    const [{ data: linesData, error: linesError }, { data: movements, error: movementError }] = await Promise.all([
      supabase.from("order_lines")
        .select("item_id, description, quantity, unit, width_mm, height_mm, unit_price, line_total")
        .eq("order_id", order.id).order("created_at", { ascending: true }),
      supabase.from("stock_movements").select("item_id, quantity")
        .eq("workspace_id", workspaceId).eq("order_id", order.id).eq("movement_type", "receipt"),
    ]);
    if (linesError || movementError) {
      setError("نمایش جزئیات سفارش خرید انجام نشد: " + (linesError?.message ?? movementError?.message ?? "خطای نامشخص"));
    } else {
      setViewingLines((linesData ?? []) as typeof viewingLines);
      const grouped = new Map<string, {itemId:string;description:string;unit:string;ordered:number;received:number}>();
      for (const line of linesData ?? []) {
        const key = line.item_id ?? line.description;
        const row = grouped.get(key);
        if (row) row.ordered += Number(line.quantity);
        else grouped.set(key, { itemId: line.item_id ?? key, description: line.description, unit: line.unit, ordered: Number(line.quantity), received: 0 });
      }
      for (const movement of movements ?? []) {
        const row = grouped.get(movement.item_id);
        if (row) row.received += Number(movement.quantity);
      }
      setViewingReceiptSummary([...grouped.values()]);
    }
    setViewLoading(false);
  }

  async function downloadPurchaseImage() {
    if (!purchaseInvoiceRef.current) return;
    setImageSaving(true);
    try {
      await document.fonts.ready;
      const dataUrl = await toPng(purchaseInvoiceRef.current, { cacheBust: true, pixelRatio: 2, backgroundColor: "#ffffff" });
      const link = document.createElement("a");
      link.download = `فاکتور-خرید-${viewingPurchase?.order_number ?? "karno"}.png`;
      link.href = dataUrl;
      link.click();
    } catch (error) {
      setError("ساخت تصویر فاکتور انجام نشد. دوباره تلاش کن.");
    } finally {
      setImageSaving(false);
    }
  }

  function printPurchaseInvoice() { window.print(); }

  async function editPurchase(order: Purchase) {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return;
    setError(""); setMessage("");
    const { data: linkedReceipts, error: receiptCheckError } = await supabase.from("stock_movements").select("id").eq("workspace_id", workspaceId).eq("order_id", order.id).eq("movement_type", "receipt").limit(1);
    if (receiptCheckError) { setError("بررسی رسیدهای انبار سفارش انجام نشد: " + receiptCheckError.message); return; }
    if (linkedReceipts?.length) { setError("این سفارش رسید انبار دارد؛ برای حفظ سوابق، ابتدا رسید مرتبط را از بخش انبار اصلاح یا حذف کن."); return; }
    const { data: savedLines, error: linesError } = await supabase.from("order_lines")
      .select("item_id, description, quantity, unit, width_mm, height_mm, unit_price")
      .eq("order_id", order.id).order("created_at", { ascending: true });
    if (linesError) { setError("دریافت اقلام خرید برای ویرایش انجام نشد: " + linesError.message); return; }
    setEditingPurchaseId(order.id);
    setSupplierId(order.contact_id ?? "");
    setPurchaseDate(order.order_date);
    setPurchaseDateText(jalaliInput(order.order_date));
    setDueDate(order.due_date ?? "");
    setDueDateText(order.due_date ? jalaliInput(order.due_date) : "");
    setNotes(order.notes ?? "");
    setLines((savedLines ?? []).map((line, index) => ({
      key: index + 1, itemId: line.item_id ?? "", description: line.description, quantity: String(line.quantity), unit: line.unit,
      width: line.width_mm == null ? "" : String(line.width_mm),
      height: line.height_mm == null ? "" : String(line.height_mm),
      unitPrice: String(line.unit_price),
    })));
    setNextKey((savedLines?.length ?? 0) + 1);
    setShowForm(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function openReceiptForm(order: Purchase) {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return;
    setError(""); setMessage(""); setReceiptOrder(order); setReceiptDrafts([]); setReceiptLoading(true);
    const [{ data: orderLines, error: lineError }, { data: movements, error: movementError }] = await Promise.all([
      supabase.from("order_lines").select("item_id, description, quantity, unit").eq("order_id", order.id),
      supabase.from("stock_movements").select("item_id, quantity").eq("workspace_id", workspaceId).eq("order_id", order.id).eq("movement_type", "receipt"),
    ]);
    if (lineError || movementError) {
      setError("دریافت اطلاعات رسید سفارش انجام نشد: " + (lineError?.message ?? movementError?.message ?? "خطای نامشخص"));
      setReceiptOrder(null); setReceiptLoading(false); return;
    }
    if ((orderLines ?? []).some((line) => !line.item_id)) {
      setError("برای ثبت رسید انبار، ابتدا سفارش را ویرایش کن و تمام ردیف‌های آن را به کالاهای فهرست مرکزی متصل و ذخیره کن.");
      setReceiptOrder(null); setReceiptLoading(false); return;
    }
    const grouped = new Map<string, ReceiptDraft>();
    for (const line of orderLines ?? []) {
      if (!line.item_id) continue;
      const existing = grouped.get(line.item_id);
      if (existing) existing.ordered += Number(line.quantity);
      else grouped.set(line.item_id, { itemId: line.item_id, name: line.description, unit: line.unit, ordered: Number(line.quantity), received: 0, quantity: "" });
    }
    for (const movement of movements ?? []) {
      const row = grouped.get(movement.item_id);
      if (row) row.received += Number(movement.quantity);
    }
    setReceiptDrafts([...grouped.values()].map((row) => ({ ...row, quantity: String(Math.max(0, row.ordered - row.received)) })));
    setReceiptLoading(false);
  }

  async function savePurchaseReceipt(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!receiptOrder || !workspaceId) return;
    setError(""); setMessage("");
    const prepared = receiptDrafts.map((row) => ({ ...row, amount: numberValue(row.quantity) }));
    if (prepared.some((row) => !Number.isFinite(row.amount) || row.amount < 0 || row.amount > Math.max(0, row.ordered - row.received))) {
      setError("مقدار رسید باید صفر یا بیشتر باشد و از مانده سفارش بیشتر نشود."); return;
    }
    const receiving = prepared.filter((row) => row.amount > 0);
    if (!receiving.length) { setError("حداقل مقدار یک کالا را برای ثبت رسید وارد کن."); return; }
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return;
    setSaving(true);
    const { error: insertError } = await supabase.from("stock_movements").insert(receiving.map((row) => ({
      workspace_id: workspaceId, item_id: row.itemId, order_id: receiptOrder.id,
      movement_type: "receipt", quantity: row.amount, unit: row.unit,
      occurred_at: new Date().toISOString(), notes: "رسید سفارش خرید " + receiptOrder.order_number,
    })));
    if (insertError) { setError("ثبت رسید انبار انجام نشد: " + insertError.message); setSaving(false); return; }
    setMessage("رسید انبار ثبت شد و موجودی کالاها افزایش یافت.");
    setReceiptOrder(null); setReceiptDrafts([]); await loadData(); setSaving(false);
  }

  async function updatePurchaseStage(order: Purchase, production_stage: string) {
    const supabase = getSupabaseBrowserClient();
    if (!supabase || !workspaceId) return;
    setError(""); setMessage("");
    const { error: updateError } = await supabase.from("orders").update({ production_stage })
      .eq("id", order.id).eq("workspace_id", workspaceId);
    if (updateError) { setError("تغییر مرحله سفارش خرید انجام نشد: " + updateError.message); return; }
    setPurchases((current) => current.map((item) => item.id === order.id ? { ...item, production_stage } : item));
    setMessage("مرحله سفارش خرید به‌روزرسانی شد.");
  }

  async function deletePurchase(id: string) {
    if (!window.confirm("از حذف این سفارش خرید مطمئنی؟")) return;
    const supabase = getSupabaseBrowserClient();
    if (!supabase || !workspaceId) return;
    const { data: linkedReceipts, error: receiptCheckError } = await supabase.from("stock_movements").select("id").eq("workspace_id", workspaceId).eq("order_id", id).eq("movement_type", "receipt").limit(1);
    if (receiptCheckError) { setError("بررسی رسیدهای انبار سفارش انجام نشد: " + receiptCheckError.message); return; }
    if (linkedReceipts?.length) { setError("این سفارش دارای رسید انبار است و برای حفظ سوابق قابل حذف نیست."); return; }
    const { error: deleteError } = await supabase.from("orders").delete().eq("id", id).eq("workspace_id", workspaceId);
    if (deleteError) { setError("حذف سفارش انجام نشد: " + deleteError.message); return; }
    setMessage("سفارش خرید حذف شد."); await loadData();
  }

  async function savePurchase(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setMessage("");
    if (!supplierId) { setError("ابتدا فروشنده سفارش را انتخاب کن."); return; }
    const selectedPurchaseDate = jalaliToIso(purchaseDateText);
    const selectedDueDate = dueDateText.trim() ? jalaliToIso(dueDateText) : null;
    if (!selectedPurchaseDate) { setError("تاریخ سفارش خرید را به‌صورت شمسی و با قالب سال/ماه/روز وارد کن."); return; }
    if (dueDateText.trim() && !selectedDueDate) { setError("تاریخ تحویل از فروشنده معتبر نیست؛ آن را به‌صورت شمسی و با قالب سال/ماه/روز وارد کن."); return; }
    if (!lines.length || lines.some((line) => !line.itemId || !line.description.trim() || !(numberValue(line.quantity) > 0) || !(numberValue(line.unitPrice) >= 0))) {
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
      purchaseNumber = prefix + String(highest + 1).padStart(4, "0");
    }
    const preparedLines = lines.map((line) => {
      const quantity = numberValue(line.quantity);
      const unitPrice = numberValue(line.unitPrice);
      return {
        item_id: line.itemId || null,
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
    const purchasePayload = {
      workspace_id: workspaceId,
      contact_id: supplierId,
      order_number: editingPurchaseId ? (purchases.find((order) => order.id === editingPurchaseId)?.order_number ?? purchaseNumber) : purchaseNumber,
      order_type: "purchase",
      status: editingPurchaseId ? (purchases.find((order) => order.id === editingPurchaseId)?.status ?? "draft") : "draft",
      production_stage: editingPurchaseId ? (purchases.find((order) => order.id === editingPurchaseId)?.production_stage ?? "registered") : "registered",
      order_date: selectedPurchaseDate,
      due_date: selectedDueDate,
      notes: notes.trim() || null,
      subtotal,
      discount: 0,
      total: subtotal,
    };
    let purchaseId = editingPurchaseId;
    let purchaseError = null as { message: string } | null;
    if (editingPurchaseId) {
      const { error } = await supabase.from("orders").update(purchasePayload).eq("id", editingPurchaseId).eq("workspace_id", workspaceId);
      purchaseError = error;
      if (!error) {
        const { error: removeLinesError } = await supabase.from("order_lines").delete().eq("order_id", editingPurchaseId);
        if (removeLinesError) purchaseError = removeLinesError;
      }
    } else {
      const { data: createdPurchase, error } = await supabase.from("orders").insert(purchasePayload).select("id").single();
      purchaseError = error;
      purchaseId = createdPurchase?.id ?? null;
    }

    if (purchaseError || !purchaseId) {
      setError("ثبت سفارش خرید انجام نشد: " + (purchaseError?.message ?? "پاسخی از پایگاه داده دریافت نشد."));
      setSaving(false);
      return;
    }

    const { error: linesError } = await supabase.from("order_lines").insert(
      preparedLines.map((line) => ({ ...line, order_id: purchaseId }))
    );
    if (linesError) {
      setError("سفارش ایجاد شد، اما ثبت ردیف‌های آن کامل نشد. شماره سفارش: " + purchaseNumber + "؛ " + linesError.message);
      setSaving(false);
      await loadData();
      return;
    }

    setEditingPurchaseId(null);
    setSupplierId("");
    const todayIso = new Date().toISOString().slice(0, 10);
    setPurchaseDate(todayIso);
    setPurchaseDateText(jalaliInput(todayIso));
    setDueDate("");
    setDueDateText("");
    setNotes("");
    setLines([{ key: 1, itemId: "", description: "", quantity: "1", unit: "عدد", width: "", height: "", unitPrice: "" }]);
    setNextKey(2);
    setShowForm(false);
    setMessage(editingPurchaseId ? "تغییرات سفارش خرید ذخیره شد." : "سفارش " + purchaseNumber + " با موفقیت ثبت شد.");
    await loadData();
    setSaving(false);
  }

  return (
    <main dir="rtl" className="min-h-screen bg-[#f3f5f9] px-3 py-5 text-[#26364b] sm:px-6 sm:py-7">
      <div className="mx-auto max-w-5xl">
        <Link href="/" className="text-xs font-semibold text-[#2871ca]">← بازگشت به داشبورد</Link>
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-black text-[#173452]">خرید</h1>
            <p className="mt-2 text-xs text-slate-500">ثبت سفارش کالا و مواد اولیه از فروشندگان و پیگیری ارسال و دریافت</p>
          </div>
          <button type="button" onClick={() => { setShowForm((value) => !value); setError(""); setMessage(""); }}
            className="rounded-xl bg-[#2871ca] px-4 py-3 text-xs font-bold text-white">
            {showForm ? "بستن فرم" : "+ ثبت سفارش خرید جدید"}
          </button>
        </div>

        {showForm && (
          <section className="mt-5 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
            <h2 className="text-sm font-black">{editingPurchaseId ? "ویرایش سفارش" : "اطلاعات سفارش جدید"}</h2>
            <form onSubmit={savePurchase} className="mt-4 space-y-5">
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="text-xs font-semibold text-slate-600">
                  فروشنده <span className="text-red-500">*</span>
                  <select required value={supplierId} onChange={(event) => setSupplierId(event.target.value)}
                    className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm outline-none focus:border-blue-500">
                    <option value="">انتخاب فروشنده</option>
                    {suppliers.map((supplier) => <option key={supplier.id} value={supplier.id}>{supplier.name}{supplier.phone ? " - " + supplier.phone : ""}</option>)}
                  </select>
                  {suppliers.length === 0 && <span className="mt-1 block text-[11px] text-amber-600">هنوز فروشنده ثبت نکرده‌ای؛ ابتدا از بخش فروشندگان یک فروشنده اضافه کن.</span>}
                </label>
                <label className="text-xs font-semibold text-slate-600">
                  تاریخ سفارش خرید
                  <JalaliDatePicker value={purchaseDate} onChange={(value) => { setPurchaseDate(value); setPurchaseDateText(jalaliInput(value)); }} placeholder="انتخاب تاریخ سفارش خرید" />
                </label>
                <label className="text-xs font-semibold text-slate-600">
                  تاریخ تحویل از فروشنده (اختیاری)
                  <JalaliDatePicker value={dueDate} onChange={(value) => { setDueDate(value); setDueDateText(jalaliInput(value)); }} placeholder="انتخاب تاریخ تحویل از فروشنده" />
                </label>
              </div>

              <div>
                <div className="mb-3 flex items-center justify-between">
                  <div><h3 className="text-sm font-black">اقلام خرید</h3><Link href="/items" className="mt-1 inline-block text-[11px] font-semibold text-blue-700">افزودن یا مدیریت کالاها در فهرست مرکزی ←</Link></div>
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
                          کالا از فهرست مرکزی
                          <select required value={line.itemId} onChange={(event) => {
                            const selected = items.find((item) => item.id === event.target.value);
                            setLines((current) => current.map((row) => row.key === line.key ? { ...row, itemId: selected?.id ?? "", description: selected?.name ?? "", unit: selected?.unit ?? row.unit } : row));
                          }} className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3 py-3.5 text-sm font-bold text-[#173452] shadow-sm outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-100">
                            <option value="">انتخاب کالا...</option>
                            {items.map((item) => <option key={item.id} value={item.id}>{item.name} — {item.unit}</option>)}
                          </select>
                          {items.length === 0 && <span className="mt-1 block text-[11px] text-amber-600">ابتدا کالاها را در بخش کالاها و خدمات ثبت کن.</span>}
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
                  <div className="text-xs text-slate-500">جمع کل خرید</div>
                  <div className="mt-1 text-lg font-black text-[#173452]">{money(grandTotal)} تومان</div>
                </div>
              </div>

              <label className="block text-xs font-semibold text-slate-600">
                توضیحات سفارش خرید
                <textarea rows={2} value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="توضیحات تکمیلی (اختیاری)"
                  className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-3 text-sm outline-none focus:border-blue-500" />
              </label>
              <div className="flex flex-wrap gap-2">
                <button type="submit" disabled={saving || suppliers.length === 0} className="rounded-xl bg-[#2871ca] px-5 py-3 text-xs font-bold text-white disabled:opacity-50">
                  {saving ? "در حال ذخیره..." : editingPurchaseId ? "ذخیره تغییرات" : "ثبت سفارش"}
                </button>
                <button type="button" onClick={() => { setShowForm(false); setEditingPurchaseId(null); }} className="rounded-xl border border-slate-200 px-5 py-3 text-xs font-semibold text-slate-600">انصراف</button>
              </div>
            </form>
          </section>
        )}

        {viewingPurchase && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-2 sm:p-4" onClick={() => setViewingPurchase(null)}>
            <section role="dialog" aria-modal="true" className="max-h-[94vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-slate-100 p-3 shadow-2xl sm:p-5" onClick={(event) => event.stopPropagation()}>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2 print:hidden">
                <h2 className="text-sm font-black text-[#173452]">فاکتور خرید {viewingPurchase.order_number}</h2>
                <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={printPurchaseInvoice} className="rounded-lg bg-[#173452] px-3 py-2 text-xs font-bold text-white">چاپ فاکتور</button>
                  <button type="button" onClick={downloadPurchaseImage} disabled={imageSaving || viewLoading} className="rounded-lg bg-[#2871ca] px-3 py-2 text-xs font-bold text-white disabled:opacity-50">{imageSaving ? "در حال ساخت تصویر..." : "دانلود تصویر"}</button>
                  <button type="button" onClick={() => setViewingPurchase(null)} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs">بستن</button>
                </div>
              </div>
              <div id="purchase-invoice-print" ref={purchaseInvoiceRef} dir="rtl" className="mx-auto rounded-xl border border-slate-200 bg-white p-4 text-slate-800 shadow-sm sm:p-7">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b-2 border-[#173452] pb-4">
                  <div><h1 className="text-lg font-black text-[#173452]">تولیدی درب و پنجره دوجداره UPVC اطلس</h1><p className="mt-2 text-sm font-bold text-slate-600">فاکتور خرید</p></div>
                  <div className="rounded-lg border border-slate-200 px-3 py-2 text-left text-xs leading-6"><div className="text-slate-500">شماره فاکتور</div><b dir="ltr">{viewingPurchase.order_number}</b></div>
                </div>
                <div className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 rounded-lg bg-slate-50 p-3 text-xs sm:grid-cols-3">
                  <div><span className="text-slate-500">فروشنده: </span><b>{viewingPurchase.supplier_name ?? "فروشنده حذف‌شده"}</b></div>
                  <div><span className="text-slate-500">تاریخ سفارش خرید: </span><b>{solarDate(viewingPurchase.order_date)}</b></div>
                  <div><span className="text-slate-500">تاریخ تحویل از فروشنده: </span><b>{viewingPurchase.due_date ? solarDate(viewingPurchase.due_date) : "تعیین نشده"}</b></div>
                  <div><span className="text-slate-500">وضعیت ثبت: </span><b>{statusLabels[viewingPurchase.status] ?? viewingPurchase.status}</b></div>
                  <div><span className="text-slate-500">وضعیت خرید: </span><b>{stageInfo(viewingPurchase.production_stage).label}</b></div>
                  <div><span className="text-slate-500">تاریخ تهیه فاکتور: </span><b>{new Intl.DateTimeFormat("fa-IR", { dateStyle: "short" }).format(new Date())}</b></div>
                </div>
                <h3 className="mb-2 mt-5 text-sm font-black text-[#173452]">مشخصات اقلام خرید</h3>
                {viewLoading ? <p className="py-8 text-center text-xs text-slate-400">در حال دریافت اقلام...</p> : (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[560px] border-collapse text-right text-xs">
                      <thead><tr className="bg-[#173452] text-white"><th className="border border-slate-300 px-2 py-3">ردیف</th><th className="border border-slate-300 px-2 py-3">شرح کالا / خدمت</th><th className="border border-slate-300 px-2 py-3">تعداد</th><th className="border border-slate-300 px-2 py-3">ابعاد (میلی‌متر)</th><th className="border border-slate-300 px-2 py-3">قیمت واحد (تومان)</th><th className="border border-slate-300 px-2 py-3">جمع (تومان)</th></tr></thead>
                      <tbody>{viewingLines.map((line,index) => <tr key={index}><td className="border border-slate-200 px-2 py-3 text-center">{(index+1).toLocaleString("fa-IR")}</td><td className="border border-slate-200 px-2 py-3 font-bold">{line.description}</td><td className="border border-slate-200 px-2 py-3 whitespace-nowrap">{money(Number(line.quantity))} {line.unit}</td><td className="border border-slate-200 px-2 py-3 whitespace-nowrap">{line.width_mm || line.height_mm ? (line.width_mm ? line.width_mm+" × " : "")+(line.height_mm || "") : "—"}</td><td className="border border-slate-200 px-2 py-3 whitespace-nowrap">{money(Number(line.unit_price))}</td><td className="border border-slate-200 px-2 py-3 whitespace-nowrap font-bold">{money(Number(line.line_total ?? Number(line.quantity)*Number(line.unit_price)))}</td></tr>)}</tbody>
                      {viewingLines.length === 0 && <tbody><tr><td colSpan={6} className="border border-slate-200 px-3 py-8 text-center text-slate-400">برای این سفارش قلمی ثبت نشده است.</td></tr></tbody>}
                    </table>
                  </div>
                )}
                {!viewLoading && viewingReceiptSummary.length > 0 && <section className="mt-5 rounded-lg border border-slate-200 p-3">
                  <h3 className="mb-3 text-sm font-black text-[#173452]">وضعیت تحویل و رسید انبار</h3>
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[440px] border-collapse text-right text-xs">
                      <thead><tr className="bg-slate-100 text-slate-700"><th className="border border-slate-200 px-2 py-2">کالا</th><th className="border border-slate-200 px-2 py-2">تعداد سفارش</th><th className="border border-slate-200 px-2 py-2">تحویل‌شده</th><th className="border border-slate-200 px-2 py-2">مانده تحویل</th></tr></thead>
                      <tbody>{viewingReceiptSummary.map((row) => <tr key={row.itemId}><td className="border border-slate-200 px-2 py-2 font-bold">{row.description}</td><td className="border border-slate-200 px-2 py-2">{money(row.ordered)} {row.unit}</td><td className="border border-slate-200 px-2 py-2 text-emerald-700">{money(row.received)} {row.unit}</td><td className="border border-slate-200 px-2 py-2 font-black text-[#2871ca]">{money(Math.max(0, row.ordered-row.received))} {row.unit}</td></tr>)}</tbody>
                    </table>
                  </div>
                </section>}
                <div className="mt-4 flex justify-end"><div className="min-w-52 rounded-lg border-2 border-[#173452] px-4 py-3 text-left"><div className="text-xs text-slate-500">مبلغ کل خرید</div><div className="mt-1 text-lg font-black text-[#173452]">{money(viewingPurchase.total)} تومان</div></div></div>
                {viewingPurchase.notes && <div className="mt-4 rounded-lg border border-slate-200 p-3 text-xs leading-6"><b>توضیحات: </b>{viewingPurchase.notes}</div>}
                <div className="mt-8 grid grid-cols-2 gap-8 border-t border-slate-200 pt-4 text-center text-xs text-slate-500"><div>مهر و امضای کارگاه</div><div>امضای فروشنده</div></div>
                <div className="mt-5 text-center text-[10px] text-slate-400">تولیدی درب و پنجره دوجداره UPVC اطلس · بندرعباس، حسن لنگی</div>
              </div>
            </section>
          </div>
        )}
        {receiptOrder && <div className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/60 p-3" onClick={() => !saving && setReceiptOrder(null)}>
          <section role="dialog" aria-modal="true" className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl" onClick={(event) => event.stopPropagation()}>
            <div className="flex items-center justify-between gap-3"><div><h2 className="text-base font-black text-[#173452]">ثبت رسید انبار</h2><p className="mt-1 text-xs text-slate-500">سفارش خرید {receiptOrder.order_number} · فقط مقدار واقعاً تحویل‌شده را ثبت کن.</p></div><button type="button" onClick={() => setReceiptOrder(null)} className="rounded-lg px-2 py-1 text-slate-500">✕</button></div>
            {receiptLoading ? <p className="py-8 text-center text-xs text-slate-400">در حال بررسی مقدار سفارش و رسیدهای قبلی...</p> : receiptDrafts.length === 0 ? <div className="mt-4 rounded-xl bg-amber-50 p-4 text-xs leading-6 text-amber-800">اقلام این سفارش به فهرست مرکزی کالاها متصل نیستند. ابتدا سفارش را ویرایش کن و برای هر ردیف، کالا را از فهرست مرکزی انتخاب و ذخیره کن.</div> : <form onSubmit={savePurchaseReceipt} className="mt-4 space-y-3">
              {receiptDrafts.map((row) => <div key={row.itemId} className="rounded-xl border border-slate-200 p-3"><div className="text-sm font-bold text-[#173452]">{row.name}</div><div className="mt-1 text-[11px] text-slate-500">سفارش: {money(row.ordered)} {row.unit} · قبلاً تحویل‌شده: {money(row.received)} {row.unit} · مانده: {money(Math.max(0, row.ordered-row.received))} {row.unit}</div><label className="mt-3 block text-xs font-semibold text-slate-600">مقدار تحویل‌شده در این مرحله<input inputMode="decimal" value={row.quantity} onChange={(event) => setReceiptDrafts((current) => current.map((item) => item.itemId === row.itemId ? { ...item, quantity: event.target.value } : item))} className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-3 text-sm" /></label></div>)}
              {receiptDrafts.every((row) => row.ordered <= row.received) && <p className="rounded-xl bg-emerald-50 p-3 text-xs text-emerald-700">تمام مقدار سفارش قبلاً رسید انبار شده است؛ ثبت مجدد امکان‌پذیر نیست.</p>}
              <div className="flex flex-wrap gap-2 pt-2"><button type="submit" disabled={saving || receiptDrafts.every((row) => row.ordered <= row.received)} className="rounded-xl bg-[#2871ca] px-5 py-3 text-xs font-bold text-white disabled:opacity-50">{saving ? "در حال ثبت..." : "تأیید و ثبت رسید انبار"}</button><button type="button" onClick={() => setReceiptOrder(null)} className="rounded-xl border border-slate-200 px-4 py-3 text-xs font-semibold text-slate-600">انصراف</button></div>
            </form>}
          </section>
        </div>}

        <style jsx global>{`@media print {
          @page { size: A4 portrait; margin: 10mm; }
          body * { visibility: hidden !important; }
          #purchase-invoice-print, #purchase-invoice-print * { visibility: visible !important; }
          #purchase-invoice-print { position: absolute !important; top: 0 !important; right: 0 !important; width: 100% !important; max-width: none !important; border: 0 !important; box-shadow: none !important; }
          #purchase-invoice-print table { min-width: 0 !important; width: 100% !important; }
        }`}</style>


        {error && <p role="alert" className="mt-4 rounded-xl bg-red-50 p-3 text-xs leading-6 text-red-700">{error}</p>}
        {message && <p role="status" className="mt-4 rounded-xl bg-emerald-50 p-3 text-xs leading-6 text-emerald-700">{message}</p>}

        <section className="mt-5 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-black">فهرست سفارش‌های خرید</h2>
              <p className="mt-1 text-[11px] text-slate-400">{purchases.length.toLocaleString("fa-IR")} سفارش ثبت‌شده</p>
            </div>
            <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="جست‌وجوی شماره سفارش یا فروشنده..."
              className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-xs outline-none focus:border-blue-500 sm:max-w-xs" />
          </div>
          {loading ? (
            <p className="py-12 text-center text-xs text-slate-400">در حال دریافت سفارش‌های خرید...</p>
          ) : filteredPurchases.length === 0 ? (
            <div className="py-12 text-center">
              <div className="text-sm font-bold text-slate-600">{search ? "سفارش خریدی با این مشخصات پیدا نشد." : "هنوز سفارش خریدی ثبت نشده است."}</div>
              <p className="mt-2 text-xs text-slate-400">{search ? "عبارت جست‌وجو را تغییر بده." : "برای شروع، روی «ثبت سفارش خرید جدید» بزن."}</p>
            </div>
          ) : (
            <div className="mt-4 divide-y divide-slate-100">
              {filteredPurchases.map((order) => (
                <article key={order.id} className="py-4 first:pt-2"> 
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="font-bold text-sm text-[#173452]">{order.order_number}</div>
                    <span className={`rounded-full px-3 py-1 text-[11px] font-bold ${stageInfo(order.production_stage).color}`}>{stageInfo(order.production_stage).label}</span>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-x-5 gap-y-2 text-xs text-slate-500">
                    <span>فروشنده: {order.supplier_name ?? "فروشنده حذف‌شده"}</span>
                    <span>تاریخ سفارش خرید: {solarDate(order.order_date)}</span>
                    <span className="font-bold text-[#2871ca]">{money(order.total)} تومان</span>
                  </div>
                  {order.due_date && <div className="mt-2 text-[11px] text-slate-400">تاریخ تحویل از فروشنده: {solarDate(order.due_date)}</div>}
                  {order.notes && <p className="mt-2 text-xs leading-6 text-slate-400">{order.notes}</p>}

                    </div>
                    <div className="flex shrink-0 flex-wrap items-center justify-end gap-1.5">
                      <select aria-label="وضعیت سفارش خرید" title="وضعیت سفارش خرید" value={order.production_stage ?? "registered"} onChange={(event) => updatePurchaseStage(order, event.target.value)}
                        className="max-w-[112px] rounded-lg border border-slate-200 bg-white px-2 py-2 text-[10px] font-semibold text-[#173452] outline-none focus:border-blue-500">
                        {productionStages.map((stage) => <option key={stage.value} value={stage.value}>{stage.label}</option>)}
                      </select>
                      {order.production_stage === "received" && <button type="button" onClick={() => void openReceiptForm(order)} className="rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-2 text-[11px] font-bold text-emerald-700">ثبت رسید انبار</button>}
                      <button type="button" onClick={() => viewPurchase(order)} className="rounded-lg border border-slate-200 px-2.5 py-2 text-[11px] font-semibold text-slate-700">نمایش</button>
                      <button type="button" onClick={() => editPurchase(order)} className="rounded-lg border border-blue-200 px-2.5 py-2 text-[11px] font-semibold text-blue-700">ویرایش</button>
                      <button type="button" onClick={() => deletePurchase(order.id)} className="rounded-lg border border-red-200 px-2.5 py-2 text-[11px] font-semibold text-red-600">حذف</button>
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
