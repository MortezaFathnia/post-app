"use client";

import { useRouter } from "next/navigation";

type ContractsPaginationProps = {
  page: number;
  totalPages: number;
  pageSize: number;
  totalContracts: number;
  recordsOnPage: number;
  search: string;
  contractType: string;
  loanType: string;
  filterType: string;
  filterValue: string;
  firstRecord: number;
  lastRecord: number;
};

export default function ContractsPagination({
  page,
  totalPages,
  pageSize,
  totalContracts,
  recordsOnPage,
  search,
  contractType,
  loanType,
  filterType,
  filterValue,
  firstRecord,
  lastRecord,
}: ContractsPaginationProps) {
  const router = useRouter();
  const visiblePages = Array.from(
    { length: Math.min(3, totalPages) },
    (_, index) => Math.max(1, Math.min(page - 1, totalPages - 2)) + index,
  );
  const showLeadingEllipsis = visiblePages.length > 0 && visiblePages[0] > 2;
  const showTrailingEllipsis =
    visiblePages.length > 0 &&
    visiblePages[visiblePages.length - 1] < totalPages - 1;

  function goToPage(nextPage: number) {
    const params = new URLSearchParams({
      page: String(nextPage),
      pageSize: String(pageSize),
      ...(search ? { search } : {}),
      ...(contractType ? { contractType } : {}),
      ...(loanType ? { loanType } : {}),
      ...(filterType ? { filterType } : {}),
      ...(filterValue ? { filterValue } : {}),
    });
    router.push(`/dashboard/contracts/archive?${params.toString()}`);
  }

  return (
    <div className="flex flex-col gap-3 border-t border-slate-100 p-4 sm:flex-row sm:items-center sm:justify-between">
      <nav
        aria-label="صفحه‌بندی قراردادها"
        className="flex flex-wrap items-center gap-1.5"
      >
        <button
          type="button"
          onClick={() => goToPage(1)}
          disabled={page <= 1}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:cursor-not-allowed disabled:opacity-40"
        >
          اولین
        </button>
        <button
          type="button"
          onClick={() => goToPage(Math.max(1, page - 1))}
          disabled={page <= 1}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:cursor-not-allowed disabled:opacity-40"
        >
          قبلی
        </button>
        {totalPages > 3 && visiblePages[0] > 1 && (
          <button
            type="button"
            onClick={() => goToPage(1)}
            aria-label="صفحه اول"
            aria-current={page === 1 ? "page" : undefined}
            className={`min-w-10 rounded-lg border px-3 py-2 text-sm ${page === 1 ? "border-blue-600 bg-blue-600 font-semibold text-white" : "border-slate-300 hover:bg-slate-50"}`}
          >
            ۱
          </button>
        )}
        {showLeadingEllipsis && (
          <span aria-hidden="true" className="px-1 text-slate-500">…</span>
        )}
        {visiblePages.map((pageNumber) => (
          <button
            key={pageNumber}
            type="button"
            aria-current={pageNumber === page ? "page" : undefined}
            onClick={() => goToPage(pageNumber)}
            className={`min-w-10 rounded-lg border px-3 py-2 text-sm ${pageNumber === page ? "border-blue-600 bg-blue-600 font-semibold text-white" : "border-slate-300 hover:bg-slate-50"}`}
          >
            {pageNumber.toLocaleString("fa-IR")}
          </button>
        ))}
        {showTrailingEllipsis && (
          <span aria-hidden="true" className="px-1 text-slate-500">…</span>
        )}
        {totalPages > 3 &&
          visiblePages[visiblePages.length - 1] < totalPages && (
            <button
              type="button"
              onClick={() => goToPage(totalPages)}
              aria-label="صفحه آخر"
              aria-current={page === totalPages ? "page" : undefined}
              className={`min-w-10 rounded-lg border px-3 py-2 text-sm ${page === totalPages ? "border-blue-600 bg-blue-600 font-semibold text-white" : "border-slate-300 hover:bg-slate-50"}`}
            >
              {totalPages.toLocaleString("fa-IR")}
            </button>
          )}
        <button
          type="button"
          onClick={() => goToPage(Math.min(totalPages, page + 1))}
          disabled={page >= totalPages}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:cursor-not-allowed disabled:opacity-40"
        >
          بعدی
        </button>
        <button
          type="button"
          onClick={() => goToPage(totalPages)}
          disabled={page >= totalPages}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:cursor-not-allowed disabled:opacity-40"
        >
          آخرین
        </button>
        <select
          value={pageSize}
          onChange={(event) => {
            const nextPageSize = Number(event.target.value);
            const params = new URLSearchParams({
              page: "1",
              pageSize: String(nextPageSize),
              ...(search ? { search } : {}),
              ...(contractType ? { contractType } : {}),
              ...(loanType ? { loanType } : {}),
              ...(filterType ? { filterType } : {}),
              ...(filterValue ? { filterValue } : {}),
            });
            router.push(`/dashboard/contracts/archive?${params.toString()}`);
          }}
          aria-label="تعداد قرارداد در هر صفحه"
          className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
        >
          <option value={10}>۱۰ در صفحه</option>
          <option value={20}>۲۰ در صفحه</option>
          <option value={50}>۵۰ در صفحه</option>
          <option value={100}>۱۰۰ در صفحه</option>
        </select>
      </nav>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-slate-600 sm:justify-end">
        <span>
          تعداد کل:{" "}
          <strong className="text-slate-900">
            {totalContracts.toLocaleString("fa-IR")}
          </strong>
        </span>
        <span>
          رکوردهای این صفحه:{" "}
          <strong className="text-slate-900">
            {recordsOnPage.toLocaleString("fa-IR")}
          </strong>
        </span>
        <span>
          نمایش {firstRecord.toLocaleString("fa-IR")} تا{" "}
          {lastRecord.toLocaleString("fa-IR")}
        </span>
      </div>
    </div>
  );
}
