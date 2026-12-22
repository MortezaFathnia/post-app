import Link from "next/link";
import { prisma } from "@/lib/prisma";
import ContractsPagination from "./ContractsPagination";

function getContractTypeTitle(contractType: string) {
  switch (contractType) {
    case "MORABAHA":
      return "مرابحه";
    case "CREDIT_CARD":
      return "مرابحه کارت اعتباری";
    case "INTEREST_FREE_LOAN":
      return "قرض الحسنه";
    case "DEBT_DISCOUNTING":
      return "خرید دین";
    default:
      return contractType || "نامشخص";
  }
}

function getFacilityGroupTitle(contractType: string | null, facilityTitles: (string | null)[]) {
  // The Persian facility title is the source of truth for credit-card contracts.
  if (facilityTitles.some((title) => title?.includes("مرابحه کارت اعتباری"))) {
    return "مرابحه کارت اعتباری";
  }
  switch (contractType) {
    case "MORABAHA": return "مرابحه";
    case "CREDIT_CARD": return "مرابحه کارت اعتباری";
    case "INTEREST_FREE_LOAN": return "قرض الحسنه";
    case "DEBT_DISCOUNTING": return "خرید دین";
    default: return facilityTitles.find((title) => Boolean(title?.trim()))?.trim() || "سایر / نامشخص";
  }
}

function getLoanTypeTitle(
  loanType: string | null,
  installmentCount: string | null,
  repaymentMethod: string | null,
) {
  if (loanType === "MATURITY") return "سررسیدی";
  if (loanType === "INSTALLMENT") return "اقساط";
  const count = Number.parseInt((installmentCount ?? "").replace(/[^0-9]/g, ""), 10);
  if (Number.isFinite(count) && count > 1) return "اقساط";
  if (Number.isFinite(count) && count === 1) return "سررسیدی";
  const method = (repaymentMethod ?? "").trim();
  if (/اقساط|قسطی/.test(method)) return "اقساط";
  if (/سررسید|یکجا/.test(method)) return "سررسیدی";
  return "نامشخص";
}

function formatCount(value: number) {
  return new Intl.NumberFormat("fa-IR").format(value);
}

function getApplicantName(customer: {
  name: string | null;
  lastName: string | null;
  companyName: string | null;
} | null) {
  if (!customer) return "-";
  if (customer.companyName) return customer.companyName;
  return [customer.name, customer.lastName].filter(Boolean).join(" ") || "-";
}

function formatUploadDate(date: Date) {
  return new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    timeZone: "Asia/Tehran",
  }).format(date);
}

type ContractsPageProps = {
  searchParams: Promise<{ page?: string; pageSize?: string }>;
};

export default async function ContractsPage({ searchParams }: ContractsPageProps) {
  const query = await searchParams;
  const requestedPage = Math.max(1, Number.parseInt(query.page ?? "1", 10) || 1);
  const allowedPageSizes = [10, 20, 50, 100];
  const pageSize = allowedPageSizes.includes(Number(query.pageSize))
    ? Number(query.pageSize)
    : 20;
  const totalContracts = await prisma.contractDetails.count({
    where: { creationSource: { in: ["EXCEL", "MANUAL"] } },
  });
  const totalPages = Math.max(1, Math.ceil(totalContracts / pageSize));
  const page = Math.min(requestedPage, totalPages);
  const firstRecord = totalContracts === 0 ? 0 : (page - 1) * pageSize + 1;
  const lastRecord = Math.min(page * pageSize, totalContracts);
  const contracts = await prisma.contractDetails.findMany({
    where: { creationSource: { in: ["EXCEL", "MANUAL"] } },
    orderBy: { createdAt: "desc" },
    skip: (page - 1) * pageSize,
    take: pageSize,
    include: {
      customer: true,
      customerLinks: {
        include: { customer: true },
        orderBy: { createdAt: "asc" },
      },
      bayeganiRecords: {
        orderBy: { createdAt: "desc" },
      },
    },
  });

  const [morabahaCount, creditCardCount, maturityCount, installmentCount] =
    await Promise.all([
      prisma.contractDetails.count({
        where: {
          creationSource: { in: ["EXCEL", "MANUAL"] },
          contractType: "MORABAHA",
          bayeganiRecords: {
            none: { facilityTitle: { contains: "مرابحه کارت اعتباری" } },
          },
        },
      }),
      prisma.contractDetails.count({
        where: {
          creationSource: { in: ["EXCEL", "MANUAL"] },
          OR: [
            { contractType: "CREDIT_CARD" },
            { bayeganiRecords: { some: { facilityTitle: { contains: "مرابحه کارت اعتباری" } } } },
          ],
        },
      }),
      prisma.contractDetails.count({ where: { creationSource: { in: ["EXCEL", "MANUAL"] }, loanType: "MATURITY" } }),
      prisma.contractDetails.count({ where: { creationSource: { in: ["EXCEL", "MANUAL"] }, loanType: "INSTALLMENT" } }),
    ]);

  const contractRows = contracts;

  return (
    <div
      dir="rtl"
      className="min-h-screen"
    >
      {/* Page header */}
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">
            قراردادها
          </h1>

          <p className="mt-1 text-sm text-gray-500">
            مشاهده و مدیریت قراردادهای ثبت‌شده
          </p>
        </div>

        <Link
          href="/dashboard/contracts/new"
          className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-medium text-white transition hover:bg-blue-700"
        >
          + ثبت قرارداد جدید
        </Link>
      </div>

      {/* Statistics */}
      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {/* Total */}
        <div className="rounded-xl border bg-white p-5 shadow-sm">
          <p className="text-sm text-gray-500">
            کل قراردادها
          </p>

          <p className="mt-2 text-3xl font-bold text-slate-900">
            {totalContracts}
          </p>
        </div>

        {/* Morabaha */}
        <div className="rounded-xl border bg-white p-5 shadow-sm">
          <p className="text-sm text-gray-500">
            مرابحه
          </p>

          <p className="mt-2 text-3xl font-bold text-blue-600">
            {morabahaCount}
          </p>
        </div>

        {/* Credit card */}
        <div className="rounded-xl border bg-white p-5 shadow-sm">
          <p className="text-sm text-gray-500">
            مرابحه کارت اعتباری
          </p>

          <p className="mt-2 text-3xl font-bold text-purple-600">
            {creditCardCount}
          </p>
        </div>

        {/* Maturity */}
        <div className="rounded-xl border bg-white p-5 shadow-sm">
          <p className="text-sm text-gray-500">
            سررسیدی
          </p>

          <p className="mt-2 text-3xl font-bold text-green-600">
            {maturityCount}
          </p>
        </div>

        {/* Installment */}
        <div className="rounded-xl border bg-white p-5 shadow-sm">
          <p className="text-sm text-gray-500">
            اقساط
          </p>

          <p className="mt-2 text-3xl font-bold text-orange-600">
            {installmentCount}
          </p>
        </div>
      </div>

      {/* Contracts table */}
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-100 p-5">
          <h2 className="font-bold text-slate-900">
            لیست قراردادها
          </h2>

          <p className="mt-1 text-xs text-slate-500">
            تعداد: {totalContracts} قرارداد
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[1050px] text-right text-sm">
            <thead className="border-b border-slate-100 bg-slate-50 text-slate-600">
              <tr>
                <th className="whitespace-nowrap px-4 py-3 font-semibold text-slate-700">
                  #
                </th>

                <th className="px-5 py-4 text-right font-semibold text-gray-700">
                  شماره قرارداد
                </th>

                <th className="px-5 py-4 text-right font-semibold text-gray-700">
                  متقاضی
                </th>

                <th className="px-5 py-4 text-right font-semibold text-gray-700">
                  نوع قرارداد
                </th>

                <th className="px-5 py-4 text-right font-semibold text-gray-700">
                  نوع تسهیلات
                </th>

                <th className="px-5 py-4 text-right font-semibold text-gray-700">
                  تاریخ قرارداد
                </th>

                <th className="px-5 py-4 text-right font-semibold text-gray-700">
                  عملیات
                </th>
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-100">
              {contractRows.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-5 py-16 text-center">
                    <div className="flex flex-col items-center">
                      <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-gray-100 text-2xl">📄</div>
                      <h3 className="font-semibold text-gray-900">قراردادی وجود ندارد</h3>
                      <p className="mt-1 text-sm text-gray-500">برای شروع، یک درخواست قرارداد ثبت یا بارگذاری کنید.</p>
                      <Link href="/dashboard/contracts/new" className="mt-5 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-blue-700">
                        ثبت قرارداد
                      </Link>
                    </div>
                  </td>
                </tr>
              ) : (
                contractRows.map((contract, index) => {
                  const borrower = contract.customerLinks.find((link) => link.role === "BORROWER")?.customer
                    ?? contract.customerLinks[0]?.customer
                    ?? contract.customer;
                  const applicantName = getApplicantName(borrower) === "-" ? "نامشخص" : getApplicantName(borrower);
                  const isCreditCard = contract.bayeganiRecords.some((record) =>
                    record.facilityTitle?.includes("مرابحه کارت اعتباری"),
                  );
                  const facilityTitle = contract.bayeganiRecords.find((record) => record.facilityTitle)?.facilityTitle;
                  const contractType = isCreditCard
                    ? "CREDIT_CARD"
                    : contract.contractType || "";
                  const contractTypeTitle = getContractTypeTitle(contractType) === "نامشخص"
                    ? facilityTitle || "نامشخص"
                    : getContractTypeTitle(contractType);
                  const contractNumber = contract.contractNumber
                    || contract.contractReference
                    || contract.facilityNumber
                    || `شناسه ${contract.id}`;

                  return (
                    <tr key={contract.id} className="transition hover:bg-slate-50">
                      <td className="whitespace-nowrap px-4 py-3 text-slate-400">{formatCount(firstRecord + index)}</td>
                      <td className="whitespace-nowrap px-4 py-3 font-semibold text-slate-900">{contractNumber}</td>
                      <td className="px-4 py-3 font-medium text-slate-700">{applicantName}</td>
                      <td className="whitespace-nowrap px-4 py-3">
                        <span className="inline-flex rounded-full bg-blue-50 px-3 py-1 text-xs font-medium text-blue-700">{contractTypeTitle}</span>
                      </td>
                      <td className="whitespace-nowrap px-5 py-4 text-slate-600">
                        {getLoanTypeTitle(contract.loanType, contract.installmentCount, contract.repaymentMethod)}
                      </td>
                      <td className="whitespace-nowrap px-5 py-4 text-slate-600">{formatUploadDate(contract.createdAt)}</td>
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-2">
                          <Link href={`/template/${contract.id}`} className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100">مشاهده</Link>
                          <Link href={`/template/${contract.id}/contract`} className="rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-blue-700">قرارداد</Link>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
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