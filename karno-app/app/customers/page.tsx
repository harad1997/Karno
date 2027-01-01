"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { getActiveWorkspaceMembership } from "@/lib/workspace-context";
import Link from "next/link";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

type Customer = {
  id: string;
  name: string;
  phone: string | null;
  address: string | null;
  notes: string | null;
  created_at: string;
};

export default function CustomersPage() {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [workspaceId, setWorkspaceId] = useState("");
  const [search, setSearch] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [notes, setNotes] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [viewingCustomer, setViewingCustomer] = useState<Customer | null>(null);

  const loadCustomers = useCallback(async () => {
    setError("");
    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      setError("اتصال پایگاه داده تنظیم نشده است.");
      setLoading(false);
      return;
    }

    const { data: userData, error: userError } = await supabase.auth.getUser();
    if (userError || !userData.user) {
      setError("برای مشاهده مشتریان ابتدا وارد حساب کاربری شو.");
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

    const { data, error: customersError } = await supabase
      .from("contacts")
      .select("id, name, phone, address, notes, created_at")
      .eq("workspace_id", currentWorkspaceId)
      .eq("is_customer", true)
      .order("created_at", { ascending: false });

    if (customersError) {
      setError("دریافت فهرست مشتریان انجام نشد: " + customersError.message);
      setLoading(false);
      return;
    }
    setCustomers((data ?? []) as Customer[]);
    setLoading(false);
  }, []);

  useEffect(() => {
    loadCustomers();
  }, [loadCustomers]);

  const filteredCustomers = useMemo(() => {
    const term = search.trim().toLocaleLowerCase();
    if (!term) return customers;
    return customers.filter((customer) =>
      [customer.name, customer.phone ?? "", customer.address ?? ""]
        .some((value) => value.toLocaleLowerCase().includes(term))
    );
  }, [customers, search]);

  async function saveCustomer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setMessage("");
    if (!name.trim()) {
      setError("نام مشتری را وارد کن.");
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
      is_customer: true,
      is_supplier: false,
    };
    const result = editingId ? await supabase.from("contacts").update(payload).eq("id", editingId).eq("workspace_id", workspaceId) : await supabase.from("contacts").insert(payload);
    const insertError = result.error;

    if (insertError) {
      setError("ثبت مشتری انجام نشد: " + insertError.message);
      setSaving(false);
      return;
    }

    setEditingId(null);
    setName("");
    setPhone("");
    setAddress("");
    setNotes("");
    setShowForm(false);
    setMessage(editingId ? "تغییرات مشتری ذخیره شد." : "مشتری با موفقیت ثبت شد.");
    await loadCustomers();
    setSaving(false);
  }

  function editCustomer(entry: Customer) {
    setEditingId(entry.id); setName(entry.name); setPhone(entry.phone ?? ""); setAddress(entry.address ?? ""); setNotes(entry.notes ?? ""); setShowForm(true); setError(""); setMessage("");
  }
  async function deleteCustomer(id: string) {
    if (!window.confirm("از حذف این مشتری مطمئنی؟")) return;
    const supabase = getSupabaseBrowserClient(); if (!supabase || !workspaceId) return;
    const { error: deleteError } = await supabase.from("contacts").delete().eq("id", id).eq("workspace_id", workspaceId);
    if (deleteError) { setError("حذف مشتری انجام نشد: " + deleteError.message); return; }
    setMessage("مشتری حذف شد."); await loadCustomers();
  }

  return (
    <main dir="rtl" className="min-h-screen bg-[#f3f5f9] px-3 py-5 text-[#26364b] sm:px-6 sm:py-7">
      <div className="mx-auto max-w-5xl">
        <Link href="/" className="text-xs font-semibold text-[#2871ca]">← بازگشت به داشبورد</Link>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-black text-[#173452]">مشتریان</h1>
            <p className="mt-2 text-xs text-slate-500">ثبت و نگهداری اطلاعات و راه‌های ارتباط با مشتریان کارگاه</p>
          </div>
          <button type="button" onClick={() => { setShowForm((value) => !value); setEditingId(null); setName(""); setPhone(""); setAddress(""); setNotes(""); setError(""); setMessage(""); }}
            className="rounded-xl bg-[#2871ca] px-4 py-3 text-xs font-bold text-white">
            {showForm ? "بستن فرم" : "+ ثبت مشتری جدید"}
          </button>
        </div>

        {showForm && (
          <section className="mt-5 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
            <h2 className="text-sm font-black">{editingId ? "ویرایش اطلاعات مشتری" : "اطلاعات مشتری جدید"}</h2>
            <form onSubmit={saveCustomer} className="mt-4 grid gap-3 sm:grid-cols-2">
              <label className="text-xs font-semibold text-slate-600">
                نام مشتری <span className="text-red-500">*</span>
                <input required value={name} onChange={(event) => setName(event.target.value)} placeholder="نام و نام خانوادگی یا نام شرکت"
                  className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-3 text-sm outline-none focus:border-blue-500" />
              </label>
              <label className="text-xs font-semibold text-slate-600">
                شماره تماس
                <input type="tel" value={phone} onChange={(event) => setPhone(event.target.value)} placeholder="مثلاً ۰۹۱۷..."
                  className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-3 text-left text-sm outline-none focus:border-blue-500" />
              </label>
              <label className="text-xs font-semibold text-slate-600 sm:col-span-2">
                نشانی
                <input value={address} onChange={(event) => setAddress(event.target.value)} placeholder="نشانی مشتری"
                  className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-3 text-sm outline-none focus:border-blue-500" />
              </label>
              <label className="text-xs font-semibold text-slate-600 sm:col-span-2">
                توضیحات
                <textarea rows={2} value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="توضیحات تکمیلی (اختیاری)"
                  className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-3 text-sm outline-none focus:border-blue-500" />
              </label>
              <div className="flex flex-wrap gap-2 sm:col-span-2">
                <button type="submit" disabled={saving} className="rounded-xl bg-[#2871ca] px-5 py-3 text-xs font-bold text-white disabled:opacity-50">
                  {saving ? "در حال ذخیره..." : editingId ? "ذخیره تغییرات" : "ذخیره مشتری"}
                </button>
                <button type="button" onClick={() => { setShowForm(false); setEditingId(null); }} className="rounded-xl border border-slate-200 px-5 py-3 text-xs font-semibold text-slate-600">انصراف</button>
              </div>
            </form>
          </section>
        )}

        {error && <p role="alert" className="mt-4 rounded-xl bg-red-50 p-3 text-xs leading-6 text-red-700">{error}</p>}
        {message && <p role="status" className="mt-4 rounded-xl bg-emerald-50 p-3 text-xs leading-6 text-emerald-700">{message}</p>}


        {viewingCustomer && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-3" onClick={() => setViewingCustomer(null)}>
            <section role="dialog" aria-modal="true" aria-labelledby="customer-details-title" className="w-full max-w-lg rounded-2xl bg-white p-5 shadow-xl" onClick={(event) => event.stopPropagation()}>
              <div className="flex items-center justify-between gap-3">
                <h2 id="customer-details-title" className="text-base font-black text-[#173452]">اطلاعات مشتری</h2>
                <button type="button" onClick={() => setViewingCustomer(null)} className="rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-600">بستن</button>
              </div>
              <div className="mt-4 space-y-3 text-sm">
                <div><span className="text-slate-400">نام مشتری: </span><span className="font-bold">{viewingCustomer.name}</span></div>
                <div><span className="text-slate-400">شماره تماس: </span>{viewingCustomer.phone || "ثبت نشده"}</div>
                <div><span className="text-slate-400">نشانی: </span>{viewingCustomer.address || "ثبت نشده"}</div>
                <div><span className="text-slate-400">توضیحات: </span><span className="whitespace-pre-wrap">{viewingCustomer.notes || "ندارد"}</span></div>
              </div>
              <div className="mt-5 flex flex-wrap justify-between gap-2">
                <Link href={`/finance/statement/${viewingCustomer.id}`} onClick={() => setViewingCustomer(null)} className="rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white">صورتحساب تفصیلی</Link>
                <button type="button" onClick={() => { editCustomer(viewingCustomer); setViewingCustomer(null); }} className="rounded-xl bg-[#2871ca] px-4 py-2.5 text-xs font-bold text-white">ویرایش اطلاعات</button>
              </div>
            </section>
          </div>
        )}

        <section className="mt-5 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-black">فهرست مشتریان</h2>
              <p className="mt-1 text-[11px] text-slate-400">{customers.length.toLocaleString("fa-IR")} مشتری ثبت‌شده</p>
            </div>
            <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="جست‌وجوی نام، شماره یا نشانی..."
              className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-xs outline-none focus:border-blue-500 sm:max-w-xs" />
          </div>

          {loading ? (
            <p className="py-12 text-center text-xs text-slate-400">در حال دریافت فهرست مشتریان...</p>
          ) : filteredCustomers.length === 0 ? (
            <div className="py-12 text-center">
              <div className="text-sm font-bold text-slate-600">{search ? "مشتری‌ای با این مشخصات پیدا نشد." : "هنوز مشتری‌ای ثبت نشده است."}</div>
              <p className="mt-2 text-xs text-slate-400">{search ? "عبارت جست‌وجو را تغییر بده." : "برای شروع، روی «ثبت مشتری جدید» بزن."}</p>
            </div>
          ) : (
            <div className="mt-4 divide-y divide-slate-100">
              {filteredCustomers.map((customer) => (
                <article key={customer.id} className="py-4 first:pt-2">
                  <div className="flex items-start justify-between gap-3"><div className="min-w-0 flex-1">
                  <div className="font-bold text-sm">{customer.name}</div>
                  <div className="mt-2 flex flex-wrap gap-x-5 gap-y-2 text-xs text-slate-500">
                    {customer.phone && <span dir="ltr">{customer.phone}</span>}
                    {customer.address && <span>{customer.address}</span>}
                  </div>
                  {customer.notes && <p className="mt-2 text-xs leading-6 text-slate-400">{customer.notes}</p>}

                    </div><div className="flex shrink-0 flex-wrap gap-2">
                      <button type="button" onClick={() => setViewingCustomer(customer)} className="rounded-lg border border-slate-200 px-3 py-2 text-[11px] font-semibold text-slate-700">نمایش</button>
                      <button type="button" onClick={() => editCustomer(customer)} className="rounded-lg border border-blue-200 px-3 py-2 text-[11px] font-semibold text-blue-700">ویرایش</button>
                      <button type="button" onClick={() => deleteCustomer(customer.id)} className="rounded-lg border border-red-200 px-3 py-2 text-[11px] font-semibold text-red-600">حذف</button>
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
