"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { getActiveWorkspaceMembership } from "@/lib/workspace-context";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

type OrderRow = { id: string; order_number: string; order_type: "sale" | "purchase"; order_date: string; total: number; status: string | null; production_stage: string | null; contact_id: string | null };
type ContactRow = { id: string; name: string; address: string | null };
type PaymentRow = { id: string; direction: "received" | "paid"; amount: number; paid_at: string };
type MovementRow = { id: string; item_id: string; order_id: string | null; movement_type: string; quantity: number; occurred_at: string; notes: string | null };
type LineRow = { order_id: string; item_id: string | null; description: string; quantity: number; unit_price: number };
type ExpenseRow = { id: string; title: string; category: string; amount: number; occurred_at: string };
type DoorCostRow = { order_id: string; total_cost: number };

type Period = "day" | "week" | "month" | "quarter" | "year" | "custom";

const faMoney = (value: number) => new Intl.NumberFormat("fa-IR").format(Math.round(value || 0));
const faCount = (value: number) => new Intl.NumberFormat("fa-IR").format(value || 0);
const jalaliParts = (date: Date) => {
  const parts = new Intl.DateTimeFormat("en-US-u-ca-persian", { year: "numeric", month: "numeric", day: "numeric", timeZone: "UTC" }).formatToParts(date);
  return { year: Number(parts.find(p => p.type === "year")?.value), month: Number(parts.find(p => p.type === "month")?.value), day: Number(parts.find(p => p.type === "day")?.value) };
};
const jalaliToIso = (value: string) => {
  const match = value.match(/^(\\d{4})[\\/.-](\\d{1,2})[\\/.-](\\d{1,2})$/);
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
const isoToday = () => new Date().toISOString().slice(0, 10);
const jalaliDisplay = (iso: string) => iso ? new Intl.DateTimeFormat("fa-IR-u-ca-persian", { year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(iso + "T12:00:00Z")) : "—";

function JalaliPicker({ value, onChange, label }: { value: string; onChange: (value: string) => void; label: string }) {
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
  return <div className="relative">
    <label className="mb-1 block text-xs font-bold text-slate-500">{label}</label>
    <button type="button" onClick={() => setOpen(v => !v)} className="flex w-full items-center justify-between rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-bold text-[#173452]">
      <span>{jalaliDisplay(value)}</span><span className="text-blue-600">🗓️</span>
    </button>
    {open && <div className="absolute right-0 top-full z-50 mt-2 w-[min(19rem,calc(100vw-2.5rem))] rounded-2xl border border-slate-200 bg-white p-3 shadow-xl">
      <div className="mb-3 flex items-center justify-between"><button type="button" onClick={() => move(-1)} className="rounded-lg border px-3 py-1">‹</button><b className="text-sm">{["فروردین","اردیبهشت","خرداد","تیر","مرداد","شهریور","مهر","آبان","آذر","دی","بهمن","اسفند"][month - 1]} {year.toLocaleString("fa-IR")}</b><button type="button" onClick={() => move(1)} className="rounded-lg border px-3 py-1">›</button></div>
      <div className="grid grid-cols-7 gap-1 text-center text-[10px] text-slate-400">{["ش","ی","د","س","چ","پ","ج"].map(d => <span key={d}>{d}</span>)}</div>
      <div className="mt-2 grid grid-cols-7 gap-1 text-center">{cells.map((date, i) => date ? <button key={i} type="button" onClick={() => { onChange(date.toISOString().slice(0,10)); setOpen(false); }} className={"rounded-lg py-2 text-xs " + (value === date.toISOString().slice(0,10) ? "bg-[#2871ca] text-white" : "hover:bg-blue-50")}>{jalaliParts(date).day.toLocaleString("fa-IR")}</button> : <span key={i}/>)}</div>
      <div className="mt-3 flex justify-between border-t pt-2"><button type="button" onClick={() => { onChange(isoToday()); setOpen(false); }} className="text-xs text-blue-700">امروز</button><button type="button" onClick={() => setOpen(false)} className="text-xs text-slate-500">بستن</button></div>
    </div>}
  </div>;
}

const periodLabels: Record<Period, string> = { day: "روزانه", week: "هفتگی", month: "ماهانه", quarter: "فصلی", year: "سالانه", custom: "بازه دلخواه" };
function getPeriodRange(period: Period) {
  const today = isoToday();
  const now = new Date(today + "T12:00:00Z");
  const p = jalaliParts(now);
  if (period === "day") return { from: today, to: today };
  if (period === "week") {
    const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    start.setUTCDate(start.getUTCDate() - ((start.getUTCDay() + 1) % 7));
    return { from: start.toISOString().slice(0,10), to: today };
  }
  const month = period === "quarter" ? Math.floor((p.month - 1) / 3) * 3 + 1 : period === "year" ? 1 : p.month;
  return { from: jalaliToIso(p.year + "/" + month + "/1") ?? today, to: today };
}
function addressRegion(address: string | null) {
  if (!address?.trim()) return "شهر / روستا ثبت نشده";
  // در گزارش منطقه، کل مقدار فیلد آدرس به‌عنوان نام شهر یا روستا در نظر گرفته می‌شود.
  return address.trim().replace(/\\s+/g, " ");
}

export default function ReportsPage() {
  const [workspaceId, setWorkspaceId] = useState("");
  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [contacts, setContacts] = useState<ContactRow[]>([]);
  const [payments, setPayments] = useState<PaymentRow[]>([]);
  const [movements, setMovements] = useState<MovementRow[]>([]);
  const [lines, setLines] = useState<LineRow[]>([]);
  const [expenses, setExpenses] = useState<ExpenseRow[]>([]);
  const [doorCosts, setDoorCosts] = useState<DoorCostRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [period, setPeriod] = useState<Period>("month");
  const initialRange = getPeriodRange("month");
  const [fromDate, setFromDate] = useState(initialRange.from);
  const [toDate, setToDate] = useState(initialRange.to);

  const loadData = useCallback(async () => {
    setLoading(true); setError("");
    const supabase = getSupabaseBrowserClient();
    if (!supabase) { setError("اتصال پایگاه داده تنظیم نشده است."); setLoading(false); return; }
    const { data: userData, error: userError } = await supabase.auth.getUser();
    if (userError || !userData.user) { setError("برای مشاهده گزارش‌ها ابتدا وارد حساب کاربری شو."); setLoading(false); return; }
    const { data: memberships, error: memberError } = await getActiveWorkspaceMembership(supabase, userData.user.id);
    if (memberError || !memberships?.[0]?.workspace_id) { setError("اطلاعات کارگاه دریافت نشد: " + (memberError?.message ?? "کارگاهی برای این حساب پیدا نشد.")); setLoading(false); return; }
    const currentWorkspace = memberships[0].workspace_id;
    setWorkspaceId(currentWorkspace);
    const [orderResult, contactResult, paymentResult, movementResult, lineResult, expenseResult, doorCostResult] = await Promise.all([
      supabase.from("orders").select("id,order_number,order_type,order_date,total,status,production_stage,contact_id").eq("workspace_id", currentWorkspace).order("order_date", { ascending: false }),
      supabase.from("contacts").select("id,name,address").eq("workspace_id", currentWorkspace),
      supabase.from("payments").select("id,direction,amount,paid_at").eq("workspace_id", currentWorkspace).order("paid_at", { ascending: false }),
      supabase.from("stock_movements").select("id,item_id,order_id,movement_type,quantity,occurred_at,notes").eq("workspace_id", currentWorkspace).order("occurred_at", { ascending: false }),
      supabase.from("order_lines").select("order_id,item_id,description,quantity,unit_price"),
      supabase.from("expenses").select("id,title,category,amount,occurred_at").eq("workspace_id", currentWorkspace).order("occurred_at", { ascending: false }),
      supabase.from("order_line_costs").select("order_id,total_cost").eq("workspace_id", currentWorkspace),
    ]);
    const failed = orderResult.error || contactResult.error || paymentResult.error || movementResult.error || lineResult.error || expenseResult.error || doorCostResult.error;
    if (failed) { setError("دریافت اطلاعات گزارش‌ها انجام نشد: " + failed.message); setLoading(false); return; }
    setOrders((orderResult.data ?? []) as OrderRow[]);
    setContacts((contactResult.data ?? []) as ContactRow[]);
    setPayments((paymentResult.data ?? []) as PaymentRow[]);
    setMovements((movementResult.data ?? []) as MovementRow[]);
    setLines((lineResult.data ?? []) as LineRow[]);
    setExpenses((expenseResult.data ?? []) as ExpenseRow[]);
    setDoorCosts((doorCostResult.data ?? []) as DoorCostRow[]);
    setLoading(false);
  }, []);

  useEffect(() => { loadData(); }, [loadData]);

  const setPreset = (next: Period) => {
    setPeriod(next);
    if (next !== "custom") {
      const range = getPeriodRange(next);
      setFromDate(range.from); setToDate(range.to);
    }
  };

  const report = useMemo(() => {
    const contactMap = new Map(contacts.map(c => [c.id, c]));
    const activeOrders = orders.filter(o => o.status !== "cancelled");
    const inRange = (date: string) => !!date && date.slice(0,10) >= fromDate && date.slice(0,10) <= toDate;
    const sales = activeOrders.filter(o => o.order_type === "sale" && inRange(o.order_date));
    const purchases = activeOrders.filter(o => o.order_type === "purchase" && inRange(o.order_date));
    const periodPayments = payments.filter(p => inRange(p.paid_at));
    const periodMovements = movements.filter(m => inRange(m.occurred_at));
    const periodExpenses = expenses.filter(e => inRange(e.occurred_at));
    const expensesTotal = periodExpenses.reduce((sum, e) => sum + Number(e.amount), 0);
    const expenseCategories = [...periodExpenses.reduce((map, e) => map.set(e.category, (map.get(e.category) ?? 0) + Number(e.amount)), new Map<string, number>()).entries()].map(([name, amount]) => ({ name, amount })).sort((a, b) => b.amount - a.amount).slice(0, 5);
    const received = periodPayments.filter(p => p.direction === "received").reduce((s,p) => s + Number(p.amount), 0);
    const paid = periodPayments.filter(p => p.direction === "paid").reduce((s,p) => s + Number(p.amount), 0);
    const salesTotal = sales.reduce((s,o) => s + Number(o.total), 0);
    const purchaseTotal = purchases.reduce((s,o) => s + Number(o.total), 0);
    const regionMap = new Map<string, { count: number; total: number }>();
    sales.forEach(order => {
      const contact = order.contact_id ? contactMap.get(order.contact_id) : undefined;
      const region = addressRegion(contact?.address ?? null);
      const old = regionMap.get(region) ?? { count: 0, total: 0 };
      old.count += 1; old.total += Number(order.total); regionMap.set(region, old);
    });
    const regions = [...regionMap.entries()].map(([name, value]) => ({ name, ...value })).sort((a,b) => b.count - a.count || b.total - a.total).slice(0,6);
    const stages = new Map<string, number>();
    sales.forEach(o => { const stage = o.production_stage || "registered"; stages.set(stage, (stages.get(stage) ?? 0) + 1); });
    const stageNames: Record<string,string> = { registered:"ثبت سفارش", waiting_production:"در انتظار تولید", in_production:"در حال تولید", ready_for_installation:"آماده نصب", installing:"در حال نصب", delivered:"تحویل‌شده" };
    const lineMap = new Map<string, number>();
    const saleIds = new Set(sales.map(o => o.id));
    lines.filter(line => saleIds.has(line.order_id)).forEach(line => lineMap.set(line.description, (lineMap.get(line.description) ?? 0) + Number(line.quantity)));
    const topProducts = [...lineMap.entries()].map(([name, quantity]) => ({ name, quantity })).sort((a,b) => b.quantity - a.quantity).slice(0,5);
    const incoming = periodMovements.filter(m => m.movement_type === "receipt" || m.movement_type === "return").reduce((s,m) => s + Number(m.quantity),0);
    const outgoing = periodMovements.filter(m => m.movement_type === "consumption" || m.movement_type === "waste").reduce((s,m) => s + Number(m.quantity),0);
    const countAdjustments = periodMovements.filter(m => m.movement_type === "adjustment").length;
    const purchaseOrderIds = new Set(activeOrders.filter(o => o.order_type === "purchase").map(o => o.id));
    const purchaseLinesByOrderItem = new Map<string, LineRow[]>();
    lines.filter(line => line.item_id && purchaseOrderIds.has(line.order_id)).forEach(line => {
      const key = line.order_id + ":" + line.item_id;
      purchaseLinesByOrderItem.set(key, [...(purchaseLinesByOrderItem.get(key) ?? []), line]);
    });
    const allPricedReceipts = movements.filter(m => m.movement_type === "receipt" && m.order_id && purchaseOrderIds.has(m.order_id)).map(m => {
      const matched = purchaseLinesByOrderItem.get(m.order_id + ":" + m.item_id) ?? [];
      const orderedQty = matched.reduce((sum, line) => sum + Number(line.quantity), 0);
      const unitCost = orderedQty > 0 ? matched.reduce((sum, line) => sum + Number(line.quantity) * Number(line.unit_price), 0) / orderedQty : 0;
      return { ...m, unitCost };
    }).filter(m => m.unitCost > 0);
    const salesInRangeIds = new Set(sales.map(o => o.id));
    const orderMaterialCosts = new Map<string, number>();
    const manualDoorCosts = doorCosts.filter(row => salesInRangeIds.has(row.order_id));
    manualDoorCosts.forEach(row => orderMaterialCosts.set(row.order_id, (orderMaterialCosts.get(row.order_id) ?? 0) + Number(row.total_cost)));
    const orderUncostedCounts = new Map<string, number>();
    const orderConsumptionCounts = new Map<string, number>();
    manualDoorCosts.forEach(row => orderConsumptionCounts.set(row.order_id, (orderConsumptionCounts.get(row.order_id) ?? 0) + 1));
    let uncostedConsumptionCount = 0;
    const allSaleOrderIds = new Set(activeOrders.filter(o => o.order_type === "sale").map(o => o.id));
    // هزینه مواد سفارش‌های بازه بر اساس تمام حواله‌های متصل به همان سفارش محاسبه می‌شود؛
    // تاریخ مصرف ممکن است با تاریخ ثبت سفارش در دو بازه متفاوت باشد.
    const linkedConsumptions = movements.filter(m =>
      (m.movement_type === "consumption" || m.movement_type === "waste") &&
      m.order_id && allSaleOrderIds.has(m.order_id) && salesInRangeIds.has(m.order_id)
    );
    linkedConsumptions.forEach(consumption => {
      const orderId = consumption.order_id as string;
      orderConsumptionCounts.set(orderId, (orderConsumptionCounts.get(orderId) ?? 0) + 1);
      const priorReceipts = allPricedReceipts.filter(receipt =>
        receipt.item_id === consumption.item_id && receipt.occurred_at <= consumption.occurred_at
      );
      const qty = priorReceipts.reduce((sum, receipt) => sum + Number(receipt.quantity), 0);
      const value = priorReceipts.reduce((sum, receipt) => sum + Number(receipt.quantity) * receipt.unitCost, 0);
      if (!qty || !value) {
        uncostedConsumptionCount += 1;
        orderUncostedCounts.set(orderId, (orderUncostedCounts.get(orderId) ?? 0) + 1);
        return;
      }
      const cost = Number(consumption.quantity) * value / qty;
      orderMaterialCosts.set(orderId, (orderMaterialCosts.get(orderId) ?? 0) + cost);
    });
    const unlinkedConsumptionCount = periodMovements.filter(m =>
      (m.movement_type === "consumption" || m.movement_type === "waste") && !m.order_id
    ).length;
    const materialCostTotal = [...orderMaterialCosts.values()].reduce((sum, value) => sum + value, 0);
    const orderProfitRows = sales.map(order => {
      const materialCost = orderMaterialCosts.get(order.id) ?? 0;
      const missingCount = orderUncostedCounts.get(order.id) ?? 0;
      const usageCount = orderConsumptionCounts.get(order.id) ?? 0;
      return {
        orderNumber: order.order_number,
        revenue: Number(order.total),
        materialCost,
        grossAfterMaterials: Number(order.total) - materialCost,
        usageCount,
        missingCount,
        complete: usageCount > 0 && missingCount === 0,
      };
    }).sort((a,b) => b.revenue - a.revenue);
    return { sales, purchases, salesTotal, purchaseTotal, received, paid, expensesTotal, periodExpenses, expenseCategories, regions, stages: [...stages.entries()].map(([key,count])=>({name:stageNames[key] ?? key,count})), topProducts, incoming, outgoing, countAdjustments, periodPayments, periodMovements, materialCostTotal, orderProfitRows, uncostedConsumptionCount, unlinkedConsumptionCount };
  }, [orders, contacts, payments, movements, lines, expenses, doorCosts, fromDate, toDate]);

  const maxRegion = Math.max(1, ...report.regions.map(r => r.count));
  const periodDescription = fromDate === toDate ? jalaliDisplay(fromDate) : jalaliDisplay(fromDate) + " تا " + jalaliDisplay(toDate);

  return <main className="mx-auto max-w-7xl space-y-5 pb-10" dir="rtl">
    <div className="rounded-3xl bg-gradient-to-l from-[#102b49] via-[#173e68] to-[#2871ca] p-5 text-white shadow-lg sm:p-7">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div><div className="text-sm font-semibold text-blue-100">نمای کلی عملکرد کارگاه</div><h1 className="mt-1 text-2xl font-black sm:text-3xl">گزارش‌ها</h1><p className="mt-2 text-sm text-blue-100">خلاصه فروش، خرید، سفارش‌ها، مالی و انبار بر اساس اطلاعات ثبت‌شده</p></div>
        <button type="button" onClick={loadData} disabled={loading} className="rounded-xl border border-white/25 bg-white/10 px-4 py-2 text-sm font-bold transition hover:bg-white/20 disabled:opacity-50">{loading ? "در حال به‌روزرسانی..." : "↻ به‌روزرسانی گزارش‌ها"}</button>
      </div>
      <div className="mt-5 rounded-2xl border border-white/15 bg-white/10 p-3 text-sm"><span className="text-blue-100">بازه گزارش:</span> <b className="mr-1">{periodDescription}</b></div>
    </div>

    {error && <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">{error}</div>}

    <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="mb-3 flex items-center justify-between"><h2 className="font-black text-[#173452]">انتخاب بازه زمانی</h2><span className="text-xs text-slate-400">تاریخ‌ها شمسی هستند</span></div>
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
        {(["day","week","month","quarter","year","custom"] as Period[]).map(key => <button key={key} type="button" onClick={() => setPreset(key)} className={"rounded-xl px-2 py-2.5 text-xs font-bold transition sm:text-sm " + (period === key ? "bg-[#173e68] text-white shadow-sm" : "bg-slate-50 text-slate-600 hover:bg-blue-50")}>{periodLabels[key]}</button>)}
      </div>
      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
        <JalaliPicker label="از تاریخ" value={fromDate} onChange={v => { setFromDate(v); setPeriod("custom"); }} />
        <JalaliPicker label="تا تاریخ" value={toDate} onChange={v => { setToDate(v); setPeriod("custom"); }} />
      </div>
      {fromDate > toDate && <p className="mt-2 text-xs text-rose-600">تاریخ شروع نباید بعد از تاریخ پایان باشد.</p>}
    </section>

    {loading ? <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">در حال دریافت اطلاعات گزارش‌ها...</div> : <>
      <section>
        <div className="mb-3 flex items-center justify-between"><h2 className="font-black text-[#173452]">خلاصه سفارش‌ها و مبالغ</h2><span className="text-xs text-slate-400">{periodLabels[period]}</span></div>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Metric title="تعداد سفارش فروش" value={faCount(report.sales.length)} detail="سفارش‌های غیرلغوشده" icon="🧾" />
          <Metric title="مبلغ فروش ثبت‌شده" value={faMoney(report.salesTotal)} detail="تومان" icon="📈" />
          <Metric title="تعداد سفارش خرید" value={faCount(report.purchases.length)} detail="سفارش‌های غیرلغوشده" icon="🛒" />
          <Metric title="مبلغ خرید ثبت‌شده" value={faMoney(report.purchaseTotal)} detail="تومان" icon="📦" />
          <Metric title="هزینه‌های کارگاه" value={faMoney(report.expensesTotal)} detail={`${faCount(report.periodExpenses.length)} مورد · تومان`} icon="🧰" />
        </div>
      </section>

      <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <h2 className="font-black text-[#173452]">بهای مواد و سود اولیه سفارش‌ها</h2>
          <p className="mt-1 text-xs leading-6 text-slate-500">برای هر سفارش، مبلغ فروش منهای بهای مواد ثبت‌شده نمایش داده می‌شود. مواد درب از قیمت‌های دستی پروفیل، شیشه و ست یراق محاسبه می‌شوند؛ سایر مواد بر اساس میانگین قیمت خریدهای دارای رسید محاسبه می‌شوند.</p>
          <div className="mt-3 text-xl font-black text-[#173e68]">{faMoney(report.materialCostTotal)} <span className="text-xs font-semibold">تومان بهای مواد در سفارش‌های این بازه</span></div>
          {report.orderProfitRows.length ? <div className="mt-3 divide-y divide-slate-100">{report.orderProfitRows.map(row => <div key={row.orderNumber} className="py-3">
            <div className="flex items-center justify-between gap-2"><b className="text-sm text-[#173452]">{row.orderNumber}</b><span className={"rounded-lg px-2 py-1 text-[10px] font-bold " + (row.complete ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700")}>{row.complete ? "هزینه مواد ثبت شده" : row.usageCount === 0 ? "مصرف ثبت نشده" : "بهای برخی مواد نامشخص"}</span></div>
            <div className="mt-2 grid grid-cols-3 gap-2 text-[11px]"><div><div className="text-slate-400">مبلغ فروش</div><b className="mt-1 block text-slate-700">{faMoney(row.revenue)}</b></div><div><div className="text-slate-400">بهای مواد</div><b className="mt-1 block text-slate-700">{faMoney(row.materialCost)}</b></div><div><div className="text-slate-400">مانده پس از مواد</div><b className={"mt-1 block " + (row.grossAfterMaterials >= 0 ? "text-emerald-700" : "text-rose-700")}>{faMoney(row.grossAfterMaterials)}</b></div></div>
            {row.missingCount > 0 && <p className="mt-2 text-[10px] text-amber-700">بهای {faCount(row.missingCount)} ردیف مصرف/ضایعات قابل محاسبه نبود.</p>}
          </div>)}</div> : <Empty text="در این بازه سفارش فروشی ثبت نشده است." />}
          {(report.uncostedConsumptionCount > 0 || report.unlinkedConsumptionCount > 0) && <p className="mt-3 rounded-xl bg-amber-50 p-3 text-xs leading-5 text-amber-800">{faCount(report.uncostedConsumptionCount)} حواله متصل به سفارش، بهای خرید قابل محاسبه نداشتند؛ {faCount(report.unlinkedConsumptionCount)} حواله نیز به سفارش فروش متصل نیستند.</p>}
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <h2 className="font-black text-[#173452]">جزئیات هزینه‌های کارگاه</h2><p className="mt-1 text-xs text-slate-500">هزینه‌های ثبت‌شده در بازه انتخابی</p>
          {report.expenseCategories.length ? <div className="mt-3 divide-y divide-slate-100">{report.expenseCategories.map(item => <div key={item.name} className="flex items-center justify-between gap-3 py-3"><span className="text-sm font-semibold text-slate-700">{item.name}</span><b className="text-sm text-amber-700">{faMoney(item.amount)} تومان</b></div>)}</div> : <Empty text="در این بازه هزینه‌ای ثبت نشده است." />}
          <div className="mt-3 flex justify-between border-t pt-3 text-sm"><span className="text-slate-500">جمع هزینه‌ها</span><b className="text-amber-700">{faMoney(report.expensesTotal)} تومان</b></div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <h2 className="font-black text-[#173452]">بیشترین سفارش از کدام منطقه بوده؟</h2>
          <p className="mt-1 text-xs text-slate-500">بر اساس آدرس ثبت‌شده برای مشتریان سفارش‌های فروش</p>
          {report.regions.length ? <div className="mt-4 space-y-4">{report.regions.map((r,i) => <div key={r.name}>
            <div className="mb-1 flex items-center justify-between gap-2 text-sm"><span className="font-bold text-slate-700">{i+1}. {r.name}</span><span className="text-xs text-slate-500">{faCount(r.count)} سفارش</span></div>
            <div className="h-2.5 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-gradient-to-l from-[#2871ca] to-[#62a5ee]" style={{width: (r.count/maxRegion*100)+"%"}} /></div>
            <div className="mt-1 text-left text-[11px] text-slate-400">{faMoney(r.total)} تومان فروش</div>
          </div>)}</div> : <Empty text="در این بازه سفارش فروشی با آدرس مشتری ثبت نشده است." />}
          <p className="mt-4 border-t border-slate-100 pt-3 text-[11px] leading-5 text-slate-400">کل متن فیلد آدرس مشتری به‌عنوان نام شهر یا روستا در نظر گرفته می‌شود؛ بهتر است در این فیلد فقط نام شهر یا روستا ثبت شود.</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <h2 className="font-black text-[#173452]">وضعیت سفارش‌های فروش</h2><p className="mt-1 text-xs text-slate-500">تعداد سفارش‌ها در هر مرحله</p>
          {report.stages.length ? <div className="mt-4 space-y-3">{report.stages.map(s => <div key={s.name} className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2.5"><span className="text-sm font-semibold text-slate-700">{s.name}</span><b className="text-sm text-[#173e68]">{faCount(s.count)}</b></div>)}</div> : <Empty text="سفارشی در این بازه وجود ندارد." />}
        </div>
      </section>

      <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <h2 className="font-black text-[#173452]">گردش واقعی پول</h2><p className="mt-1 text-xs text-slate-500">بر اساس تراکنش‌های ثبت‌شده در بخش امور مالی</p>
          <div className="mt-4 grid grid-cols-2 gap-3"><div className="rounded-xl bg-emerald-50 p-3"><div className="text-xs text-emerald-700">دریافتی‌ها</div><div className="mt-1 text-lg font-black text-emerald-800">{faMoney(report.received)}</div><div className="text-[10px] text-emerald-700">تومان</div></div><div className="rounded-xl bg-rose-50 p-3"><div className="text-xs text-rose-700">پرداختی‌ها</div><div className="mt-1 text-lg font-black text-rose-800">{faMoney(report.paid)}</div><div className="text-[10px] text-rose-700">تومان</div></div></div>
          <div className="mt-3 flex justify-between border-t pt-3 text-sm"><span className="text-slate-500">خالص ورود و خروج وجه</span><b className={report.received-report.paid >= 0 ? "text-emerald-700" : "text-rose-700"}>{faMoney(report.received-report.paid)} تومان</b></div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <h2 className="font-black text-[#173452]">وضعیت گردش انبار</h2><p className="mt-1 text-xs text-slate-500">مجموع مقدار ثبت‌شده در بازه انتخابی</p>
          <div className="mt-4 grid grid-cols-2 gap-3"><div className="rounded-xl bg-blue-50 p-3"><div className="text-xs text-blue-700">ورود و برگشت</div><div className="mt-1 text-xl font-black text-blue-800">{faCount(report.incoming)}</div></div><div className="rounded-xl bg-orange-50 p-3"><div className="text-xs text-orange-700">مصرف و ضایعات</div><div className="mt-1 text-xl font-black text-orange-800">{faCount(report.outgoing)}</div></div></div>
          <div className="mt-3 flex justify-between border-t pt-3 text-sm"><span className="text-slate-500">تعداد اصلاحات / انبارگردانی</span><b className="text-[#173e68]">{faCount(report.countAdjustments)}</b></div>
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <h2 className="font-black text-[#173452]">پرفروش‌ترین اقلام سفارش‌ها</h2><p className="mt-1 text-xs text-slate-500">بر اساس تعداد ثبت‌شده در ردیف سفارش‌های فروش</p>
        {report.topProducts.length ? <div className="mt-3 divide-y divide-slate-100">{report.topProducts.map((item,i) => <div key={item.name} className="flex items-center justify-between gap-3 py-3"><div className="flex min-w-0 items-center gap-3"><span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-xs font-black text-blue-700">{faCount(i+1)}</span><span className="truncate text-sm font-semibold text-slate-700">{item.name}</span></div><b className="shrink-0 text-sm text-[#173e68]">{faCount(item.quantity)}</b></div>)}</div> : <Empty text="برای این بازه ردیف سفارش فروش ثبت نشده است." />}
      </section>
      <div className="rounded-xl bg-blue-50 px-4 py-3 text-xs leading-6 text-blue-800">توجه: بهای مواد درب از قیمت‌های دستی ثبت‌شده در مصرف مواد محاسبه می‌شود؛ بهای سایر محصولات بر اساس حواله‌های خروجی متصل به سفارش و رسید خرید قیمت‌دار محاسبه می‌شود. هزینه‌های جاری کارگاه جداگانه‌اند و هنوز دستمزد مستقیم و سایر هزینه‌های تولید در بهای تمام‌شده منظور نشده‌اند.</div>
    </>}
  </main>;
}

function Metric({ title, value, detail, icon }: { title: string; value: string; detail: string; icon: string }) {
  return <div className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm sm:p-4"><div className="flex items-center justify-between gap-2"><span className="text-xs font-bold text-slate-500">{title}</span><span className="text-xl">{icon}</span></div><div className="mt-2 break-words text-xl font-black text-[#173e68] sm:text-2xl">{value}</div><div className="mt-1 text-[11px] text-slate-400">{detail}</div></div>;
}
function Empty({ text }: { text: string }) { return <div className="mt-4 rounded-xl bg-slate-50 p-5 text-center text-sm text-slate-400">{text}</div>; }
