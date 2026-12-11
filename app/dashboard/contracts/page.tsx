import Link from "next/link";
import { prisma } from "@/lib/prisma";

function getContractTypeTitle(contractType: string) {
  switch (contractType) {
    case "MORABAHA":
      return "مرابحه";

    case "CREDIT_CARD":
      return "مرابحه کارت اعتباری";

    case "INTEREST_FREE_LOAN":
      return "قرض الحسنه";

    default:
      return "-";
  }
}

function getLoanTypeTitle(loanType: string | null) {
  switch (loanType) {
    case "MATURITY":
      return "سررسیدی";

    case "INSTALLMENT":
      return "اقساط";

    default:
      return "-";
  }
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
    where: { creationSource: "EXCEL" },
  });
  const totalPages = Math.max(1, Math.ceil(totalContracts / pageSize));
  const page = Math.min(requestedPage, totalPages);
  const firstRecord = totalContracts === 0 ? 0 : (page - 1) * pageSize + 1;
  const lastRecord = Math.min(page * pageSize, totalContracts);
  const visiblePages = Array.from(
    { length: Math.min(3, totalPages) },
    (_, index) => Math.max(1, Math.min(page - 1, totalPages - 2)) + index,
  );
  const contracts = await prisma.contractDetails.findMany({
    where: { creationSource: "EXCEL" },
    orderBy: { createdAt: "desc" },
    skip: (page - 1) * pageSize,
    take: pageSize,
    include: {
      customerLinks: {
        where: { role: "BORROWER" },
        include: {
          customer: {
            select: {
              nationalCode: true,
              name: true,
              lastName: true,
              companyName: true,
            },
          },
        },
        take: 1,
      },
    },
  });

  const [morabahaCount, creditCardCount, maturityCount, installmentCount] =
    await Promise.all([
      prisma.contractDetails.count({ where: { creationSource: "EXCEL", contractType: "MORABAHA" } }),
      prisma.contractDetails.count({ where: { creationSource: "EXCEL", contractType: "CREDIT_CARD" } }),
      prisma.contractDetails.count({ where: { creationSource: "EXCEL", loanType: "MATURITY" } }),
      prisma.contractDetails.count({ where: { creationSource: "EXCEL", loanType: "INSTALLMENT" } }),
    ]);

  const pageHref = (nextPage: number, nextPageSize = pageSize) =>
    `/dashboard/contracts?page=${nextPage}&pageSize=${nextPageSize}`;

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
          href="/dashboard/upload"
          className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-medium text-white transition hover:bg-blue-700"
        >
          + ثبت قرارداد جدید
        </Link>
      </div>

      {/* Statistics */}
      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {/* Total */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-slate-900">
          <p className="text-sm text-gray-500 dark:text-slate-300">
            کل قراردادها
          </p>

          <p className="mt-2 text-3xl font-bold text-gray-900 dark:text-white">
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
          <table className="w-full min-w-[1200px] text-right text-sm">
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
              {contracts.length === 0 ? (
                <tr>
                  <td
                    colSpan={8}
                    className="px-5 py-16 text-center"
                  >
                    <div className="flex flex-col items-center">
                      <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-gray-100 text-2xl">
                        📄
                      </div>

                      <h3 className="font-semibold text-gray-900">
                        قراردادی وجود ندارد
                      </h3>

                      <p className="mt-1 text-sm text-gray-500">
                        برای شروع، یک فایل Excel آپلود کنید.
                      </p>

                      <Link
                        href="/dashboard/upload"
                        className="mt-5 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-blue-700"
                      >
                        ثبت قرارداد
                      </Link>
                    </div>
                  </td>
                </tr>
              ) : (
                contracts.map((contract, index) => (
                  <tr
                    key={contract.id}
                    className="transition hover:bg-slate-50"
                  >
                    {/* Row */}
                    <td className="whitespace-nowrap px-4 py-3 text-slate-400">
                      {firstRecord + index}
                    </td>

                    {/* Contract number */}
                    <td className="whitespace-nowrap px-4 py-3 font-medium text-slate-900">
                      {contract.contractNumber || "-"}
                    </td>

                    {/* Applicant */}
                    <td className="px-4 py-3 font-medium text-slate-700">
                      {getApplicantName(contract.customerLinks[0]?.customer ?? null)}
                    </td>

                    {/* Contract type */}
                    <td className="whitespace-nowrap px-4 py-3">
                      <span
                        className={
                          contract.contractType ===
                          "MORABAHA"
                            ? "rounded-full bg-blue-50 px-3 py-1 text-xs font-medium text-blue-700"
                            : "rounded-full bg-purple-50 px-3 py-1 text-xs font-medium text-purple-700"
                        }
                      >
                        {getContractTypeTitle(
                          contract.contractType ?? "",
                        )}
                      </span>
                    </td>

                    {/* Loan type */}
                    <td className="px-5 py-4">
                      {contract.loanType ? (
                        <span
                          className={
                            contract.loanType ===
                            "MATURITY"
                              ? "rounded-full bg-green-50 px-3 py-1 text-xs font-medium text-green-700"
                              : "rounded-full bg-orange-50 px-3 py-1 text-xs font-medium text-orange-700"
                          }
                        >
                          {getLoanTypeTitle(
                            contract.loanType ?? null,
                          )}
                        </span>
                      ) : (
                        "-"
                      )}
                    </td>

                    {/* Date */}
                    <td className="whitespace-nowrap px-5 py-4 text-slate-600">
                      {formatUploadDate(contract.createdAt)}
                    </td>

                    {/* Actions */}
                    <td className="px-5 py-4">
                      <div className="flex items-center gap-2">
                        <Link
                          href={`/template/${contract.id}`}
                          className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
                        >
                          مشاهده
                        </Link>

                        <Link
                          href={`/template/${contract.id}/contract`}
                          className="rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-blue-700"
                        >
                          قرارداد
                        </Link>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      <div className="flex flex-col gap-3 border-t border-slate-100 p-4 sm:flex-row sm:items-center sm:justify-between">
        <nav aria-label="صفحه‌بندی قراردادها" className="flex flex-wrap items-center gap-1.5">
          <Link href={pageHref(1)} aria-disabled={page <= 1} tabIndex={page <= 1 ? -1 : undefined} className={`rounded-lg border border-slate-300 px-3 py-2 text-sm ${page <= 1 ? "pointer-events-none cursor-not-allowed opacity-40" : "hover:bg-slate-50"}`}>اولین</Link>
          <Link href={pageHref(Math.max(1, page - 1))} aria-disabled={page <= 1} tabIndex={page <= 1 ? -1 : undefined} className={`rounded-lg border border-slate-300 px-3 py-2 text-sm ${page <= 1 ? "pointer-events-none cursor-not-allowed opacity-40" : "hover:bg-slate-50"}`}>قبلی</Link>
          {totalPages > 3 && visiblePages[0] > 1 && (
            <Link href={pageHref(1)} aria-label="صفحه اول" aria-current={page === 1 ? "page" : undefined}
              className={`min-w-10 rounded-lg border px-3 py-2 text-sm ${page === 1 ? "border-blue-600 bg-blue-600 font-semibold text-white" : "border-slate-300 hover:bg-slate-50"}`}>۱</Link>
          )}
          {totalPages > 3 && visiblePages[0] > 2 && <span aria-hidden="true" className="px-1 text-slate-500">…</span>}
          {visiblePages.map((pageNumber) => (
            <Link key={pageNumber} href={pageHref(pageNumber)} aria-current={pageNumber === page ? "page" : undefined}
              className={`min-w-10 rounded-lg border px-3 py-2 text-sm ${pageNumber === page ? "border-blue-600 bg-blue-600 font-semibold text-white" : "border-slate-300 hover:bg-slate-50"}`}>
              {pageNumber.toLocaleString("fa-IR")}
            </Link>
          ))}
          {totalPages > 3 && visiblePages[visiblePages.length - 1] < totalPages - 1 && <span aria-hidden="true" className="px-1 text-slate-500">…</span>}
          {totalPages > 3 && visiblePages[visiblePages.length - 1] < totalPages && (
            <Link href={pageHref(totalPages)} aria-label="صفحه آخر" aria-current={page === totalPages ? "page" : undefined}
              className={`min-w-10 rounded-lg border px-3 py-2 text-sm ${page === totalPages ? "border-blue-600 bg-blue-600 font-semibold text-white" : "border-slate-300 hover:bg-slate-50"}`}>
              {totalPages.toLocaleString("fa-IR")}
            </Link>
          )}
          <Link href={pageHref(Math.min(totalPages, page + 1))} aria-disabled={page >= totalPages} tabIndex={page >= totalPages ? -1 : undefined} className={`rounded-lg border border-slate-300 px-3 py-2 text-sm ${page >= totalPages ? "pointer-events-none cursor-not-allowed opacity-40" : "hover:bg-slate-50"}`}>بعدی</Link>
          <Link href={pageHref(totalPages)} aria-disabled={page >= totalPages} tabIndex={page >= totalPages ? -1 : undefined} className={`rounded-lg border border-slate-300 px-3 py-2 text-sm ${page >= totalPages ? "pointer-events-none cursor-not-allowed opacity-40" : "hover:bg-slate-50"}`}>آخرین</Link>
          <form action="/dashboard/contracts" method="get" className="flex items-center gap-1">
            <input type="hidden" name="page" value="1" />
            <select name="pageSize" defaultValue={String(pageSize)} aria-label="تعداد قرارداد در هر صفحه"
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm">
              <option value="10">۱۰ در صفحه</option>
              <option value="20">۲۰ در صفحه</option>
              <option value="50">۵۰ در صفحه</option>
              <option value="100">۱۰۰ در صفحه</option>
            </select>
            <button type="submit" className="rounded-lg border border-slate-300 px-3 py-2 text-sm hover:bg-slate-50">اعمال</button>
          </form>
        </nav>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-slate-600 sm:justify-end">
          <span>تعداد کل: <strong className="text-slate-900">{totalContracts.toLocaleString("fa-IR")}</strong></span>
          <span>رکوردهای این صفحه: <strong className="text-slate-900">{contracts.length.toLocaleString("fa-IR")}</strong></span>
          <span>نمایش {firstRecord.toLocaleString("fa-IR")} تا {lastRecord.toLocaleString("fa-IR")}</span>
        </div>
      </div>
    </section>
    </div>
  );
}