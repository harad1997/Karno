"use client";

import { ReactNode, useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import MainNavigation from "./components/main-navigation";
import ThemePicker from "./components/theme-picker";
import { setActiveWorkspaceId } from "@/lib/workspace-context";

export default function AuthGate({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [configured, setConfigured] = useState(true);
  const [workspaces, setWorkspaces] = useState<{ id: string; name: string }[]>([]);
  const [activeWorkspaceId, setActiveWorkspaceIdState] = useState("");
  const [editingWorkspaceName, setEditingWorkspaceName] = useState(false);
  const [workspaceNameDraft, setWorkspaceNameDraft] = useState("");
  const [savingWorkspaceName, setSavingWorkspaceName] = useState(false);
  const [workspaceNameError, setWorkspaceNameError] = useState("");
  const [workspaceMenuOpen, setWorkspaceMenuOpen] = useState(false);
  const [confirmDeleteWorkspace, setConfirmDeleteWorkspace] = useState(false);
  const [deletingWorkspace, setDeletingWorkspace] = useState(false);
  const [deleteWorkspaceError, setDeleteWorkspaceError] = useState("");
  const isPublicPath = pathname === "/login" || pathname === "/forgot-password" || pathname === "/update-password";

  useEffect(() => {
    if (isPublicPath) {
      setReady(true);
      return;
    }

    setReady(false);
    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      setConfigured(false);
      setReady(true);
      return;
    }

    let alive = true;
    supabase.auth.getSession().then(({ data }) => {
      if (!alive) return;
      if (!data.session) router.replace("/login");
      else setReady(true);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!alive) return;
      if (!session && !isPublicPath) router.replace("/login");
      else setReady(true);
    });

    return () => {
      alive = false;
      listener.subscription.unsubscribe();
    };
  }, [isPublicPath, pathname, router]);

  useEffect(() => {
    if (isPublicPath) return;
    let alive = true;
    async function loadWorkspaces() {
      const supabase = getSupabaseBrowserClient();
      if (!supabase) return;
      const { data: auth } = await supabase.auth.getUser();
      if (!auth.user) return;
      const { data: memberships, error } = await supabase.from("workspace_members").select("workspace_id").eq("user_id", auth.user.id);
      if (error || !memberships?.length) return;
      const ids = memberships.map((item) => item.workspace_id).filter(Boolean);
      const { data: rows, error: workspaceError } = await supabase.from("workspaces").select("id,name").in("id", ids);
      if (!alive || workspaceError || !rows?.length) return;
      const stored = window.localStorage.getItem("karno-active-workspace") ?? "";
      const active = rows.some((row) => row.id === stored) ? stored : rows[0].id;
      if (active !== stored) window.localStorage.setItem("karno-active-workspace", active);
      setWorkspaces(rows as { id: string; name: string }[]);
      setActiveWorkspaceIdState(active);
    }
    void loadWorkspaces();
    return () => { alive = false; };
  }, [isPublicPath, pathname]);

  async function saveWorkspaceName() {
    const nextName = workspaceNameDraft.trim();
    if (!activeWorkspaceId || !nextName) {
      setWorkspaceNameError("نام کارگاه را وارد کن.");
      return;
    }
    setSavingWorkspaceName(true);
    setWorkspaceNameError("");
    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      setWorkspaceNameError("اتصال به پایگاه داده برقرار نیست.");
      setSavingWorkspaceName(false);
      return;
    }
    const { error } = await supabase.from("workspaces").update({ name: nextName }).eq("id", activeWorkspaceId);
    setSavingWorkspaceName(false);
    if (error) {
      setWorkspaceNameError("تغییر نام انجام نشد. ممکن است دسترسی ویرایش این کارگاه را نداشته باشی.");
      return;
    }
    setWorkspaces((current) => current.map((workspace) => workspace.id === activeWorkspaceId ? { ...workspace, name: nextName } : workspace));
    setEditingWorkspaceName(false);
  }

  async function deleteCurrentWorkspace() {
    if (!activeWorkspaceId || workspaces.length <= 1) {
      setDeleteWorkspaceError("حداقل یک کارگاه باید در حساب باقی بماند.");
      return;
    }
    setDeletingWorkspace(true);
    setDeleteWorkspaceError("");
    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      setDeleteWorkspaceError("اتصال به پایگاه داده برقرار نیست.");
      setDeletingWorkspace(false);
      return;
    }
    const { error } = await supabase.rpc("delete_empty_workspace", { p_workspace_id: activeWorkspaceId });
    setDeletingWorkspace(false);
    if (error) {
      setDeleteWorkspaceError(error.message.includes("اطلاعات ثبت‌شده") ? "این کارگاه اطلاعات ثبت‌شده دارد و برای محافظت از اطلاعات، حذف نشد." : error.message.includes("فقط مالک") ? "فقط مالک کارگاه اجازه حذف آن را دارد." : "حذف کارگاه انجام نشد. دوباره تلاش کن.");
      return;
    }
    const remaining = workspaces.filter((workspace) => workspace.id !== activeWorkspaceId);
    setWorkspaces(remaining);
    setActiveWorkspaceId(remaining[0].id);
    setConfirmDeleteWorkspace(false);
    setWorkspaceMenuOpen(false);
    window.location.reload();
  }

  function switchWorkspace(workspaceId: string) {
    if (!workspaces.some((workspace) => workspace.id === workspaceId)) return;
    setActiveWorkspaceId(workspaceId);
    setActiveWorkspaceIdState(workspaceId);
    window.location.reload();
  }

  if (isPublicPath) return <>{children}</>;
  if (!ready) {
    return <div dir="rtl" className="flex min-h-screen items-center justify-center text-sm text-slate-500">در حال بررسی ورود...</div>;
  }
  if (!configured) {
    return <div dir="rtl" className="flex min-h-screen items-center justify-center bg-slate-50 p-6 text-center text-sm leading-7 text-slate-600">اتصال کارنو به Supabase هنوز تنظیم نشده است. فایل تنظیمات محیطی را طبق راهنمای پروژه بساز و برنامه را دوباره اجرا کن.</div>;
  }
  const now = new Date();
  const persianDate = new Intl.DateTimeFormat("fa-IR-u-ca-persian", { day: "numeric", month: "long", year: "numeric" }).format(now);
  const weekday = new Intl.DateTimeFormat("fa-IR-u-ca-persian", { weekday: "long" }).format(now);
  const gregorian = new Intl.DateTimeFormat("fa-IR-u-ca-gregory", { day: "numeric", month: "long", year: "numeric" }).format(now);

  return (
    <div className="flex h-dvh flex-col overflow-hidden">
      <header dir="rtl" className="karno-topbar text-white shadow-sm print:hidden">
        <div className="mx-auto flex min-h-[76px] max-w-[1500px] items-center gap-3 px-3 py-3 sm:gap-4 sm:px-7">
          <MainNavigation />
          <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-3">
            <img src="/karno-mark.webp" alt="لوگوی کارنو" className="karno-brand-mark h-14 w-14 shrink-0 object-contain sm:h-[68px] sm:w-[68px]" />
            <div className="min-w-0"><div className="text-xl font-black tracking-tight">کارنو</div><div className="mt-1 whitespace-nowrap text-[10px] text-slate-300 sm:text-xs">مدیریت هوشمند کسب‌وکار</div></div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <ThemePicker />
            <a
              href="/account"
              aria-label="تنظیمات حساب کاربری"
              title="تنظیمات حساب کاربری"
              className="group flex h-10 w-10 items-center justify-center rounded-xl border border-white/15 bg-white/10 text-white shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-white/30 hover:bg-[#2672ce] hover:shadow-md active:translate-y-0"
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.7"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="block h-5 w-5 shrink-0"
                aria-hidden="true"
              >
                <path d="M9.6 3.2h4.8l.45 2.15a7 7 0 0 1 1.55.9l2.1-.65 2.4 4.15-1.65 1.5a7 7 0 0 1 0 1.8l1.65 1.5-2.4 4.15-2.1-.65a7 7 0 0 1-1.55.9l-.45 2.15H9.6l-.45-2.15a7 7 0 0 1-1.55-.9l-2.1.65-2.4-4.15 1.65-1.5a7 7 0 0 1 0-1.8L3.1 9.75 5.5 5.6l2.1.65a7 7 0 0 1 1.55-.9L9.6 3.2Z" />
                <circle cx="12" cy="12" r="3.1" />
              </svg>
            </a>
          </div>
        </div>
      </header>
      <div dir="rtl" className="karno-subheader border-b border-slate-200 bg-white print:hidden">
        <div className="mx-auto flex max-w-[1500px] flex-wrap items-center justify-end gap-4 px-4 py-2.5 text-xs sm:px-7">
            <span className="hidden h-8 border-r border-slate-200 sm:block" />
            <div className="ml-4 flex flex-col gap-1 text-slate-500">
              <span className="font-semibold text-slate-600">{weekday}، {persianDate}</span>
              <span className="text-[10px] text-slate-400">{gregorian}</span>
            </div>
          <div className="flex flex-wrap items-center gap-3 text-slate-500">
            <span>کارگاه من</span>
            <span className="text-slate-300">|</span>
            <div className="relative">
              <button
                type="button"
                aria-haspopup="menu"
                aria-expanded={workspaceMenuOpen}
                onClick={() => setWorkspaceMenuOpen((open) => !open)}
                disabled={!activeWorkspaceId}
                className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-[#26364b] shadow-sm hover:border-blue-300 hover:bg-slate-50 disabled:opacity-50"
              >
                <span>{workspaces.find((workspace) => workspace.id === activeWorkspaceId)?.name ?? "در حال دریافت..."}</span>
                <span className="text-[10px] text-slate-400">⌄</span>
              </button>
              {workspaceMenuOpen && (
                <div role="menu" className="absolute left-0 top-full z-[90] mt-2 min-w-[210px] overflow-hidden rounded-xl border border-slate-200 bg-white py-1 text-right shadow-xl">
                  <div className="border-b border-slate-100 px-3 py-2 text-[10px] font-semibold text-slate-400">انتخاب کارگاه</div>
                  {workspaces.map((workspace) => (
                    <button
                      key={workspace.id}
                      type="button"
                      role="menuitem"
                      onClick={() => { setWorkspaceMenuOpen(false); if (workspace.id !== activeWorkspaceId) switchWorkspace(workspace.id); }}
                      className="flex w-full items-center justify-between gap-3 px-3 py-2.5 text-xs font-semibold text-slate-700 hover:bg-blue-50"
                    >
                      <span>{workspace.name}</span>
                      {workspace.id === activeWorkspaceId && <span className="text-blue-700">✓ فعال</span>}
                    </button>
                  ))}
                  <div className="my-1 border-t border-slate-100" />
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => { const active = workspaces.find((workspace) => workspace.id === activeWorkspaceId); setWorkspaceNameDraft(active?.name ?? ""); setWorkspaceNameError(""); setWorkspaceMenuOpen(false); setEditingWorkspaceName(true); }}
                    className="w-full px-3 py-2.5 text-right text-xs font-semibold text-slate-600 hover:bg-slate-50"
                  >
                    ✎ ویرایش نام کارگاه
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => { setDeleteWorkspaceError(""); setWorkspaceMenuOpen(false); setConfirmDeleteWorkspace(true); }}
                    disabled={workspaces.length <= 1}
                    className="w-full px-3 py-2.5 text-right text-xs font-semibold text-red-600 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    حذف کامل این کارگاه
                  </button>
                  <a
                    href="/setup-workspace?new=1"
                    role="menuitem"
                    onClick={() => setWorkspaceMenuOpen(false)}
                    className="block px-3 py-2.5 text-xs font-bold text-blue-700 hover:bg-blue-50"
                  >
                    + ساخت کارگاه جدید
                  </a>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
      <main dir="rtl" className="min-h-0 flex-1 overflow-y-auto overscroll-contain lg:mr-60">{children}</main>
      {confirmDeleteWorkspace && (
        <div dir="rtl" className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/50 p-4" onMouseDown={(event) => { if (event.target === event.currentTarget && !deletingWorkspace) setConfirmDeleteWorkspace(false); }}>
          <section role="dialog" aria-modal="true" aria-labelledby="delete-workspace-title" className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-5 text-slate-800 shadow-2xl">
            <h2 id="delete-workspace-title" className="text-base font-extrabold text-red-700">حذف کامل کارگاه</h2>
            <p className="mt-2 text-sm leading-7 text-slate-600">کارگاه «{workspaces.find((workspace) => workspace.id === activeWorkspaceId)?.name}» برای حذف بررسی می‌شود. فقط اگر هیچ اطلاعاتی در آن ثبت نشده باشد حذف خواهد شد. کارگاه‌های دیگر دست‌نخورده می‌مانند.</p>
            {deleteWorkspaceError && <p role="alert" className="mt-2 text-xs leading-6 text-red-600">{deleteWorkspaceError}</p>}
            <div className="mt-4 flex gap-2">
              <button type="button" onClick={() => void deleteCurrentWorkspace()} disabled={deletingWorkspace || workspaces.length <= 1} className="flex-1 rounded-xl bg-red-600 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50">{deletingWorkspace ? "در حال بررسی و حذف..." : "تأیید حذف کارگاه"}</button>
              <button type="button" onClick={() => setConfirmDeleteWorkspace(false)} disabled={deletingWorkspace} className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-600">انصراف</button>
            </div>
          </section>
        </div>
      )}
      {editingWorkspaceName && (
        <div dir="rtl" className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/50 p-4" onMouseDown={(event) => { if (event.target === event.currentTarget && !savingWorkspaceName) setEditingWorkspaceName(false); }}>
          <section role="dialog" aria-modal="true" aria-labelledby="edit-workspace-title" className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-5 text-slate-800 shadow-2xl">
            <h2 id="edit-workspace-title" className="text-base font-extrabold">ویرایش نام کارگاه</h2>
            <p className="mt-1 text-xs leading-6 text-slate-500">فقط نام کارگاه فعال تغییر می‌کند؛ اطلاعات، سفارش‌ها و حساب‌های آن دست‌نخورده می‌مانند.</p>
            <input autoFocus value={workspaceNameDraft} onChange={(event) => setWorkspaceNameDraft(event.target.value)} maxLength={100} placeholder="نام کارگاه" className="mt-4 w-full rounded-xl border border-slate-300 bg-white px-3 py-3 text-sm text-slate-800 outline-none focus:border-blue-500" />
            {workspaceNameError && <p role="alert" className="mt-2 text-xs text-red-600">{workspaceNameError}</p>}
            <div className="mt-4 flex gap-2">
              <button type="button" onClick={() => void saveWorkspaceName()} disabled={savingWorkspaceName || !workspaceNameDraft.trim()} className="flex-1 rounded-xl bg-blue-700 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50">{savingWorkspaceName ? "در حال ذخیره..." : "ذخیره تغییرات"}</button>
              <button type="button" onClick={() => setEditingWorkspaceName(false)} disabled={savingWorkspaceName} className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-600">انصراف</button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
