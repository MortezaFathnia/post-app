import Link from "next/link";
import { prisma } from "@/lib/prisma";

function getContractTypeTitle(contractType: string) {
  switch (contractType) {
    case "MORABAHA": return "مرابحه";
    case "CREDIT_CARD": return "مرابحه کارت اعتباری";
    case "DEBT_DISCOUNTING": return "خرید دین";
    case "INTEREST_FREE_LOAN": return "قرض الحسنه";
    default: return "نامشخص";
  }
}

function getLoanTypeTitle(loanType: string | null, installmentCount: string | null, repaymentMethod: string | null) {
  if (loanType === "MATURITY") return "سررسیدی";
  if (loanType === "INSTALLMENT") return "اقساط";

  const count = Number.parseInt((installmentCount ?? "").replace(/[^0-9]/g, ""), 10);
  if (Number.isFinite(count) && count > 1) return "اقساط";
  if (Number.isFinite(count) && count === 1) return "سررسیدی";

  const method = (repaymentMethod ?? "").trim();
  if (/اقساط|قسطی/.test(method)) return "اقساط";
  if (/سررسید|یکجا/.test(method)) return "سررسیدی";
  return "—";
}

function getApplicantName(customer: { name: string | null; lastName: string | null; companyName: string | null } | null | undefined) {
  if (!customer) return "—";
  return customer.companyName || [customer.name, customer.lastName].filter(Boolean).join(" ") || "—";
}

function formatCount(value: number) {
  return new Intl.NumberFormat("fa-IR").format(value);
}

function formatUploadDate(date: Date) {
  return new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    timeZone: "Asia/Tehran",
  }).format(date);
}

export default async function DashboardPage() {
  const [
    totalContracts,
    morabahaContracts,
    creditCardContracts,
    debtDiscountingContracts,
    maturityContracts,
    installmentContracts,
    recentContracts,
  ] = await Promise.all([
    prisma.contractDetails.count(),
    prisma.contractDetails.count({ where: { contractType: "MORABAHA" } }),
    prisma.contractDetails.count({ where: { contractType: "CREDIT_CARD" } }),
    prisma.contractDetails.count({ where: { contractType: "DEBT_DISCOUNTING" } }),
    prisma.contractDetails.count({ where: { loanType: "MATURITY" } }),
    prisma.contractDetails.count({ where: { loanType: "INSTALLMENT" } }),
    prisma.contractDetails.findMany({
      where: { creationSource: "EXCEL" },
      orderBy: { createdAt: "desc" },
      take: 8,
      select: {
        id: true,
        createdAt: true,
        contractNumber: true,
        approvalDate: true,
        requestDate: true,
        contractReference: true,
        facilityNumber: true,
        contractType: true,
        loanType: true,
        installmentCount: true,
        repaymentMethod: true,
        customer: {
          select: { name: true, lastName: true, companyName: true },
        },
        customerLinks: {
          where: { role: "BORROWER" },
          take: 1,
          select: {
            customer: {
              select: { name: true, lastName: true, companyName: true },
            },
          },
        },
      },
    }),
  ]);

  const stats = [
    { title: "کل قراردادها", value: totalContracts, icon: "▤", tone: "blue" },
    { title: "قرارداد مرابحه", value: morabahaContracts, icon: "◈", tone: "indigo" },
    { title: "مرابحه کارت اعتباری", value: creditCardContracts, icon: "▣", tone: "violet" },
    { title: "قرارداد خرید دین", value: debtDiscountingContracts, icon: "⇄", tone: "cyan" },
    { title: "تسهیلات سررسیدی", value: maturityContracts, icon: "◷", tone: "emerald" },
    { title: "تسهیلات اقساط", value: installmentContracts, icon: "≋", tone: "amber" },
  ];

  const iconTone: Record<string, string> = {
    blue: "bg-blue-50 text-blue-700",
    indigo: "bg-indigo-50 text-indigo-700",
    violet: "bg-violet-50 text-violet-700",
    cyan: "bg-cyan-50 text-cyan-700",
    emerald: "bg-emerald-50 text-emerald-700",
    amber: "bg-amber-50 text-amber-700",
  };

  return (
    <div className="space-y-8" dir="rtl">
      <section className="flex flex-col justify-between gap-4 rounded-2xl bg-gradient-to-l from-slate-900 to-blue-900 p-6 text-white shadow-sm sm:flex-row sm:items-center sm:p-8">
        <div>
          <p className="text-sm font-medium text-blue-200">پنل مدیریت</p>
          <h1 className="mt-2 text-2xl font-extrabold sm:text-3xl">داشبورد قراردادها</h1>
          <p className="mt-2 text-sm leading-6 text-slate-300">نمای کلی قراردادها، تسهیلات و آخرین ثبت‌های سامانه</p>
        </div>
        <Link href="/dashboard/upload" className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-bold text-blue-800 transition hover:bg-blue-50">
          <span className="text-lg" aria-hidden="true">＋</span> ثبت قرارداد جدید
        </Link>
      </section>

      <section aria-label="آمار قراردادها" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {stats.map((stat) => (
          <div key={stat.title} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md sm:p-6">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-sm font-medium text-slate-500">{stat.title}</p>
                <p className="mt-3 text-3xl font-extrabold tracking-tight text-slate-900">{formatCount(stat.value)}</p>
              </div>
              <span className={`flex h-12 w-12 items-center justify-center rounded-2xl text-xl ${iconTone[stat.tone]}`} aria-hidden="true">{stat.icon}</span>
            </div>
          </div>
        ))}
      </section>

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-col gap-3 border-b border-slate-100 px-5 py-5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div>
            <h2 className="text-lg font-bold text-slate-900">آخرین قراردادها</h2>
            <p className="mt-1 text-sm text-slate-500">آخرین ۸ قرارداد ثبت‌شده در سامانه</p>
          </div>
          <Link href="/dashboard/contracts" className="text-sm font-bold text-blue-700 hover:text-blue-800">مشاهده همه قراردادها ←</Link>
        </div>

        {recentContracts.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-2xl" aria-hidden="true">▤</div>
            <h3 className="mt-4 font-bold text-slate-900">هنوز قراردادی ثبت نشده است</h3>
            <p className="mt-2 text-sm text-slate-500">برای شروع، فایل Excel قرارداد را بارگذاری کنید.</p>
            <Link href="/dashboard/upload" className="mt-5 inline-flex rounded-xl bg-blue-600 px-5 py-3 text-sm font-bold text-white transition hover:bg-blue-700">ثبت اولین قرارداد</Link>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1200px] text-right text-sm">
              <thead className="border-b border-slate-100 bg-slate-50 text-slate-600">
                <tr>
                  <th className="whitespace-nowrap px-4 py-3 font-semibold text-slate-700">#</th>
                  <th className="px-5 py-4 font-semibold text-gray-700">شماره قرارداد</th>
                  <th className="px-5 py-4 font-semibold text-gray-700">شماره تسهیلات</th>
                  <th className="px-5 py-4 font-semibold text-gray-700">متقاضی</th>
                  <th className="px-5 py-4 font-semibold text-gray-700">نوع قرارداد</th>
                  <th className="px-5 py-4 font-semibold text-gray-700">نوع تسهیلات</th>
                  <th className="px-5 py-4 font-semibold text-gray-700">تاریخ قرارداد</th>
                  <th className="px-5 py-4 font-semibold text-gray-700">عملیات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {recentContracts.map((contract, index) => (
                  <tr key={contract.id} className="transition hover:bg-slate-50">
                    <td className="whitespace-nowrap px-4 py-3 text-slate-400">{formatCount(index + 1)}</td>
                    <td className="whitespace-nowrap px-4 py-3 font-medium text-slate-900">{contract.contractNumber || contract.contractReference || "—"}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-slate-600">{contract.facilityNumber || "—"}</td>
                    <td className="px-4 py-3 font-medium text-slate-700">{getApplicantName(contract.customerLinks[0]?.customer ?? contract.customer)}</td>
                    <td className="whitespace-nowrap px-4 py-3"><span className="inline-flex rounded-full bg-blue-50 px-3 py-1 text-xs font-medium text-blue-700">{getContractTypeTitle(contract.contractType)}</span></td>
                    <td className="whitespace-nowrap px-5 py-4 text-slate-600">{getLoanTypeTitle(contract.loanType, contract.installmentCount, contract.repaymentMethod)}</td>
                    <td className="whitespace-nowrap px-5 py-4 text-slate-600">{formatUploadDate(contract.createdAt)}</td>
                    <td className="px-5 py-4">
                      <div className="flex items-center gap-2">
                        <Link href={`/template/${contract.id}`} className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100">مشاهده</Link>
                        <Link href={`/template/${contract.id}/contract`} className="rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-blue-700">قرارداد</Link>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section>
        <h2 className="mb-4 text-lg font-bold text-slate-900">دسترسی سریع</h2>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <Link href="/dashboard/contracts" className="group rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-blue-200 hover:shadow-md">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-xl text-blue-700" aria-hidden="true">▤</span>
            <h3 className="mt-4 font-bold text-slate-900">مدیریت قراردادها</h3>
            <p className="mt-2 text-sm leading-6 text-slate-500">مشاهده فهرست و جزئیات قراردادهای ثبت‌شده</p>
            <span className="mt-4 block text-sm font-bold text-blue-700">ورود به بخش قراردادها ←</span>
          </Link>
          <Link href="/dashboard/upload" className="group rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-blue-200 hover:shadow-md">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-xl text-emerald-700" aria-hidden="true">＋</span>
            <h3 className="mt-4 font-bold text-slate-900">ثبت قرارداد</h3>
            <p className="mt-2 text-sm leading-6 text-slate-500">بارگذاری Excel و ایجاد قرارداد از ردیف انتخاب‌شده</p>
            <span className="mt-4 block text-sm font-bold text-blue-700">شروع ثبت ←</span>
          </Link>
          <Link href="/dashboard/debt-documents/upload" className="group rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-blue-200 hover:shadow-md">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-50 text-xl text-violet-700" aria-hidden="true">⇧</span>
            <h3 className="mt-4 font-bold text-slate-900">اسناد خرید دین</h3>
            <p className="mt-2 text-sm leading-6 text-slate-500">بارگذاری و ثبت اطلاعات اسناد مربوط به خرید دین</p>
            <span className="mt-4 block text-sm font-bold text-blue-700">بارگذاری اسناد ←</span>
          </Link>
        </div>
      </section>
    </div>
  );
}
