"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { getActiveWorkspaceMembership } from "@/lib/workspace-context";
import Link from "next/link";
import { useParams } from "next/navigation";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

type Order = { id: string; order_number: string; order_date: string; contact_id: string | null; customer_name: string };
type OrderLine = { id: string; description: string; quantity: number; unit: string; width_mm: number | null; height_mm: number | null; product_color: string | null };
type Item = { id: string; name: string; unit: string; item_type: string };
type Movement = { id: string; order_line_id: string | null; order_id: string | null; item_id: string; quantity: number; occurred_at: string; movement_type: "receipt" | "consumption" | "adjustment" | "return" | "waste"; notes: string | null };
type ReceiptPrice = { item_id: string; occurred_at: string; quantity: number; unitCost: number };
type MaterialRow = { key: number; itemId: string; consumed: string; waste: string; notes: string };
type DoorProfile = { name: string; quantity: string; unitPrice: string; color: string };
type DoorGlass = { key: number; group: string; type: string; area: string; unitPrice: string };
type DoorCostDetails = { model: "لولایی"; profiles: DoorProfile[]; glasses: DoorGlass[]; hardwareType: string; hardwarePrice: string };
const doorProfileNames = ["پروفیل قاب (فریم)", "پروفیل میانی (مولیون)", "پروفیل بازشو درب (سش درب)", "زهوار", "پانل", "کانکتور پروفیل میانی (مولیون)"];
const doorGlassGroups = ["دوجداره ۱۸ میلی‌متر", "دوجداره ۲۰ میلی‌متر", "دوجداره ۲۲ میلی‌متر", "دوجداره ۲۴ میلی‌متر", "سه‌جداره ۳۴ میلی‌متر", "سه‌جداره ۴۴ میلی‌متر"];
const doorGlassTypes: Record<string, string[]> = {
  "دوجداره ۱۸ میلی‌متر": ["ساده ۴ + ۱۰ + ساده ۴", "ساده ۴ + ۱۰ + رفلکس دودی ۴", "ساده ۴ + ۱۰ + رفلکس نقره‌ای ۴", "ساده ۴ + ۱۰ + رفلکس طلایی ۴", "ساده ۴ + ۱۰ + برنز ۴", "ساده ۴ + ۱۰ + سوپر سیلور ۴", "آینه ۴ + آینه ۴", "مشجر ۴ + آینه ۴", "مشجر ۴ + مشجر ۴", "ساتینا ۴ + ساتینا ۴", "ساده ۴ + دکراتیو + مشجر ۴", "ساده ۴ + دکراتیو + آینه ۴"],
  "سه‌جداره ۳۴ میلی‌متر": ["ساده ۴ + دکراتیو + آینه ۴ + مشجر ۴", "ساده ۴ + دکراتیو + آینه ۴ + آینه ۴", "ساده ۴ + دکراتیو + ساتینا ۴ + ساتینا ۴"]
};
const doorHardwareTypes = ["درب سرویس", "درب قفل‌دار دو زبانه", "درب کشویی", "درب بالکنی", "درب آکاردئونی"];
const emptyDoorCost = (color = "سفید", prices: Record<string, number> = {}): DoorCostDetails => ({ model: "لولایی", profiles: doorProfileNames.map(name => ({ name, quantity: "", unitPrice: prices["profile|" + name + "|" + color] ? formatMoneyInput(String(prices["profile|" + name + "|" + color])) : "", color })), glasses: [], hardwareType: "درب سرویس", hardwarePrice: prices["hardware|درب سرویس"] ? formatMoneyInput(String(prices["hardware|درب سرویس"])) : "" });
const formatMoneyInput = (value: string) => {
  const digits = value.replace(/[۰-۹]/g, d => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d))).replace(/[٠-٩]/g, d => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace(/[^0-9]/g, "");
  return digits ? new Intl.NumberFormat("fa-IR").format(Number(digits)) : "";
};

const normalizeNumber = (value: string) => value
  .replace(/[۰-۹]/g, d => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
  .replace(/[٠-٩]/g, d => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
  .replace(/٬/g, "").replace(/,/g, "").replace(/٫/g, ".").trim();
const numeric = (value: string) => Number(normalizeNumber(value));
const fa = (value: number) => new Intl.NumberFormat("fa-IR", { maximumFractionDigits: 3 }).format(value || 0);
const dateFa = (value: string) => new Intl.DateTimeFormat("fa-IR-u-ca-persian", { year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(value + "T00:00:00"));

function movementSign(row: Movement) {
  if (row.movement_type === "receipt" || row.movement_type === "return") return 1;
  if (row.movement_type === "consumption" || row.movement_type === "waste") return -1;
  if (row.movement_type === "adjustment" && (row.notes ?? "").startsWith("__karno_count_increase__")) return 1;
  if (row.movement_type === "adjustment" && (row.notes ?? "").startsWith("__karno_count_decrease__")) return -1;
  return 0;
}

export default function OrderConsumptionPage() {
  const params = useParams<{ orderId: string }>();
  const orderId = params.orderId;
  const [workspaceId, setWorkspaceId] = useState("");
  const [order, setOrder] = useState<Order | null>(null);
  const [lines, setLines] = useState<OrderLine[]>([]);
  const [items, setItems] = useState<Item[]>([]);
  const [movements, setMovements] = useState<Movement[]>([]);
  const [receiptPrices, setReceiptPrices] = useState<ReceiptPrice[]>([]);
  const [materials, setMaterials] = useState<Record<string, MaterialRow[]>>({});
  const [doorCosts, setDoorCosts] = useState<Record<string, DoorCostDetails>>({});
  const [componentPrices, setComponentPrices] = useState<Record<string, number>>({});
  const [expandedMaterials, setExpandedMaterials] = useState<Record<string, number[]>>({});
  const [paymentReceived, setPaymentReceived] = useState(false);
  const [loading, setLoading] = useState(true);
  const [savingLineId, setSavingLineId] = useState("");
  const [nextKey, setNextKey] = useState(1);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");
    const supabase = getSupabaseBrowserClient();
    if (!supabase) { setError("اتصال پایگاه داده تنظیم نشده است."); setLoading(false); return; }
    const { data: userData, error: userError } = await supabase.auth.getUser();
    if (userError || !userData.user) { setError("برای ثبت مصرف مواد ابتدا وارد حساب کاربری شو."); setLoading(false); return; }
    const { data: memberships, error: membershipError } = await getActiveWorkspaceMembership(supabase, userData.user.id);
    const currentWorkspaceId = memberships?.[0]?.workspace_id;
    if (membershipError || !currentWorkspaceId) { setError("اطلاعات کارگاه دریافت نشد."); setLoading(false); return; }
    setWorkspaceId(currentWorkspaceId);

    const [{ data: orderData, error: orderError }, { data: lineData, error: lineError },
      { data: itemData, error: itemError }, { data: movementData, error: movementError },
      { data: paymentData, error: paymentError }, { data: doorCostData, error: doorCostError }] = await Promise.all([
      supabase.from("orders").select("id, order_number, order_date, contact_id").eq("id", orderId)
        .eq("workspace_id", currentWorkspaceId).eq("order_type", "sale").maybeSingle(),
      supabase.from("order_lines").select("id, description, quantity, unit, width_mm, height_mm, product_color").eq("order_id", orderId).order("created_at"),
      supabase.from("items").select("id, name, unit, item_type").eq("workspace_id", currentWorkspaceId).eq("is_active", true).order("name"),
      supabase.from("stock_movements").select("id, order_line_id, order_id, item_id, quantity, occurred_at, movement_type, notes")
        .eq("workspace_id", currentWorkspaceId),
      supabase.from("payments").select("id").eq("workspace_id", currentWorkspaceId).eq("order_id", orderId)
        .eq("direction", "received").limit(1),
      supabase.from("order_line_costs").select("order_line_id, details").eq("workspace_id", currentWorkspaceId).eq("order_id", orderId),
    ]);
    if (orderError || !orderData) { setError("سفارش فروش پیدا نشد یا دسترسی به آن وجود ندارد."); setLoading(false); return; }
    if (lineError || itemError || movementError || paymentError || doorCostError) {
      setError("دریافت اطلاعات مصرف مواد انجام نشد: " + (lineError?.message ?? itemError?.message ?? movementError?.message ?? paymentError?.message ?? doorCostError?.message));
      setLoading(false); return;
    }
    const { data: customer } = orderData.contact_id
      ? await supabase.from("contacts").select("name").eq("id", orderData.contact_id).eq("workspace_id", currentWorkspaceId).maybeSingle()
      : { data: null };
    setOrder({ ...orderData, customer_name: customer?.name ?? "مشتری حذف‌شده" } as Order);
    setLines((lineData ?? []) as OrderLine[]);
    setItems((itemData ?? []) as Item[]);
    const movementRows = (movementData ?? []) as Movement[];
    setMovements(movementRows);
    const { data: purchaseOrders } = await supabase.from("orders").select("id").eq("workspace_id", currentWorkspaceId).eq("order_type", "purchase").neq("status", "cancelled");
    const purchaseIds = (purchaseOrders ?? []).map(row => row.id);
    let priced: ReceiptPrice[] = [];
    if (purchaseIds.length) {
      const { data: purchaseLines } = await supabase.from("order_lines").select("order_id, item_id, quantity, unit_price").in("order_id", purchaseIds).not("item_id", "is", null);
      const purchaseLineGroups = new Map<string, { quantity: number; unit_price: number }[]>();
      (purchaseLines ?? []).forEach(row => {
        const key = row.order_id + ":" + row.item_id;
        purchaseLineGroups.set(key, [...(purchaseLineGroups.get(key) ?? []), { quantity: Number(row.quantity), unit_price: Number(row.unit_price) }]);
      });
      priced = movementRows.filter(row => row.movement_type === "receipt" && row.order_id && purchaseIds.includes(row.order_id)).map(row => {
        const matched = purchaseLineGroups.get(row.order_id + ":" + row.item_id) ?? [];
        const qty = matched.reduce((sum, line) => sum + line.quantity, 0);
        const value = matched.reduce((sum, line) => sum + line.quantity * line.unit_price, 0);
        return { item_id: row.item_id, occurred_at: row.occurred_at, quantity: Number(row.quantity), unitCost: qty > 0 ? value / qty : 0 };
      }).filter(row => row.unitCost > 0);
    }
    setReceiptPrices(priced);
    setPaymentReceived((paymentData ?? []).length > 0);
    const { data: priceRows, error: priceError } = await supabase.from("component_prices").select("component_type, component_key, variant, price").eq("workspace_id", currentWorkspaceId);
    if (priceError) { setError("دریافت قیمت مشخصات اجزا انجام نشد: " + priceError.message); setLoading(false); return; }
    const priceMap: Record<string, number> = {};
    (priceRows ?? []).forEach(row => {
      const key = row.component_type === "profile" ? "profile|" + row.component_key + "|" + row.variant : row.component_type + "|" + row.component_key;
      priceMap[key] = Number(row.price);
    });
    setComponentPrices(priceMap);
    const savedDoorCosts: Record<string, DoorCostDetails> = {};
    ((doorCostData ?? []) as { order_line_id: string; details: Partial<DoorCostDetails> | null }[]).forEach(row => {
      const details = row.details;
      const fallback = emptyDoorCost();
      if (!details || details.model !== "لولایی") { savedDoorCosts[row.order_line_id] = fallback; return; }
      savedDoorCosts[row.order_line_id] = {
        model: "لولایی",
        profiles: doorProfileNames.map(name => {
          const saved = details.profiles?.find(profile => profile.name === name);
          const color = saved?.color ?? ((lineData ?? []).find((line: OrderLine) => line.id === row.order_line_id)?.product_color ?? "سفید");
          return { name, quantity: saved?.quantity ?? "", unitPrice: saved?.unitPrice ?? (priceMap["profile|" + name + "|" + color] ? formatMoneyInput(String(priceMap["profile|" + name + "|" + color])) : ""), color };
        }),
        glasses: (details.glasses ?? []).map((glass, index) => ({ key: index + 1, group: glass.group ?? "", type: glass.type ?? "", area: glass.area ?? "", unitPrice: glass.unitPrice ?? "" })),
        hardwareType: details.hardwareType ?? "درب سرویس",
        hardwarePrice: details.hardwarePrice ?? "",
      };
    });
    ((lineData ?? []) as OrderLine[]).forEach(line => {
      if (!savedDoorCosts[line.id] && /درب\s*UPVC|درب سرویس/i.test(line.description)) savedDoorCosts[line.id] = emptyDoorCost(line.product_color ?? "سفید", priceMap);
    });
    setDoorCosts(savedDoorCosts);

    const grouped: Record<string, MaterialRow[]> = {};
    let key = 1;
    (lineData ?? []).forEach((line: OrderLine) => {
      const byItem = new Map<string, { consumed: number; waste: number; notes: string }>();
      movementRows.filter(row => row.order_line_id === line.id && (row.movement_type === "consumption" || row.movement_type === "waste"))
        .forEach(row => {
          const current = byItem.get(row.item_id) ?? { consumed: 0, waste: 0, notes: "" };
          if (row.movement_type === "consumption") current.consumed += Number(row.quantity);
          if (row.movement_type === "waste") current.waste += Number(row.quantity);
          const note = (row.notes ?? "").split(" · ").slice(1).join(" · ").trim();
          if (note) current.notes = note;
          byItem.set(row.item_id, current);
        });
      grouped[line.id] = [...byItem.entries()].map(([itemId, value]) => ({
        key: key++, itemId, consumed: value.consumed ? String(value.consumed) : "",
        waste: value.waste ? String(value.waste) : "", notes: value.notes,
      }));
    });
    setMaterials(grouped);
    setExpandedMaterials({});
    setNextKey(key + 100);
    setLoading(false);
  }, [orderId]);

  useEffect(() => { loadData(); }, [loadData]);

  const balances = useMemo(() => {
    const result = new Map<string, number>();
    movements.forEach(row => result.set(row.item_id, (result.get(row.item_id) ?? 0) + movementSign(row) * Number(row.quantity)));
    return result;
  }, [movements]);

  function availableFor(lineId: string, itemId: string) {
    const ownUsage = movements.filter(row => row.order_line_id === lineId && row.item_id === itemId &&
      (row.movement_type === "consumption" || row.movement_type === "waste"))
      .reduce((sum, row) => sum + Number(row.quantity), 0);
    return (balances.get(itemId) ?? 0) + ownUsage;
  }

  function updateDoorProfile(lineId: string, index: number, field: "quantity", value: string) {
    setDoorCosts(current => { const base = current[lineId] ?? emptyDoorCost(lines.find(line => line.id === lineId)?.product_color ?? "سفید", componentPrices); return { ...current, [lineId]: { ...base, profiles: base.profiles.map((profile, i) => i === index ? { ...profile, quantity: value } : profile) } }; });
  }
  function addDoorGlass(lineId: string) {
    setDoorCosts(current => { const base = current[lineId] ?? emptyDoorCost(lines.find(line => line.id === lineId)?.product_color ?? "سفید", componentPrices); return { ...current, [lineId]: { ...base, glasses: [...base.glasses, { key: nextKey, group: doorGlassGroups[0], type: "", area: "", unitPrice: "" }] } }; });
    setNextKey(value => value + 1);
  }
  function updateDoorGlass(lineId: string, key: number, field: "group" | "type" | "area", value: string) {
    setDoorCosts(current => { const base = current[lineId] ?? emptyDoorCost(lines.find(line => line.id === lineId)?.product_color ?? "سفید", componentPrices); return { ...current, [lineId]: { ...base, glasses: base.glasses.map(glass => {
      if (glass.key !== key) return glass;
      const next = { ...glass, [field]: value };
      if (field === "group") { next.type = ""; next.unitPrice = ""; }
      if (field === "type") { const price = componentPrices["glass|" + next.group + " | " + next.type] ?? 0; next.unitPrice = price > 0 ? formatMoneyInput(String(price)) : ""; }
      return next;
    }) } }; });
  }
  function removeDoorGlass(lineId: string, key: number) {
    setDoorCosts(current => { const base = current[lineId] ?? emptyDoorCost(lines.find(line => line.id === lineId)?.product_color ?? "سفید", componentPrices); return { ...current, [lineId]: { ...base, glasses: base.glasses.filter(glass => glass.key !== key) } }; });
  }
  async function saveDoorCost(line: OrderLine) {
    setError(""); setMessage("");
    const details = doorCosts[line.id] ?? emptyDoorCost(line.product_color ?? "سفید", componentPrices);
    for (const profile of details.profiles) {
      if ((profile.quantity.trim() === "") !== (profile.unitPrice.trim() === "")) { setError("برای هر پروفیل، مقدار مصرف و قیمت هر متر را با هم وارد کن."); return; }
      if (profile.quantity.trim() && (!Number.isFinite(numeric(profile.quantity)) || numeric(profile.quantity) < 0)) { setError("مقدار مصرف پروفیل باید عدد معتبر و صفر یا بیشتر باشد."); return; }
    }
    for (const glass of details.glasses) {
      const hasAny = !!(glass.group || glass.type || glass.area || glass.unitPrice);
      if (hasAny && (!glass.group || !glass.area.trim() || !glass.unitPrice.trim())) { setError("برای هر ردیف شیشه، گروه، اندازه و قیمت هر مترمربع را کامل کن."); return; }
      if (hasAny && (doorGlassTypes[glass.group]?.length ?? 0) > 0 && !glass.type) { setError("نوع شیشه را برای گروه انتخاب‌شده مشخص کن."); return; }
      if (glass.area.trim() && (!Number.isFinite(numeric(glass.area)) || numeric(glass.area) <= 0)) { setError("اندازه شیشه باید عددی بزرگ‌تر از صفر باشد."); return; }
    }
    if (details.hardwarePrice.trim() && (!Number.isFinite(numeric(details.hardwarePrice)) || numeric(details.hardwarePrice) < 0)) { setError("قیمت ست یراق معتبر نیست."); return; }
    const cleanDetails = { model: "لولایی", profiles: details.profiles.map(p => ({ name: p.name, color: p.color, quantity: p.quantity.trim(), unitPrice: p.unitPrice.trim() })), glasses: details.glasses.map(g => ({ group: g.group, type: g.type, area: g.area.trim(), unitPrice: g.unitPrice.trim() })), hardwareType: details.hardwareType, hardwarePrice: details.hardwarePrice.trim() };
    const profilesTotal = details.profiles.reduce((sum, p) => sum + numeric(p.quantity || "0") * numeric(p.unitPrice || "0"), 0);
    const glassesTotal = details.glasses.reduce((sum, g) => sum + numeric(g.area || "0") * numeric(g.unitPrice || "0"), 0);
    const totalCost = profilesTotal + glassesTotal + numeric(details.hardwarePrice || "0");
    const hasAnyCost = details.profiles.some(p => p.quantity.trim() && p.unitPrice.trim()) || details.glasses.some(g => g.area.trim() && g.unitPrice.trim()) || numeric(details.hardwarePrice || "0") > 0;
    if (!hasAnyCost) { setError("برای ثبت بهای درب، دست‌کم مقدار و قیمت یک ماده یا قیمت ست یراق را وارد کن."); return; }
    const supabase = getSupabaseBrowserClient();
    if (!supabase || !workspaceId || !order) { setError("اتصال پایگاه داده یا اطلاعات سفارش در دسترس نیست."); return; }
    setSavingLineId(line.id);
    const { error: saveError } = await supabase.from("order_line_costs").upsert({ workspace_id: workspaceId, order_id: order.id, order_line_id: line.id, details: cleanDetails, total_cost: totalCost, updated_at: new Date().toISOString() }, { onConflict: "order_line_id" });
    if (saveError) { setError("ذخیره بهای مواد درب انجام نشد: " + saveError.message); setSavingLineId(""); return; }
    setMessage("مشخصات و بهای مواد «" + line.description + "» ذخیره شد. موجودی انبار در این فرم تغییر نمی‌کند.");
    await loadData(); setSavingLineId("");
  }
  async function deleteDoorCost(line: OrderLine) {
    if (!window.confirm("اطلاعات پروفیل، شیشه و یراق این درب حذف شود؟")) return;
    const supabase = getSupabaseBrowserClient();
    if (!supabase) { setError("اتصال پایگاه داده در دسترس نیست."); return; }
    setSavingLineId(line.id);
    const { error: deleteError } = await supabase.from("order_line_costs").delete().eq("order_line_id", line.id).eq("workspace_id", workspaceId);
    if (deleteError) { setError("حذف اطلاعات بهای درب انجام نشد: " + deleteError.message); setSavingLineId(""); return; }
    setDoorCosts(current => ({ ...current, [line.id]: emptyDoorCost(line.product_color ?? "سفید", componentPrices) })); setMessage("اطلاعات بهای مواد این درب حذف شد."); setSavingLineId("");
  }

  function addMaterial(lineId: string) {
    setMaterials(current => ({ ...current, [lineId]: [{ key: nextKey, itemId: "", consumed: "", waste: "", notes: "" }, ...(current[lineId] ?? [])] }));
    setExpandedMaterials(current => ({ ...current, [lineId]: [nextKey, ...(current[lineId] ?? [])] }));
    setNextKey(value => value + 1);
  }

  function toggleMaterial(lineId: string, key: number) {
    setExpandedMaterials(current => {
      const open = current[lineId] ?? [];
      return { ...current, [lineId]: open.includes(key) ? open.filter(value => value !== key) : [...open, key] };
    });
  }

  function updateMaterial(lineId: string, key: number, field: keyof Omit<MaterialRow, "key">, value: string) {
    setMaterials(current => ({ ...current, [lineId]: (current[lineId] ?? []).map(row => row.key === key ? { ...row, [field]: value } : row) }));
  }

  function removeMaterial(lineId: string, key: number) {
    setMaterials(current => ({ ...current, [lineId]: (current[lineId] ?? []).filter(row => row.key !== key) }));
    setExpandedMaterials(current => ({ ...current, [lineId]: (current[lineId] ?? []).filter(value => value !== key) }));
  }

  async function deleteMaterials(line: OrderLine) {
    if (!window.confirm("تمام مصرف‌ها و ضایعات ثبت‌شده برای «" + line.description + "» حذف شوند؟ موجودی انبار به همان میزان برمی‌گردد.")) return;
    setError(""); setMessage("");
    const supabase = getSupabaseBrowserClient();
    if (!supabase || !workspaceId) { setError("اتصال پایگاه داده یا کارگاه در دسترس نیست."); return; }
    setSavingLineId(line.id);
    const { error: deleteError } = await supabase.rpc("save_order_line_materials", {
      p_order_line_id: line.id,
      p_materials: [],
    });
    if (deleteError) {
      setError("حذف مصرف مواد انجام نشد: " + deleteError.message);
      setSavingLineId("");
      return;
    }
    setMessage("ثبت مصرف «" + line.description + "» حذف شد و موجودی انبار برگشت داده شد.");
    await loadData();
    setSavingLineId("");
  }

  async function saveMaterials(line: OrderLine) {
    setError(""); setMessage("");
    const rows = materials[line.id] ?? [];
    const selected = rows.filter(row => row.itemId);
    if (rows.some(row => !row.itemId && (numeric(row.consumed) > 0 || numeric(row.waste) > 0))) {
      setError("برای ردیفی که مقدار مصرف یا ضایعات دارد، ابتدا کالا را انتخاب کن."); return;
    }
    if (rows.some(row => row.consumed.trim() && (!Number.isFinite(numeric(row.consumed)) || numeric(row.consumed) < 0) ||
      row.waste.trim() && (!Number.isFinite(numeric(row.waste)) || numeric(row.waste) < 0))) {
      setError("مقدار مصرف و ضایعات باید عدد معتبر و صفر یا بیشتر باشد."); return;
    }
    if (new Set(selected.map(row => row.itemId)).size !== selected.length) {
      setError("یک کالا را برای هر محصول فقط یک‌بار اضافه کن؛ مقدارها را در همان ردیف جمع بزن."); return;
    }
    const payload = selected.map(row => ({
      item_id: row.itemId,
      consumed: numeric(row.consumed || "0"),
      waste: numeric(row.waste || "0"),
      notes: row.notes.trim(),
    }));
    const hasPreviousUsage = movements.some(row => row.order_line_id === line.id &&
      (row.movement_type === "consumption" || row.movement_type === "waste"));
    if (payload.length === 0 && hasPreviousUsage &&
      !window.confirm("همه سوابق مصرف و ضایعات این محصول حذف شوند و موجودی انبار به همان میزان برگردد؟")) return;
    if (payload.some(row => row.consumed + row.waste <= 0)) {
      setError("برای هر کالای انتخاب‌شده، مقدار مصرف یا ضایعات را وارد کن."); return;
    }
    for (const row of payload) {
      const available = availableFor(line.id, row.item_id);
      if (row.consumed + row.waste > available) {
        const item = items.find(entry => entry.id === row.item_id);
        setError("موجودی «" + (item?.name ?? "کالا") + "» کافی نیست. موجودی قابل استفاده: " + fa(available) + " " + (item?.unit ?? ""));
        return;
      }
    }
    const supabase = getSupabaseBrowserClient();
    if (!supabase || !workspaceId) { setError("اتصال پایگاه داده یا کارگاه در دسترس نیست."); return; }
    setSavingLineId(line.id);
    const { error: saveError } = await supabase.rpc("save_order_line_materials", {
      p_order_line_id: line.id,
      p_materials: payload,
    });
    if (saveError) {
      setError("ثبت مصرف مواد انجام نشد: " + saveError.message);
      setSavingLineId("");
      return;
    }
    setMessage("مصرف مواد «" + line.description + "» ثبت شد و موجودی انبار به‌روزرسانی شد.");
    await loadData();
    setSavingLineId("");
  }

  return <main dir="rtl" className="min-h-screen bg-[#f3f5f9] px-3 py-5 text-[#26364b] sm:px-6 sm:py-7">
    <div className="mx-auto max-w-4xl">
      <Link href="/orders" className="inline-flex rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-bold text-[#2871ca] shadow-sm">← بازگشت به سفارش‌های فروش</Link>
      {loading ? <div className="mt-5 rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-400">در حال دریافت اطلاعات سفارش...</div> : error && !order ? <div role="alert" className="mt-5 rounded-2xl bg-red-50 p-5 text-sm text-red-700">{error}</div> : order && <>
        <section className="mt-5 rounded-3xl bg-gradient-to-br from-[#102d4c] via-[#17466f] to-[#2871ca] p-5 text-white shadow-lg sm:p-7">
          <div className="text-xs font-semibold text-blue-100">ثبت مصرف مواد اولیه و ضایعات</div>
          <h1 className="mt-3 text-2xl font-black">{order.order_number}</h1>
          <div className="mt-2 text-sm text-blue-100">{order.customer_name} · تاریخ سفارش {dateFa(order.order_date)}</div>
          <div className="mt-4 rounded-xl border border-white/15 bg-white/10 p-3 text-xs leading-6">
            {paymentReceived ? "پیش‌پرداخت یا دریافت وجه برای این سفارش ثبت شده است؛ امکان ثبت مصرف مواد فعال است." : "برای فعال شدن ثبت مصرف، ابتدا در بخش مالی یک دریافت وجه ثبت کن و آن را به همین سفارش متصل کن."}
          </div>
        </section>

        {!paymentReceived && <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-6 text-amber-800">ثبت مصرف هنوز فعال نیست؛ پس از ثبت دریافت وجه مرتبط با این سفارش، این صفحه را دوباره باز یا تازه‌سازی کن.</div>}

        <div className="mt-5 space-y-4">
          {lines.map((line, index) => {
            const rows = materials[line.id] ?? [];
            const hasSavedUsage = movements.some(row => row.order_line_id === line.id &&
              (row.movement_type === "consumption" || row.movement_type === "waste"));
            const regularMaterialTotal = rows.reduce((total, row) => {
              if (!row.itemId) return total;
              const usage = numeric(row.consumed || "0") + numeric(row.waste || "0");
              if (usage <= 0) return total;
              const itemReceipts = receiptPrices.filter(receipt => receipt.item_id === row.itemId);
              const qty = itemReceipts.reduce((sum, receipt) => sum + receipt.quantity, 0);
              const value = itemReceipts.reduce((sum, receipt) => sum + receipt.quantity * receipt.unitCost, 0);
              return total + (qty > 0 ? usage * value / qty : 0);
            }, 0);
            const isUpvcDoor = /درب\s*UPVC|درب سرویس/i.test(line.description);
            const door = doorCosts[line.id] ?? emptyDoorCost(line.product_color ?? "سفید", componentPrices);
            const profilesTotal = door.profiles.reduce((sum, p) => sum + numeric(p.quantity || "0") * numeric(p.unitPrice || "0"), 0);
            const glassesTotal = door.glasses.reduce((sum, g) => sum + numeric(g.area || "0") * numeric(g.unitPrice || "0"), 0);
            const doorTotal = profilesTotal + glassesTotal + numeric(door.hardwarePrice || "0");
            const hasSavedDoorCost = !!doorCosts[line.id];
            return <>{isUpvcDoor && <details key={line.id} className="group rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
              <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3 [&::-webkit-details-marker]:hidden"><div><div className="text-[11px] font-semibold text-slate-400">محصول {fa(index + 1)} · مدل فعلی</div><h2 className="mt-1 text-base font-black text-[#173452]">{line.description} · {line.product_color ?? "رنگ نامشخص"}</h2><p className="mt-1 text-xs text-slate-500">تعداد سفارش: {fa(Number(line.quantity))} {line.unit}</p></div><span className="flex items-center gap-2 rounded-full bg-blue-50 px-3 py-2 text-[11px] font-bold text-blue-700"><span className="text-right"><span className="block">جمع کل مواد: {fa(doorTotal)} تومان</span><span className="mt-0.5 block text-[10px] font-medium text-blue-600">محاسبه بهای مواد</span></span><span className="transition-transform group-open:rotate-180">⌄</span></span></summary>
              <div className="mt-4 rounded-xl border border-blue-100 bg-blue-50/60 p-3"><div className="text-sm font-black text-[#173452]">۱. پروفیل</div><p className="mt-1 text-[11px] text-slate-500">مقدار مصرف را وارد کن؛ قیمت هر متر به‌صورت خودکار از مشخصات اجزا خوانده می‌شود.</p><div className="mt-3 space-y-2">
                {door.profiles.map((profile, i) => <div key={profile.name} className="rounded-xl border border-slate-200 bg-white p-3"><div className="mb-2 text-xs font-bold text-[#173452]">{fa(i + 1)}. {profile.name}</div><div className="grid grid-cols-2 gap-2"><label className="text-[11px] font-semibold text-slate-500">{profile.name.startsWith("کانکتور") ? "تعداد مصرف (عدد)" : "مقدار مصرف (متر)"}<input inputMode="decimal" value={profile.quantity} onChange={e => updateDoorProfile(line.id, i, "quantity", e.target.value)} placeholder="مثلاً ۶٫۵" className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm" /></label><label className="text-[11px] font-semibold text-slate-500">قیمت هر متر (تومان)<input readOnly value={profile.unitPrice} placeholder="قیمت در مشخصات اجزا ثبت نشده" className="mt-1.5 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm" /></label></div><div className="mt-2 text-left text-[11px] font-bold text-slate-600">هزینه این گزینه: {fa(numeric(profile.quantity || "0") * numeric(profile.unitPrice || "0"))} تومان</div></div>)}
              </div><div className="mt-3 text-left text-xs font-black text-[#173452]">جمع پروفیل: {fa(profilesTotal)} تومان</div></div>
              <div className="mt-4 rounded-xl border border-slate-200 p-3"><div className="flex items-center justify-between gap-2"><div><div className="text-sm font-black text-[#173452]">۲. شیشه</div><p className="mt-1 text-[11px] text-slate-500">برای شیشه درب و کتیبه، هرکدام یک ردیف جدا اضافه کن.</p></div><button type="button" onClick={() => addDoorGlass(line.id)} className="rounded-lg border border-blue-200 px-3 py-2 text-xs font-bold text-blue-700">+ افزودن شیشه</button></div>
                {door.glasses.length === 0 ? <p className="py-5 text-center text-xs text-slate-400">هنوز ردیف شیشه‌ای اضافه نشده است.</p> : <div className="mt-3 space-y-3">{door.glasses.map((glass, i) => { const options = doorGlassTypes[glass.group] ?? []; return <div key={glass.key} className="rounded-xl border border-slate-200 bg-slate-50 p-3"><div className="mb-2 flex items-center justify-between"><b className="text-xs text-[#173452]">شیشه {fa(i + 1)}</b><button type="button" onClick={() => removeDoorGlass(line.id, glass.key)} className="text-[11px] font-bold text-red-600">حذف</button></div><label className="block text-[11px] font-semibold text-slate-500">گروه شیشه<select value={glass.group} onChange={e => updateDoorGlass(line.id, glass.key, "group", e.target.value)} className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-xs">{doorGlassGroups.map(group => <option key={group}>{group}</option>)}</select></label><label className="mt-2 block text-[11px] font-semibold text-slate-500">نوع شیشه<select disabled={!options.length} value={glass.type} onChange={e => updateDoorGlass(line.id, glass.key, "type", e.target.value)} className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-xs disabled:bg-slate-100"><option value="">{options.length ? "انتخاب نوع شیشه" : "نوع این گروه بعداً تعریف می‌شود"}</option>{options.map(type => <option key={type}>{type}</option>)}</select></label><div className="mt-2 grid grid-cols-2 gap-2"><label className="text-[11px] font-semibold text-slate-500">اندازه (مترمربع)<input inputMode="decimal" value={glass.area} onChange={e => updateDoorGlass(line.id, glass.key, "area", e.target.value)} placeholder="مثلاً ۰٫۷۵" className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm" /></label><label className="text-[11px] font-semibold text-slate-500">قیمت هر مترمربع (تومان)<input readOnly value={glass.unitPrice} placeholder="قیمت در مشخصات اجزا ثبت نشده" className="mt-1.5 w-full rounded-lg border border-slate-200 bg-slate-100 px-3 py-2.5 text-sm" /></label></div><div className="mt-2 text-left text-[11px] font-bold text-slate-600">هزینه این شیشه: {fa(numeric(glass.area || "0") * numeric(glass.unitPrice || "0"))} تومان</div></div>; })}</div>}
                <div className="mt-3 text-left text-xs font-black text-[#173452]">جمع شیشه: {fa(glassesTotal)} تومان</div></div>
              <div className="mt-4 rounded-xl border border-slate-200 p-3"><div className="text-sm font-black text-[#173452]">۳. یراق</div><p className="mt-1 text-[11px] text-slate-500">ست کامل یراق؛ قیمت آن به‌صورت خودکار از مشخصات اجزا خوانده می‌شود و به انبار ارتباطی ندارد.</p><label className="mt-3 block text-[11px] font-semibold text-slate-500">نوع یراق<select value={door.hardwareType} onChange={e => setDoorCosts(current => ({ ...current, [line.id]: { ...(current[line.id] ?? emptyDoorCost()), hardwareType: e.target.value, hardwarePrice: componentPrices["hardware|" + e.target.value] ? formatMoneyInput(String(componentPrices["hardware|" + e.target.value])) : "" } }))} className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm">{doorHardwareTypes.map(type => <option key={type}>{type}</option>)}</select></label><label className="mt-2 block text-[11px] font-semibold text-slate-500">قیمت کل ست یراق (تومان)<input readOnly value={door.hardwarePrice} placeholder="قیمت در مشخصات اجزا ثبت نشده" className="mt-1.5 w-full rounded-lg border border-slate-200 bg-slate-100 px-3 py-2.5 text-sm" /></label></div>
              <div className="mt-4 rounded-xl bg-[#edf4ff] p-4"><div className="text-xs font-bold text-[#173452]">جمع بهای مواد این درب</div><div className="mt-1 text-xl font-black text-[#173452]">{fa(doorTotal)} تومان</div><p className="mt-1 text-[10px] leading-5 text-slate-500">جمع پروفیل + شیشه + یک ست کامل یراق. این ثبت فعلاً بهای مواد را نگه می‌دارد و موجودی انبار را کم نمی‌کند.</p></div>
              <div className="mt-4 flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-3">{hasSavedDoorCost && <button type="button" disabled={!paymentReceived || savingLineId === line.id} onClick={() => deleteDoorCost(line)} className="rounded-xl border border-red-200 px-4 py-3 text-xs font-bold text-red-600 disabled:opacity-40">حذف اطلاعات</button>}<button type="button" disabled={!paymentReceived || savingLineId === line.id} onClick={() => saveDoorCost(line)} className="rounded-xl bg-[#2871ca] px-5 py-3 text-xs font-bold text-white disabled:opacity-40">{savingLineId === line.id ? "در حال ذخیره..." : hasSavedDoorCost ? "ذخیره ویرایش‌ها" : "ثبت بهای مواد درب"}</button></div>
            </details>}
            {!isUpvcDoor && <details key={line.id} className="group rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
              <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3 [&::-webkit-details-marker]:hidden">
                <div><div className="text-[11px] font-semibold text-slate-400">محصول {fa(index + 1)}</div><h2 className="mt-1 text-base font-black text-[#173452]">{line.description}{line.product_color ? " · " + line.product_color : ""}</h2>
                  <p className="mt-1 text-xs text-slate-500">تعداد سفارش: {fa(Number(line.quantity))} {line.unit}{line.width_mm || line.height_mm ? " · ابعاد: " + (line.width_mm ?? "—") + " × " + (line.height_mm ?? "—") + " میلی‌متر" : ""}</p>
                  <p className={hasSavedUsage ? "mt-2 text-xs font-bold text-emerald-700" : "mt-2 text-xs text-slate-400"}>{hasSavedUsage ? "مصرف مواد این محصول ثبت شده است؛ مقادیر زیر قابل مشاهده و ویرایش‌اند." : "هنوز مصرفی برای این محصول ثبت نشده است."}</p>
                </div>
                <span className="flex items-center gap-2 rounded-full bg-blue-50 px-3 py-2 text-[11px] font-bold text-blue-700"><span className="text-right"><span className="block">جمع کل مواد: {fa(regularMaterialTotal)} تومان</span><span className="mt-0.5 block text-[10px] font-medium text-blue-600">ثبت مواد و ضایعات</span></span><span className="transition-transform group-open:rotate-180">⌄</span></span>
              </summary>
              <div className="mt-3 flex justify-end"><button type="button" disabled={!paymentReceived} onClick={() => addMaterial(line.id)} className="rounded-xl border border-blue-200 px-3 py-2 text-xs font-bold text-blue-700 disabled:opacity-40">+ افزودن ماده</button></div>

              {rows.length === 0 ? <p className="py-6 text-center text-xs text-slate-400">هنوز ماده‌ای برای این محصول ثبت نشده است.</p> : <div className="mt-3 space-y-3">
                {rows.map(row => {
                  const item = items.find(entry => entry.id === row.itemId);
                  const expanded = (expandedMaterials[line.id] ?? []).includes(row.key);
                  if (!expanded) return <div key={row.key} className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5">
                    <div className="min-w-0">
                      <div className="truncate text-xs font-bold text-[#173452]">{item?.name ?? "ماده انتخاب‌نشده"}</div>
                      <div className="mt-1 text-[11px] text-slate-500">مصرف: {row.consumed ? fa(numeric(row.consumed)) : "۰"} · ضایعات: {row.waste ? fa(numeric(row.waste)) : "۰"} {item?.unit ?? ""}</div>
                    </div>
                    <button type="button" disabled={!paymentReceived} onClick={() => toggleMaterial(line.id, row.key)} className="shrink-0 rounded-lg border border-blue-200 bg-white px-3 py-2 text-[11px] font-bold text-blue-700 disabled:opacity-40">ویرایش</button>
                  </div>;
                  return <div key={row.key} className="rounded-xl border border-blue-200 bg-blue-50/40 p-3">
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold text-blue-700">ویرایش ماده</span>
                      <button type="button" onClick={() => toggleMaterial(line.id, row.key)} className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] text-slate-600">بستن</button>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <label className="flex-1 text-xs font-semibold text-slate-600">کالا یا ماده اولیه
                        <select disabled={!paymentReceived} value={row.itemId} onChange={event => updateMaterial(line.id, row.key, "itemId", event.target.value)} className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm">
                          <option value="">انتخاب از فهرست انبار</option>
                          {items.map(option => <option key={option.id} value={option.id}>{option.name} · {option.unit}</option>)}
                        </select>
                      </label>
                      <button type="button" disabled={!paymentReceived} onClick={() => removeMaterial(line.id, row.key)} className="mt-5 rounded-lg border border-red-100 px-2.5 py-2 text-[11px] text-red-600 disabled:opacity-40">حذف</button>
                    </div>
                    {item && <div className="mt-2 text-[11px] text-slate-500">موجودی قابل استفاده برای این محصول: <b className="text-[#173452]">{fa(availableFor(line.id, item.id))} {item.unit}</b></div>}
                    <div className="mt-3 grid grid-cols-2 gap-3">
                      <label className="text-xs font-semibold text-slate-600">مقدار مصرف ({item?.unit ?? "واحد"})<input disabled={!paymentReceived} inputMode="decimal" value={row.consumed} onChange={event => updateMaterial(line.id, row.key, "consumed", event.target.value)} placeholder="مثلاً ۱۲" className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm" /></label>
                      <label className="text-xs font-semibold text-slate-600">مقدار ضایعات ({item?.unit ?? "واحد"})<input disabled={!paymentReceived} inputMode="decimal" value={row.waste} onChange={event => updateMaterial(line.id, row.key, "waste", event.target.value)} placeholder="مثلاً ۱" className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm" /></label>
                    </div>
                    <label className="mt-3 block text-xs font-semibold text-slate-600">توضیحات (اختیاری)<input disabled={!paymentReceived} value={row.notes} onChange={event => updateMaterial(line.id, row.key, "notes", event.target.value)} placeholder="مثلاً پروفیل قاب سفید" className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm" /></label>
                  </div>;
                })}
              </div>}

              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                <span className="text-[11px] text-slate-400">مواد این محصول مستقل از سایر محصولات ذخیره می‌شود.</span>
                <div className="flex flex-wrap gap-2">
                  {hasSavedUsage && <button type="button" disabled={!paymentReceived || savingLineId === line.id} onClick={() => deleteMaterials(line)} className="rounded-xl border border-red-200 px-4 py-3 text-xs font-bold text-red-600 disabled:opacity-40">حذف ثبت مصرف</button>}
                  <button type="button" disabled={!paymentReceived || savingLineId === line.id} onClick={() => saveMaterials(line)} className="rounded-xl bg-[#2871ca] px-4 py-3 text-xs font-bold text-white disabled:opacity-40">
                    {savingLineId === line.id ? "در حال ثبت..." : hasSavedUsage ? "ذخیره ویرایش‌ها" : "ثبت مصرف این محصول"}
                  </button>
                </div>
              </div>
            </details>}</>;
          })}
          {lines.length === 0 && <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-400">این سفارش هنوز محصولی ندارد.</div>}
        </div>
      </>}
      {error && order && <p role="alert" className="mt-4 rounded-xl bg-red-50 p-3 text-xs leading-6 text-red-700">{error}</p>}
      {message && <p role="status" className="mt-4 rounded-xl bg-emerald-50 p-3 text-xs leading-6 text-emerald-700">{message}</p>}
    </div>
  </main>;
}
