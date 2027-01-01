"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { getActiveWorkspaceMembership } from "@/lib/workspace-context";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

type ItemType = "product" | "material" | "service";
type Item = {
  id: string;
  name: string;
  item_type: ItemType;
  unit: string;
  sku: string | null;
  description: string | null;
  group_id: string | null;
  is_active: boolean;
};
type ItemGroup = { id: string; name: string };

const units = ["عدد", "متر", "متر مربع", "بسته", "شاخه", "کیلوگرم", "گرم", "لیتر", "ساعت", "دست", "جفت"];
const typeLabels: Record<ItemType, string> = {
  product: "کالای قابل فروش",
  material: "مواد اولیه",
  service: "خدمات",
};

const faNumber = (value: number) => new Intl.NumberFormat("fa-IR").format(value);

type StarterItem = { name: string; group: string; unit: string };
const starterItems: StarterItem[] = [
  ...[
    ["پروفیل فریم سفید","شاخه"],["پروفیل بازشو پنجره سفید","شاخه"],["پروفیل بازشو درب سفید","شاخه"],
    ["پروفیل مولیون ثابت","شاخه"],["پروفیل مولیون متحرک","شاخه"],["پروفیل لنگه درب","شاخه"],
    ["پروفیل فریم کشویی","شاخه"],["پروفیل لنگه کشویی","شاخه"],["پروفیل ریل کشویی","شاخه"],
    ["پروفیل زهوار شیشه","شاخه"],["پروفیل اتصال فریم به فریم","شاخه"],["پروفیل کمکی و لبه‌دار","شاخه"],
    ["پروفیل زیر فریم","شاخه"],["پروفیل مخصوص توری","شاخه"]
  ].flatMap(([name,unit])=>[
    {name,unit,group:"پروفیل UPVC"},
    {name:name.replace(/ سفید$/,"")+" مشکی",unit,group:"پروفیل UPVC"},
    {name:name.replace(/ سفید$/,"")+" لمینت",unit,group:"پروفیل UPVC"},
  ]),
  ...[
    ["گالوانیزه تقویتی فریم","شاخه"],["گالوانیزه تقویتی بازشو","شاخه"],["گالوانیزه تقویتی مولیون","شاخه"],
    ["گالوانیزه تقویتی مخصوص درب","شاخه"],["قوطی آهنی","شاخه"],["تسمه آهنی","شاخه"],
    ["نبشی آهنی","شاخه"],["ورق آهنی","کیلوگرم"],["پیچ سرمته‌ای گالوانیزه","عدد"],
    ["پیچ اتصال فریم به فریم","عدد"],["پیچ نصب","عدد"]
  ].map(([name,unit])=>({name,unit,group:"آهن‌آلات و گالوانیزه"})),
  ...[
    "آینه آلومینیوم","آینه جیوه","ساده فلوت","سوپر کلیر","دودی","رفلکس دودی","رفلکس طلایی","مات (ساتینا)","مشجر"
  ].map(model=>({name:"شیشه ۴ میلی‌متر - "+model,unit:"متر مربع",group:"شیشه خام"})),
  ...[5,6].flatMap(mm=>["ساده فلوت","سوپر کلیر","دودی","رفلکس دودی","رفلکس طلایی","مات (ساتینا)","مشجر"].map(model=>({name:`شیشه ${mm} میلی‌متر - ${model}`,unit:"متر مربع",group:"شیشه خام"}))),
  ...[8,10].flatMap(mm=>["ساده فلوت","سوپر کلیر","دودی","مات (ساتینا)"].map(model=>({name:`شیشه ${mm} میلی‌متر - ${model}`,unit:"متر مربع",group:"شیشه خام"}))),
  ...[
    ["اسپیسر آلومینیومی","شاخه"],["اسپیسر Warm Edge","شاخه"],["گوشه اسپیسر","عدد"],
    ["رطوبت‌گیر مولکولارسیو","کیلوگرم"],["چسب بوتیل","کیلوگرم"],["چسب پلی‌سولفاید","کیلوگرم"],
    ["چسب سیلیکون مخصوص شیشه","عدد"],["گاز آرگون","کپسول"]
  ].map(([name,unit])=>({name,unit,group:"مواد اولیه شیشه دوجداره"})),
  ...[
    ["لولای پنجره","عدد"],["دستگیره پنجره","عدد"],["اسپانیولت پنجره","عدد"],["قیچی دوحالته","عدد"],
    ["لولای دوحالته","عدد"],["زبانه قفل","عدد"],["مقابل قفل","عدد"],["محدودکننده بازشو","عدد"]
  ].map(([name,unit])=>({name,unit,group:"یراق‌آلات پنجره لولایی"})),
  ...[
    ["غلطک پنجره کشویی","عدد"],["دستگیره پنجره کشویی","عدد"],["قفل پنجره کشویی","عدد"],
    ["زبانه و چفت کشویی","عدد"],["فرچه مخصوص کشویی","متر"],["قطعات تنظیم غلطک","عدد"]
  ].map(([name,unit])=>({name,unit,group:"یراق‌آلات پنجره کشویی"})),
  ...[
    ["لولای درب UPVC","عدد"],["دستگیره درب UPVC","عدد"],["قفل درب UPVC","عدد"],
    ["مغزی قفل","عدد"],["سیلندر قفل","عدد"],["اسپانیولت درب","عدد"],["مقابل قفل درب","عدد"]
  ].map(([name,unit])=>({name,unit,group:"یراق‌آلات درب UPVC"})),
  ...[
    ["GU - اسپانیولت پنجره لولایی تک‌حالته","عدد"],
    ["GU - دستگیره پنجره لولایی","عدد"],
    ["GU - لولای پنجره لولایی","عدد"],
    ["GU - مقابل اسپانیولت پنجره","عدد"],
    ["GU - قطعه انتقال حرکت یراق پنجره","عدد"],
    ["GU - گوشه انتقال حرکت یراق پنجره","عدد"],
    ["GU - کیت یراق پنجره لولایی تک‌حالته","دست"]
  ].map(([name,unit])=>({name,unit,group:"یراق‌آلات GU - پنجره لولایی"})),
  ...[
    ["GU - غلطک پنجره کشویی","عدد"],
    ["GU - دستگیره پنجره کشویی","عدد"],
    ["GU - چفت پنجره کشویی بدون کلید","عدد"],
    ["GU - مقابل چفت پنجره کشویی","عدد"],
    ["GU - قطعه ضد بلندشدن لنگه کشویی","عدد"],
    ["GU - کیت یراق پنجره کشویی معمولی","دست"]
  ].map(([name,unit])=>({name,unit,group:"یراق‌آلات GU - پنجره کشویی معمولی"})),
  ...[
    ["GU - قفل تک‌زبانه درب UPVC مغزی‌خور","عدد"],
    ["GU - قفل تک‌زبانه درب UPVC بدون مغزی","عدد"],
    ["GU - قفل دو‌زبانه درب UPVC مغزی‌خور","عدد"],
    ["GU - قفل دو‌زبانه درب UPVC بدون مغزی","عدد"],
    ["GU - دستگیره دوطرفه اهرمی درب UPVC","دست"],
    ["GU - مغزی یا سیلندر قفل درب","عدد"],
    ["GU - لولای درب UPVC (مدل نامشخص)","عدد"],
    ["GU - مقابل قفل درب UPVC","عدد"],
    ["GU - کیت یراق درب UPVC","دست"]
  ].map(([name,unit])=>({name,unit,group:"یراق‌آلات GU - درب UPVC"})),
  ...[
    ["لاستیک شیشه","متر"],["لاستیک فریم","متر"],["لاستیک بازشو","متر"],["لاستیک درب","متر"],
    ["فرچه آب‌بندی کشویی","متر"],["نوار درزگیر","متر"]
  ].map(([name,unit])=>({name,unit,group:"لاستیک و آب‌بندی"})),
  ...[
    ["گوشه اتصال پروفیل","عدد"],["لقمه شیشه","عدد"],["زیرشیشه‌ای","عدد"],["پد تنظیم شیشه","عدد"],
    ["درپوش تخلیه آب","عدد"],["درپوش پروفیل","عدد"],["بست اتصال پروفیل","عدد"],["رابط اتصال فریم","عدد"],["پیچ یراق‌آلات","عدد"]
  ].map(([name,unit])=>({name,unit,group:"اتصالات و متعلقات"})),
  ...[
    ["چسب PVC","عدد"],["چسب سیلیکون","عدد"],["اسپری تمیزکننده UPVC","عدد"],
    ["اسپری روان‌کننده یراق","عدد"],["الکل صنعتی و پاک‌کننده","لیتر"],["تیغ کاتر","عدد"],
    ["تیغه اره UPVC","عدد"],["مته مصرفی","عدد"],["صفحه برش آهن","عدد"],["گریس و روغن دستگاه","عدد"]
  ].map(([name,unit])=>({name,unit,group:"مواد مصرفی تولید و مونتاژ"})),
  ...[
    ["توری پلیسه","متر مربع"],["توری ثابت","متر مربع"],["پروفیل فریم توری","شاخه"],
    ["لولا توری","عدد"],["دستگیره توری","عدد"],["قفل توری","عدد"],["گوشه فریم توری","عدد"]
  ].map(([name,unit])=>({name,unit,group:"توری"})),
  ...[
    ["فوم پلی‌یورتان","عدد"],["پیچ نصب فریم","عدد"],["رول‌پلاک","عدد"],["پلیت نصب","عدد"],
    ["گوه و لقمه نصب","عدد"],["چسب سیلیکون نصب","عدد"],["نوار عایق نصب","متر"]
  ].map(([name,unit])=>({name,unit,group:"اقلام نصب"}))
];


export default function ItemsPage() {
  const [workspaceId, setWorkspaceId] = useState("");
  const [items, setItems] = useState<Item[]>([]);
  const [groups, setGroups] = useState<ItemGroup[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [bulkSaving, setBulkSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [showInactive, setShowInactive] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [itemType, setItemType] = useState<ItemType>("material");
  const [unit, setUnit] = useState("عدد");
  const [groupId, setGroupId] = useState("");
  const [newGroupName, setNewGroupName] = useState("");
  const [sku, setSku] = useState("");
  const [description, setDescription] = useState("");

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");
    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      setError("اتصال پایگاه داده تنظیم نشده است.");
      setLoading(false);
      return;
    }
    const { data: userData, error: userError } = await supabase.auth.getUser();
    if (userError || !userData.user) {
      setError("برای مدیریت کالاها ابتدا وارد حساب کاربری شو.");
      setLoading(false);
      return;
    }
    const { data: memberships, error: membershipError } = await getActiveWorkspaceMembership(supabase, userData.user.id);
    if (membershipError || !memberships?.[0]?.workspace_id) {
      setError("اطلاعات کارگاه دریافت نشد.");
      setLoading(false);
      return;
    }
    const currentWorkspaceId = memberships[0].workspace_id;
    setWorkspaceId(currentWorkspaceId);
    const [itemResult, groupResult] = await Promise.all([
      supabase.from("items")
        .select("id,name,item_type,unit,sku,description,group_id,is_active")
        .eq("workspace_id", currentWorkspaceId)
        .order("name"),
      supabase.from("item_groups")
        .select("id,name")
        .eq("workspace_id", currentWorkspaceId)
        .order("name"),
    ]);
    if (itemResult.error) setError("دریافت کالاها انجام نشد: " + itemResult.error.message);
    else setItems((itemResult.data ?? []) as Item[]);
    if (groupResult.error) setError("دریافت گروه کالاها انجام نشد: " + groupResult.error.message);
    else setGroups((groupResult.data ?? []) as ItemGroup[]);
    setLoading(false);
  }, []);

  useEffect(() => { void loadData(); }, [loadData]);

  function resetForm() {
    setEditingId(null);
    setName("");
    setItemType("material");
    setUnit("عدد");
    setGroupId("");
    setNewGroupName("");
    setSku("");
    setDescription("");
  }

  function startEdit(item: Item) {
    setEditingId(item.id);
    setName(item.name);
    setItemType(item.item_type);
    setUnit(item.unit);
    setGroupId(item.group_id ?? "");
    setNewGroupName("");
    setSku(item.sku ?? "");
    setDescription(item.description ?? "");
    setShowForm(true);
    setError("");
    setMessage("");
  }

  async function saveItem(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setMessage("");
    if (!name.trim()) {
      setError("نام کالا یا خدمت را وارد کن.");
      return;
    }
    const supabase = getSupabaseBrowserClient();
    if (!supabase || !workspaceId) {
      setError("اطلاعات اتصال یا کارگاه در دسترس نیست.");
      return;
    }
    setSaving(true);
    let selectedGroupId = groupId || null;
    if (newGroupName.trim()) {
      const existing = groups.find((group) => group.name.trim().toLocaleLowerCase() === newGroupName.trim().toLocaleLowerCase());
      if (existing) selectedGroupId = existing.id;
      else {
        const { data: createdGroup, error: groupError } = await supabase
          .from("item_groups")
          .insert({ workspace_id: workspaceId, name: newGroupName.trim() })
          .select("id,name").single();
        if (groupError || !createdGroup) {
          setError("ثبت گروه جدید انجام نشد: " + (groupError?.message ?? "خطای نامشخص"));
          setSaving(false);
          return;
        }
        selectedGroupId = createdGroup.id;
      }
    }
    const values = {
      name: name.trim(),
      item_type: itemType,
      unit,
      group_id: selectedGroupId,
      sku: sku.trim() || null,
      description: description.trim() || null,
    };
    const result = editingId
      ? await supabase.from("items").update(values).eq("id", editingId).eq("workspace_id", workspaceId)
      : await supabase.from("items").insert({ ...values, workspace_id: workspaceId, is_active: true });
    if (result.error) {
      setError("ذخیره اطلاعات انجام نشد: " + result.error.message);
      setSaving(false);
      return;
    }
    setMessage(editingId ? "اطلاعات کالا ویرایش شد." : "کالا با موفقیت ثبت شد.");
    setShowForm(false);
    resetForm();
    await loadData();
    setSaving(false);
  }


  async function importStarterItems() {
    if (!workspaceId) { setError("اطلاعات کارگاه در دسترس نیست."); return; }
    if (!window.confirm("فهرست پیشنهادی مواد اولیه UPVC و شیشه دوجداره ثبت شود؟ کالاهایی که از قبل با همین نام وجود دارند، دوباره ثبت نمی‌شوند.")) return;
    setBulkSaving(true); setError(""); setMessage("");
    const supabase = getSupabaseBrowserClient();
    if (!supabase) { setError("اتصال پایگاه داده در دسترس نیست."); setBulkSaving(false); return; }
    const groupNames = [...new Set(starterItems.map(item => item.group))];
    const groupIds = new Map<string,string>();
    for (const groupName of groupNames) {
      let group = groups.find(g => g.name.trim().toLocaleLowerCase() === groupName.toLocaleLowerCase());
      if (!group) {
        const { data, error: groupError } = await supabase.from("item_groups")
          .insert({workspace_id:workspaceId,name:groupName}).select("id,name").single();
        if (groupError || !data) { setError("ثبت گروه «"+groupName+"» انجام نشد: "+(groupError?.message ?? "خطای نامشخص")); setBulkSaving(false); return; }
        group = data as ItemGroup;
      }
      groupIds.set(groupName,group.id);
    }
    const { data: existingRows, error: existingError } = await supabase.from("items")
      .select("name").eq("workspace_id",workspaceId);
    if (existingError) { setError("بررسی کالاهای موجود انجام نشد: "+existingError.message); setBulkSaving(false); return; }
    const existingNames = new Set((existingRows ?? []).map((row:any)=>String(row.name).trim().toLocaleLowerCase()));
    const missing = starterItems.filter(item=>!existingNames.has(item.name.trim().toLocaleLowerCase()));
    if (missing.length) {
      const rows = missing.map(item=>({workspace_id:workspaceId,name:item.name,item_type:"material",unit:item.unit,group_id:groupIds.get(item.group) ?? null,is_active:true}));
      const { error: insertError } = await supabase.from("items").insert(rows);
      if (insertError) { setError("ثبت گروهی کالاها انجام نشد: "+insertError.message); setBulkSaving(false); return; }
    }
    setMessage(missing.length ? faNumber(missing.length)+" قلم جدید ثبت شد؛ "+faNumber(starterItems.length-missing.length)+" قلم تکراری از قبل وجود داشت." : "تمام اقلام پیشنهادی از قبل ثبت شده بودند.");
    await loadData(); setBulkSaving(false);
  }

  async function toggleActive(item: Item) {
    const action = item.is_active ? "غیرفعال شود" : "فعال شود";
    if (!window.confirm("«" + item.name + "» " + action + "؟")) return;
    setError("");
    setMessage("");
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return;
    const { error: updateError } = await supabase.from("items")
      .update({ is_active: !item.is_active })
      .eq("id", item.id).eq("workspace_id", workspaceId);
    if (updateError) setError("تغییر وضعیت انجام نشد: " + updateError.message);
    else {
      setMessage(item.is_active ? "کالا غیرفعال شد و سوابق آن حفظ شد." : "کالا دوباره فعال شد.");
      await loadData();
    }
  }

  const filteredItems = useMemo(() => {
    const term = search.trim().toLocaleLowerCase();
    return items.filter((item) =>
      (showInactive || item.is_active) &&
      (typeFilter === "all" || item.item_type === typeFilter) &&
      (!term || [item.name, item.sku ?? "", item.description ?? "", groups.find((g) => g.id === item.group_id)?.name ?? ""]
        .some((value) => value.toLocaleLowerCase().includes(term)))
    );
  }, [items, groups, search, typeFilter, showInactive]);

  const activeCount = items.filter((item) => item.is_active).length;

  return (
    <main className="mx-auto w-full max-w-6xl px-3 py-5 sm:px-6 sm:py-7">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-black text-[#173452]">کالاها و خدمات</h1>
          <p className="mt-1 text-xs text-slate-500">فهرست مرکزی کالاها، مواد اولیه و خدمات کارگاه</p>
        </div>
        <div className="flex flex-wrap gap-2">
        <button type="button" disabled={bulkSaving || loading} onClick={() => void importStarterItems()}
          className="rounded-xl border border-blue-200 bg-blue-50 px-3 py-3 text-xs font-bold text-blue-800 disabled:opacity-50">
          {bulkSaving ? "در حال ثبت گروهی..." : "ثبت گروهی فهرست پایه"}
        </button>
        <button type="button" onClick={() => { resetForm(); setShowForm(true); setError(""); setMessage(""); }}
          className="rounded-xl bg-[#2871ca] px-4 py-3 text-xs font-bold text-white shadow-sm">
          + ثبت کالای جدید
        </button>
        </div>
      </div>

      <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="text-[11px] text-slate-500">کل اقلام فعال</div>
          <div className="mt-1 text-xl font-black text-[#173452]">{faNumber(activeCount)}</div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="text-[11px] text-slate-500">گروه‌های کالا</div>
          <div className="mt-1 text-xl font-black text-[#173452]">{faNumber(groups.length)}</div>
        </div>
        <div className="col-span-2 rounded-2xl border border-slate-200 bg-white p-4 sm:col-span-1">
          <div className="text-[11px] text-slate-500">نتایج نمایش داده‌شده</div>
          <div className="mt-1 text-xl font-black text-[#173452]">{faNumber(filteredItems.length)}</div>
        </div>
      </div>

      {error && <div className="mb-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">{error}</div>}
      {message && <div className="mb-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-700">{message}</div>}

      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <div className="grid gap-3 sm:grid-cols-[1fr_190px_auto]">
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="جست‌وجوی نام، کد یا گروه کالا..."
            className="w-full rounded-xl border border-slate-200 px-3 py-3 text-xs outline-none focus:border-blue-500" />
          <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-3 text-xs">
            <option value="all">همه نوع‌ها</option>
            <option value="product">کالاهای قابل فروش</option>
            <option value="material">مواد اولیه</option>
            <option value="service">خدمات</option>
          </select>
          <label className="flex items-center gap-2 text-xs text-slate-600">
            <input type="checkbox" checked={showInactive} onChange={(e) => setShowInactive(e.target.checked)} />
            نمایش اقلام غیرفعال
          </label>
        </div>

        {loading ? <p className="py-12 text-center text-xs text-slate-400">در حال دریافت فهرست کالاها...</p>
          : filteredItems.length === 0 ? <div className="py-12 text-center text-xs text-slate-400">موردی برای نمایش وجود ندارد. اولین کالا یا خدمت را ثبت کن.</div>
          : <div className="mt-4 divide-y divide-slate-100">
            {filteredItems.map((item) => (
              <article key={item.id} className="flex flex-wrap items-center justify-between gap-3 py-4">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-sm font-bold text-[#173452]">{item.name}</h2>
                    {!item.is_active && <span className="rounded-md bg-slate-100 px-2 py-1 text-[10px] text-slate-500">غیرفعال</span>}
                  </div>
                  <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-slate-500">
                    <span>{typeLabels[item.item_type]}</span>
                    <span>واحد: {item.unit}</span>
                    <span>گروه: {groups.find((g) => g.id === item.group_id)?.name ?? "بدون گروه"}</span>
                    {item.sku && <span>کد: {item.sku}</span>}
                  </div>
                  {item.description && <p className="mt-2 text-xs text-slate-400">{item.description}</p>}
                </div>
                <div className="flex gap-2">
                  <button type="button" onClick={() => startEdit(item)} className="rounded-lg border border-blue-200 px-3 py-2 text-[11px] font-semibold text-blue-700">ویرایش</button>
                  <button type="button" onClick={() => void toggleActive(item)}
                    className={"rounded-lg border px-3 py-2 text-[11px] font-semibold " + (item.is_active ? "border-red-200 text-red-600" : "border-emerald-200 text-emerald-700")}>
                    {item.is_active ? "غیرفعال‌سازی" : "فعال‌سازی"}
                  </button>
                </div>
              </article>
            ))}
          </div>}
      </section>

      {showForm && <div className="fixed inset-0 z-[70] flex items-center justify-center overflow-y-auto bg-slate-950/50 p-3">
        <section role="dialog" aria-modal="true" className="my-auto w-full max-w-xl rounded-2xl bg-white p-5 shadow-xl sm:p-6">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-black text-[#173452]">{editingId ? "ویرایش کالا یا خدمت" : "ثبت کالای جدید"}</h2>
              <p className="mt-1 text-[11px] text-slate-400">اطلاعات پایه قلم را وارد کن.</p>
            </div>
            <button type="button" onClick={() => { setShowForm(false); resetForm(); }} className="rounded-lg px-2 py-1 text-slate-500">✕</button>
          </div>
          <form onSubmit={saveItem} className="mt-5 grid gap-3 sm:grid-cols-2">
            <label className="text-xs font-semibold text-slate-600 sm:col-span-2">نام کالا یا خدمت
              <input required autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="مثلاً پروفیل قاب UPVC سفید"
                className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-3 text-sm outline-none focus:border-blue-500" />
            </label>
            <label className="text-xs font-semibold text-slate-600">نوع قلم
              <select value={itemType} onChange={(e) => setItemType(e.target.value as ItemType)} className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm">
                <option value="material">مواد اولیه</option>
                <option value="product">کالای قابل فروش</option>
                <option value="service">خدمات</option>
              </select>
            </label>
            <label className="text-xs font-semibold text-slate-600">واحد اندازه‌گیری
              <select value={unit} onChange={(e) => setUnit(e.target.value)} className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm">
                {units.map((value) => <option key={value} value={value}>{value}</option>)}
              </select>
            </label>
            <label className="text-xs font-semibold text-slate-600">گروه کالا
              <select value={groupId} onChange={(e) => { setGroupId(e.target.value); setNewGroupName(""); }} className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm">
                <option value="">بدون گروه</option>
                {groups.map((group) => <option key={group.id} value={group.id}>{group.name}</option>)}
              </select>
            </label>
            <label className="text-xs font-semibold text-slate-600">افزودن گروه جدید (اختیاری)
              <input value={newGroupName} onChange={(e) => { setNewGroupName(e.target.value); if (e.target.value) setGroupId(""); }}
                placeholder="مثلاً پروفیل UPVC" className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-3 text-sm" />
            </label>
            <label className="text-xs font-semibold text-slate-600">کد کالا (اختیاری)
              <input value={sku} onChange={(e) => setSku(e.target.value)} placeholder="کد یا شناسه داخلی" className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-3 text-sm" />
            </label>
            <label className="text-xs font-semibold text-slate-600 sm:col-span-2">توضیحات (اختیاری)
              <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={2} placeholder="توضیحات تکمیلی..."
                className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-3 text-sm" />
            </label>
            {error && <p className="text-xs text-red-600 sm:col-span-2">{error}</p>}
            <div className="flex flex-wrap gap-2 pt-2 sm:col-span-2">
              <button disabled={saving} type="submit" className="rounded-xl bg-[#2871ca] px-5 py-3 text-xs font-bold text-white disabled:opacity-50">{saving ? "در حال ذخیره..." : "ذخیره اطلاعات"}</button>
              <button type="button" onClick={() => { setShowForm(false); resetForm(); }} className="rounded-xl border border-slate-200 px-4 py-3 text-xs font-semibold text-slate-600">انصراف</button>
            </div>
          </form>
        </section>
      </div>}
    </main>
  );
}
