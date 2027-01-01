"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { getActiveWorkspaceMembership } from "@/lib/workspace-context";
import Link from "next/link";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

type Supplier = {
  id: string;
  name: string;
  phone: string | null;
  address: string | null;
  notes: string | null;
  supplier_category: string | null;
  created_at: string;
};

export default function SuppliersPage() {
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [workspaceId, setWorkspaceId] = useState("");
  const [search, setSearch] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [notes, setNotes] = useState("");
  const [supplierCategory, setSupplierCategory] = useState("پروفیل UPVC");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [viewingSupplier, setViewingSupplier] = useState<Supplier | null>(null);

  const loadSuppliers = useCallback(async () => {
    setError("");
    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      setError("اتصال پایگاه داده تنظیم نشده است.");
      setLoading(false);
      return;
    }

    const { data: userData, error: userError } = await supabase.auth.getUser();
    if (userError || !userData.user) {
      setError("برای مشاهده فروشندگان ابتدا وارد حساب کاربری شو.");
      setLoading(false);
      return;
    }

    const { data: memberships, error: membershipError } = await getActiveWorkspaceMembership(supabase, userData.user.id);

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

    const { data, error: suppliersError } = await supabase
      .from("contacts")
      .select("id, name, phone, address, notes, supplier_category, created_at")
      .eq("workspace_id", currentWorkspaceId)
      .eq("is_supplier", true)
      .order("created_at", { ascending: false });

    if (suppliersError) {
      setError("دریافت فهرست فروشندگان انجام نشد: " + suppliersError.message);
      setLoading(false);
      return;
    }
    setSuppliers((data ?? []) as Supplier[]);
    setLoading(false);
  }, []);

  useEffect(() => {
    loadSuppliers();
  }, [loadSuppliers]);

  const filteredSuppliers = useMemo(() => {
    const term = search.trim().toLocaleLowerCase();
    if (!term) return suppliers;
    return suppliers.filter((supplier) =>
      [supplier.name, supplier.phone ?? "", supplier.address ?? "", supplier.supplier_category ?? ""]
        .some((value) => value.toLocaleLowerCase().includes(term))
    );
  }, [suppliers, search]);

  async function saveSupplier(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setMessage("");
    if (!name.trim()) {
      setError("نام فروشنده را وارد کن.");
      return;
    }
    const supabase = getSupabaseBrowserClient();
    if (!supabase || !workspaceId) {
      setError("اطلاعات اتصال یا کارگاه در دسترس نیست.");
      return;
    }

    setSaving(true);
    const payload = {
      workspace_id: workspaceId,
      name: name.trim(),
      phone: phone.trim() || null,
      address: address.trim() || null,
      notes: notes.trim() || null,
      supplier_category: supplierCategory,
      is_customer: false,
      is_supplier: true,
    };
    const result = editingId ? await supabase.from("contacts").update(payload).eq("id", editingId).eq("workspace_id", workspaceId) : await supabase.from("contacts").insert(payload);
    const insertError = result.error;

    if (insertError) {
      setError("ثبت فروشنده انجام نشد: " + insertError.message);
      setSaving(false);
      return;
    }

    setEditingId(null);
    setName("");
    setPhone("");
    setAddress("");
    setNotes("");
    setSupplierCategory("پروفیل UPVC");
    setShowForm(false);
    setMessage(editingId ? "تغییرات فروشنده ذخیره شد." : "فروشنده با موفقیت ثبت شد.");
    await loadSuppliers();
    setSaving(false);
  }

  function editSupplier(entry: Supplier) {
    setEditingId(entry.id); setName(entry.name); setPhone(entry.phone ?? ""); setAddress(entry.address ?? ""); setNotes(entry.notes ?? ""); setSupplierCategory(entry.supplier_category ?? "سایر"); setShowForm(true); setError(""); setMessage("");
  }
  async function deleteSupplier(id: string) {
    if (!window.confirm("از حذف این فروشنده مطمئنی؟")) return;
    const supabase = getSupabaseBrowserClient(); if (!supabase || !workspaceId) return;
    const { error: deleteError } = await supabase.from("contacts").delete().eq("id", id).eq("workspace_id", workspaceId);
    if (deleteError) { setError("حذف فروشنده انجام نشد: " + deleteError.message); return; }
    setMessage("فروشنده حذف شد."); await loadSuppliers();
  }

  return (
    <main dir="rtl" className="min-h-screen bg-[#f3f5f9] px-3 py-5 text-[#26364b] sm:px-6 sm:py-7">
      <div className="mx-auto max-w-5xl">
        <Link href="/" className="text-xs font-semibold text-[#2871ca]">← بازگشت به داشبورد</Link>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-black text-[#173452]">فروشندگان</h1>
            <p className="mt-2 text-xs text-slate-500">ثبت و نگهداری اطلاعات و راه‌های ارتباط با فروشندگان کارگاه</p>
          </div>
          <button type="button" onClick={() => { setShowForm((value) => !value); setEditingId(null); setName(""); setPhone(""); setAddress(""); setNotes(""); setSupplierCategory("پروفیل UPVC"); setError(""); setMessage(""); }}
            className="rounded-xl bg-[#2871ca] px-4 py-3 text-xs font-bold text-white">
            {showForm ? "بستن فرم" : "+ ثبت فروشنده جدید"}
          </button>
        </div>

        {showForm && (
          <section className="mt-5 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
            <h2 className="text-sm font-black">{editingId ? "ویرایش اطلاعات فروشنده" : "اطلاعات فروشنده جدید"}</h2>
            <form onSubmit={saveSupplier} className="mt-4 grid gap-3 sm:grid-cols-2">
              <label className="text-xs font-semibold text-slate-600">
                نام فروشنده <span className="text-red-500">*</span>
                <input required value={name} onChange={(event) => setName(event.target.value)} placeholder="نام و نام خانوادگی یا نام شرکت"
                  className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-3 text-sm outline-none focus:border-blue-500" />
              </label>
              <label className="text-xs font-semibold text-slate-600">
                نوع کالای خریداری‌شده
                <select value={supplierCategory} onChange={(event) => setSupplierCategory(event.target.value)}
                  className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm outline-none focus:border-blue-500">
                  <option value="پروفیل UPVC">پروفیل UPVC</option>
                  <option value="یراق‌آلات">یراق‌آلات</option>
                  <option value="شیشه">شیشه</option>
                  <option value="درب ضد سرقت">درب ضد سرقت</option>
                  <option value="آهن‌آلات">آهن‌آلات</option>
                  <option value="مصرفی">لوازم و مواد مصرفی</option>
                  <option value="سایر">سایر</option>
                </select>
              </label>
              <label className="text-xs font-semibold text-slate-600">
                شماره تماس
                <input type="tel" value={phone} onChange={(event) => setPhone(event.target.value)} placeholder="مثلاً ۰۹۱۷..."
                  className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-3 text-left text-sm outline-none focus:border-blue-500" />
              </label>
              <label className="text-xs font-semibold text-slate-600 sm:col-span-2">
                نشانی
                <input value={address} onChange={(event) => setAddress(event.target.value)} placeholder="نشانی فروشنده"
                  className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-3 text-sm outline-none focus:border-blue-500" />
              </label>
              <label className="text-xs font-semibold text-slate-600 sm:col-span-2">
                توضیحات
                <textarea rows={2} value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="توضیحات تکمیلی (اختیاری)"
                  className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-3 text-sm outline-none focus:border-blue-500" />
              </label>
              <div className="flex flex-wrap gap-2 sm:col-span-2">
                <button type="submit" disabled={saving} className="rounded-xl bg-[#2871ca] px-5 py-3 text-xs font-bold text-white disabled:opacity-50">
                  {saving ? "در حال ذخیره..." : editingId ? "ذخیره تغییرات" : "ذخیره فروشنده"}
                </button>
                <button type="button" onClick={() => { setShowForm(false); setEditingId(null); }} className="rounded-xl border border-slate-200 px-5 py-3 text-xs font-semibold text-slate-600">انصراف</button>
              </div>
            </form>
          </section>
        )}

        {error && <p role="alert" className="mt-4 rounded-xl bg-red-50 p-3 text-xs leading-6 text-red-700">{error}</p>}
        {message && <p role="status" className="mt-4 rounded-xl bg-emerald-50 p-3 text-xs leading-6 text-emerald-700">{message}</p>}


        {viewingSupplier && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-3" onClick={() => setViewingSupplier(null)}>
            <section role="dialog" aria-modal="true" aria-labelledby="supplier-details-title" className="w-full max-w-lg rounded-2xl bg-white p-5 shadow-xl" onClick={(event) => event.stopPropagation()}>
              <div className="flex items-center justify-between gap-3">
                <h2 id="supplier-details-title" className="text-base font-black text-[#173452]">اطلاعات فروشنده</h2>
                <button type="button" onClick={() => setViewingSupplier(null)} className="rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-600">بستن</button>
              </div>
              <div className="mt-4 space-y-3 text-sm">
                <div><span className="text-slate-400">نام فروشنده: </span><span className="font-bold">{viewingSupplier.name}</span></div>
                <div><span className="text-slate-400">نوع کالای خریداری‌شده: </span>{viewingSupplier.supplier_category || "مشخص نشده"}</div>
                <div><span className="text-slate-400">شماره تماس: </span>{viewingSupplier.phone || "ثبت نشده"}</div>
                <div><span className="text-slate-400">نشانی: </span>{viewingSupplier.address || "ثبت نشده"}</div>
                <div><span className="text-slate-400">توضیحات: </span><span className="whitespace-pre-wrap">{viewingSupplier.notes || "ندارد"}</span></div>
              </div>
              <div className="mt-5 flex flex-wrap justify-between gap-2">
                <Link href={`/finance/statement/${viewingSupplier.id}`} onClick={() => setViewingSupplier(null)} className="rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white">صورتحساب تفصیلی</Link>
                <button type="button" onClick={() => { editSupplier(viewingSupplier); setViewingSupplier(null); }} className="rounded-xl bg-[#2871ca] px-4 py-2.5 text-xs font-bold text-white">ویرایش اطلاعات</button>
              </div>
            </section>
          </div>
        )}

        <section className="mt-5 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-black">فهرست فروشندگان</h2>
              <p className="mt-1 text-[11px] text-slate-400">{suppliers.length.toLocaleString("fa-IR")} فروشنده ثبت‌شده</p>
            </div>
            <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="جست‌وجوی نام، شماره یا نشانی..."
              className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-xs outline-none focus:border-blue-500 sm:max-w-xs" />
          </div>

          {loading ? (
            <p className="py-12 text-center text-xs text-slate-400">در حال دریافت فهرست فروشندگان...</p>
          ) : filteredSuppliers.length === 0 ? (
            <div className="py-12 text-center">
              <div className="text-sm font-bold text-slate-600">{search ? "فروشنده‌ای با این مشخصات پیدا نشد." : "هنوز فروشنده‌ای ثبت نشده است."}</div>
              <p className="mt-2 text-xs text-slate-400">{search ? "عبارت جست‌وجو را تغییر بده." : "برای شروع، روی «ثبت فروشنده جدید» بزن."}</p>
            </div>
          ) : (
            <div className="mt-4 divide-y divide-slate-100">
              {filteredSuppliers.map((supplier) => (
                <article key={supplier.id} className="py-4 first:pt-2">
                  <div className="flex items-start justify-between gap-3"><div className="min-w-0 flex-1">
                  <div className="font-bold text-sm">{supplier.name}</div>
                  <div className="mt-1 inline-flex rounded-lg bg-blue-50 px-2.5 py-1 text-[11px] font-semibold text-blue-700">کالای خریداری‌شده: {supplier.supplier_category || "مشخص نشده"}</div>
                  <div className="mt-2 flex flex-wrap gap-x-5 gap-y-2 text-xs text-slate-500">
                    {supplier.phone && <span dir="ltr">{supplier.phone}</span>}
                    {supplier.address && <span>{supplier.address}</span>}
                  </div>
                  {supplier.notes && <p className="mt-2 text-xs leading-6 text-slate-400">{supplier.notes}</p>}

                    </div><div className="flex shrink-0 flex-wrap gap-2">
                      <button type="button" onClick={() => setViewingSupplier(supplier)} className="rounded-lg border border-slate-200 px-3 py-2 text-[11px] font-semibold text-slate-700">نمایش</button>
                      <button type="button" onClick={() => editSupplier(supplier)} className="rounded-lg border border-blue-200 px-3 py-2 text-[11px] font-semibold text-blue-700">ویرایش</button>
                      <button type="button" onClick={() => deleteSupplier(supplier.id)} className="rounded-lg border border-red-200 px-3 py-2 text-[11px] font-semibold text-red-600">حذف</button>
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
