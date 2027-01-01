"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { getActiveWorkspaceMembership } from "@/lib/workspace-context";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

type PriceRow = { component_type: "profile" | "glass" | "hardware"; component_key: string; variant: string; unit: string; price: string };
type SavedPrice = { component_type: string; component_key: string; variant: string; unit: string; price: number };

const profileNames = ["پروفیل قاب (فریم)", "پروفیل میانی (مولیون)", "پروفیل بازشو درب (سش درب)", "زهوار", "پانل", "کانکتور پروفیل میانی (مولیون)"];
const colors = ["سفید", "مشکی", "لمینت"];
const glassGroups = [
  { group: "دوجداره ۱۸ میلی‌متر", types: ["ساده ۴ + ۱۰ + ساده ۴", "ساده ۴ + ۱۰ + رفلکس دودی ۴", "ساده ۴ + ۱۰ + رفلکس نقره‌ای ۴", "ساده ۴ + ۱۰ + رفلکس طلایی ۴", "ساده ۴ + ۱۰ + برنز ۴", "ساده ۴ + ۱۰ + سوپر سیلور ۴", "آینه ۴ + آینه ۴", "مشجر ۴ + آینه ۴", "مشجر ۴ + مشجر ۴", "ساتینا ۴ + ساتینا ۴", "ساده ۴ + دکراتیو + مشجر ۴", "ساده ۴ + دکراتیو + آینه ۴"] },
  { group: "سه‌جداره ۳۴ میلی‌متر", types: ["ساده ۴ + دکراتیو + آینه ۴ + مشجر ۴", "ساده ۴ + دکراتیو + آینه ۴ + آینه ۴", "ساده ۴ + دکراتیو + ساتینا ۴ + ساتینا ۴"] },
];
const hardwareTypes = ["درب سرویس", "درب قفل‌دار دو زبانه", "درب کشویی", "درب بالکنی", "درب آکاردئونی"];

const keyForGlass = (group: string, type: string) => group + " | " + type;
const emptyRows = (): PriceRow[] => [
  ...profileNames.flatMap(name => colors.map(color => ({ component_type: "profile" as const, component_key: name, variant: color, unit: name.startsWith("کانکتور") ? "عدد" : "متر", price: "" }))),
  ...glassGroups.flatMap(({ group, types }) => types.map(type => ({ component_type: "glass" as const, component_key: keyForGlass(group, type), variant: "", unit: "متر مربع", price: "" }))),
  ...hardwareTypes.map(type => ({ component_type: "hardware" as const, component_key: type, variant: "", unit: "ست کامل", price: "" })),
];
const digits = (value: string) => value.replace(/[۰-۹]/g, d => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d))).replace(/[٠-٩]/g, d => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)));
const plain = (value: string) => digits(value).replace(/[^0-9]/g, "");
const money = (value: string) => { const raw = plain(value); return raw ? new Intl.NumberFormat("fa-IR").format(Number(raw)) : ""; };
const fa = (value: number) => new Intl.NumberFormat("fa-IR").format(value || 0);

export default function ComponentPricesPage() {
  const [rows, setRows] = useState<PriceRow[]>(emptyRows);
  const [workspaceId, setWorkspaceId] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    setLoading(true); setError("");
    const supabase = getSupabaseBrowserClient();
    if (!supabase) { setError("اتصال پایگاه داده در دسترس نیست."); setLoading(false); return; }
    const { data: auth } = await supabase.auth.getUser();
    if (!auth.user) { setError("ابتدا وارد حساب کاربری شو."); setLoading(false); return; }
    const { data: membership, error: membershipError } = await getActiveWorkspaceMembership(supabase, auth.user.id);
    const wid = membership?.[0]?.workspace_id;
    if (membershipError || !wid) { setError("اطلاعات کارگاه پیدا نشد."); setLoading(false); return; }
    setWorkspaceId(wid);
    const { data, error: queryError } = await supabase.from("component_prices").select("component_type, component_key, variant, unit, price").eq("workspace_id", wid);
    if (queryError) { setError("دریافت فهرست قیمت‌ها انجام نشد: " + queryError.message); setLoading(false); return; }
    const saved = (data ?? []) as SavedPrice[];
    setRows(emptyRows().map(row => {
      const found = saved.find(item => item.component_type === row.component_type && item.component_key === row.component_key && item.variant === row.variant);
      return found ? { ...row, unit: found.unit, price: found.price > 0 ? money(String(found.price)) : "" } : row;
    }));
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  const updatePrice = (type: PriceRow["component_type"], key: string, variant: string, value: string) => {
    setRows(current => current.map(row => row.component_type === type && row.component_key === key && row.variant === variant ? { ...row, price: money(value) } : row));
  };

  async function saveAll() {
    setError(""); setMessage("");
    const supabase = getSupabaseBrowserClient();
    if (!supabase || !workspaceId) { setError("اتصال پایگاه داده یا اطلاعات کارگاه در دسترس نیست."); return; }
    setSaving(true);
    const payload = rows.map(row => ({ workspace_id: workspaceId, component_type: row.component_type, component_key: row.component_key, variant: row.variant, unit: row.unit, price: Number(plain(row.price) || 0), updated_at: new Date().toISOString() }));
    const { error: saveError } = await supabase.from("component_prices").upsert(payload, { onConflict: "workspace_id,component_type,component_key,variant" });
    if (saveError) setError("ذخیره قیمت‌ها انجام نشد: " + saveError.message);
    else setMessage("قیمت‌های اجزا با موفقیت ذخیره شد.");
    setSaving(false);
  }

  const profileRows = useMemo(() => rows.filter(row => row.component_type === "profile"), [rows]);
  const glassRows = useMemo(() => rows.filter(row => row.component_type === "glass"), [rows]);
  const hardwareRows = useMemo(() => rows.filter(row => row.component_type === "hardware"), [rows]);
  const totalEntered = rows.filter(row => plain(row.price)).length;

  const inputClass = "w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-[#173452] outline-none focus:border-blue-400";
  const renderPrice = (row: PriceRow, label: string) => (
    <div key={row.component_type + row.component_key + row.variant} className="grid grid-cols-[minmax(0,1fr)_minmax(115px,0.8fr)] items-center gap-3 border-b border-slate-100 py-3 last:border-0">
      <div className="min-w-0"><div className="text-xs font-bold text-[#173452]">{label}</div><div className="mt-1 text-[10px] text-slate-400">واحد: {row.unit}</div></div>
      <label className="text-[10px] font-semibold text-slate-500">قیمت (تومان)<input inputMode="numeric" value={row.price} onChange={event => updatePrice(row.component_type, row.component_key, row.variant, event.target.value)} placeholder="وارد نشده" className={inputClass + " mt-1 text-left"} /></label>
    </div>
  );

  if (loading) return <main className="mx-auto max-w-5xl p-5 text-center text-sm text-slate-500">در حال دریافت مشخصات اجزا...</main>;

  return <main className="mx-auto max-w-5xl space-y-4 p-4 pb-28 sm:p-6">
    <div className="rounded-2xl bg-[#142b45] p-5 text-white shadow-sm"><div className="text-lg font-black">مشخصات اجزا</div><p className="mt-2 text-xs leading-6 text-blue-100">قیمت پایه پروفیل، شیشه و ست کامل یراق را اینجا ثبت کن تا در مرحله محاسبه بهای مواد سفارش استفاده شود.</p><div className="mt-3 text-xs text-blue-100">قیمت‌های واردشده: {fa(totalEntered)} از {fa(rows.length)} مورد</div></div>
    {error && <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">{error}</div>}
    {message && <div className="rounded-xl border border-green-200 bg-green-50 p-3 text-xs text-green-700">{message}</div>}
    <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5"><div className="mb-3"><h2 className="text-base font-black text-[#173452]">۱. قیمت پروفیل‌ها</h2><p className="mt-1 text-[11px] text-slate-500">برای هر شش نوع پروفیل، قیمت رنگ سفید، مشکی و لمینت جداگانه ثبت می‌شود.</p></div>
      {profileNames.map(name => <div key={name} className="mb-3 rounded-xl border border-slate-100 px-3"><div className="pt-3 text-xs font-black text-[#173452]">{name}</div>{colors.map(color => { const row = profileRows.find(item => item.component_key === name && item.variant === color)!; return renderPrice(row, "رنگ " + color); })}</div>)}
      <p className="mt-2 text-[10px] text-slate-400">پنج مورد اول بر حسب متر و کانکتور پروفیل میانی بر حسب عدد قیمت‌گذاری می‌شود.</p>
    </section>
    <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5"><div className="mb-3"><h2 className="text-base font-black text-[#173452]">۲. قیمت شیشه‌ها</h2><p className="mt-1 text-[11px] text-slate-500">برای هر ترکیب شیشه، قیمت هر مترمربع را جداگانه وارد کن.</p></div>
      {glassGroups.map(({group,types}) => <div key={group} className="mb-4 rounded-xl border border-slate-100 px-3"><div className="pt-3 text-xs font-black text-[#173452]">{group}</div>{types.map(type => { const row = glassRows.find(item => item.component_key === keyForGlass(group,type))!; return renderPrice(row,type); })}</div>)}
      <p className="mt-2 text-[10px] leading-5 text-slate-400">در حال حاضر ترکیب‌های تعریف‌شده برای دوجداره ۱۸ و سه‌جداره ۳۴ میلی‌متر نمایش داده شده‌اند. برای گروه‌های ۲۰، ۲۲، ۲۴ و ۴۴ میلی‌متر هنوز نوع شیشه‌ای در فرم مصرف تعریف نشده است؛ موردی به‌صورت حدسی اضافه نشده.</p>
    </section>
    <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5"><div className="mb-3"><h2 className="text-base font-black text-[#173452]">۳. قیمت ست کامل یراق</h2><p className="mt-1 text-[11px] text-slate-500">قیمت هر ست کامل برای هر مدل درب به‌صورت جداگانه ثبت می‌شود.</p></div>
      {hardwareRows.map(row => renderPrice(row,row.component_key))}
    </section>
    <div className="sticky bottom-3 z-20 flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white/95 p-3 shadow-lg backdrop-blur"><div className="text-[11px] text-slate-500">همه قیمت‌ها به تومان هستند.</div><button type="button" onClick={saveAll} disabled={saving} className="rounded-xl bg-[#2871ca] px-6 py-3 text-xs font-bold text-white disabled:opacity-50">{saving ? "در حال ذخیره..." : "ذخیره همه قیمت‌ها"}</button></div>
  </main>;
}
