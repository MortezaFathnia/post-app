import Link from "next/link";
import { prisma } from "@/lib/prisma";
import ContractsPagination from "../ContractsPagination";

function textValue(value: unknown): string {
  if (value === null || value === undefined) return "";
  return String(value).trim();
}

function getContractTypeTitle(contractType: string | null, facilityTitle: string | null) {
  const title = facilityTitle ?? "";
  if (title.includes("مرابحه کارت اعتباری") || contractType === "CREDIT_CARD") return "مرابحه کارت اعتباری";
  if (title.includes("قرض الحسنه") || contractType === "INTEREST_FREE_LOAN") return "قرض الحسنه";
  if (title.includes("خرید دین") || contractType === "DEBT_DISCOUNTING") return "خرید دین";
  if (title.includes("ضمان")) return "ضمان";
  if (contractType === "MORABAHA" || title.includes("مرابحه")) return "مرابحه";
  return title || "-";
}

function getLoanTypeTitle(loanType: string | null, repaymentMethod: string | null) {
  const value = (repaymentMethod ?? "").replace(/\u200c/g, " ");
  if (loanType === "MATURITY" || value.includes("سررسیدی") || value.includes("یکجا")) return "سررسیدی";
  if (loanType === "INSTALLMENT" || value.includes("اقساط")) return "اقساط";
  return "-";
}

function getApplicantName(
  customer: { name: string | null; lastName: string | null; companyName: string | null } | null,
  rawData: unknown,
) {
  if (customer?.companyName) return customer.companyName;
  const linkedName = [customer?.name, customer?.lastName].filter(Boolean).join(" ").trim();
  if (linkedName) return linkedName;

  const raw = rawData && typeof rawData === "object" && !Array.isArray(rawData)
    ? rawData as Record<string, unknown>
    : {};
  const fullName = textValue(
    raw["نام و نام خانوادگی مدیون"] ??
    raw["نام و نام خانوادگی متقاضی"] ??
    raw["نام و نام خانوادگی مشتری"] ??
    raw["نام مدیون"] ??
    raw["نام متقاضی"],
  );
  if (fullName) return fullName;

  const firstName = textValue(raw["نام مدیون"] ?? raw["نام متقاضی"] ?? raw["نام"]);
  const lastName = textValue(raw["نام خانوادگی مدیون"] ?? raw["نام خانوادگی متقاضی"] ?? raw["نام خانوادگی"]);
  return [firstName, lastName].filter(Boolean).join(" ") || "-";
}

function formatDate(value: string | Date | null | undefined) {
  if (!value) return "-";
  if (value instanceof Date) {
    return new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      timeZone: "Asia/Tehran",
    }).format(value);
  }
  return value.trim() || "-";
}

function formatAmount(value: string | null | undefined) {
  if (!value) return "-";
  const normalized = value.replace(/[۰-۹]/g, digit => String("۰۱۲۳۴۵۶۷۸۹".indexOf(digit)))
    .replace(/[٠-٩]/g, digit => String("٠١٢٣٤٥٦٧٨٩".indexOf(digit)))
    .replace(/[^0-9.-]/g, "");
  const amount = Number(normalized);
  return Number.isFinite(amount) ? new Intl.NumberFormat("fa-IR").format(amount) : value;
}

type ContractsPageProps = {
  searchParams: Promise<{ page?: string; pageSize?: string }>;
};

export default async function ContractsArchivePage({ searchParams }: ContractsPageProps) {
  const query = await searchParams;
  const requestedPage = Math.max(1, Number.parseInt(query.page ?? "1", 10) || 1);
  const allowedPageSizes = [10, 20, 50, 100];
  const pageSize = allowedPageSizes.includes(Number(query.pageSize)) ? Number(query.pageSize) : 20;
  const where = { creationSource: { in: ["EXCEL", "MANUAL"] } };
  const totalContracts = await prisma.contractDetails.count({ where });
  const totalPages = Math.max(1, Math.ceil(totalContracts / pageSize));
  const page = Math.min(requestedPage, totalPages);
  const firstRecord = totalContracts === 0 ? 0 : (page - 1) * pageSize + 1;
  const lastRecord = Math.min(page * pageSize, totalContracts);

  const contracts = await prisma.contractDetails.findMany({
    where,
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    skip: (page - 1) * pageSize,
    take: pageSize,
    include: {
      customer: {
        select: { name: true, lastName: true, companyName: true },
      },
      customerLinks: {
        where: { role: "BORROWER" },
        include: {
          customer: {
            select: { name: true, lastName: true, companyName: true },
          },
        },
        take: 1,
      },
      bayeganiRecords: {
        orderBy: { createdAt: "desc" },
        select: {
          facilityTitle: true,
          archiveCode: true,
          serial: true,
          status: true,
          startDate: true,
          endDate: true,
          approvedAmount: true,
          remainingAmount: true,
          repaymentMethod: true,
          customerNumber: true,
          nationalId: true,
          rawData: true,
        },
        take: 1,
      },
    },
  });

  const [morabahaCount, creditCardCount, qardCount, debtDiscountingCount, maturityCount, installmentCount] =
    await Promise.all([
      prisma.contractDetails.count({ where: { ...where, contractType: "MORABAHA" } }),
      prisma.contractDetails.count({ where: { ...where, OR: [
        { contractType: "CREDIT_CARD" },
        { bayeganiRecords: { some: { facilityTitle: { contains: "مرابحه کارت اعتباری" } } } },
      ] } }),
      prisma.contractDetails.count({ where: { ...where, contractType: "INTEREST_FREE_LOAN" } }),
      prisma.contractDetails.count({ where: { ...where, contractType: "DEBT_DISCOUNTING" } }),
      prisma.contractDetails.count({ where: { ...where, loanType: "MATURITY" } }),
      prisma.contractDetails.count({ where: { ...where, loanType: "INSTALLMENT" } }),
    ]);

  return (
    <div dir="rtl" className="min-h-screen">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">آرشیو قراردادها</h1>
          <p className="mt-1 text-sm text-gray-500">
            تمام قراردادهای ثبت‌شده از طریق بارگذاری درخواست و ثبت دستی
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/dashboard/upload" className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50">
            بارگذاری درخواست قرارداد
          </Link>
          <Link href="/dashboard/contracts/new" className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-medium text-white transition hover:bg-blue-700">
            + ثبت قرارداد جدید
          </Link>
        </div>
      </div>

      <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-7">
        {[
          { label: "کل قراردادها", value: totalContracts, color: "text-slate-900" },
          { label: "مرابحه", value: morabahaCount, color: "text-blue-600" },
          { label: "کارت اعتباری", value: creditCardCount, color: "text-purple-600" },
          { label: "قرض‌الحسنه", value: qardCount, color: "text-emerald-600" },
          { label: "خرید دین", value: debtDiscountingCount, color: "text-amber-600" },
          { label: "سررسیدی", value: maturityCount, color: "text-green-600" },
          { label: "اقساط", value: installmentCount, color: "text-orange-600" },
        ].map((item) => (
          <div key={item.label} className="rounded-xl border bg-white p-4 shadow-sm">
            <p className="text-xs text-gray-500">{item.label}</p>
            <p className={`mt-2 text-2xl font-bold ${item.color}`}>{item.value}</p>
          </div>
        ))}
      </div>

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-100 p-5">
          <h2 className="font-bold text-slate-900">فهرست کامل آرشیو قراردادها</h2>
          <p className="mt-1 text-xs text-slate-500">تعداد: {totalContracts} قرارداد — شامل ثبت دستی و بارگذاری Excel</p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1900px] text-right text-sm">
            <thead className="border-b border-slate-100 bg-slate-50 text-slate-600">
              <tr>
                {["ردیف", "منبع ثبت", "شماره قرارداد", "متقاضی", "نوع تسهیلات", "نحوه بازپرداخت", "تاریخ قرارداد", "کد بایگانی", "سریال", "مبلغ مصوب (ریال)", "مانده (ریال)", "وضعیت", "تاریخ ثبت", "عملیات"].map((heading) => (
                  <th key={heading} className="whitespace-nowrap px-4 py-3 font-semibold">{heading}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {contracts.length === 0 ? (
                <tr>
                  <td colSpan={14} className="px-5 py-16 text-center text-gray-500">هنوز قراردادی بارگذاری یا ثبت نشده است.</td>
                </tr>
              ) : contracts.map((contract, index) => {
                const archive = contract.bayeganiRecords[0] ?? null;
                const borrower = contract.customerLinks[0]?.customer ?? contract.customer;
                const facilityTitle = archive?.facilityTitle ?? null;
                const contractNumber = contract.contractNumber || contract.facilityNumber || "-";
                const contractDate = contract.contractDate || archive?.startDate || null;
                const approvedAmount = contract.facilityAmount || archive?.approvedAmount || null;
                return (
                  <tr key={contract.id} className="transition hover:bg-slate-50">
                    <td className="whitespace-nowrap px-4 py-3 text-slate-400">{firstRecord + index}</td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <span className={contract.creationSource === "EXCEL" ? "rounded-full bg-sky-50 px-3 py-1 text-xs font-medium text-sky-700" : "rounded-full bg-violet-50 px-3 py-1 text-xs font-medium text-violet-700"}>
                        {contract.creationSource === "EXCEL" ? "بارگذاری درخواست" : "ثبت دستی"}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-semibold text-slate-900">{contractNumber}</td>
                    <td className="whitespace-nowrap px-4 py-3 font-medium text-slate-700">{getApplicantName(borrower, archive?.rawData)}</td>
                    <td className="whitespace-nowrap px-4 py-3">{getContractTypeTitle(contract.contractType, facilityTitle)}</td>
                    <td className="whitespace-nowrap px-4 py-3">{getLoanTypeTitle(contract.loanType, contract.repaymentMethod || archive?.repaymentMethod || null)}</td>
                    <td className="whitespace-nowrap px-4 py-3">{formatDate(contractDate)}</td>
                    <td className="whitespace-nowrap px-4 py-3">{archive?.archiveCode || "-"}</td>
                    <td className="whitespace-nowrap px-4 py-3">{archive?.serial || "-"}</td>
                    <td className="whitespace-nowrap px-4 py-3 tabular-nums">{formatAmount(approvedAmount)}</td>
                    <td className="whitespace-nowrap px-4 py-3 tabular-nums">{formatAmount(archive?.remainingAmount)}</td>
                    <td className="whitespace-nowrap px-4 py-3">{archive?.status || "-"}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-slate-600">{formatDate(contract.createdAt)}</td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <div className="flex items-center gap-2">
                        <Link href={`/template/${contract.id}`} className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100">مشاهده</Link>
                        <Link href={`/template/${contract.id}/contract`} className="rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-700">قرارداد</Link>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <ContractsPagination
          page={page}
          totalPages={totalPages}
          pageSize={pageSize}
          totalContracts={totalContracts}
          recordsOnPage={contracts.length}
          firstRecord={firstRecord}
          lastRecord={lastRecord}
        />
      </section>
    </div>
  );
}
