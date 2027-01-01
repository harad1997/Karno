"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { getActiveWorkspaceMembership } from "@/lib/workspace-context";
import Link from "next/link";
import { useParams } from "next/navigation";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

type Item = { id: string; name: string; unit: string };
type Movement = {
  id: string;
  item_id: string;
  order_id: string | null;
  quantity: number;
  unit: string;
  occurred_at: string;
  notes: string | null;
  movement_type: "receipt" | "consumption" | "adjustment" | "return" | "waste";
};

const numberFa = (value: number) => new Intl.NumberFormat("fa-IR", { maximumFractionDigits: 3 }).format(value || 0);
const dateFa = (value: string) => new Intl.DateTimeFormat("fa-IR-u-ca-persian", { year: "numeric", month: "long", day: "numeric" }).format(new Date(value));
const timeFa = (value: string) => new Intl.DateTimeFormat("fa-IR", { hour: "2-digit", minute: "2-digit" }).format(new Date(value));
const labels: Record<Movement["movement_type"], string> = {
  receipt: "ورود به انبار",
  consumption: "خروج از انبار",
  adjustment: "اصلاح موجودی",
  return: "برگشت به انبار",
  waste: "ضایعات",
};

function movementInfo(row: Movement) {
  const increase = row.movement_type === "adjustment" && (row.notes ?? "").startsWith("__karno_count_increase__");
  const decrease = row.movement_type === "adjustment" && (row.notes ?? "").startsWith("__karno_count_decrease__");
  const positive = row.movement_type === "receipt" || row.movement_type === "return" || increase;
  const negative = row.movement_type === "consumption" || row.movement_type === "waste" || decrease;
  const title = row.movement_type === "adjustment"
    ? increase ? "افزایش موجودی · انبارگردانی" : decrease ? "کاهش موجودی · انبارگردانی" : "اصلاح موجودی"
    : labels[row.movement_type];
  const note = (row.notes ?? "").replace(/^__karno_count_(?:increase|decrease)__\s*/, "").trim();
  return { positive, negative, title, note };
}

export default function ItemMovementHistoryPage() {
  const params = useParams<{ itemId: string }>();
  const itemId = params.itemId;
  const [workspaceId, setWorkspaceId] = useState("");
  const [item, setItem] = useState<Item | null>(null);
  const [movements, setMovements] = useState<Movement[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState<Movement | null>(null);
  const [editQuantity, setEditQuantity] = useState("");
  const [editNotes, setEditNotes] = useState("");
  const [saving, setSaving] = useState(false);

  const loadHistory = useCallback(async () => {
    setLoading(true);
    setError("");
    const supabase = getSupabaseBrowserClient();
    if (!supabase) { setError("اتصال پایگاه داده تنظیم نشده است."); setLoading(false); return; }
    const { data: userData, error: userError } = await supabase.auth.getUser();
    if (userError || !userData.user) { setError("برای مشاهده گردش کالا ابتدا وارد حساب کاربری شو."); setLoading(false); return; }
    const { data: memberships, error: memberError } = await getActiveWorkspaceMembership(supabase, userData.user.id);
    const currentWorkspace = memberships?.[0]?.workspace_id;
    if (memberError || !currentWorkspace) { setError("اطلاعات کارگاه دریافت نشد."); setLoading(false); return; }
    setWorkspaceId(currentWorkspace);
    const [{ data: itemData, error: itemError }, { data: movementData, error: movementError }] = await Promise.all([
      supabase.from("items").select("id, name, unit").eq("id", itemId).eq("workspace_id", currentWorkspace).maybeSingle(),
      supabase.from("stock_movements").select("id, item_id, order_id, quantity, unit, occurred_at, notes, movement_type").eq("workspace_id", currentWorkspace).eq("item_id", itemId).order("occurred_at", { ascending: false }),
    ]);
    if (itemError || !itemData) { setError("کالای موردنظر پیدا نشد یا دسترسی به آن وجود ندارد."); setLoading(false); return; }
    if (movementError) { setError("دریافت سوابق گردش کالا انجام نشد: " + movementError.message); setLoading(false); return; }
    setItem(itemData as Item);
    setMovements((movementData ?? []) as Movement[]);
    setLoading(false);
  }, [itemId]);

  useEffect(() => { loadHistory(); }, [loadHistory]);

  const totals = useMemo(() => movements.reduce((result, row) => {
    const info = movementInfo(row);
    if (info.positive) result.incoming += Number(row.quantity);
    if (info.negative) result.outgoing += Number(row.quantity);
    return result;
  }, { incoming: 0, outgoing: 0 }), [movements]);
  const balance = totals.incoming - totals.outgoing;

  async function saveEdit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editing) return;
    const amount = Number(editQuantity.replace(/,/g, "").replace(/[۰-۹]/g, d => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d))).replace(/[٠-٩]/g, d => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))));
    if (!Number.isFinite(amount) || amount <= 0) { setError("مقدار باید بیشتر از صفر باشد."); return; }
    const supabase = getSupabaseBrowserClient();
    if (!supabase || !workspaceId) return;
    if (editing.movement_type === "receipt" && editing.order_id) {
      const [{ data: lines, error: linesError }, { data: other, error: otherError }] = await Promise.all([
        supabase.from("order_lines").select("quantity").eq("order_id", editing.order_id).eq("item_id", editing.item_id),
        supabase.from("stock_movements").select("quantity").eq("workspace_id", workspaceId).eq("order_id", editing.order_id).eq("item_id", editing.item_id).eq("movement_type", "receipt").neq("id", editing.id),
      ]);
      if (linesError || otherError) { setError("بررسی مانده سفارش خرید انجام نشد."); return; }
      const ordered = (lines ?? []).reduce((sum, row) => sum + Number(row.quantity), 0);
      const received = (other ?? []).reduce((sum, row) => sum + Number(row.quantity), 0);
      const remaining = Math.max(0, ordered - received);
      if (amount > remaining) { setError("مقدار از مانده سفارش خرید بیشتر است. حداکثر مقدار مجاز: " + numberFa(remaining)); return; }
    }
    const marker = editing.movement_type === "adjustment" ? ((editing.notes ?? "").startsWith("__karno_count_increase__") ? "__karno_count_increase__" : (editing.notes ?? "").startsWith("__karno_count_decrease__") ? "__karno_count_decrease__" : "") : "";
    const cleanNotes = editNotes.trim();
    const notes = marker ? marker + (cleanNotes ? " " + cleanNotes : "") : cleanNotes || null;
    setSaving(true);
    const { error: updateError } = await supabase.from("stock_movements").update({ quantity: amount, notes }).eq("id", editing.id).eq("workspace_id", workspaceId);
    if (updateError) { setError("ویرایش گردش کالا انجام نشد: " + updateError.message); setSaving(false); return; }
    setEditing(null);
    await loadHistory();
    setSaving(false);
  }

  async function deleteMovement(row: Movement) {
    const info = movementInfo(row);
    const warning = row.order_id && row.movement_type === "receipt"
      ? "این رسید به سفارش خرید متصل است. با حذف آن، موجودی انبار و مقدار تحویل‌شده سفارش خرید هر دو کاهش می‌یابند. حذف شود؟"
      : "این سابقه گردش حذف شود؟ موجودی کالا بر اساس سوابق باقی‌مانده دوباره محاسبه می‌شود.";
    if (!window.confirm(warning)) return;
    const supabase = getSupabaseBrowserClient();
    if (!supabase || !workspaceId) return;
    const { error: deleteError } = await supabase.from("stock_movements").delete().eq("id", row.id).eq("workspace_id", workspaceId);
    if (deleteError) { setError("حذف سابقه انجام نشد: " + deleteError.message); return; }
    await loadHistory();
  }

  return <main dir="rtl" className="min-h-screen bg-[#f3f6fb] px-3 py-5 text-[#26364b] sm:px-6 sm:py-7">
    <div className="mx-auto max-w-4xl">
      <Link href="/inventory" className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-bold text-[#2871ca] shadow-sm transition hover:border-blue-200 hover:bg-blue-50">→ بازگشت به انبار</Link>
      {loading ? <div className="mt-5 rounded-3xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-400">در حال دریافت گردش کالا...</div> : error ? <div role="alert" className="mt-5 rounded-2xl border border-red-100 bg-red-50 p-5 text-sm text-red-700">{error}</div> : item && <>
        <section className="relative mt-5 overflow-hidden rounded-3xl bg-gradient-to-br from-[#102d4c] via-[#17466f] to-[#2871ca] p-5 text-white shadow-lg sm:p-7">
          <div className="absolute -left-10 -top-14 h-44 w-44 rounded-full border-[24px] border-white/5" />
          <div className="relative">
            <div className="flex items-center gap-2 text-xs font-semibold text-blue-100"><span className="rounded-lg bg-white/10 px-2.5 py-1.5">انبار</span><span>گردش تفصیلی کالا</span></div>
            <h1 className="mt-4 text-2xl font-black sm:text-3xl">{item.name}</h1>
            <p className="mt-2 text-xs text-blue-100">گزارش کامل ورود، خروج، برگشت و اصلاح موجودی</p>
            <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-2xl border border-white/10 bg-white/10 p-3"><div className="text-[10px] text-blue-100">موجودی فعلی</div><div className="mt-2 text-xl font-black">{numberFa(balance)} <small className="text-xs font-medium">{item.unit}</small></div></div>
              <div className="rounded-2xl border border-white/10 bg-white/10 p-3"><div className="text-[10px] text-blue-100">مجموع ورود و برگشت</div><div className="mt-2 text-lg font-black text-emerald-200">{numberFa(totals.incoming)} <small className="text-xs">{item.unit}</small></div></div>
              <div className="rounded-2xl border border-white/10 bg-white/10 p-3"><div className="text-[10px] text-blue-100">مجموع خروج و کسری</div><div className="mt-2 text-lg font-black text-amber-200">{numberFa(totals.outgoing)} <small className="text-xs">{item.unit}</small></div></div>
              <div className="rounded-2xl border border-white/10 bg-white/10 p-3"><div className="text-[10px] text-blue-100">تعداد سوابق</div><div className="mt-2 text-xl font-black">{numberFa(movements.length)} <small className="text-xs font-medium">مورد</small></div></div>
            </div>
          </div>
        </section>

        <section className="mt-5 rounded-3xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
          <div className="flex flex-wrap items-end justify-between gap-2 border-b border-slate-100 pb-4">
            <div><h2 className="text-base font-black text-[#173452]">ریز گردش کالا</h2><p className="mt-1 text-[11px] text-slate-400">سوابق به ترتیب جدیدترین تاریخ و ساعت</p></div>
            <span className="rounded-full bg-blue-50 px-3 py-1.5 text-[11px] font-bold text-blue-700">{numberFa(movements.length)} سابقه</span>
          </div>
          {movements.length === 0 ? <p className="py-12 text-center text-sm text-slate-400">هنوز هیچ گردش ثبت‌شده‌ای برای این کالا وجود ندارد.</p> : <div className="relative mt-4">
            <div className="absolute bottom-5 right-[17px] top-5 w-px bg-slate-200" />
            <div className="space-y-3">
              {movements.map((row) => {
                const info = movementInfo(row);
                return <article key={row.id} className="relative rounded-2xl border border-slate-100 bg-white p-4 pr-11 shadow-sm transition hover:border-blue-100 hover:shadow-md">
                  <span className={"absolute right-2.5 top-5 flex h-4 w-4 items-center justify-center rounded-full ring-4 ring-white " + (info.positive ? "bg-emerald-500" : info.negative ? "bg-amber-500" : "bg-slate-400")} />
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1"><h3 className="text-sm font-black text-[#173452]">{info.title}</h3><p className="mt-1 text-[11px] text-slate-400">{dateFa(row.occurred_at)} <span className="mx-1">·</span> ساعت {timeFa(row.occurred_at)}</p>{info.note && <p className="mt-2 rounded-lg bg-slate-50 p-2 text-xs leading-6 text-slate-600">{info.note}</p>}</div>
                    <div className="flex items-center gap-2"><strong className={"rounded-xl px-3 py-2 text-sm font-black " + (info.positive ? "bg-emerald-50 text-emerald-700" : info.negative ? "bg-amber-50 text-amber-700" : "bg-slate-100 text-slate-700")}>{info.positive ? "+" : info.negative ? "−" : ""}{numberFa(Number(row.quantity))} {row.unit}</strong><button type="button" onClick={() => { setEditing(row); setEditQuantity(String(row.quantity)); setEditNotes(info.note); setError(""); }} className="rounded-lg border border-blue-100 px-2.5 py-2 text-[10px] font-semibold text-blue-700 hover:bg-blue-50">ویرایش</button><button type="button" onClick={() => deleteMovement(row)} className="rounded-lg border border-red-100 px-2.5 py-2 text-[10px] font-semibold text-red-600 hover:bg-red-50">حذف</button></div>
                  </div>
                </article>;
              })}
            </div>
          </div>}
        </section>
      </>}
      {editing && <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/50 p-3">
        <section role="dialog" aria-modal="true" className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl">
          <div className="flex items-center justify-between gap-3"><h2 className="text-base font-black text-[#173452]">ویرایش سابقه گردش</h2><button type="button" onClick={() => setEditing(null)} className="rounded-lg px-2 py-1 text-slate-500">✕</button></div>
          <p className="mt-2 text-xs text-slate-500">{movementInfo(editing).title} · {dateFa(editing.occurred_at)}، ساعت {timeFa(editing.occurred_at)}</p>
          <form onSubmit={saveEdit} className="mt-4 space-y-3">
            <label className="block text-xs font-semibold text-slate-600">مقدار ({editing.unit})<input required inputMode="decimal" value={editQuantity} onChange={e => setEditQuantity(e.target.value)} className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-3 text-sm" /></label>
            <label className="block text-xs font-semibold text-slate-600">توضیحات<input value={editNotes} onChange={e => setEditNotes(e.target.value)} className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-3 text-sm" /></label>
            <p className="text-[11px] text-slate-400">تاریخ و ساعت این سابقه بدون تغییر باقی می‌ماند.</p>
            <div className="flex gap-2"><button disabled={saving} type="submit" className="rounded-xl bg-[#2871ca] px-5 py-3 text-xs font-bold text-white disabled:opacity-50">{saving ? "در حال ذخیره..." : "ذخیره تغییرات"}</button><button type="button" onClick={() => setEditing(null)} className="rounded-xl border border-slate-200 px-4 py-3 text-xs font-semibold text-slate-600">انصراف</button></div>
          </form>
        </section>
      </div>}
    </div>
  </main>;
}
