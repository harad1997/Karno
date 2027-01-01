"use client";


import { ReactNode, useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import MainNavigation from "./components/main-navigation";
import ThemePicker from "./components/theme-picker";
import { setActiveWorkspaceId } from "@/lib/workspace-context";

const KARNO_MARK_DATA = "data:image/webp;base64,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";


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
            <img src={KARNO_MARK_DATA} alt="لوگوی کارنو" className="karno-brand-mark h-14 w-14 shrink-0 object-contain sm:h-[68px] sm:w-[68px]" />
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
