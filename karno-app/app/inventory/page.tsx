"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

type Item = { id: string; name: string; unit: string };
type PurchaseOrder = { id: string; order_number: string; contact_id: string | null; order_date: string; supplier_name?: string };
type PurchaseLine = { order_id: string; item_id: string | null; description: string; quantity: number; unit: string };
type Movement = {
  id: string;
  item_id: string;
  order_id: string | null;
  quantity: number;
  unit: string;
  occurred_at: string;
  notes: string | null;
  movement_type: "receipt" | "consumption" | "adjustment" | "return" | "waste";
  item_name?: string;
};

const units = ["شاخه", "عدد", "متر", "متر مربع", "بسته", "کیلوگرم"];

const jalaliParts = (date: Date) => {
  const parts = new Intl.DateTimeFormat("en-US-u-ca-persian", { year: "numeric", month: "numeric", day: "numeric", timeZone: "UTC" }).formatToParts(date);
  return { year: Number(parts.find((p) => p.type === "year")?.value), month: Number(parts.find((p) => p.type === "month")?.value), day: Number(parts.find((p) => p.type === "day")?.value) };
};
const jalaliInput = (iso: string) => {
  if (!iso) return "";
  const parts = iso.split("-").map(Number);
  const p = jalaliParts(new Date(Date.UTC(parts[0], parts[1] - 1, parts[2])));
  return [p.year, p.month, p.day].map((n) => String(n).padStart(2, "0")).join("/");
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
  const result = new Date(start.getTime() + ((month - 1) * 30 + Math.min(month - 1, 6) + day - 1) * 86400000);
  const check = jalaliParts(result);
  return check.year === year && check.month === month && check.day === day ? result.toISOString().slice(0, 10) : null;
};
const jalaliMonths = ["فروردین", "اردیبهشت", "خرداد", "تیر", "مرداد", "شهریور", "مهر", "آبان", "آذر", "دی", "بهمن", "اسفند"];
function JalaliDatePicker({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const selected = value ? jalaliParts(new Date(value + "T00:00:00Z")) : jalaliParts(new Date());
  const [open, setOpen] = useState(false);
  const [shownYear, setShownYear] = useState(selected.year);
  const [shownMonth, setShownMonth] = useState(selected.month);
  useEffect(() => { if (!open) { setShownYear(selected.year); setShownMonth(selected.month); } }, [value, open, selected.year, selected.month]);
  const firstIso = jalaliToIso(shownYear + "/" + shownMonth + "/1");
  const firstDate = firstIso ? new Date(firstIso + "T00:00:00Z") : new Date();
  const offset = (firstDate.getUTCDay() + 1) % 7;
  const nextIso = jalaliToIso(shownMonth === 12 ? (shownYear + 1) + "/1/1" : shownYear + "/" + (shownMonth + 1) + "/1");
  const days = nextIso ? Math.round((new Date(nextIso + "T00:00:00Z").getTime() - firstDate.getTime()) / 86400000) : 30;
  const cells = Array.from({ length: offset + days }, (_, i) => {
    if (i < offset) return null;
    const date = new Date(firstDate.getTime() + (i - offset) * 86400000);
    return { day: jalaliParts(date).day, iso: date.toISOString().slice(0, 10) };
  });
  const moveMonth = (step: number) => { const total = shownYear * 12 + shownMonth - 1 + step; setShownYear(Math.floor(total / 12)); setShownMonth(total % 12 + 1); };
  return <div className="relative mt-2">
    <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2">
      <span className="flex-1 text-center text-sm font-bold text-[#173452]" dir="ltr">{value ? jalaliInput(value) : <span className="font-normal text-slate-400">انتخاب تاریخ شمسی</span>}</span>
      <button type="button" aria-label="انتخاب تاریخ از تقویم" onClick={() => setOpen(v => !v)} className="rounded-lg bg-blue-50 p-1.5 text-blue-700">🗓️</button>
    </div>
    {open && <div className="absolute right-0 top-full z-40 mt-2 w-[min(19rem,calc(100vw-2.5rem))] rounded-2xl border border-slate-200 bg-white p-3 shadow-xl">
      <div className="mb-3 flex items-center justify-between">
        <button type="button" onClick={() => moveMonth(-1)} className="rounded-lg border px-3 py-1.5">‹</button>
        <b className="text-sm">{jalaliMonths[shownMonth - 1]} {shownYear.toLocaleString("fa-IR")}</b>
        <button type="button" onClick={() => moveMonth(1)} className="rounded-lg border px-3 py-1.5">›</button>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center text-[10px] text-slate-400">{["ش","ی","د","س","چ","پ","ج"].map(d => <span key={d} className="py-2">{d}</span>)}</div>
      <div className="grid grid-cols-7 gap-1 text-center">{cells.map((cell, i) => cell ?
        <button key={cell.iso} type="button" onClick={() => { onChange(cell.iso); setOpen(false); }} className={"rounded-lg py-2 text-xs " + (value === cell.iso ? "bg-[#2871ca] text-white" : "text-slate-700 hover:bg-blue-100")}>{cell.day.toLocaleString("fa-IR")}</button> :
        <span key={"blank-" + i} />)}</div>
      <div className="mt-3 flex justify-between border-t pt-2">
        <button type="button" onClick={() => { onChange(new Date().toISOString().slice(0, 10)); setOpen(false); }} className="text-xs text-blue-700">امروز</button>
        <button type="button" onClick={() => setOpen(false)} className="text-xs text-slate-500">بستن</button>
      </div>
    </div>}
  </div>;
}

const faNumber = (value: number) => new Intl.NumberFormat("fa-IR", { maximumFractionDigits: 3 }).format(value || 0);
const faDate = (value: string) => {
  if (!value) return "—";
  return new Intl.DateTimeFormat("fa-IR-u-ca-persian", { year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(value + "T00:00:00"));
};

export default function InventoryPage() {
  const [workspaceId, setWorkspaceId] = useState("");
  const [items, setItems] = useState<Item[]>([]);
  const [receipts, setReceipts] = useState<Movement[]>([]);
  const [purchaseOrders, setPurchaseOrders] = useState<PurchaseOrder[]>([]);
  const [purchaseLines, setPurchaseLines] = useState<PurchaseLine[]>([]);
  const [receiptMode, setReceiptMode] = useState<"purchase" | "manual">("purchase");
  const [receiptOrderId, setReceiptOrderId] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [showIssueForm, setShowIssueForm] = useState(false);
  const [issueItemId, setIssueItemId] = useState("");
  const [issueQuantity, setIssueQuantity] = useState("");
  const [issueDate, setIssueDate] = useState(new Date().toISOString().slice(0, 10));
  const [issueNotes, setIssueNotes] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [viewingReceipt, setViewingReceipt] = useState<Movement | null>(null);
  const [itemId, setItemId] = useState("");
   const [unit, setUnit] = useState("شاخه");
  const [quantity, setQuantity] = useState("");
  const [receiptDate, setReceiptDate] = useState(new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = useState("");
  const [search, setSearch] = useState("");
  const [historyItemId, setHistoryItemId] = useState("all");
  const [countItemId, setCountItemId] = useState("");
  const [countActual, setCountActual] = useState("");
  const [countNotes, setCountNotes] = useState("");
  const [showCountForm, setShowCountForm] = useState(false);
  const [editingMovement, setEditingMovement] = useState<Movement | null>(null);
  const [movementEditQuantity, setMovementEditQuantity] = useState("");
  const [movementEditDate, setMovementEditDate] = useState("");
  const [movementEditNotes, setMovementEditNotes] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const loadData = useCallback(async () => {
    setError("");
    const supabase = getSupabaseBrowserClient();
    if (!supabase) { setError("اتصال پایگاه داده تنظیم نشده است."); setLoading(false); return; }
    const { data: userData, error: userError } = await supabase.auth.getUser();
    if (userError || !userData.user) { setError("برای مشاهده انبار ابتدا وارد حساب کاربری شو."); setLoading(false); return; }
    const { data: memberships, error: membershipError } = await supabase.from("workspace_members").select("workspace_id").eq("user_id", userData.user.id).limit(1);
    if (membershipError) { setError("دریافت اطلاعات کارگاه انجام نشد: " + membershipError.message); setLoading(false); return; }
    const currentWorkspaceId = memberships?.[0]?.workspace_id;
    if (!currentWorkspaceId) { setError("برای این حساب هنوز کارگاهی ثبت نشده است."); setLoading(false); return; }
    setWorkspaceId(currentWorkspaceId);
    const [itemResult, movementResult, orderResult, lineResult, supplierResult] = await Promise.all([
      supabase.from("items").select("id, name, unit").eq("workspace_id", currentWorkspaceId).eq("is_active", true).order("name"),
      supabase.from("stock_movements").select("id, item_id, order_id, quantity, unit, occurred_at, notes, movement_type").eq("workspace_id", currentWorkspaceId).order("occurred_at", { ascending: false }),
      supabase.from("orders").select("id, order_number, contact_id, order_date").eq("workspace_id", currentWorkspaceId).eq("order_type", "purchase").order("created_at", { ascending: false }),
      supabase.from("order_lines").select("order_id, item_id, description, quantity, unit"),
      supabase.from("contacts").select("id, name").eq("workspace_id", currentWorkspaceId).eq("is_supplier", true),
    ]);
    if (itemResult.error) { setError("دریافت کالاها انجام نشد: " + itemResult.error.message); setLoading(false); return; }
    if (movementResult.error) { setError("دریافت رسیدهای انبار انجام نشد: " + movementResult.error.message); setLoading(false); return; }
    if (orderResult.error || lineResult.error || supplierResult.error) { setError("دریافت سفارش‌های خرید و اقلام آن‌ها انجام نشد: " + (orderResult.error?.message ?? lineResult.error?.message ?? supplierResult.error?.message)); setLoading(false); return; }
    const itemList = (itemResult.data ?? []) as Item[];
    const itemNames = new Map(itemList.map((item) => [item.id, item.name]));
    const supplierNames = new Map((supplierResult.data ?? []).map((supplier) => [supplier.id, supplier.name]));
    setItems(itemList);
    setPurchaseOrders((orderResult.data ?? []).map((order) => ({ ...order, supplier_name: order.contact_id ? supplierNames.get(order.contact_id) : undefined })) as PurchaseOrder[]);
    setPurchaseLines((lineResult.data ?? []) as PurchaseLine[]);
    setReceipts((movementResult.data ?? []).map((row) => ({ ...row, item_name: itemNames.get(row.item_id) ?? "کالای حذف‌شده" })) as Movement[]);
    setLoading(false);
  }, []);

  useEffect(() => { loadData(); }, [loadData]);

  const balances = useMemo(() => {
    const totals = new Map<string, number>();
    receipts.forEach((row) => {
      const increase = row.movement_type === "adjustment" && (row.notes ?? "").startsWith("__karno_count_increase__");
      const decrease = row.movement_type === "adjustment" && (row.notes ?? "").startsWith("__karno_count_decrease__");
      const sign = row.movement_type === "receipt" || row.movement_type === "return" || increase ? 1 : row.movement_type === "consumption" || row.movement_type === "waste" || decrease ? -1 : 0;
      totals.set(row.item_id, (totals.get(row.item_id) ?? 0) + sign * Number(row.quantity));
    });
    return items.map((item) => ({ ...item, balance: totals.get(item.id) ?? 0 })).filter((item) => item.balance > 0);
  }, [items, receipts]);

  const filteredReceipts = useMemo(() => {
    const term = search.trim().toLocaleLowerCase();
    return receipts.filter((row) => row.movement_type === "receipt" && (!term || [row.item_name ?? "", row.notes ?? ""].some((value) => value.toLocaleLowerCase().includes(term))));
  }, [receipts, search]);

  const issues = useMemo(() => receipts.filter((row) => row.movement_type === "consumption"), [receipts]);
  const movementHistory = useMemo(() => receipts.filter((row) => row.item_id === historyItemId), [receipts, historyItemId]);
  const movementItemSummaries = useMemo(() => {
    const grouped = new Map<string, { id: string; name: string; unit: string; count: number; balance: number }>();
    receipts.forEach((row) => {
      const current = grouped.get(row.item_id);
      if (current) current.count += 1;
      else grouped.set(row.item_id, { id: row.item_id, name: row.item_name ?? "کالای حذف‌شده", unit: row.unit, count: 1, balance: 0 });
    });
    grouped.forEach((entry) => {
      entry.balance = receipts.filter((row) => row.item_id === entry.id).reduce((total, row) => {
        const increase = row.movement_type === "adjustment" && (row.notes ?? "").startsWith("__karno_count_increase__");
        const decrease = row.movement_type === "adjustment" && (row.notes ?? "").startsWith("__karno_count_decrease__");
        const sign = row.movement_type === "receipt" || row.movement_type === "return" || increase ? 1 : row.movement_type === "consumption" || row.movement_type === "waste" || decrease ? -1 : 0;
        return total + sign * Number(row.quantity);
      }, 0);
    });
    return [...grouped.values()].sort((a, b) => a.name.localeCompare(b.name, "fa"));
  }, [receipts]);
  const movementLabels: Record<Movement["movement_type"], string> = { receipt: "ورود به انبار", consumption: "خروج از انبار", adjustment: "اصلاح موجودی", return: "برگشت به انبار", waste: "ضایعات" };
  const issueBalances = useMemo(() => new Map(balances.map((item) => [item.id, item.balance])), [balances]);
  const selectedPurchaseOrder = purchaseOrders.find((order) => order.id === receiptOrderId);
  const purchaseReceiptItems = useMemo(() => {
    if (!receiptOrderId) return [];
    const grouped = new Map<string, { itemId: string; name: string; unit: string; ordered: number; received: number; remaining: number }>();
    purchaseLines.filter((line) => line.order_id === receiptOrderId && line.item_id).forEach((line) => {
      const itemId = line.item_id as string;
      const item = items.find((entry) => entry.id === itemId);
      const existing = grouped.get(itemId);
      if (existing) existing.ordered += Number(line.quantity);
      else grouped.set(itemId, { itemId, name: item?.name ?? line.description, unit: item?.unit ?? line.unit, ordered: Number(line.quantity), received: 0, remaining: 0 });
    });
    receipts.filter((row) => row.order_id === receiptOrderId && row.movement_type === "receipt").forEach((row) => {
      const entry = grouped.get(row.item_id);
      if (entry) entry.received += Number(row.quantity);
    });
    return [...grouped.values()].map((entry) => ({ ...entry, remaining: Math.max(0, entry.ordered - entry.received) }));
  }, [receiptOrderId, purchaseLines, receipts, items]);
  const availablePurchaseOrders = useMemo(() => purchaseOrders.filter((order) => {
    const orderedByItem = new Map<string, number>();
    purchaseLines.filter((line) => line.order_id === order.id && line.item_id).forEach((line) => {
      const id = line.item_id as string;
      orderedByItem.set(id, (orderedByItem.get(id) ?? 0) + Number(line.quantity));
    });
    return [...orderedByItem.entries()].some(([id, ordered]) => {
      const received = receipts.filter((row) => row.order_id === order.id && row.item_id === id && row.movement_type === "receipt").reduce((sum, row) => sum + Number(row.quantity), 0);
      return ordered > received;
    });
  }), [purchaseOrders, purchaseLines, receipts]);
  const linkedEditingReceipt = editingId ? receipts.find((row) => row.id === editingId) : null;

  function resetForm() {
    setEditingId(null); setItemId(""); setUnit("شاخه"); setQuantity(""); setReceiptDate(new Date().toISOString().slice(0, 10)); setNotes(""); setReceiptOrderId(""); setReceiptMode("purchase");
  }

  function editReceipt(row: Movement) {
    setEditingId(row.id); setItemId(row.item_id); setUnit(row.unit); setQuantity(String(row.quantity)); setReceiptDate(row.occurred_at.slice(0, 10)); setNotes(row.notes ?? ""); setReceiptOrderId(row.order_id ?? ""); setReceiptMode(row.order_id ? "purchase" : "manual"); setShowForm(true); setError(""); setMessage("");
  }

  async function saveReceipt(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(""); setMessage("");
    const amount = Number(quantity.replace(/,/g, "").replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d))).replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))));
    if (!amount || amount <= 0) { setError("مقدار ورود باید بیشتر از صفر باشد."); return; }
    if (!itemId) { setError("یک کالا از فهرست انتخاب کن."); return; }
    if (!editingId && receiptMode === "purchase" && !receiptOrderId) { setError("ابتدا سفارش خرید را انتخاب کن."); return; }
    const supabase = getSupabaseBrowserClient();
    if (!supabase || !workspaceId) { setError("اطلاعات اتصال یا کارگاه در دسترس نیست."); return; }
    setSaving(true);
    const selectedItemId = itemId;
    if (editingId) {
      const { data: currentReceipt, error: currentReceiptError } = await supabase.from("stock_movements").select("order_id, item_id").eq("id", editingId).eq("workspace_id", workspaceId).maybeSingle();
      if (currentReceiptError || !currentReceipt) { setError("اطلاعات رسید برای ویرایش پیدا نشد."); setSaving(false); return; }
      if (currentReceipt.order_id && currentReceipt.item_id !== selectedItemId) { setError("کالای این رسید به سفارش خرید متصل است و قابل تغییر نیست."); setSaving(false); return; }
      if (currentReceipt.order_id) {
        const [{ data: orderLines, error: linesError }, { data: otherReceipts, error: receiptsError }] = await Promise.all([
          supabase.from("order_lines").select("quantity").eq("order_id", currentReceipt.order_id).eq("item_id", currentReceipt.item_id),
          supabase.from("stock_movements").select("quantity").eq("workspace_id", workspaceId).eq("order_id", currentReceipt.order_id).eq("item_id", currentReceipt.item_id).eq("movement_type", "receipt").neq("id", editingId),
        ]);
        if (linesError || receiptsError) { setError("بررسی مانده سفارش خرید انجام نشد."); setSaving(false); return; }
        const ordered = (orderLines ?? []).reduce((sum, row) => sum + Number(row.quantity), 0);
        const received = (otherReceipts ?? []).reduce((sum, row) => sum + Number(row.quantity), 0);
        if (amount > Math.max(0, ordered - received)) { setError("مقدار رسید از مانده سفارش خرید بیشتر است. حداکثر مقدار مجاز: " + faNumber(Math.max(0, ordered - received))); setSaving(false); return; }
      }
    }
    const selectedItem = items.find((item) => item.id === selectedItemId);
    if (!selectedItem && !editingId) { setError("کالای انتخاب‌شده در فهرست مرکزی پیدا نشد."); setSaving(false); return; }
    if (!editingId && receiptMode === "purchase") {
      const selectedLine = purchaseReceiptItems.find((row) => row.itemId === selectedItemId);
      if (!selectedLine) { setError("این کالا در سفارش خرید انتخاب‌شده وجود ندارد."); setSaving(false); return; }
      if (amount > selectedLine.remaining) { setError("مقدار ورود از مانده سفارش بیشتر است. حداکثر مقدار مجاز: " + faNumber(selectedLine.remaining)); setSaving(false); return; }
    }
    const selectedUnit = selectedItem?.unit ?? unit;
    const payload = {
      workspace_id: workspaceId,
      item_id: editingId ? itemId : selectedItemId,
      ...(editingId ? {} : { order_id: receiptMode === "purchase" ? receiptOrderId : null }),
      movement_type: "receipt",
      quantity: amount,
      unit: selectedUnit,
      occurred_at: new Date(receiptDate + "T12:00:00").toISOString(),
      notes: notes.trim() || null,
    };
    const result = editingId
      ? await supabase.from("stock_movements").update(payload).eq("id", editingId).eq("workspace_id", workspaceId)
      : await supabase.from("stock_movements").insert(payload);
    if (result.error) { setError("ثبت رسید انبار انجام نشد: " + result.error.message); setSaving(false); return; }
    setMessage(editingId ? "رسید انبار ویرایش شد." : "ورود کالا به انبار ثبت شد.");
    resetForm(); setShowForm(false); await loadData(); setSaving(false);
  }

  async function saveIssue(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(""); setMessage("");
    const amount = Number(issueQuantity.replace(/,/g, "").replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d))).replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))));
    if (!issueItemId) { setError("کالای موردنظر را انتخاب کن."); return; }
    if (!amount || amount <= 0) { setError("مقدار خروج باید بیشتر از صفر باشد."); return; }
    const available = issueBalances.get(issueItemId) ?? 0;
    if (amount > available) { setError("موجودی کافی نیست. موجودی فعلی: " + faNumber(available)); return; }
    const supabase = getSupabaseBrowserClient();
    if (!supabase || !workspaceId) { setError("اطلاعات اتصال یا کارگاه در دسترس نیست."); return; }
    const selected = items.find((item) => item.id === issueItemId);
    if (!selected) { setError("کالای انتخاب‌شده پیدا نشد."); return; }
    setSaving(true);
    const { error: issueError } = await supabase.from("stock_movements").insert({
      workspace_id: workspaceId, item_id: issueItemId, movement_type: "consumption",
      quantity: amount, unit: selected.unit,
      occurred_at: new Date(issueDate + "T12:00:00").toISOString(),
      notes: issueNotes.trim() || null,
    });
    if (issueError) { setError("ثبت حواله خروج انجام نشد: " + issueError.message); setSaving(false); return; }
    setMessage("حواله خروج ثبت شد و از موجودی کالا کسر شد.");
    setIssueItemId(""); setIssueQuantity(""); setIssueDate(new Date().toISOString().slice(0, 10)); setIssueNotes("");
    setShowIssueForm(false); await loadData(); setSaving(false);
  }

  async function saveStockCount(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(""); setMessage("");
    const actual = Number(countActual.replace(/,/g, "").replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d))).replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))));
    if (!countItemId) { setError("کالای موردنظر را انتخاب کن."); return; }
    if (!countActual.trim() || !Number.isFinite(actual) || actual < 0) { setError("موجودی شمارش‌شده باید صفر یا بیشتر باشد."); return; }
    const supabase = getSupabaseBrowserClient();
    if (!supabase || !workspaceId) { setError("اطلاعات اتصال یا کارگاه در دسترس نیست."); return; }
    const selected = items.find((item) => item.id === countItemId);
    if (!selected) { setError("کالای انتخاب‌شده پیدا نشد."); return; }
    const current = receipts.filter((row) => row.item_id === countItemId).reduce((total, row) => {
      const inc = row.movement_type === "adjustment" && (row.notes ?? "").startsWith("__karno_count_increase__");
      const dec = row.movement_type === "adjustment" && (row.notes ?? "").startsWith("__karno_count_decrease__");
      const sign = row.movement_type === "receipt" || row.movement_type === "return" || inc ? 1 : row.movement_type === "consumption" || row.movement_type === "waste" || dec ? -1 : 0;
      return total + sign * Number(row.quantity);
    }, 0);
    const difference = actual - current;
    if (difference === 0) { setMessage("موجودی شمارش‌شده با موجودی کارنو برابر است؛ نیازی به اصلاح نیست."); setShowCountForm(false); setCountItemId(""); setCountActual(""); setCountNotes(""); return; }
    setSaving(true);
    const marker = difference > 0 ? "__karno_count_increase__" : "__karno_count_decrease__";
    const { error: countError } = await supabase.from("stock_movements").insert({ workspace_id: workspaceId, item_id: countItemId, movement_type: "adjustment", quantity: Math.abs(difference), unit: selected.unit, occurred_at: new Date().toISOString(), notes: marker + (countNotes.trim() ? " " + countNotes.trim() : "") });
    if (countError) { setError("ثبت انبارگردانی انجام نشد: " + countError.message); setSaving(false); return; }
    setMessage("انبارگردانی ثبت شد و موجودی کالا اصلاح شد."); setShowCountForm(false); setCountItemId(""); setCountActual(""); setCountNotes("");
    await loadData(); setSaving(false);
  }
  function openMovementEdit(row: Movement) {
    setEditingMovement(row); setMovementEditQuantity(String(row.quantity)); setMovementEditDate(row.occurred_at.slice(0, 10));
    setMovementEditNotes(row.movement_type === "adjustment" ? (row.notes ?? "").replace(/^__karno_count_(increase|decrease)__\s*/, "") : (row.notes ?? ""));
    setError(""); setMessage("");
  }

  async function saveMovementEdit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!editingMovement) return; setError(""); setMessage("");
    const amount = Number(movementEditQuantity.replace(/,/g, "").replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d))).replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))));
    if (!Number.isFinite(amount) || amount <= 0) { setError("مقدار باید بیشتر از صفر باشد."); return; }
    if (!movementEditDate) { setError("تاریخ گردش کالا را انتخاب کن."); return; }
    const supabase = getSupabaseBrowserClient(); if (!supabase || !workspaceId) { setError("اطلاعات اتصال یا کارگاه در دسترس نیست."); return; }
    if (editingMovement.movement_type === "receipt" && editingMovement.order_id) {
      const [{ data: orderLines, error: linesError }, { data: otherReceipts, error: receiptsError }] = await Promise.all([
        supabase.from("order_lines").select("quantity").eq("order_id", editingMovement.order_id).eq("item_id", editingMovement.item_id),
        supabase.from("stock_movements").select("quantity").eq("workspace_id", workspaceId).eq("order_id", editingMovement.order_id).eq("item_id", editingMovement.item_id).eq("movement_type", "receipt").neq("id", editingMovement.id),
      ]);
      if (linesError || receiptsError) { setError("بررسی مانده سفارش خرید انجام نشد: " + (linesError?.message ?? receiptsError?.message)); return; }
      const ordered = (orderLines ?? []).reduce((sum, row) => sum + Number(row.quantity), 0);
      const alreadyReceived = (otherReceipts ?? []).reduce((sum, row) => sum + Number(row.quantity), 0);
      const remaining = Math.max(0, ordered - alreadyReceived);
      if (amount > remaining) { setError("مقدار رسید از مانده سفارش خرید بیشتر است. حداکثر مقدار مجاز: " + faNumber(remaining)); return; }
    }
    const marker = editingMovement.movement_type === "adjustment" ? ((editingMovement.notes ?? "").startsWith("__karno_count_increase__") ? "__karno_count_increase__" : (editingMovement.notes ?? "").startsWith("__karno_count_decrease__") ? "__karno_count_decrease__" : "") : "";
    const notesValue = marker ? marker + (movementEditNotes.trim() ? " " + movementEditNotes.trim() : "") : (movementEditNotes.trim() || null);
    setSaving(true);
    const { error: updateError } = await supabase.from("stock_movements").update({ quantity: amount, occurred_at: new Date(movementEditDate + "T12:00:00").toISOString(), notes: notesValue }).eq("id", editingMovement.id).eq("workspace_id", workspaceId);
    if (updateError) { setError("ویرایش گردش کالا انجام نشد: " + updateError.message); setSaving(false); return; }
    setMessage("گردش کالا و موجودی مرتبط با آن به‌روزرسانی شد."); setEditingMovement(null); await loadData(); setSaving(false);
  }

  async function deleteMovement(id: string) {
    if (!window.confirm("این گردش کالا حذف شود؟ با حذف آن، موجودی کالا بر اساس گردش‌های باقی‌مانده دوباره محاسبه می‌شود.")) return;
    const supabase = getSupabaseBrowserClient(); if (!supabase || !workspaceId) return;
    const { error: deleteError } = await supabase.from("stock_movements").delete().eq("id", id).eq("workspace_id", workspaceId);
    if (deleteError) { setError("حذف گردش کالا انجام نشد: " + deleteError.message); return; }
    setMessage("گردش کالا حذف شد و موجودی دوباره محاسبه شد."); await loadData();
  }

  async function deleteReceipt(id: string) {
    const supabase = getSupabaseBrowserClient(); if (!supabase || !workspaceId) return;
    const { data: receipt, error: receiptError } = await supabase.from("stock_movements").select("order_id").eq("id", id).eq("workspace_id", workspaceId).maybeSingle();
    if (receiptError || !receipt) { setError("رسید موردنظر پیدا نشد."); return; }
    const linked = Boolean(receipt.order_id);
    const warning = linked
      ? "این رسید به یک سفارش خرید متصل است. با حذف آن، موجودی انبار و مقدار تحویل‌شده همان سفارش هر دو کاهش می‌یابند. حذف شود؟"
      : "این رسید ورود از انبار حذف شود؟ موجودی کالا دوباره محاسبه خواهد شد.";
    if (!window.confirm(warning)) return;
    const { error: deleteError } = await supabase.from("stock_movements").delete().eq("id", id).eq("workspace_id", workspaceId);
    if (deleteError) { setError("حذف رسید انجام نشد: " + deleteError.message); return; }
    setMessage(linked ? "رسید حذف شد؛ موجودی انبار و مقدار تحویل‌شده سفارش خرید به‌روزرسانی شد." : "رسید انبار حذف شد و موجودی دوباره محاسبه شد.");
    await loadData();
  }

  return (
    <main dir="rtl" className="min-h-screen bg-[#f3f5f9] px-3 py-5 text-[#26364b] sm:px-6 sm:py-7">
      <div className="mx-auto max-w-5xl">
        <Link href="/" className="text-xs font-semibold text-[#2871ca]">← بازگشت به داشبورد</Link>
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
          <div><h1 className="text-2xl font-black text-[#173452]">انبار</h1><p className="mt-2 text-xs text-slate-500">ثبت ورود و خروج کالا و مشاهده موجودی مواد اولیه</p></div>
          <button type="button" onClick={() => { setShowIssueForm((v) => !v); setShowForm(false); resetForm(); setError(""); setMessage(""); }} className="rounded-xl border border-blue-200 bg-white px-4 py-3 text-xs font-bold text-blue-700">{showIssueForm ? "بستن حواله" : "+ ثبت حواله خروج"}</button>
          <button type="button" onClick={() => { if (showForm) { resetForm(); setShowForm(false); } else { resetForm(); setShowForm(true); setShowIssueForm(false); } setError(""); setMessage(""); }} className="rounded-xl bg-[#2871ca] px-4 py-3 text-xs font-bold text-white">{showForm ? "بستن فرم" : "+ ثبت ورود کالا"}</button>
        </div>

        {showIssueForm && <section className="mt-5 rounded-2xl border border-blue-100 bg-white p-4 shadow-sm sm:p-6">
          <h2 className="text-sm font-black">ثبت حواله خروج کالا</h2>
          <p className="mt-1 text-xs text-slate-500">مقدار ثبت‌شده از موجودی فعلی کسر می‌شود.</p>
          <form onSubmit={saveIssue} className="mt-4 grid gap-3 sm:grid-cols-2">
            <label className="text-xs font-semibold text-slate-600 sm:col-span-2">کالا یا مواد اولیه
              <select required value={issueItemId} onChange={(e) => setIssueItemId(e.target.value)} className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm">
                <option value="">انتخاب کالا</option>
                {items.map((item) => <option key={item.id} value={item.id}>{item.name} — موجودی: {faNumber(issueBalances.get(item.id) ?? 0)} {item.unit}</option>)}
              </select>
            </label>
            <label className="text-xs font-semibold text-slate-600">مقدار خروج
              <input required inputMode="decimal" value={issueQuantity} onChange={(e) => setIssueQuantity(e.target.value)} placeholder="مثلاً ۲" className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-3 text-sm outline-none focus:border-blue-500" />
            </label>
            <label className="text-xs font-semibold text-slate-600">تاریخ خروج
              <JalaliDatePicker value={issueDate} onChange={setIssueDate} />
            </label>
            <label className="text-xs font-semibold text-slate-600 sm:col-span-2">علت یا توضیحات خروج (اختیاری)
              <textarea rows={2} value={issueNotes} onChange={(e) => setIssueNotes(e.target.value)} placeholder="مثلاً مصرف برای سفارش مشتری" className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-3 text-sm outline-none focus:border-blue-500" />
            </label>
            <div className="flex gap-2 sm:col-span-2">
              <button type="submit" disabled={saving} className="rounded-xl bg-[#2871ca] px-5 py-3 text-xs font-bold text-white disabled:opacity-50">{saving ? "در حال ثبت..." : "ثبت حواله خروج"}</button>
              <button type="button" onClick={() => setShowIssueForm(false)} className="rounded-xl border border-slate-200 px-5 py-3 text-xs font-semibold text-slate-600">انصراف</button>
            </div>
          </form>
        </section>}

        {showForm && <section className="mt-5 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
          <h2 className="text-sm font-black">{editingId ? "ویرایش رسید ورود کالا" : "ثبت رسید ورود به انبار"}</h2>
          <form onSubmit={saveReceipt} className="mt-4 grid gap-3 sm:grid-cols-2">
            {!editingId && <div className="sm:col-span-2 rounded-xl bg-slate-50 p-3">
              <div className="mb-2 text-xs font-bold text-slate-600">روش ثبت ورود کالا</div>
              <div className="grid grid-cols-2 gap-2">
                <button type="button" onClick={() => { setReceiptMode("purchase"); setItemId(""); setUnit("شاخه"); setReceiptOrderId(""); }} className={"rounded-lg border px-3 py-2.5 text-xs font-bold " + (receiptMode === "purchase" ? "border-blue-500 bg-blue-50 text-blue-700" : "border-slate-200 bg-white text-slate-600")}>بر اساس سفارش خرید</button>
                <button type="button" onClick={() => { setReceiptMode("manual"); setItemId(""); setUnit("شاخه"); setReceiptOrderId(""); }} className={"rounded-lg border px-3 py-2.5 text-xs font-bold " + (receiptMode === "manual" ? "border-blue-500 bg-blue-50 text-blue-700" : "border-slate-200 bg-white text-slate-600")}>بدون سفارش خرید</button>
              </div>
            </div>}
            {(!editingId && receiptMode === "purchase") && <label className="text-xs font-semibold text-slate-600 sm:col-span-2">شماره سفارش خرید و فروشنده
              <select required value={receiptOrderId} onChange={(e) => { setReceiptOrderId(e.target.value); setItemId(""); setUnit("شاخه"); }} className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm">
                <option value="">انتخاب سفارش خرید</option>
                {availablePurchaseOrders.map((order) => <option key={order.id} value={order.id}>{order.order_number} — {order.supplier_name ?? "فروشنده نامشخص"}</option>)}
              </select>
              {availablePurchaseOrders.length === 0 && <span className="mt-2 block text-[11px] text-amber-700">سفارش خریدِ دارای اقلام متصل به فهرست کالاها پیدا نشد.</span>}
            </label>}
            {editingId && linkedEditingReceipt?.order_id && <div className="sm:col-span-2 rounded-xl bg-blue-50 p-3 text-xs leading-6 text-blue-800">این رسید به سفارش خرید {purchaseOrders.find((order) => order.id === linkedEditingReceipt.order_id)?.order_number ?? ""} متصل است؛ ارتباط آن حفظ می‌شود.</div>}
            <label className="text-xs font-semibold text-slate-600 sm:col-span-2">کالا یا مواد اولیه
              <select value={itemId} disabled={!!editingId} onChange={(e) => {
                const selected = items.find((item) => item.id === e.target.value);
                setItemId(selected?.id ?? "");
                if (selected) setUnit(selected.unit);
              }} className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm disabled:bg-slate-100">
                <option value="">{editingId ? "کالای رسید" : receiptMode === "purchase" ? "انتخاب کالا از سفارش خرید" : "انتخاب کالا از فهرست مرکزی"}</option>
                {(editingId || receiptMode === "manual" ? items : purchaseReceiptItems.filter((row) => row.remaining > 0).map((row) => ({ id: row.itemId, name: row.name, unit: row.unit }))).map((item) => <option key={item.id} value={item.id}>{item.name} ({item.unit})</option>)}
              </select>
              {!editingId && receiptMode === "manual" && <Link href="/items" className="mt-2 inline-block text-[11px] font-semibold text-blue-700">کالای موردنظر در فهرست نیست؟ افزودن کالا ←</Link>}
              {!editingId && receiptMode === "purchase" && itemId && (() => { const selected = purchaseReceiptItems.find((row) => row.itemId === itemId); return selected ? <div className="mt-2 rounded-lg bg-blue-50 p-2 text-[11px] leading-6 text-blue-800">سفارش: {faNumber(selected.ordered)} {selected.unit} · قبلاً تحویل‌شده: {faNumber(selected.received)} {selected.unit} · مانده: <b>{faNumber(selected.remaining)} {selected.unit}</b></div> : null; })()}
            </label>
             <label className="text-xs font-semibold text-slate-600">مقدار ورودی
              <input required inputMode="decimal" value={quantity} onChange={(e) => setQuantity(e.target.value)} placeholder="مثلاً ۲۰" className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-3 text-sm outline-none focus:border-blue-500" />
            </label>
            <label className="text-xs font-semibold text-slate-600">واحد
              <input readOnly value={unit} className="mt-2 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-sm text-slate-600" />
            </label>
            <label className="text-xs font-semibold text-slate-600">تاریخ ورود
              <JalaliDatePicker value={receiptDate} onChange={setReceiptDate} />
            </label>
            <label className="text-xs font-semibold text-slate-600 sm:col-span-2">توضیحات (اختیاری)
              <textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="مثلاً شماره فاکتور یا توضیح تحویل" className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-3 text-sm outline-none focus:border-blue-500" />
            </label>
            <div className="flex flex-wrap gap-2 sm:col-span-2">
              <button type="submit" disabled={saving} className="rounded-xl bg-[#2871ca] px-5 py-3 text-xs font-bold text-white disabled:opacity-50">{saving ? "در حال ذخیره..." : editingId ? "ذخیره تغییرات" : "ثبت ورود کالا"}</button>
              <button type="button" onClick={() => { resetForm(); setShowForm(false); }} className="rounded-xl border border-slate-200 px-5 py-3 text-xs font-semibold text-slate-600">انصراف</button>
            </div>
          </form>
        </section>}

        {error && <p role="alert" className="mt-4 rounded-xl bg-red-50 p-3 text-xs leading-6 text-red-700">{error}</p>}
        {message && <p role="status" className="mt-4 rounded-xl bg-emerald-50 p-3 text-xs leading-6 text-emerald-700">{message}</p>}

        <section className="mt-5 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
          <div className="flex items-center justify-between gap-3"><div><h2 className="text-sm font-black">موجودی فعلی</h2><p className="mt-1 text-[11px] text-slate-400">پس از محاسبه ورودها و حواله‌های خروج</p></div><span className="rounded-full bg-blue-50 px-3 py-1 text-[11px] font-bold text-blue-700">{balances.length.toLocaleString("fa-IR")} کالا</span></div>
          {loading ? <p className="py-8 text-center text-xs text-slate-400">در حال دریافت موجودی...</p> : balances.length === 0 ? <p className="py-8 text-center text-xs text-slate-400">هنوز ورودی برای کالاها ثبت نشده است.</p> : <div className="mt-3 divide-y divide-slate-100">{balances.map((item) => <div key={item.id} className="flex items-center justify-between gap-3 py-3"><span className="text-sm font-semibold">{item.name}</span><span className="text-sm font-black text-[#173452]">{faNumber(item.balance)} <span className="text-xs font-normal text-slate-500">{item.unit}</span></span></div>)}</div>}
        </section>

        <section className="mt-5 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div><h2 className="text-sm font-black">انبارگردانی</h2><p className="mt-1 text-[11px] text-slate-400">ثبت موجودی واقعی و اصلاح اختلاف با موجودی کارنو</p></div>
            <button type="button" onClick={() => { setShowCountForm((v) => !v); setError(""); setMessage(""); }} className="rounded-xl bg-[#2871ca] px-4 py-2.5 text-xs font-bold text-white">{showCountForm ? "بستن فرم" : "+ ثبت انبارگردانی"}</button>
          </div>
          {showCountForm && <form onSubmit={saveStockCount} className="mt-4 grid gap-3 sm:grid-cols-2">
            <label className="text-xs font-semibold text-slate-600">انتخاب کالا
              <select required value={countItemId} onChange={(e) => setCountItemId(e.target.value)} className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm">
                <option value="">انتخاب کالا</option>
                {items.map((item) => <option key={item.id} value={item.id}>{item.name} — موجودی کارنو: {faNumber(receipts.filter((row) => row.item_id === item.id).reduce((total, row) => { const inc = row.movement_type === "adjustment" && (row.notes ?? "").startsWith("__karno_count_increase__"); const dec = row.movement_type === "adjustment" && (row.notes ?? "").startsWith("__karno_count_decrease__"); const sign = row.movement_type === "receipt" || row.movement_type === "return" || inc ? 1 : row.movement_type === "consumption" || row.movement_type === "waste" || dec ? -1 : 0; return total + sign * Number(row.quantity); }, 0))} {item.unit}</option>)}
              </select>
            </label>
            <label className="text-xs font-semibold text-slate-600">موجودی واقعی شمارش‌شده
              <input required inputMode="decimal" value={countActual} onChange={(e) => setCountActual(e.target.value)} placeholder="مثلاً ۷" className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-3 text-sm" />
            </label>
            <label className="text-xs font-semibold text-slate-600 sm:col-span-2">توضیحات (اختیاری)
              <input value={countNotes} onChange={(e) => setCountNotes(e.target.value)} placeholder="مثلاً کسری هنگام شمارش" className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-3 text-sm" />
            </label>
            <div className="sm:col-span-2"><button disabled={saving} type="submit" className="rounded-xl bg-[#2871ca] px-5 py-3 text-xs font-bold text-white disabled:opacity-50">{saving ? "در حال ثبت..." : "ثبت و اصلاح موجودی"}</button></div>
          </form>}
        </section>
        <section className="mt-5 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div><h2 className="text-sm font-black">گردش کالا</h2><p className="mt-1 text-[11px] text-slate-400">هر کالا فقط یک‌بار نمایش داده می‌شود؛ برای دیدن تمام سوابق روی آن بزن.</p></div>
            {historyItemId && <button type="button" onClick={() => setHistoryItemId("")} className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600">بازگشت به فهرست کالاها</button>}
          </div>
          {loading ? <p className="py-8 text-center text-xs text-slate-400">در حال دریافت گردش کالا...</p> : movementItemSummaries.length === 0 ? <p className="py-8 text-center text-xs text-slate-400">گردشی برای نمایش ثبت نشده است.</p> : <div className="mt-3 divide-y divide-slate-100">
            {movementItemSummaries.map((item) => <div key={item.id}>
              <button type="button" onClick={() => setHistoryItemId((current) => current === item.id ? "" : item.id)} className={"flex w-full flex-wrap items-center justify-between gap-3 rounded-xl px-2 py-3 text-right transition " + (historyItemId === item.id ? "bg-blue-50" : "hover:bg-slate-50")}>
                <span className="min-w-0 flex-1"><span className="block text-sm font-bold text-slate-800">{item.name}</span><span className="mt-1 block text-[11px] text-slate-400">{faNumber(item.count)} سابقه ثبت‌شده</span></span>
                <span className="text-left"><span className="block text-sm font-black text-[#173452]">{faNumber(item.balance)} {item.unit}</span><span className="mt-1 block text-[10px] text-slate-400">موجودی فعلی · مشاهده سوابق ←</span></span>
              </button>
              {historyItemId === item.id && <div className="mb-3 rounded-xl border border-blue-100 bg-slate-50 px-3">
                <div className="border-b border-slate-200 py-3 text-xs font-black text-[#173452]">سوابق کامل {item.name}</div>
                {movementHistory.map((row) => <article key={row.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 py-3 last:border-0">
                  <div className="min-w-0 flex-1"><div className="text-xs font-bold text-slate-700">{row.movement_type === "adjustment" ? ((row.notes ?? "").startsWith("__karno_count_increase__") ? "افزایش موجودی (انبارگردانی)" : (row.notes ?? "").startsWith("__karno_count_decrease__") ? "کاهش موجودی (انبارگردانی)" : "اصلاح موجودی") : movementLabels[row.movement_type]}</div><div className="mt-1 text-[11px] text-slate-500">{new Intl.DateTimeFormat("fa-IR-u-ca-persian", { year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(row.occurred_at))} · {new Intl.DateTimeFormat("fa-IR", { hour: "2-digit", minute: "2-digit" }).format(new Date(row.occurred_at))}</div>{row.notes && <div className="mt-1 text-[11px] text-slate-400">{row.notes.replace(/^__karno_count_(increase|decrease)__\\s*/, "").trim() || "—"}</div>}</div>
                  <div className="flex flex-wrap items-center gap-2"><b className={"text-sm " + (row.movement_type === "receipt" || row.movement_type === "return" || (row.movement_type === "adjustment" && (row.notes ?? "").startsWith("__karno_count_increase__")) ? "text-emerald-700" : row.movement_type === "consumption" || row.movement_type === "waste" || (row.movement_type === "adjustment" && (row.notes ?? "").startsWith("__karno_count_decrease__")) ? "text-amber-700" : "text-slate-700")}>{row.movement_type === "receipt" || row.movement_type === "return" || (row.movement_type === "adjustment" && (row.notes ?? "").startsWith("__karno_count_increase__")) ? "+" : row.movement_type === "consumption" || row.movement_type === "waste" || (row.movement_type === "adjustment" && (row.notes ?? "").startsWith("__karno_count_decrease__")) ? "−" : ""}{faNumber(Number(row.quantity))} {row.unit}</b><button type="button" onClick={() => openMovementEdit(row)} className="rounded-lg border border-blue-200 bg-white px-3 py-2 text-[11px] font-semibold text-blue-700">ویرایش</button><button type="button" onClick={() => deleteMovement(row.id)} className="rounded-lg border border-red-200 bg-white px-3 py-2 text-[11px] font-semibold text-red-600">حذف</button></div>
                </article>)}
              </div>}
            </div>)}
          </div>}
        </section>

        <section className="mt-5 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-sm font-black">رسیدهای ورود انبار</h2><p className="mt-1 text-[11px] text-slate-400">{receipts.filter((row) => row.movement_type === "receipt").length.toLocaleString("fa-IR")} رسید ثبت‌شده</p></div><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="جست‌وجوی نام کالا یا توضیحات..." className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-xs outline-none focus:border-blue-500 sm:max-w-xs" /></div>
          {loading ? <p className="py-8 text-center text-xs text-slate-400">در حال دریافت رسیدها...</p> : filteredReceipts.length === 0 ? <p className="py-8 text-center text-xs text-slate-400">رسیدی برای نمایش وجود ندارد.</p> : <div className="mt-3 divide-y divide-slate-100">{filteredReceipts.map((row) => <article key={row.id} className="flex flex-wrap items-center justify-between gap-3 py-3"><div className="min-w-0"><div className="text-sm font-bold">{row.item_name}</div><div className="mt-1 text-xs text-slate-500">{faDate(row.occurred_at.slice(0, 10))} · {faNumber(Number(row.quantity))} {row.unit}</div>{row.notes && <p className="mt-1 text-xs text-slate-400">{row.notes}</p>}</div><div className="flex gap-2"><button type="button" onClick={() => setViewingReceipt(row)} className="rounded-lg border border-slate-200 px-3 py-2 text-[11px] font-semibold text-slate-700">نمایش</button><button type="button" onClick={() => editReceipt(row)} className="rounded-lg border border-blue-200 px-3 py-2 text-[11px] font-semibold text-blue-700">ویرایش</button><button type="button" onClick={() => deleteReceipt(row.id)} className="rounded-lg border border-red-200 px-3 py-2 text-[11px] font-semibold text-red-600">حذف</button></div></article>)}</div>}
        </section>

        {issues.length > 0 && <section className="mt-5 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
          <h2 className="text-sm font-black">حواله‌های خروج ثبت‌شده</h2>
          <p className="mt-1 text-[11px] text-slate-400">{issues.length.toLocaleString("fa-IR")} حواله خروج</p>
          <div className="mt-3 divide-y divide-slate-100">{issues.map((row) => <article key={row.id} className="flex flex-wrap items-center justify-between gap-3 py-3"><div><div className="text-sm font-bold">{row.item_name}</div><div className="mt-1 text-xs text-slate-500">{faDate(row.occurred_at.slice(0, 10))} · {faNumber(Number(row.quantity))} {row.unit}</div>{row.notes && <p className="mt-1 text-xs text-slate-400">{row.notes}</p>}</div><span className="rounded-lg bg-amber-50 px-3 py-2 text-[11px] font-semibold text-amber-700">خروج از انبار</span></article>)}</div>
        </section>}

        {editingMovement && <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/50 p-3">
          <section role="dialog" aria-modal="true" className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl">
            <div className="flex items-center justify-between gap-3"><h2 className="text-base font-black text-[#173452]">ویرایش گردش کالا</h2><button type="button" onClick={() => setEditingMovement(null)} className="rounded-lg px-2 py-1 text-slate-500">✕</button></div>
            <p className="mt-2 text-xs text-slate-500">{editingMovement.item_name} · {movementLabels[editingMovement.movement_type]}</p>
            <form onSubmit={saveMovementEdit} className="mt-4 space-y-3">
              <label className="block text-xs font-semibold text-slate-600">مقدار ({editingMovement.unit})<input required inputMode="decimal" value={movementEditQuantity} onChange={(e) => setMovementEditQuantity(e.target.value)} className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-3 text-sm" /></label>
              <label className="block text-xs font-semibold text-slate-600">تاریخ<JalaliDatePicker value={movementEditDate} onChange={setMovementEditDate} /></label>
              <label className="block text-xs font-semibold text-slate-600">توضیحات<input value={movementEditNotes} onChange={(e) => setMovementEditNotes(e.target.value)} className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-3 text-sm" /></label>
              <div className="flex gap-2 pt-2"><button disabled={saving} type="submit" className="rounded-xl bg-[#2871ca] px-5 py-3 text-xs font-bold text-white disabled:opacity-50">{saving ? "در حال ذخیره..." : "ذخیره تغییرات"}</button><button type="button" onClick={() => setEditingMovement(null)} className="rounded-xl border border-slate-200 px-4 py-3 text-xs font-semibold text-slate-600">انصراف</button></div>
            </form>
          </section>
        </div>}

        {viewingReceipt && <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 p-3" onClick={() => setViewingReceipt(null)}>
          <section role="dialog" aria-modal="true" aria-labelledby="receipt-details-title" onClick={(event) => event.stopPropagation()} className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl">
            <div className="flex items-center justify-between gap-3">
              <h2 id="receipt-details-title" className="text-base font-black text-[#173452]">جزئیات رسید ورود انبار</h2>
              <button type="button" onClick={() => setViewingReceipt(null)} className="rounded-lg px-2 py-1 text-slate-500">✕</button>
            </div>
            <div className="mt-4 space-y-3 text-sm">
              <div><span className="text-slate-500">کالا یا مواد اولیه: </span><b>{viewingReceipt.item_name}</b></div>
              <div><span className="text-slate-500">مقدار ورودی: </span><b>{faNumber(Number(viewingReceipt.quantity))} {viewingReceipt.unit}</b></div>
              <div><span className="text-slate-500">تاریخ ورود: </span><b>{faDate(viewingReceipt.occurred_at.slice(0, 10))}</b></div>
              <div><span className="text-slate-500">توضیحات: </span><b>{viewingReceipt.notes || "—"}</b></div>
            </div>
            <div className="mt-5 flex gap-2">
              <button type="button" onClick={() => { const row = viewingReceipt; setViewingReceipt(null); editReceipt(row); }} className="rounded-xl bg-[#2871ca] px-4 py-2.5 text-xs font-bold text-white">ویرایش رسید</button>
              <button type="button" onClick={() => setViewingReceipt(null)} className="rounded-xl border border-slate-200 px-4 py-2.5 text-xs font-semibold text-slate-600">بستن</button>
            </div>
          </section>
        </div>}
      </div>
    </main>
  );
}
