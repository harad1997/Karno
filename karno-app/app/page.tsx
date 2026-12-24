
const orders = [
  { id: "ORD-1405", customer: "نمونه مشتری الف", product: "پنجره UPVC", date: "۱۴۰۵/۰۹/۲۰", amount: "۳۸,۵۰۰,۰۰۰", status: "در حال تولید", color: "amber" },
  { id: "ORD-1404", customer: "نمونه مشتری ب", product: "درب ضد سرقت", date: "۱۴۰۵/۰۹/۱۹", amount: "۲۷,۰۰۰,۰۰۰", status: "آماده نصب", color: "blue" },
  { id: "ORD-1403", customer: "نمونه مشتری پ", product: "توری", date: "۱۴۰۵/۰۹/۱۷", amount: "۱۸,۲۰۰,۰۰۰", status: "در انتظار تأیید", color: "slate" },
  { id: "ORD-1402", customer: "نمونه مشتری ت", product: "پنجره UPVC", date: "۱۴۰۵/۰۹/۱۵", amount: "۴۴,۸۰۰,۰۰۰", status: "تکمیل‌شده", color: "green" },
];

const stats = [
  { title: "سفارش‌های امروز", value: "۳", note: "۱ سفارش جدید", icon: "▤", color: "blue" },
  { title: "دریافتی این ماه", value: "۱۲۸,۴۰۰,۰۰۰", unit: "تومان", note: "نسبت به ماه قبل", icon: "↗", color: "blue" },
  { title: "مانده حساب مشتریان", value: "۵۲,۲۰۰,۰۰۰", unit: "تومان", note: "۵ حساب دارای بدهی", icon: "◎", color: "blue" },
  { title: "پرداختی این ماه", value: "۷۶,۲۰۰,۰۰۰", unit: "تومان", note: "خرید و هزینه‌ها", icon: "↙", color: "blue" },
];

export default function Home() {
  const now = new Date();

const persianDate = new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
  day: "numeric",
  month: "long",
  year: "numeric",
}).format(now);

const weekday = new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
  weekday: "long",
}).format(now);

const today = `${weekday}، ${persianDate}`;
const gregorian = new Intl.DateTimeFormat("fa-IR-u-ca-gregory", {
  day: "numeric",
  month: "long",
  year: "numeric",
}).format(now);

  return (
    <main dir="rtl" className="min-h-screen bg-[#f3f5f9] text-[#26364b]">
      <header className="bg-[#142b45] text-white shadow-sm">
        <div className="mx-auto flex max-w-[1500px] items-center justify-between px-4 py-3 sm:px-7">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#3689ed] to-[#1d5eae] shadow-inner shadow-white/15">
              <svg viewBox="0 0 40 40" className="h-7 w-7" fill="none" aria-hidden="true">
                <path d="M10 6V34" stroke="white" strokeWidth="4.5" strokeLinecap="round" />
                <path d="M12 20L29 7" stroke="white" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M12 20L29 33" stroke="#BBD9FF" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </div>
            <div>
              <div className="text-base font-black">کارنو</div>
              <div className="mt-0.5 text-[10px] text-slate-300">مدیریت هوشمند کسب‌وکار</div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#2672ce] text-lg">⚙</button>
            <button className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/10 text-lg">☰</button>
          </div>
        </div>
      </header>

      <div className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-[1500px] flex-wrap items-center justify-between gap-3 px-4 py-2.5 text-xs sm:px-7">
          <div className="flex items-center gap-3 text-slate-500">
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-blue-50 text-blue-700">م</span>
            <span className="text-slate-300">♧</span>
            <div className="flex flex-col gap-1">
  <span className="font-semibold text-slate-600">{today}</span>
  <span className="text-[10px] text-slate-400">{gregorian}</span>
</div>
            <span className="text-slate-300">▦</span>
          </div>
          <div className="flex items-center gap-2 text-slate-500">
            <span>کارگاه من</span>
            <span className="text-slate-300">|</span>
            <span className="font-semibold text-[#26364b]">کارگاه اطلس</span>
            <span>⌄</span>
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-[1500px] px-3 py-5 sm:px-6 sm:py-7">
        <section className="mb-5 flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="mb-2 text-[11px] text-slate-400">داشبورد کارگاه / صفحه اصلی</div>
            <h1 className="text-xl font-black text-[#26364b] sm:text-2xl">سلام، روزت بخیر 👋</h1>
            <p className="mt-1 text-xs text-slate-500">وضعیت کلی کارگاهت رو اینجا می‌تونی دنبال کنی.</p>
          </div>
          <button className="rounded-lg bg-[#2871ca] px-4 py-2.5 text-xs font-bold text-white shadow-sm">
            + سفارش جدید
          </button>
        </section>

        <section className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
          {stats.map((item) => (
            <article key={item.title} className="flex min-h-[104px] items-start justify-between rounded-xl border border-slate-200/80 bg-white p-4 shadow-sm">
              <div>
                <div className="text-xs text-slate-500">{item.title}</div>
                <div className="mt-3 flex flex-wrap items-baseline gap-1.5">
                  <strong className="text-lg font-black tracking-tight text-[#26364b]">{item.value}</strong>
                  {item.unit && <span className="text-[10px] text-slate-500">{item.unit}</span>}
                </div>
                <div className="mt-2 text-[10px] text-slate-400">{item.note}</div>
              </div>
              <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#edf3fc] text-lg text-[#3977c4]">{item.icon}</span>
            </article>
          ))}
        </section>

        <section className="mb-5 rounded-xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-black">آخرین سفارش‌ها</h2>
              <p className="mt-1 text-[10px] text-slate-400">پیگیری وضعیت سفارش‌های کارگاه</p>
            </div>
            <button className="text-[11px] font-semibold text-[#3977c4]">مشاهده همه</button>
          </div>
          <div className="hidden grid-cols-[1fr_1.4fr_1fr_1.2fr_1fr] gap-3 border-b border-slate-100 pb-3 text-[10px] text-slate-400 sm:grid">
            <span>کد سفارش</span><span>مشتری و محصول</span><span>تاریخ</span><span>مبلغ کل</span><span>وضعیت</span>
          </div>
          <div className="divide-y divide-slate-100">
            {orders.map((order) => (
              <div key={order.id} className="grid grid-cols-2 gap-3 py-3 text-xs sm:grid-cols-[1fr_1.4fr_1fr_1.2fr_1fr] sm:items-center">
                <span className="font-semibold text-slate-600">{order.id}</span>
                <div>
                  <div className="font-bold">{order.customer}</div>
                  <div className="mt-1 text-[10px] text-slate-400">{order.product}</div>
                </div>
                <span className="text-[10px] text-slate-500">{order.date}</span>
                <span className="font-semibold">{order.amount} تومان</span>
                <span className={`w-fit rounded-full px-2.5 py-1 text-[10px] ${
                  order.color === "amber" ? "bg-amber-50 text-amber-700" :
                  order.color === "blue" ? "bg-blue-50 text-blue-700" :
                  order.color === "green" ? "bg-emerald-50 text-emerald-700" :
                  "bg-slate-100 text-slate-600"
                }`}>{order.status}</span>
              </div>
            ))}
          </div>
        </section>

        <section className="mb-5 rounded-xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-black">نمای کلی مالی</h2>
              <p className="mt-1 text-[10px] text-slate-400">خلاصه گردش مالی ماه جاری</p>
            </div>
            <span className="text-slate-400">•••</span>
          </div>
          <div className="mt-4 rounded-lg bg-[#f6f8fc] p-4">
            <div className="text-[10px] text-slate-500">خالص جریان نقدی</div>
            <div className="mt-2 text-lg font-black">+۵۲,۲۰۰,۰۰۰ تومان</div>
            <span className="mt-2 inline-block rounded-full bg-emerald-50 px-2.5 py-1 text-[10px] text-emerald-700">مثبت</span>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-4 text-xs sm:grid-cols-4">
            <div><div className="text-[10px] text-slate-400">دریافتی‌ها</div><strong className="mt-2 block">۱۲۸/۴ میلیون</strong></div>
            <div><div className="text-[10px] text-slate-400">پرداختی‌ها</div><strong className="mt-2 block">۷۶/۲ میلیون</strong></div>
            <div><div className="text-[10px] text-slate-400">آخرین دریافت</div><strong className="mt-2 block">۱۸,۵۰۰,۰۰۰</strong></div>
            <div><div className="text-[10px] text-slate-400">آخرین پرداخت</div><strong className="mt-2 block">۹,۵۰۰,۰۰۰</strong></div>
          </div>
          <button className="mt-5 text-[11px] font-semibold text-[#3977c4]">رفتن به گردش حساب ←</button>
        </section>

        <section className="grid gap-4 sm:grid-cols-2">
          <article className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-5">
            <h2 className="text-sm font-black">یادآوری‌های انبار</h2>
            <p className="mt-1 text-[10px] text-slate-400">موارد نیازمند بررسی</p>
            <div className="mt-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div><div className="text-xs font-semibold">پروفیل UPVC سفید</div><div className="mt-1 text-[10px] text-slate-400">موجودی نمونه: ۱۲ شاخه</div></div>
                <span className="rounded-full bg-amber-50 px-3 py-1 text-[10px] text-amber-700">رو به اتمام</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <div><div className="text-xs font-semibold">یراق‌آلات پنجره</div><div className="mt-1 text-[10px] text-slate-400">موجودی نمونه: ۲ بسته</div></div>
                <span className="rounded-full bg-blue-50 px-3 py-1 text-[10px] text-blue-700">نیاز به خرید</span>
              </div>
            </div>
            <button className="mt-5 text-[11px] text-[#3977c4]">مشاهده موجودی انبار ←</button>
          </article>

          <article className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-5">
            <h2 className="text-sm font-black">وضعیت تولید و نصب</h2>
            <p className="mt-1 text-[10px] text-slate-400">کارهای در جریان</p>
            <div className="mt-5 grid grid-cols-3 gap-2">
              <div className="rounded-xl bg-amber-50 p-3 text-center">
                <strong className="block text-xl text-amber-700">۵</strong>
                <span className="mt-1 block text-[10px] text-amber-700">در حال تولید</span>
              </div>
              <div className="rounded-xl bg-blue-50 p-3 text-center">
                <strong className="block text-xl text-blue-700">۳</strong>
                <span className="mt-1 block text-[10px] text-blue-700">آماده نصب</span>
              </div>
              <div className="rounded-xl bg-emerald-50 p-3 text-center">
                <strong className="block text-xl text-emerald-700">۸</strong>
                <span className="mt-1 block text-[10px] text-emerald-700">تکمیل‌شده</span>
              </div>
            </div>
          </article>
        </section>

        <footer className="py-7 text-center text-[10px] text-slate-400">
          تمام اعداد و اطلاعات این صفحه نمونه هستند و با ثبت اطلاعات واقعی جایگزین می‌شوند.
        </footer>
      </div>
    </main>
  );
}
