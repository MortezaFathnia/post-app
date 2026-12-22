import Link from "next/link";
import { Fragment } from "react";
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

const fieldLabels: Record<string, string> = {
  id: "شناسه", facilityNumber: "شماره تسهیلات", customerNumber: "شماره مشتری",
  contractReference: "شماره اندیکاتور", contractNumber: "شماره قرارداد",
  creationSource: "منبع ثبت", contractType: "نوع قرارداد", loanType: "نوع تسهیلات",
  contractDate: "تاریخ قرارداد", requestNumber: "شماره درخواست", requestDate: "تاریخ درخواست",
  approvalNumber: "شماره مصوبه", approvalDate: "تاریخ مصوبه", maturityDate: "تاریخ سررسید",
  facilityDescription: "شرح تسهیلات", economicSector: "بخش اقتصادی", useOfFunds: "مورد مصرف",
  transactionDescription: "شرح معامله", salePrice: "کل بهای فروش", salePriceWords: "بهای فروش به حروف",
  purchasePrice: "قیمت تمام‌شده خرید", profitAmount: "سود بانک", interestRate: "نرخ تسهیلات",
  latePaymentBaseRate: "نرخ پایه وجه التزام", latePaymentRate: "نرخ وجه التزام",
  prepayment: "پیش‌دریافت", payableAmount: "مبلغ قابل پرداخت", facilityAmount: "مبلغ تسهیلات",
  contractDuration: "مدت تسهیلات", repaymentMethod: "نحوه بازپرداخت", gracePeriod: "دوران تنفس",
  installmentCount: "تعداد اقساط", installmentInterval: "فاصله اقساط",
  firstInstallmentDate: "تاریخ اولین قسط", firstQardInstallmentDate: "تاریخ اولین قسط قرض‌الحسنه",
  bankParticipationPercent: "درصد مشارکت بانک", proposedPartnershipProfit: "سود پیشنهادی مشارکت",
  proposedMudarabahProfit: "سود پیشنهادی مضاربه", collateralType: "نوع وثیقه",
  collateralDescription: "شرح وثیقه", collateralValue: "ارزش وثیقه",
  name: "نام", lastName: "نام خانوادگی", fatherName: "نام پدر", birthDate: "تاریخ تولد",
  birthCertificateNumber: "شماره شناسنامه", birthPlace: "محل صدور", birthCertificateSerial: "سریال شناسنامه",
  personType: "نوع شخص", nationalCode: "کد ملی", postalCode: "کد پستی", passportNumber: "شماره گذرنامه",
  occupation: "شغل", installmentAmount: "مبلغ قسط", residence: "مقیم", address: "آدرس منزل",
  workAddress: "آدرس محل کار", landline: "تلفن منزل", workPhone: "تلفن محل کار", mobile: "موبایل",
  accountNumber: "شماره حساب", accountOpeningDate: "تاریخ افتتاح حساب",
  longTermDepositNumber: "شماره سپرده بلندمدت", longTermDepositAmount: "مبلغ سپرده بلندمدت",
  companyName: "نام شرکت", registrationNumber: "شماره ثبت", registrationDate: "تاریخ ثبت شرکت",
  registrationOffice: "محل ثبت", companyEconomicCode: "کد اقتصادی", companyNationalId: "شناسه ملی شرکت",
  sourceFile: "نام فایل منبع", sheetName: "نام شیت", sourceRow: "ردیف منبع",
  archiveCode: "کد بایگانی", facilityTitle: "عنوان تسهیلات", serial: "سریال",
  serialSort: "ترتیب سریال", classification: "طبقه‌بندی", counterName: "نام باجه",
  counterCode: "کد باجه", counterLabel: "باجه", status: "وضعیت", startDate: "تاریخ شروع",
  endDate: "تاریخ پایان", bailDeliveryDate: "تاریخ تحویل وثیقه", duration: "مدت",
  approvedAmount: "مبلغ مصوب", remainingAmount: "مانده تسهیلات", nationalId: "کد ملی",
  facilityCode: "کد نوع تسهیلات", createdAt: "تاریخ ایجاد", updatedAt: "آخرین ویرایش",
};

function fieldLabel(key: string) {
  return fieldLabels[key] ?? key.replace(/([A-Z])/g, " $1");
}

function fieldText(value: unknown): string {
  if (value === null || value === undefined || value === "") return "-";
  if (value instanceof Date) return new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
    dateStyle: "short", timeZone: "Asia/Tehran",
  }).format(value);
  if (typeof value === "boolean") return value ? "بله" : "خیر";
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

function DetailFields({ title, data, omit = [] }: {
  title: string;
  data: Record<string, unknown> | null | undefined;
  omit?: string[];
}) {
  if (!data) return null;
  const entries = Object.entries(data).filter(([key, value]) =>
    !omit.includes(key) && value !== null && value !== undefined && value !== "",
  );
  if (!entries.length) return null;
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4">
      <h4 className="mb-3 font-bold text-slate-800">{title}</h4>
      <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {entries.map(([key, value]) => (
          <div key={key} className="min-w-0 rounded-lg bg-slate-50 p-3">
            <dt className="text-xs text-slate-500">{fieldLabel(key)}</dt>
            <dd className="mt-1 break-words text-sm font-medium text-slate-800">{fieldText(value)}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function RawDataFields({ data }: { data: unknown }) {
  if (!data || typeof data !== "object" || Array.isArray(data)) return null;
  return <DetailFields title="اطلاعات اصلی فایل بارگذاری‌شده" data={data as Record<string, unknown>} />;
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

  const contractRows = [...contracts]
    .sort((a, b) => {
      const groupA = getFacilityGroupTitle(a.contractType, a.bayeganiRecords.map((record) => record.facilityTitle));
      const groupB = getFacilityGroupTitle(b.contractType, b.bayeganiRecords.map((record) => record.facilityTitle));
      return groupA.localeCompare(groupB, "fa") || b.createdAt.getTime() - a.createdAt.getTime();
    })
    .map((contract, index) => ({
      contract,
      index,
      groupTitle: getFacilityGroupTitle(
        contract.contractType,
        contract.bayeganiRecords.map((record) => record.facilityTitle),
      ),
    }));
  const groupCounts = new Map<string, number>();
  for (const row of contractRows) {
    groupCounts.set(row.groupTitle, (groupCounts.get(row.groupTitle) ?? 0) + 1);
  }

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
                        href="/dashboard/contracts/new"
                        className="mt-5 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-blue-700"
                      >
                        ثبت قرارداد
                      </Link>
                    </div>
                  </td>
                </tr>
              ) : (
                contractRows.map(({ contract, index, groupTitle }, rowIndex) => (
                  <Fragment key={contract.id}>
                  {(rowIndex === 0 || contractRows[rowIndex - 1].groupTitle !== groupTitle) && (
                    <tr className="bg-slate-100">
                      <td colSpan={7} className="border-y border-slate-200 px-5 py-3">
                        <div className="flex items-center justify-between gap-3">
                          <span className="font-bold text-slate-800">{groupTitle}</span>
                          <span className="rounded-full bg-white px-3 py-1 text-xs font-semibold text-slate-600">
                            {groupCounts.get(groupTitle)} قرارداد
                          </span>
                        </div>
                      </td>
                    </tr>
                  )}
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
                      {(() => {
                        // BayeganiRecord preserves the original Persian facility type.
                        const isCreditCard = contract.bayeganiRecords.some((record) =>
                          record.facilityTitle?.includes("مرابحه کارت اعتباری"),
                        );
                        const displayedType = isCreditCard
                          ? "CREDIT_CARD"
                          : contract.contractType ?? "";

                        return (
                          <span
                            className={
                              displayedType === "MORABAHA"
                                ? "rounded-full bg-blue-50 px-3 py-1 text-xs font-medium text-blue-700"
                                : "rounded-full bg-purple-50 px-3 py-1 text-xs font-medium text-purple-700"
                            }
                          >
                            {getContractTypeTitle(displayedType)}
                          </span>
                        );
                      })()}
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
                  <tr className="bg-slate-50/70">
                    <td colSpan={7} className="px-5 pb-4">
                      <details className="w-full text-right">
                        <summary className="cursor-pointer whitespace-nowrap rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50">
                          نمایش تمام فیلدها و اطلاعات
                        </summary>
                        <div className="mt-3 max-h-[70vh] overflow-y-auto rounded-xl border border-slate-200 bg-white p-4">
                          <div className="mx-auto max-w-7xl">
                            <div className="mb-4 flex items-center justify-between gap-3">
                              <h3 className="text-lg font-bold text-slate-900">تمام اطلاعات قرارداد {contract.contractNumber || contract.facilityNumber || contract.id}</h3>
                              <span className="text-xs text-slate-500">برای بستن، جزئیات را جمع کنید.</span>
                            </div>
                            <div className="space-y-4">
                              <DetailFields title="اطلاعات قرارداد" data={contract as unknown as Record<string, unknown>} omit={["customer", "customerLinks", "bayeganiRecords"]} />
                              {contract.customer && <DetailFields title="اطلاعات مشتری اصلی" data={contract.customer as unknown as Record<string, unknown>} />}
                              {contract.customerLinks.map((link) => (
                                <DetailFields key={link.customerNumber + link.role} title={link.role === "BORROWER" ? "اطلاعات متقاضی" : link.role === "GUARANTOR_1" ? "اطلاعات ضامن اول" : link.role === "GUARANTOR_2" ? "اطلاعات ضامن دوم" : link.role === "GUARANTOR_3" ? "اطلاعات ضامن سوم" : "اطلاعات مشتری مرتبط"} data={link.customer as unknown as Record<string, unknown>} />
                              ))}
                              {contract.bayeganiRecords.map((record) => (
                                <div key={record.id} className="space-y-3">
                                  <DetailFields title={`اطلاعات بایگانی — رکورد ${record.id}`} data={record as unknown as Record<string, unknown>} omit={["rawData"]} />
                                  <RawDataFields data={record.rawData} />
                                </div>
                              ))}
                            </div>
                          </div>
                        </div>
                      </details>
                    </td>
                  </tr>
                  </Fragment>
                ))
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