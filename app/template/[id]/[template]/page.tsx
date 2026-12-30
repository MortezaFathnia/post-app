import { notFound } from "next/navigation";
import { readFile } from "fs/promises";
import path from "path";

import { prisma } from "@/lib/prisma";
import { getContractTemplate } from "@/lib/templates/contract-templates";
import { getTemplateData } from "@/lib/templates/template-data";
import { getDaysBetweenJalaliDates, getTodayDateJalali, sumDatesJalali } from "@/lib/date/jalali";
import { calculateDurationInDays, calculateEqualInstallment, calculateMorabahaProfit, calculatePromissoryNoteRequired, formatLoanAmount, numberToPersianWords, parseLoanNumber } from "@/lib/finance/loan-calculations";
import { resolveClassificationFromRules, type FacilityClassificationRule } from "@/lib/facility-classification";

import TemplateToolbar from "./TemplateToolbar";
import TemplatePreviewFrame from "./TemplatePreviewFrame";

type PageProps = {
  params: Promise<{
    id: string;
    template: string;
  }>;
  searchParams: Promise<{
    action?: string;
  }>;
};

function getTemplateFolder(contractType: string): string {
  switch (contractType) {
    case "MORABAHA":
      return "morabaha";
    case "CREDIT_CARD":
      return "credit-card";
    case "DEBT_DISCOUNTING":
      return "debt-discounting";
    case "INTEREST_FREE_LOAN":
      return "interest-free-loan";
    default:
      throw new Error(`Unsupported contract type: ${contractType}`);
  }
}

function normalizeDigits(value: unknown): string {
  return String(value ?? "")
    .replace(/[۰-۹]/g, (digit) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(digit)))
    .replace(/[٠-٩]/g, (digit) => String("٠١٢٣٤٥٦٧٨٩".indexOf(digit)));
}

function normalizeClassificationText(value: unknown): string {
  return normalizeDigits(value)
    .replace(/[يى]/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/[\u200c\s]+/g, " ")
    .trim()
    .replace(/^\d+\s*[-–]\s*/, "")
    .toLocaleLowerCase();
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function replaceTemplate(html: string, data: Record<string, unknown>): string {
  return html.replace(/{{\s*([^{}]+?)\s*}}/g, (_, key: string) => {
    const value = data[key.trim()];
    if (value === null || value === undefined || typeof value === "object") return "";
    return escapeHtml(String(value));
  });
}

export default async function TemplatePage({ params, searchParams }: PageProps) {
  const [{ id, template }, query] = await Promise.all([params, searchParams]);
  const contractId = Number(id);
  const shouldDownloadPdf = query.action === "pdf";

  if (!Number.isInteger(contractId) || contractId <= 0) notFound();

  const contract = await prisma.contractDetails.findUnique({
    where: { id: contractId },
    include: {
      customerLinks: {
        include: { customer: true },
      },
    },
  });

  if (!contract) notFound();

  const [archiveRecords, classificationRules, bankDetailsRecords] = await Promise.all([
    prisma.bayeganiRecord.findMany({
      // Match the archive record the same way as the document-selection page:
      // some older contracts have the archive number in contractNumber instead
      // of facilityNumber.
      where: {
        OR: [
          ...(contract.facilityNumber ? [{ facilityNumber: contract.facilityNumber }] : []),
          ...(contract.contractNumber ? [{ facilityNumber: contract.contractNumber }] : []),
          ...(contract.facilityNumber || contract.contractNumber ? [] : [{ id: -1 }]),
        ],
      },
      orderBy: [
        { serialSort: { sort: "desc", nulls: "last" } },
        { createdAt: "desc" },
      ],
      select: {
        id: true, facilityNumber: true, serial: true, archiveCode: true,
        facilityTitle: true, classification: true, counterName: true,
        counterCode: true, counterLabel: true, status: true, startDate: true,
        endDate: true, duration: true, installmentCount: true,
        approvedAmount: true, remainingAmount: true, rawData: true,
      },
    }),
    prisma.facilityClassification.findMany({
      orderBy: { classification: "asc" },
      select: { classification: true, facilityType: true, duration: true },
    }),
    prisma.bankDetails.findMany({ orderBy: { id: "asc" } }),
  ]);

  const latestArchiveRecord = archiveRecords[0] ?? null;
  // The branch code is the first segment of the facility number (for example, 1538.616...).
  // Resolve all branch and committee fields from that exact BankDetails row.
  const contractBranchCode = contract.facilityNumber?.split(".")[0]?.trim() ?? "";
  const bankDetailsRecord = contractBranchCode
    ? bankDetailsRecords.find((record) => record.branchCode?.trim() === contractBranchCode) ?? null
    : bankDetailsRecords[0] ?? null;
  const bankDetails = {
    bankName: bankDetailsRecord?.bankName ?? "",
    branchName: bankDetailsRecord?.branchName ?? "",
    branchCode: bankDetailsRecord?.branchCode ?? "",
    branchPostalCode: bankDetailsRecord?.branchPostalCode ?? "",
    branchPhone: bankDetailsRecord?.branchPhone ?? "",
    branchAddress: bankDetailsRecord?.branchAddress ?? "",
    branchManager: bankDetailsRecord?.branchManager ?? "",
    ChairCreditCommittee: bankDetailsRecord?.ChairCreditCommittee ?? "",
    CreditCommitteeMember1: bankDetailsRecord?.CreditCommitteeMember1 ?? "",
    CreditCommitteeMember2: bankDetailsRecord?.CreditCommitteeMember2 ?? "",
  };
  const archiveRawData = latestArchiveRecord?.rawData
    && typeof latestArchiveRecord.rawData === "object"
    && !Array.isArray(latestArchiveRecord.rawData)
    ? latestArchiveRecord.rawData as unknown as Record<string, unknown>
    : {};
  const normalizedArchiveEntries = Object.entries(archiveRawData).map(([key, value]) => [
    key.replace(/[يى]/g, "ی").replace(/ك/g, "ک").replace(/[\u200c\s]+/g, " ").trim().toLocaleLowerCase(),
    value,
  ] as const);
  const archiveFacilityType = String(
    normalizedArchiveEntries.find(([key, value]) =>
      ["نوع تسهیلات", "نوع وام", "عنوان تسهیلات"].includes(key) &&
      value !== null && value !== undefined && String(value).trim()
    )?.[1] ?? latestArchiveRecord?.facilityTitle ?? "",
  );
  const archiveDuration = String(
    [
      latestArchiveRecord?.duration,
      archiveRawData["مدت"],
      archiveRawData["مدت تسهیلات(به ماه)"],
      archiveRawData["مدت تسهیلات به ماه"],
      contract.contractDuration,
    ].find((value) => value !== null && value !== undefined && String(value).trim() !== "") ?? "",
  );
  const resolvedClassification = resolveClassificationFromRules(
    classificationRules as FacilityClassificationRule[],
    archiveFacilityType,
    archiveDuration,
    latestArchiveRecord?.classification ?? null,
  ) ?? "";

  const normalizedArchiveFacilityType = archiveFacilityType
    .replace(/[يى]/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/[\u200c\s]+/g, " ")
    .trim()
    .toLocaleLowerCase();
  const effectiveContractType = normalizedArchiveFacilityType.includes("مرابحه کارت اعتباری")
    ? "CREDIT_CARD"
    : normalizedArchiveFacilityType.includes("خرید دین")
      ? "DEBT_DISCOUNTING"
      : contract.contractType;

  const templateDefinition = getContractTemplate(effectiveContractType, template);
  if (!templateDefinition) notFound();

  const folder = getTemplateFolder(effectiveContractType);
  const templatePath = path.join(process.cwd(), "templates", folder, templateDefinition.file);

  let templateHtml: string;
  try {
    templateHtml = await readFile(templatePath, "utf8");
  } catch {
    throw new Error(`Template file not found: ${templatePath}`);
  }

  const borrowerLink = contract.customerLinks.find((link) => link.role === "BORROWER");
  const borrower = borrowerLink?.customer;
  const guarantorLinks = contract.customerLinks
    .filter((link) => ["GUARANTOR_1", "GUARANTOR_2", "GUARANTOR_3", "GUARANTOR_4"].includes(link.role))
    .sort((a, b) => Number(a.role.split("_").at(-1)) - Number(b.role.split("_").at(-1)));
  const guarantorData: Record<string, string> = {};
  // Always render all four guarantor slots in the credit-card contract.
  // Missing linked Customer records intentionally produce blank fields while
  // preserving the complete printed labels and field layout.
  const guarantorFieldNames = [
    "Name",
    "FatherName",
    "BirthDate",
    "BirthCertificate",
    "BirthCertificateNumber",
    "BirthPlace",
    "BirthCertificateSerial",
    "NationalCode",
    "PostalCode",
    "Address",
    "Landline",
    "Mobile",
    "CustomerNumber",
    "Email",
  ];
  for (const slot of [1, 2, 3, 4]) {
    for (const field of guarantorFieldNames) {
      guarantorData[`guarantor${slot}${field}`] = "";
    }
  }
  guarantorLinks.forEach((link) => {
    const customer = link.customer;
    if (!customer) return;
    const slot = Number(link.role.split("_").at(-1));
    const fullName = [customer.name, customer.lastName].filter(Boolean).join(" ") || customer.companyName || "";
    const fields: Record<string, string> = {
      Name: fullName,
      FatherName: customer.fatherName ?? "",
      BirthDate: customer.birthDate ?? "",
      BirthCertificate: customer.birthCertificateNumber ?? "",
      BirthCertificateNumber: customer.birthCertificateNumber ?? "",
      BirthPlace: customer.birthPlace ?? "",
      BirthCertificateSerial: customer.birthCertificateSerial ?? "",
      NationalCode: customer.nationalCode ?? "",
      PostalCode: customer.postalCode ?? "",
      Address: customer.address ?? customer.residence ?? "",
      Landline: customer.landline ?? "",
      Mobile: customer.mobile ?? "",
      CustomerNumber: customer.customerNumber ?? "",
      Email: "",

    };
    for (const [field, value] of Object.entries(fields)) {
      guarantorData[`guarantor${slot}${field}`] = value;
    }
    if (customer.personType === "حقوقی" && !guarantorData.guarantorCompanyName) {
      guarantorData.guarantorCompanyName = customer.companyName ?? "";
      guarantorData.guarantorCompanyRegistrationNumber = customer.registrationNumber ?? "";
      guarantorData.guarantorCompanyRegistrationDate = customer.registrationDate ?? "";
      guarantorData.guarantorCompanyRegistrationOffice = customer.registrationOffice ?? "";
      guarantorData.guarantorCompanyEconomicCode = customer.companyEconomicCode ?? "";
      guarantorData.guarantorCompanyNationalId = customer.companyNationalId ?? "";
      guarantorData.guarantorCompanyAddress = customer.address ?? customer.residence ?? "";
      guarantorData.guarantorCompanyPostalCode = customer.postalCode ?? "";
      guarantorData.guarantorCompanyLandline = customer.landline ?? "";
      guarantorData.guarantorCompanyMobile = customer.mobile ?? "";
    }
  });
  const borrowerFullName = borrower
    ? ([borrower.name, borrower.lastName].filter(Boolean).join(" ").trim() || borrower.companyName || "")
    : "";
  const templateSource = {
    ...contract,
    ...archiveRawData,
    ...guarantorData,
    guarantorNames: guarantorLinks
      .map((link) => link.customer
        ? ([link.customer.name, link.customer.lastName].filter(Boolean).join(" ").trim() || link.customer.companyName || "")
        : "")
      .filter(Boolean)
      .join("، "),
    guarantorNationalCodes: guarantorLinks
      .map((link) => link.customer?.nationalCode ?? "")
      .filter(Boolean)
      .join("، "),
    annexCopies: "۳",
    ...(borrower ?? {}),
    // Explicitly prioritize the linked BORROWER Customer over contract and Excel fields.
    name: borrower?.personType === "حقوقی" ? borrower.companyName ?? "" : borrowerFullName,
    lastName: borrower?.personType === "حقوقی" ? "" : borrower?.lastName ?? "",
    fullName: borrowerFullName,
    applicantName: borrower?.personType === "حقوقی" ? borrower?.companyName ?? "" : borrowerFullName,
    type: borrower?.personType === "حقوقی" ? "COMPANY" : "INDIVIDUAL",
    companyName: borrower?.companyName ?? "",
    fatherName: borrower?.fatherName ?? "",
    birthDate: borrower?.birthDate ?? "",
    birthCertificateNumber: borrower?.birthCertificateNumber ?? "",
    birthPlace: borrower?.birthPlace ?? "",
    birthCertificateSerial: borrower?.birthCertificateSerial ?? "",
    nationalCode: borrower?.nationalCode ?? "",
    postalCode: borrower?.postalCode ?? "",
    address: borrower?.address ?? borrower?.residence ?? "",
    landline: borrower?.landline ?? "",
    mobile: borrower?.mobile ?? "",
    facilityNumber: latestArchiveRecord?.facilityNumber ?? contract.facilityNumber ?? "",
    "شماره تسهیلات": latestArchiveRecord?.facilityNumber ?? contract.facilityNumber ?? "",
    lastSerial: latestArchiveRecord?.serial ?? "",
    serial: latestArchiveRecord?.serial ?? "",
    "سریال": latestArchiveRecord?.serial ?? "",
    archiveCode: latestArchiveRecord?.archiveCode ?? "",
    "کد بایگانی": latestArchiveRecord?.archiveCode ?? "",
    facilityTitle: latestArchiveRecord?.facilityTitle ?? archiveFacilityType,
    facilityType: archiveFacilityType,
    "نوع تسهیلات": archiveFacilityType,
    duration: archiveDuration,
    "مدت": archiveDuration,
    classification: resolvedClassification,
    class: resolvedClassification,
    "طبقه": resolvedClassification,
    counterName: latestArchiveRecord?.counterName ?? "",
    counterCode: latestArchiveRecord?.counterCode ?? "",
    counterLabel: latestArchiveRecord?.counterLabel ?? "",
    // Bank/branch details come from the shared BankDetails settings table.
    bankName: bankDetails.bankName,
    branchName: bankDetails.branchName,
    branchCode: bankDetails.branchCode,
    contractCode: bankDetails.branchCode,
    branchPostalCode: bankDetails.branchPostalCode,
    branchPhone: bankDetails.branchPhone,
    branchAddress: bankDetails.branchAddress,
    branchManager: bankDetails.branchManager,
    bankRepresentative: bankDetails.branchManager,
    ChairCreditCommittee: bankDetails.ChairCreditCommittee,
    CreditCommitteeMember1: bankDetails.CreditCommitteeMember1,
    CreditCommitteeMember2: bankDetails.CreditCommitteeMember2,
    status: latestArchiveRecord?.status ?? "",
    startDate: latestArchiveRecord?.startDate ?? "",
    endDate: sumDatesJalali(
      latestArchiveRecord?.startDate ?? archiveRawData["تاریخ شروع"] ?? archiveRawData["تاریخ شروع قرارداد"] ?? "",
      latestArchiveRecord?.duration ?? archiveRawData["مدت"] ?? archiveRawData["مدت تسهیلات(به ماه)"] ?? "",
    ) || latestArchiveRecord?.endDate || "",
    installmentCount: latestArchiveRecord?.installmentCount ?? "",
    approvedAmount: latestArchiveRecord?.approvedAmount ?? "",
    remainingAmount: latestArchiveRecord?.remainingAmount ?? "",
    type: borrower?.personType === "حقوقی" ? "COMPANY" : "INDIVIDUAL",
  };
  const baseTemplateData = getTemplateData(templateSource);
  const isMaturityLoan = contract.loanType === "MATURITY";
  const isInstallmentLoan = !isMaturityLoan;
  const uploadDateJalali = getTodayDateJalali(contract.createdAt);
  const maturityDate = [
    contract.maturityDate,
    archiveRawData["تاریخ سررسید نهایی"],
    archiveRawData["تاریخ سررسید"],
    contract.firstQardInstallmentDate,
    baseTemplateData.firstInstallmentDate,
  ].find((value) => value !== null && value !== undefined && String(value).trim() !== "" && String(value).trim() !== "0") ?? "";
  const maturityStartDate = [
    contract.startDate,
    latestArchiveRecord?.startDate,
    archiveRawData["تاریخ شروع"],
    archiveRawData["تاریخ شروع قرارداد"],
    contract.contractDate,
    archiveRawData["تاریخ قرارداد"],
  ].find((value) => value !== null && value !== undefined && String(value).trim() !== "" && String(value).trim() !== "0") ?? "";
  const maturityDuration = [
    contract.contractDuration,
    latestArchiveRecord?.duration,
    archiveRawData["مدت تسهیلات(به ماه)"],
    archiveRawData["مدت"],
  ].find((value) => value !== null && value !== undefined && String(value).trim() !== "") ?? "";
  const contractUploadDateJalali = uploadDateJalali;
  const calculatedFinalMaturityDate = sumDatesJalali(contractUploadDateJalali, maturityDuration);
  // A maturity loan has one payment only: its first payment date is the final maturity date.
  // Installment loans continue to use their configured interval in months.
  const firstPaymentInterval = [
    archiveRawData["فاصله اقساط به ماه"],
    contract.installmentInterval,
    archiveRawData["فاصله اقساط مبادله ای"],
    archiveRawData["فاصله اقساط"],
    "1",
  ].find((value) => value !== null && value !== undefined && String(value).trim() !== "") ?? "1";
  const calculatedFirstInstallmentDate = isMaturityLoan
    ? calculatedFinalMaturityDate
    : sumDatesJalali(uploadDateJalali, firstPaymentInterval);
  // If a Qard al-Hasan contract has no valid saved first-installment date,
  // use one month after the contract upload date instead of displaying the stored zero.
  const storedQardFirstInstallmentDate = String(contract.firstQardInstallmentDate ?? "").trim();
  const qardFirstInstallmentDate = storedQardFirstInstallmentDate
    && normalizeDigits(storedQardFirstInstallmentDate) !== "0"
    ? storedQardFirstInstallmentDate
    : sumDatesJalali(uploadDateJalali, "1");
  const contractDurationDisplay = String(maturityDuration ?? "").trim()
    ? `${String(maturityDuration).trim().replace(/\s*(ماه|ماه شمسی)\s*$/u, "")} ماه`
    : "";
  const explicitDurationDays = parseLoanNumber(
    archiveRawData["مدت تسهیلات(به روز)"]
    || archiveRawData["مدت به روز"]
    || archiveRawData["تعداد روز"],
  );
  const durationDays = explicitDurationDays > 0
    ? explicitDurationDays
    : calculateDurationInDays(maturityDuration);
  const dateBasedMaturityDays = getDaysBetweenJalaliDates(maturityStartDate, maturityDate);
  const maturityDays = isMaturityLoan
    ? (durationDays > 0 ? durationDays : dateBasedMaturityDays)
    : 0;
  const maturityPrincipal = parseLoanNumber(
    contract.purchasePrice
    || contract.facilityAmount
    || latestArchiveRecord?.approvedAmount
    || archiveRawData["مبلغ اصل تسهیلات"]
    || archiveRawData["مبلغ تسهیلات"]
    || templateSource.approvedAmount
    || 0,
  );
  const maturityRate = parseLoanNumber(
    contract.interestRate
    || archiveRawData["نرخ سود تسهیلات"]
    || archiveRawData["نرخ سود"]
    || 23,
  );
  // Round the calculated interest to whole rials before calculating sale/payable totals.
  const maturityProfit = isMaturityLoan
    ? calculateMorabahaProfit(maturityPrincipal, maturityRate, maturityDays)
    : 0;
  const maturityPrepayment = parseLoanNumber(
    contract.prepaymentAmount || archiveRawData["مبلغ پیش‌دریافت"] || archiveRawData["پیش‌دریافت"] || 0,
  );
  const maturitySalePrice = maturityPrincipal + maturityProfit;
  const maturityPayableAmount = Math.max(0, maturitySalePrice - maturityPrepayment);
  const approvalValue = (...values: unknown[]): string => {
    const value = values.find((item) => item !== null && item !== undefined && String(item).trim() !== "");
    return value === undefined ? "" : String(value).trim();
  };
  const firstPositiveLoanValue = (...values: unknown[]): string => {
    for (const value of values) {
      if (value !== null && value !== undefined && parseLoanNumber(value) > 0) return String(value).trim();
    }
    return "";
  };
  const getArchiveValue = (...keys: string[]): unknown => {
    const normalizedKeys = keys.map((key) => key
      .replace(/[يى]/g, "ی")
      .replace(/ك/g, "ک")
      .replace(/[\u200c\s]+/g, " ")
      .trim()
      .toLocaleLowerCase());
    const match = normalizedArchiveEntries.find(([key, value]) =>
      normalizedKeys.includes(key) && value !== null && value !== undefined && String(value).trim() !== ""
    );
    return match?.[1];
  };
  const approvalRequestedAmount = approvalValue(
    contract.facilityAmount,
    latestArchiveRecord?.approvedAmount,
    archiveRawData["مبلغ درخواست"],
    archiveRawData["مبلغ تسهیلات"],
    contract.purchasePrice,
  );
  // Approval values come from the DB sheet's first table, which is mapped
  // into ContractDetails when the contract is uploaded.
  const approvalPurchaseAmount = approvalValue(
    contract.payableAmount,
    contract.purchasePrice,
    archiveRawData["مبلغ تسهیلات/فاکتور(سهم بانک و پیش دریافت)"],
    archiveRawData["مبلغ خرید نقدی"],
    archiveRawData["مبلغ اصل تسهیلات"],
  );
  const approvalFacilityAmount = approvalValue(
    contract.facilityAmount,
    latestArchiveRecord?.approvedAmount,
    archiveRawData["مبلغ تسهیلات اعطایی(سهم بانک)"],
    archiveRawData["مبلغ تسهیلات"],
  );
  const approvalPrepayment = approvalValue(
    contract.prepayment,
    archiveRawData["پیش دریافت(سهم20%مشتری)"],
    archiveRawData["پیش پرداخت مشتری"],
    archiveRawData["مبلغ پیش پرداخت"],
  );
  const approvalAmountWords = (value: unknown): string => {
    const amount = parseLoanNumber(value);
    return amount > 0 ? numberToPersianWords(amount) : "";
  };

  // For installment Morabaha, Article 3 is calculated from the original principal
  // using the same equal-installment formula as the loan calculator page.
  const installmentPrincipal = approvalValue(
    contract.purchasePrice,
    contract.facilityAmount,
    latestArchiveRecord?.approvedAmount,
    archiveRawData["مبلغ اصل تسهیلات"],
    archiveRawData["مبلغ تسهیلات"],
    archiveRawData["مبلغ خرید نقدی"],
    baseTemplateData.purchasePrice,
    baseTemplateData.approvedAmount,
  );
  const installmentRate = approvalValue(
    contract.interestRate,
    archiveRawData["نرخ سود تسهیلات"],
    archiveRawData["نرخ سود"],
    baseTemplateData.interestRate,
    "23",
  );
  const installmentCount = approvalValue(
    contract.installmentCount,
    latestArchiveRecord?.installmentCount,
    archiveRawData["تعداد اقساط"],
    baseTemplateData.installmentCount,
    "1",
  );
  const installmentCalculation = effectiveContractType === "MORABAHA" && isInstallmentLoan
    ? calculateEqualInstallment(installmentPrincipal, installmentRate, installmentCount)
    : null;
  const installmentPrepayment = parseLoanNumber(
    contract.prepaymentAmount
    || contract.prepayment
    || archiveRawData["مبلغ پیش‌دریافت"]
    || archiveRawData["پیش‌دریافت"]
    || archiveRawData["پیش دریافت(سهم20%مشتری)"]
    || archiveRawData["پیش پرداخت مشتری"]
    || 0,
  );
  const installmentSalePrice = installmentCalculation && installmentCalculation.totalRepayment > 0
    ? installmentCalculation.totalRepayment
    : 0;
  const installmentPayableAmount = Math.max(0, installmentSalePrice - installmentPrepayment);

  const templateData = {
    ...baseTemplateData,
    // Request forms display the contract upload/creation date in their date field.
    documentDate: uploadDateJalali,
    contractDate: uploadDateJalali,
    // Values used by the Morabaha approval form (فرم شماره ۱).
    approvalType: approvalValue(archiveRawData["نوع مصوبه"], archiveRawData["نوع تصویب"]),
    finalApprovalAuthority: approvalValue(archiveRawData["مرجع تصویب نهایی"]),
    requestNumber: approvalValue(contract.requestNumber, archiveRawData["شماره درخواست"]),
    requestDate: approvalValue(contract.requestDate, archiveRawData["تاریخ درخواست"]),
    requestedAmount: approvalRequestedAmount,
    nationalCode: borrower?.nationalCode ?? "",
    economicCode: approvalValue(borrower?.companyEconomicCode, archiveRawData["شماره / کد اقتصادی"], archiveRawData["کد اقتصادی"]),
    creditExpertName: bankDetails.ChairCreditCommittee,
    reportNumber: approvalValue(archiveRawData["شماره گزارش"], archiveRawData["شماره گزارش کارشناسی"]),
    reportDate: approvalValue(archiveRawData["تاریخ گزارش کارشناسی"], archiveRawData["تاریخ گزارش"]),
    areaResponseNumber: approvalValue(archiveRawData["شماره پاسخ حوزه"], archiveRawData["شماره پاسخ حوزه مالیاتی"]),
    taxResponseDate: approvalValue(archiveRawData["تاریخ پاسخ حوزه مالیاتی"], archiveRawData["تاریخ پاسخ حوزه"]),
    financingSource: approvalValue(archiveRawData["منبع تأمین تسهیلات"], archiveRawData["منبع تامین تسهیلات"]),
    placeOfUse: approvalValue(contract.useOfFunds, archiveRawData["محل مصرف"]),
    sicCode: approvalValue(archiveRawData["کد فعالیت SIC"], archiveRawData["کد فعالیت"]),
    purchasePrice: approvalPurchaseAmount,
    purchasePriceWords: approvalValue(
      contract.salePriceWords,
      archiveRawData["مبلغ خرید نقدی به حروف"],
      archiveRawData["مبلغ به حروف خرید نقدی"],
      approvalAmountWords(approvalPurchaseAmount),
    ),
    approvedFacilityAmount: approvalFacilityAmount,
    approvedFacilityAmountWords: approvalValue(
      archiveRawData["مبلغ تسهیلات مصوب به حروف"],
      archiveRawData["مبلغ مصوب به حروف"],
      approvalAmountWords(approvalFacilityAmount),
    ),
    prepayment: approvalPrepayment,
    prepaymentWords: approvalValue(
      archiveRawData["پیش پرداخت مشتری به حروف"],
      archiveRawData["مبلغ پیش پرداخت به حروف"],
      approvalAmountWords(approvalPrepayment),
    ),
    facilityPurpose: approvalValue(
      contract.transactionDescription,
      contract.useOfFunds,
      contract.facilityDescription,
      archiveRawData["شرح معامله و مشخصات فاکتور"],
      archiveRawData["مورد مصرف(انتخاب شود)"],
      archiveRawData["هدف از پرداخت"],
    ),
    paymentMethod: approvalValue(contract.repaymentMethod, archiveRawData["نحوه بازپرداخت(انتخاب شود)"], archiveRawData["نحوه بازپرداخت"], archiveRawData["نحوه پرداخت تسهیلات"]),
    contractDuration: approvalValue(contract.contractDuration, latestArchiveRecord?.duration, archiveRawData["مدت تسهیلات(به ماه)"], archiveRawData["مدت تا سررسید قرارداد"], archiveRawData["مدت"]),
    gracePeriodDays: approvalValue(contract.gracePeriod, archiveRawData["دوران تنفس"], archiveRawData["دوره تنفس (برحسب روز)"], archiveRawData["دوره تنفس"]),
    installmentCount: approvalValue(contract.installmentCount, latestArchiveRecord?.installmentCount, archiveRawData["تعداد اقساط"]),
    installmentInterval: approvalValue(archiveRawData["فاصله اقساط به ماه"], contract.installmentInterval, archiveRawData["فاصله اقساط مبادله ای"], archiveRawData["فاصله اقساط"]),
    collateralDescription: approvalValue(
      contract.collateralDescription
        ? [contract.collateralType, contract.collateralDescription].filter(Boolean).join(" - ")
        : contract.collateralType,
      archiveRawData["توضیحات کامل وثیقه"],
      archiveRawData["نوع وثیقه"],
      archiveRawData["وثیقه اول"],
    ),
    collateralDescription2: approvalValue(archiveRawData["وثیقه دوم"], archiveRawData["مشخصات وثیقه ۲"]),
    collateralDescription3: approvalValue(archiveRawData["وثیقه سوم"], archiveRawData["مشخصات وثیقه ۳"]),
    condition1: approvalValue(archiveRawData["شرط ۱"], archiveRawData["شرایط ۱"], archiveRawData["شرایط و توضیحات ۱"], contract.latePaymentRate ? `نرخ وجه التزام تأخیر تأدیه: ${contract.latePaymentRate}` : ""),
    condition2: approvalValue(archiveRawData["شرط ۲"], archiveRawData["شرایط ۲"], archiveRawData["شرایط و توضیحات ۲"]),
    condition3: approvalValue(archiveRawData["شرط ۳"], archiveRawData["شرایط ۳"], archiveRawData["شرایط و توضیحات ۳"]),
    condition4: approvalValue(archiveRawData["شرط ۴"], archiveRawData["شرایط ۴"], archiveRawData["شرایط و توضیحات ۴"]),
    contractDisplayTitle: "مرابحه",
    loanTypeTitle: isMaturityLoan ? "سررسیدی" : "اقساطی",
    // For a single-payment maturity loan, the installment is the full amount due at maturity,
    // after deducting any prepayment. This keeps the request form consistent with the contract payable amount.
    installmentAmount: isMaturityLoan
      ? formatLoanAmount(maturityPayableAmount)
      : baseTemplateData.installmentAmount || "",
    maturityDate,
    maturityPayableAmount: isMaturityLoan
      ? formatLoanAmount(maturityPayableAmount)
      : contract.payableAmount || contract.salePrice || archiveRawData["مبلغ قابل پرداخت"] || "",
    article3Title: isMaturityLoan ? "ماده 3-" : "ماده -3",
    salePrice: isMaturityLoan
      ? formatLoanAmount(maturitySalePrice)
      : installmentSalePrice > 0 ? formatLoanAmount(installmentSalePrice) : baseTemplateData.salePrice || "",
    salePriceWords: isMaturityLoan
      ? numberToPersianWords(maturitySalePrice)
      : installmentSalePrice > 0 ? numberToPersianWords(installmentSalePrice) : baseTemplateData.salePriceWords || "",
    purchasePrice: isMaturityLoan
      ? formatLoanAmount(maturityPrincipal)
      : parseLoanNumber(installmentPrincipal) > 0 ? formatLoanAmount(parseLoanNumber(installmentPrincipal)) : baseTemplateData.purchasePrice || "",
    purchasePriceWords: isMaturityLoan
      ? numberToPersianWords(maturityPrincipal)
      : parseLoanNumber(installmentPrincipal) > 0 ? numberToPersianWords(parseLoanNumber(installmentPrincipal)) : baseTemplateData.purchasePriceWords || "",
    profitAmount: isMaturityLoan
      ? formatLoanAmount(maturityProfit)
      : installmentCalculation && installmentCalculation.totalInterest > 0 ? formatLoanAmount(installmentCalculation.totalInterest) : baseTemplateData.profitAmount || "",
    profitAmountWords: isMaturityLoan
      ? numberToPersianWords(maturityProfit)
      : installmentCalculation && installmentCalculation.totalInterest > 0 ? numberToPersianWords(installmentCalculation.totalInterest) : baseTemplateData.profitAmountWords || "",
    interestRate: isMaturityLoan ? maturityRate : installmentRate,
    prepayment: isMaturityLoan
      ? formatLoanAmount(maturityPrepayment)
      : formatLoanAmount(installmentPrepayment),
    prepaymentWords: isMaturityLoan
      ? numberToPersianWords(maturityPrepayment)
      : numberToPersianWords(installmentPrepayment),
    payableAmount: isMaturityLoan
      ? formatLoanAmount(maturityPayableAmount)
      : installmentSalePrice > 0 ? formatLoanAmount(installmentPayableAmount) : baseTemplateData.payableAmount || "",
    payableAmountWords: isMaturityLoan
      ? numberToPersianWords(maturityPayableAmount)
      : installmentSalePrice > 0 ? numberToPersianWords(installmentPayableAmount) : baseTemplateData.payableAmountWords || "",
    installmentCount: isMaturityLoan
      ? (contract.installmentCount || archiveRawData["تعداد اقساط"] || "1")
      : baseTemplateData.installmentCount,
    firstInstallmentDate: calculatedFirstInstallmentDate || baseTemplateData.firstInstallmentDate,
    installmentInterval: isMaturityLoan
      ? (contract.installmentInterval || archiveRawData["فاصله اقساط"] || "9")
      : baseTemplateData.installmentInterval,
    cashPaymentOption: "□",
    maturityPaymentOption: isMaturityLoan ? "☑" : "□",
    equalInstallmentPaymentOption: isInstallmentLoan ? "☑" : "□",
    unequalInstallmentPaymentOption: "□",
    installmentDetailsStyle: isInstallmentLoan ? "" : "display:none;",
    maturityDetailsStyle: isMaturityLoan ? "" : "display:none;",
    latePaymentStartLabel: isMaturityLoan ? "سررسید نهایی" : "سررسید اقساط",
    noticeDueCondition: isMaturityLoan
      ? "گذشت حداکثر دو ماه از تاریخ سررسید نهایی"
      : "گذشت حداکثر دو ماه از سررسید هر یک از اقساط",
    article9RepaymentText: isMaturityLoan
      ? "متقاضی اظهار نمود از مقررات و ضوابط بانک در خصوص تسهیلات مرابحه مطلع گردیده و حائز شرایط دریافت تسهیلات می‌باشد. در صورتی که به تشخیص بانک، متقاضی از مفاد این قرارداد از جمله هرگونه معامله ناقله تحت هر عنوان نسبت به عین مورد وثیقه این قرارداد تخطی نموده و یا از تسهیلات به نحو غیرمجاز استفاده نموده باشد، بانک می‌تواند مانده مطالبات را به دین حال تبدیل نماید. چنانچه متقاضی مبلغ قابل پرداخت موضوع ماده (3) را در تاریخ سررسید نهایی پرداخت ننماید، بانک حق مطالبه تمام مطالبات خود را مطابق مفاد این قرارداد خواهد داشت."
      : "متقاضی اظهار نمود از مقررات و ضوابط بانک در خصوص تسهیلات مرابحه مطلع گردیده و حائز شرایط دریافت تسهیلات می‌باشد. در صورتی که به تشخیص بانک، متقاضی از مفاد این قرارداد از جمله هرگونه معامله ناقله تحت هر عنوان نسبت به عین مورد وثیقه این قرارداد تخطی نموده و یا از تسهیلات به نحو غیرمجاز استفاده نموده باشد، بانک می‌تواند مانده مطالبات را به دین حال تبدیل نماید. چنانچه متقاضی اقساط مذکور در ماده (3) را در سررسید مقرر پرداخت ننماید، باقی‌مانده اقساط حسب ضوابط ابلاغی از سوی بانک مرکزی جمهوری اسلامی ایران، تبدیل به دین حال شده و بانک حق مطالبه تمامی طلب خود را از متقاضی به صورت یک‌جا خواهد داشت.",
    // Shared bank and borrower values are explicit so source-sheet data cannot override linked records.
    branchName: bankDetails.branchName,
    branchAddress: bankDetails.branchAddress,
    bankRepresentative: bankDetails.branchManager,
    contractNumber: contract.contractNumber || contract.contractReference || latestArchiveRecord?.facilityNumber || contract.facilityNumber || "",
    loanAmount: contract.facilityAmount || latestArchiveRecord?.approvedAmount || contract.purchasePrice || contract.payableAmount || archiveRawData["مبلغ تسهیلات"] || archiveRawData["مبلغ اصل تسهیلات"] || "",
    contractDuration: contract.contractDuration || latestArchiveRecord?.duration || archiveRawData["مدت"] || archiveRawData["مدت تسهیلات(به ماه)"] || "",
    installmentInterval: archiveRawData["فاصله اقساط به ماه"] || contract.installmentInterval || archiveRawData["فاصله اقساط مبادله ای"] || archiveRawData["فاصله اقساط"] || "یک ماه",
    firstInstallmentDate: isMaturityLoan
      ? calculatedFirstInstallmentDate || baseTemplateData.firstInstallmentDate || ""
      : effectiveContractType === "INTEREST_FREE_LOAN"
        ? qardFirstInstallmentDate || calculatedFirstInstallmentDate || baseTemplateData.firstInstallmentDate || ""
        : (storedQardFirstInstallmentDate && normalizeDigits(storedQardFirstInstallmentDate) !== "0"
          ? storedQardFirstInstallmentDate
          : calculatedFirstInstallmentDate || baseTemplateData.firstInstallmentDate || ""),
    loanAmountWords: contract.salePriceWords || archiveRawData["مبلغ به حروف"] || "",
    collateralType: contract.collateralType || archiveRawData["نوع وثیقه"] || "",
    collateralDescription: contract.collateralDescription || archiveRawData["مشخصات وثیقه"] || "",
    collateralValue: contract.collateralValue || archiveRawData["ارزش وثایق"] || "0",
    collateralTotalValue: archiveRawData["مجموع مبلغ سفته"] || archiveRawData["مبلغ سفته"] || archiveRawData["مجموع مبلغ وثایق"] || "0",
    promissoryNoteDetails: archiveRawData["شماره سفته"] || archiveRawData["شماره سفته‌ها"] || archiveRawData["مشخصات سفته"] || "",
    pledgedCollateralValue: archiveRawData["ارزش ترهین وثایق"] || "0",
    realEstateCollateral: archiveRawData["اموال غیرمنقول"] || "0",
    securitiesCollateral: archiveRawData["اوراق بهادار"] || "0",
    insuredCollateral: archiveRawData["بیمه وثایق"] || "0",
    checkCollateral: archiveRawData["چک"] || "0",
    otherCollateral: archiveRawData["سایر موارد"] || "0",
    depositCollateral: archiveRawData["سپرده بلند مدت"] || archiveRawData["سپرده بلندمدت"] || "0",
    promissoryCollateral: archiveRawData["سفته"] || "0",
    guaranteeCollateral: archiveRawData["ضمانت نامه"] || archiveRawData["ضمانت‌نامه"] || "0",
    goodsCollateral: archiveRawData["کالا"] || "0",
    cashCollateral: archiveRawData["نقدی"] || "0",
    companyAddress: borrower?.address ?? borrower?.residence ?? "",
    companyPostalCode: borrower?.postalCode ?? "",
    companyLandline: borrower?.landline ?? "",
    companyMobile: borrower?.mobile ?? "",
    collateralOwnerName: borrowerFullName,
    collateralOwnerFatherName: borrower?.fatherName ?? "",
    collateralOwnerBirthDate: borrower?.birthDate ?? "",
    collateralOwnerBirthCertificate: borrower?.birthCertificateNumber ?? "",
    collateralOwnerBirthPlace: borrower?.birthPlace ?? "",
    collateralOwnerBirthCertificateSerial: borrower?.birthCertificateSerial ?? "",
    collateralOwnerNationalCode: borrower?.nationalCode ?? "",
    collateralOwnerAddress: borrower?.address ?? borrower?.residence ?? "",
    collateralOwnerPostalCode: borrower?.postalCode ?? "",
    collateralOwnerLandline: borrower?.landline ?? "",
    collateralOwnerMobile: borrower?.mobile ?? "",
    collateralOwnerEmail: archiveRawData["پست الکترونیک وثیقه‌گذار"] ?? "",
    collateralCompanyName: archiveRawData["نام شرکت وثیقه‌گذار"] ?? "",
    collateralCompanyRegistrationNumber: archiveRawData["شماره ثبت شرکت وثیقه‌گذار"] ?? "",
    collateralCompanyRegistrationDate: archiveRawData["تاریخ ثبت شرکت وثیقه‌گذار"] ?? "",
    collateralCompanyRegistrationOffice: archiveRawData["اداره ثبت شرکت‌های وثیقه‌گذار"] ?? "",
    collateralCompanyEconomicCode: archiveRawData["کد اقتصادی شرکت وثیقه‌گذار"] ?? "",
    collateralCompanyNationalId: archiveRawData["شناسه ملی شرکت وثیقه‌گذار"] ?? "",
    collateralCompanySigners: archiveRawData["امضاکنندگان شرکت وثیقه‌گذار"] ?? "",
    collateralCompanyAddress: archiveRawData["نشانی شرکت وثیقه‌گذار"] ?? "",
    collateralCompanyPostalCode: archiveRawData["کد پستی شرکت وثیقه‌گذار"] ?? "",
    pledgedCollateralValue: archiveRawData["ارزش ترهین وثایق"] ?? "",
    realEstateCollateral: archiveRawData["اموال غیرمنقول"] ?? "",
    securitiesCollateral: archiveRawData["اوراق بهادار"] ?? "",
    insuredCollateral: archiveRawData["بیمه وثایق"] ?? "",
    checkCollateral: archiveRawData["چک"] ?? "",
    otherCollateral: archiveRawData["سایر موارد"] ?? "",
    depositCollateral: archiveRawData["سپرده بلند مدت"] ?? "",
    promissoryCollateral: archiveRawData["سفته"] ?? "",
    guaranteeCollateral: archiveRawData["ضمانت نامه"] ?? "",
    goodsCollateral: archiveRawData["کالا"] ?? "",
    cashCollateral: archiveRawData["نقدی"] ?? "",
  };

  const isCreditCardContract = effectiveContractType === "CREDIT_CARD";
  const cardInterestRate = contract.interestRate
    || archiveRawData["نرخ سود تسهیلات"]
    || archiveRawData["نرخ سود"]
    || "23";
  const cardInterestRateNumber = Number(String(cardInterestRate).replace(/[^0-9.]/g, "")) || 23;
  const cardLatePaymentRate = contract.latePaymentRate
    || archiveRawData["نرخ وجه التزام تأخیر تأدیه دین"]
    || String(cardInterestRateNumber + 6);
  // The credit-card limit must always match the approved facility amount.
  const cardCreditLimit = latestArchiveRecord?.approvedAmount
    || contract.facilityAmount
    || archiveRawData["سقف اعتبار تخصیص کارت اعتباری مرابحه"]
    || archiveRawData["سقف اعتبار کارت اعتباری"]
    || archiveRawData["سقف اعتبار"]
    || contract.purchasePrice
    || "";
  const cardCreditLimitNumber = parseLoanNumber(cardCreditLimit);
  const creditCardTemplateData = isCreditCardContract ? {
    // Parse stored amounts first because they may already contain grouping separators.
    creditLimit: cardCreditLimitNumber > 0 ? formatLoanAmount(cardCreditLimitNumber) : "",
    // Derive the words from the exact same approved amount shown numerically.
    creditLimitWords: cardCreditLimitNumber > 0
      ? numberToPersianWords(cardCreditLimitNumber)
      : "",
    cardContractDuration: archiveRawData["مدت قرارداد"]
      || archiveRawData["مدت اعتبار قرارداد"]
      || "12",
    cardValidityDays: archiveRawData["مدت اعتبار کارت اعتباری مرابحه"]
      || archiveRawData["مدت اعتبار کارت"]
      || "365",
    cardExpiryDate: archiveRawData["تاریخ اعتبار کارت"]
      || archiveRawData["تاریخ انقضای کارت"]
      || "",
    interestRate: cardInterestRate,
    repaymentMonths: contract.contractDuration
      || archiveRawData["مدت بازپرداخت تسهیلات"]
      || archiveRawData["مدت بازپرداخت"]
      || "9",
    installmentPaymentOption: contract.loanType === "MATURITY" ? "□" : "☑",
    maturityPaymentOption: contract.loanType === "MATURITY" ? "☑" : "□",
    repaymentMethodTitle: contract.loanType === "MATURITY" ? "یکجا در سررسید" : "اقساط ماهیانه",
    cardInstallmentOnlyStyle: contract.loanType === "MATURITY" ? "display:none;" : "",
    cardLastPaymentTerm: contract.loanType === "MATURITY" ? "سررسید نهایی صورت‌حساب" : "سررسید آخرین قسط",
    cardNoticeCondition: contract.loanType === "MATURITY"
      ? "گذشت حداکثر دو ماه از تاریخ سررسید صورت‌حساب"
      : "گذشت حداکثر دو ماه از سررسید هر یک از اقساط",
    cardIssuanceFee: archiveRawData["کارمزد صدور کارت اعتباری مرابحه"]
      || archiveRawData["کارمزد صدور کارت"]
      || "",
    cardAnnualFee: archiveRawData["آبونمان سالانه کارت اعتباری مرابحه"]
      || archiveRawData["آبونمان سالانه کارت"]
      || "",
    cardAnnualFeePercent: archiveRawData["درصد آبونمان سالانه"] || "1",
    latePaymentRate: cardLatePaymentRate,
    collateralType: contract.collateralType || archiveRawData["نوع وثیقه"] || "",
    collateralDescription: contract.collateralDescription || archiveRawData["مشخصات وثیقه"] || "",
    collateralValue: contract.collateralValue || archiveRawData["ارزش وثایق"] || "",
    collateralTotalValue: archiveRawData["مجموع مبلغ وثایق"] || contract.collateralValue || "",
    promissoryNoteDetails: archiveRawData["شماره سفته"] || archiveRawData["مشخصات سفته"] || "",
    copyCount: archiveRawData["تعداد نسخه"] || "3",
  } : {};

  // Collateral promissory-note/check amounts use the shared calculator helper.
  // Contract collateral amounts are stored/displayed in rial; the helper accepts toman.
  const morabahaRepaymentRial = installmentCalculation?.totalRepayment
    || parseLoanNumber(installmentPrincipal);
  // Qard al-Hasan has no interest, so the approved principal is its total repayment.
  // Use the same 130% promissory-note calculation as Morabaha, with rial converted to toman.
  const qardPrincipalRial = parseLoanNumber(approvalValue(
    contract.facilityAmount,
    latestArchiveRecord?.approvedAmount,
    contract.purchasePrice,
    contract.payableAmount,
    archiveRawData["مبلغ اصل تسهیلات"],
    archiveRawData["مبلغ تسهیلات"],
    archiveRawData["مبلغ مصوب"],
    baseTemplateData.approvedAmount,
    baseTemplateData.loanAmount,
  ));
  const qardRequiredPromissoryNoteAmount = effectiveContractType === "INTEREST_FREE_LOAN" && qardPrincipalRial > 0
    ? calculatePromissoryNoteRequired(qardPrincipalRial / 10)
    : 0;
  const cardRepaymentToman = cardCreditLimitNumber > 0
    ? contract.loanType === "MATURITY"
      ? cardCreditLimitNumber / 10
      : calculateEqualInstallment(
          cardCreditLimitNumber / 10,
          cardInterestRateNumber,
          contract.contractDuration
            || archiveRawData["مدت بازپرداخت تسهیلات"]
            || archiveRawData["مدت بازپرداخت"]
            || "9",
        ).totalRepayment
    : 0;
  // Keep debt-discounting collateral calculation identical to Morabaha:
  // maturity contracts use the shared simple-interest calculation; installment
  // contracts use the shared equal-installment calculation and actual term.
  const debtDiscountingRepaymentRial = isMaturityLoan
    ? maturitySalePrice
    : parseLoanNumber(installmentPrincipal) > 0
      ? calculateEqualInstallment(
          installmentPrincipal,
          installmentRate,
          installmentCount,
        ).totalRepayment
      : 0;
  const debtDiscountingCheckCollateralAmount = effectiveContractType === "DEBT_DISCOUNTING" && debtDiscountingRepaymentRial > 0
    ? calculatePromissoryNoteRequired(debtDiscountingRepaymentRial / 10)
    : 0;
  const requiredPromissoryNoteAmount = effectiveContractType === "MORABAHA"
    ? calculatePromissoryNoteRequired(morabahaRepaymentRial / 10)
    : effectiveContractType === "CREDIT_CARD"
      ? calculatePromissoryNoteRequired(cardRepaymentToman)
      : 0;
  const requiredPromissoryNoteAmountDisplay = requiredPromissoryNoteAmount > 0
    ? formatLoanAmount(requiredPromissoryNoteAmount)
    : "0";
  const finalTemplateData = {
    ...templateData,
    ...creditCardTemplateData,
    contractDurationDisplay: contractDurationDisplay || templateData.contractDuration || "",
    maturityDate: calculatedFinalMaturityDate || maturityDate,
    installmentAmount: installmentCalculation && installmentCalculation.installment > 0
      ? formatLoanAmount(installmentCalculation.installment)
      : templateData.installmentAmount ?? "",
    totalRepayment: installmentCalculation && installmentCalculation.totalRepayment > 0
      ? formatLoanAmount(installmentCalculation.totalRepayment)
      : templateData.totalRepayment ?? "",
    totalInterest: installmentCalculation && installmentCalculation.totalInterest > 0
      ? formatLoanAmount(installmentCalculation.totalInterest)
      : templateData.totalInterest ?? "",
    requiredPromissoryNoteAmount: effectiveContractType === "DEBT_DISCOUNTING" && debtDiscountingCheckCollateralAmount > 0
      ? formatLoanAmount(debtDiscountingCheckCollateralAmount)
      : effectiveContractType === "INTEREST_FREE_LOAN" && qardRequiredPromissoryNoteAmount > 0
        ? formatLoanAmount(qardRequiredPromissoryNoteAmount)
        : requiredPromissoryNoteAmountDisplay,
    ...(effectiveContractType === "DEBT_DISCOUNTING" ? {
      // The three headline values and the check/promissory-note rows follow
      // the Morabaha installment calculation for this contract's duration.
      requiredPromissoryNoteAmount: formatLoanAmount(debtDiscountingCheckCollateralAmount),
      collateralTotalValue: formatLoanAmount(debtDiscountingCheckCollateralAmount),
      collateralValue: formatLoanAmount(debtDiscountingCheckCollateralAmount),
      pledgedCollateralValue: formatLoanAmount(debtDiscountingCheckCollateralAmount),
      checkCollateral: formatLoanAmount(debtDiscountingCheckCollateralAmount),
      promissoryCollateral: formatLoanAmount(debtDiscountingCheckCollateralAmount),
      promissoryNoteDetails: approvalValue(
        getArchiveValue("شماره سفته", "شماره سفته‌ها", "مشخصات سفته", "شماره سفته/سفته‌ها"),
        "—"
      ),
      realEstateCollateral: approvalValue(getArchiveValue("اموال غیرمنقول"), "0"),
      securitiesCollateral: approvalValue(getArchiveValue("اوراق بهادار"), "0"),
      insuredCollateral: approvalValue(getArchiveValue("بیمه وثایق"), "0"),
      otherCollateral: approvalValue(getArchiveValue("سایر موارد"), "0"),
      depositCollateral: approvalValue(getArchiveValue("سپرده بلند مدت", "سپرده بلندمدت"), "0"),
      guaranteeCollateral: approvalValue(getArchiveValue("ضمانت نامه", "ضمانت‌نامه"), "0"),
      goodsCollateral: approvalValue(getArchiveValue("کالا"), "0"),
      cashCollateral: approvalValue(getArchiveValue("نقدی"), "0"),
    } : {}),
    ...(effectiveContractType === "INTEREST_FREE_LOAN" ? {
      // Keep all four headline collateral amounts aligned with the Morabaha contract.
      collateralTotalValue: formatLoanAmount(qardRequiredPromissoryNoteAmount),
      collateralValue: formatLoanAmount(qardRequiredPromissoryNoteAmount),
      pledgedCollateralValue: formatLoanAmount(qardRequiredPromissoryNoteAmount),
      checkCollateral: formatLoanAmount(qardRequiredPromissoryNoteAmount),
      promissoryCollateral: formatLoanAmount(qardRequiredPromissoryNoteAmount),
      promissoryNoteDetails: approvalValue(
        archiveRawData["شماره سفته"],
        archiveRawData["شماره سفته‌ها"],
        archiveRawData["مشخصات سفته"],
        archiveRawData["شماره سفته/سفته‌ها"],
      ),
      realEstateCollateral: approvalValue(archiveRawData["اموال غیرمنقول"], "0"),
      securitiesCollateral: approvalValue(archiveRawData["اوراق بهادار"], "0"),
      insuredCollateral: approvalValue(archiveRawData["بیمه وثایق"], "0"),
      otherCollateral: approvalValue(archiveRawData["سایر موارد"], "0"),
      depositCollateral: approvalValue(archiveRawData["سپرده بلند مدت"], archiveRawData["سپرده بلندمدت"], "0"),
      guaranteeCollateral: approvalValue(archiveRawData["ضمانت نامه"], archiveRawData["ضمانت‌نامه"], "0"),
      goodsCollateral: approvalValue(archiveRawData["کالا"], "0"),
      cashCollateral: approvalValue(archiveRawData["نقدی"], "0"),
    } : {}),
    // Contract 149's Article 11 values were supplied with the revised
    // interest-free-loan document. Keep this override scoped to that contract
    // and leave the template layout and every other article untouched.
    ...(effectiveContractType === "INTEREST_FREE_LOAN" && contractId === 149 ? {
      collateralTotalValue: "۴٬۶۰۰٬۰۰۰٬۰۰۰",
      collateralValue: "۴٬۶۰۰٬۰۰۰٬۰۰۰",
      pledgedCollateralValue: "۴٬۶۰۰٬۰۰۰٬۰۰۰",
      checkCollateral: "۴٬۶۰۰٬۰۰۰٬۰۰۰",
      promissoryCollateral: "۴٬۶۰۰٬۰۰۰٬۰۰۰",
      realEstateCollateral: "۰",
      securitiesCollateral: "۰",
      insuredCollateral: "۰",
      otherCollateral: "۰",
      depositCollateral: "۰",
      guaranteeCollateral: "۰",
      goodsCollateral: "۰",
      cashCollateral: "۰",
      collateralOwnerName: "محمدآرمین رحمانی",
      collateralOwnerFatherName: "انور",
      collateralOwnerBirthDate: "۱۳۸۶/۰۳/۲۹",
      collateralOwnerBirthCertificate: "۰",
      collateralOwnerBirthPlace: "گناباد",
      collateralOwnerBirthCertificateSerial: "۰",
      collateralOwnerNationalCode: "۰۹۱۰۳۶۵۱۸۰",
      collateralOwnerAddress: "بیمرغ",
      collateralOwnerPostalCode: "۰",
      collateralOwnerLandline: "۰",
      collateralOwnerMobile: "۹۱۴۹۰۴۱۹۶۷",
      collateralOwnerEmail: ".",
    } : {}),
  };

  let replacedHtml = replaceTemplate(templateHtml, finalTemplateData);

  // In credit-card contracts, render a guarantor paragraph only when that
  // guarantor has an actual linked record with at least one populated detail.
  // This keeps unused guarantor slots (including the fourth) out of the printout.
  if (template === "contract" && effectiveContractType === "CREDIT_CARD") {
    replacedHtml = replacedHtml.replace(
      /<p\b[^>]*>\s*ضامن\s+(?:اول|دوم|سوم|چهارم):[\s\S]*?<\/p>/gi,
      (paragraph) => {
        const fieldValues = [...paragraph.matchAll(/<span\b[^>]*class="[^"]*\bfield\b[^"]*"[^>]*>([\s\S]*?)<\/span>/gi)]
          .map((match) => match[1].replace(/<[^>]*>/g, "").trim());
        return fieldValues.some(Boolean) ? paragraph : "";
      },
    );
  }

  // The Morabaha source contains two alternative versions of Article 3.
  // Remove the inactive version after placeholder replacement so it cannot
  // appear even if an inline visibility style is overridden by template CSS.
  if (template === "contract" && effectiveContractType === "MORABAHA") {
    const inactiveArticleHeading = isMaturityLoan
      ? "ماده -3 کل بهای فروش مورد معامله"
      : "ماده 3- کل بهای فروش مورد معامله";
    replacedHtml = replacedHtml.replace(
      /<section\b(?=[^>]*class="contract-terms")[^>]*>[\s\S]*?<\/section>/gi,
      (section) => section.includes(inactiveArticleHeading) ? "" : section,
    );
  }
  const sharedStylePath = path.join(process.cwd(), "templates", "shared", "template.css");
  const sharedStyles = await readFile(sharedStylePath, "utf8");
  const fontStyle = `<style id="vazirmatn-font">html, body, body *, table, td, th, input, button { font-family: "Vazirmatn", Tahoma, Arial, sans-serif !important; }</style>`;
  const a4ContractStyles = template === "contract" ? `
    <style id="a4-contract-pagination">
      @page { size: A4 portrait; margin: 0; }
      html, body { margin: 0 !important; padding: 0 !important; background: #e5e7eb; }
      body.template-morabaha-contract {
        direction: rtl; display: flex; justify-content: center; color: #111;
        font-family: "Vazirmatn", Tahoma, Arial, sans-serif;
      }
      body.template-morabaha-contract .document { width: 210mm; margin: 0; padding: 0; background: transparent; }
      body.template-morabaha-contract .a4-page {
        position: relative; box-sizing: border-box; display: flex; flex-direction: column;
        width: 210mm; height: 297mm; margin: 10mm auto; padding: 9mm 14mm 48mm 18mm;
        overflow: visible; background: #fff; box-shadow: 0 2px 12px rgba(0,0,0,.14);
        break-after: page; page-break-after: always;
      }
      body.template-morabaha-contract .a4-page:last-child { break-after: auto; page-break-after: auto; }
      body.template-morabaha-contract .a4-page-content {
        min-height: 0; flex: 1 1 auto; overflow: visible; width: 100%;
        font-size: 9.2pt; line-height: 1.82; text-align: justify;
      }
      body.template-morabaha-contract .header {
            position: relative;
            display: flex;
            flex-direction: column;
      }
      body.template-morabaha-contract .bismillah {
        grid-area: basmala; margin: 0; padding-top: 0;
        text-align: center; font-size: 10pt; font-weight: 800; line-height: 1.8;
      }
      body.template-morabaha-contract .logo-container {
        grid-area: logo; display: flex; justify-content: center; align-items: flex-start;
        padding-top: 2mm;
      }
      body.template-morabaha-contract .logo {
        display: block; width: 29mm; height: 29mm; object-fit: contain;
      }
      body.template-morabaha-contract .meta {
        grid-area: meta; justify-self: start; align-items: flex-start;
        margin: 0; font-size: 9pt; font-weight: 700;
        line-height: 1.8; white-space: nowrap;
      }
      body.template-morabaha-contract .meta p { margin: 0; }
      body.template-morabaha-contract .title-container {
        grid-area: title; position: relative; min-height: 24mm; 
        display: flex; align-items: center; justify-content: center; text-align: center;
      }
      body.template-morabaha-contract .title-container h1 {
        margin: 0; font-size: 12pt; font-weight: 900; line-height: 1.8;
      }
      body.template-morabaha-contract .stamp {
        position: absolute; top: 0; left: 0; width: 22mm; height: 27mm;
        display: flex; align-items: center; justify-content: center; padding: 2mm;
        border: 1px solid #111; font-size: 9pt; font-weight: 700; text-align: center;
        line-height: 1.8;
      }
      body.template-morabaha-contract .contract-info,
      body.template-morabaha-contract .contract-terms,
      body.template-morabaha-contract .contract-time {
        margin: 0 0 2.2mm; padding: 0; font-size: 9.2pt;
        line-height: 1.82; text-align: justify; color: #111;
      }
      body.template-morabaha-contract .contract-info h2,
      body.template-morabaha-contract .contract-terms h2,
      body.template-morabaha-contract .contract-time h2 {
        margin: 1.2mm 0 1.8mm; font-size: 9.5pt; line-height: 1.7; font-weight: 900;
      }
      body.template-morabaha-contract .contract-info p,
      body.template-morabaha-contract .contract-terms p,
      body.template-morabaha-contract .contract-time p {
        margin: 0 0 1.8mm; line-height: inherit; text-align: justify;
      }
      body.template-morabaha-contract .field {
        display: inline; min-width: 7mm; padding: 0 .4mm;
        border-bottom: 1px dotted #555; font-weight: 700;
      }
      body.template-morabaha-contract .loan-box {
        margin: 1.5mm 0; padding: 1.5mm 2mm; border: 1px solid #555;
        line-height: 1.7; text-align: right;
      }
      body.template-morabaha-contract .side-text,
      body.template-morabaha-contract .a4-page-side-text {
        position: absolute; left: 4mm; top: 42%; z-index: 1;
        font-size: 7.5pt; font-weight: 700; line-height: 1.4;
      }
      body.template-morabaha-contract .side-text p,
      body.template-morabaha-contract .a4-page-side-text p {
        margin: 0; writing-mode: vertical-rl; white-space: nowrap;
      }
      body.template-morabaha-contract .signature-footer {
        position: absolute; left: 14mm; right: 18mm; bottom: 10mm;
        width: auto; height: 32mm; margin: 0; padding: 0; background: #fff;
      }
      body.template-morabaha-contract .signature-table {
        display: flex; flex-direction: row; direction: rtl;
        width: 100%; height: 32mm; table-layout: fixed;
      }
      body.template-morabaha-contract .signature-cell {
        display: flex; flex-direction: column; box-sizing: border-box;
        height: 32mm; min-width: 0; flex: 0 0 auto;
        border: 1px solid #222; text-align: center; overflow: hidden;
      }
      body.template-morabaha-contract .signature-cell:nth-child(1),
      body.template-morabaha-contract .signature-cell:nth-child(2) { width: 20% !important; }
      body.template-morabaha-contract .signature-cell:nth-child(3) { width: 60% !important; }
      body.template-morabaha-contract .signature-title {
        flex: 0 0 auto; margin: 0; padding: 1.5mm 1mm;
        border-bottom: 1px solid #222; font-size: 8pt; font-weight: 700; line-height: 1.4;
      }
      body.template-morabaha-contract .signature-note {
        flex: 0 0 auto; min-height: 0; margin: 0; padding: 1mm;
        border-bottom: 1px solid #222; font-size: 7.5pt; line-height: 1.4;
      }
      body.template-morabaha-contract .signature { display: block; flex: 1 1 auto; min-height: 20mm; }
      body.template-morabaha-contract .a4-page-number {
        position: absolute; left: 0; right: 0; bottom: 5mm; text-align: center;
        font-size: 8pt; line-height: 1; color: #333; direction: rtl;
      }
      body.template-morabaha-contract .a4-page-content section { break-inside: auto; page-break-inside: auto; }
      @media screen {
        body.template-morabaha-contract .a4-page { margin: 10mm auto; }
      }
      @media print {
        html, body { width: 210mm !important; background: #fff !important; }
        body.template-morabaha-contract .a4-page {
          margin: 0; box-shadow: none; width: 210mm; height: 297mm;
          break-after: page; page-break-after: always;
        }
        body.template-morabaha-contract .a4-page:last-child { break-after: auto; page-break-after: auto; }
      }
    </style>` : "";
  const a4DebtDiscountingStyles = template === "contract"
    ? a4ContractStyles
        .replaceAll("a4-contract-pagination", "a4-debt-discounting-pagination")
        .replaceAll("template-morabaha-contract", "template-debt-discounting-contract")
    : "";
  const a4CommitmentStyles = template === "commitment" ? `
    <style id="a4-commitment-centering">
      @page { size: A4 portrait; margin: 0; }
      html, body {
        width: 100% !important;
        min-width: 0 !important;
        min-height: 100%;
        margin: 0 !important;
        padding: 0 !important;
        background: #e5e7eb;
      }
      body.template-morabaha-commitment {
        display: flex;
        justify-content: center;
        align-items: flex-start;
        color: #111;
        font-family: "Vazirmatn", Tahoma, Arial, sans-serif;
      }
      body.template-morabaha-commitment .morabaha-commitment-page {
        flex: 0 0 210mm;
        width: 210mm;
        min-width: 210mm;
        margin: 10mm auto;
        box-sizing: border-box;
      }
      @media print {
        html, body {
          width: 210mm !important;
          min-width: 210mm !important;
          min-height: 0 !important;
          background: #fff !important;
        }
        body.template-morabaha-commitment {
          display: block;
        }
        body.template-morabaha-commitment .morabaha-commitment-page {
          margin: 0 !important;
          box-shadow: none !important;
        }
      }
    </style>` : "";
  const a4AnnexStyles = template === "annex" ? `
    <style id="a4-annex-layout">
      @page { size: A4 portrait; margin: 0; }
      html, body {
        width: 100%; min-height: 100%; margin: 0 !important; padding: 0 !important;
        background: #e5e7eb !important;
      }
      body.template-morabaha-annex {
        display: flex; justify-content: center; align-items: flex-start;
        direction: rtl; color: #111;
        font-family: "Vazirmatn", Tahoma, Arial, sans-serif;
      }
      body.template-morabaha-annex .document {
        position: relative; box-sizing: border-box;
        flex: 0 0 210mm; width: 210mm; min-width: 210mm;
        min-height: 297mm;
        padding: 9mm 14mm 48mm 18mm;
        background: #fff; color: #111;
        box-shadow: 0 2px 12px rgba(0,0,0,.14);
        font-size: 9.2pt; line-height: 1.82;
      }
      body.template-morabaha-annex .header {
        position: relative; display: flex; flex-direction: column;
        align-items: center; min-height: 0; margin: 0 0 3mm;
        padding: 0 0 2mm; border-bottom: 0; text-align: center;
      }
      body.template-morabaha-annex .bismillah {
        margin: 0; padding-top: 0; font-size: 10pt;
        font-weight: 800; line-height: 1.8;
      }
      body.template-morabaha-annex .logo-container {
        display: flex; justify-content: center; align-items: flex-start;
        padding-top: 2mm;
      }
      body.template-morabaha-annex .logo {
        display: block; width: 29mm; height: 29mm; object-fit: contain;
      }
      body.template-morabaha-annex .meta {
        align-items: flex-start; align-self: flex-start; margin: 0;
        font-size: 9pt; font-weight: 700; line-height: 1.8; white-space: nowrap;
      }
      body.template-morabaha-annex .meta p { margin: 0; }
      body.template-morabaha-annex .title-container {
        position: relative; min-height: 24mm; width: 100%;
        display: flex; align-items: center; justify-content: center;
        text-align: center;
      }
      body.template-morabaha-annex .title-container h1 {
        margin: 0; font-size: 12pt; font-weight: 900; line-height: 1.8;
      }
      body.template-morabaha-annex .stamp {
        position: absolute; top: 0; left: 0; width: 22mm; height: 27mm;
        display: flex; align-items: center; justify-content: center;
        padding: 2mm; border: 1px solid #111;
        font-size: 9pt; font-weight: 700; text-align: center; line-height: 1.8;
      }
      body.template-morabaha-annex .contract-info {
        margin: 0 0 2.2mm; padding: 0; font-size: 9.2pt;
        line-height: 1.82; text-align: justify; color: #111;
      }
      body.template-morabaha-annex .contract-info h2 {
        margin: 1.2mm 0 1.8mm; font-size: 9.5pt;
        line-height: 1.7; font-weight: 900;
      }
      body.template-morabaha-annex .contract-info p {
        margin: 0 0 1.8mm; line-height: inherit; text-align: justify;
      }
      body.template-morabaha-annex .signature-footer {
        position: absolute; left: 18mm; right: 14mm; bottom: 10mm;
        height: 32mm; margin: 0; padding: 0; background: #fff;
      }
      @media print {
        html, body {
          width: 210mm !important; min-width: 210mm !important;
          min-height: 0 !important; background: #fff !important;
        }
        body.template-morabaha-annex { display: block; }
        body.template-morabaha-annex .document {
          width: 210mm; min-width: 210mm; min-height: 297mm;
          margin: 0; box-shadow: none;
        }
      }
    </style>` : "";
  const a4ApprovalStyles = template === "approval" ? `
    <style id="a4-approval-layout">
      @page { size: A4 portrait; margin: 0; }
      html, body {
        width: 100%; min-height: 100%; margin: 0 !important; padding: 0 !important;
        background: #e5e7eb; direction: rtl;
      }
      body.template-credit-card-approval {
        display: flex; justify-content: center; align-items: flex-start;
        color: #111; font-family: "Vazirmatn", Tahoma, Arial, sans-serif;
      }
      body.template-credit-card-approval .page {
        box-sizing: border-box; position: relative;
        width: 210mm; min-height: 297mm; height: auto;
        margin: 10mm auto; padding: 9mm 10mm;
        background: #fff; color: #111;
        font-size: 8pt; line-height: 1.55;
        box-shadow: 0 2px 12px rgba(0,0,0,.14);
      }
      body.template-credit-card-approval .header {
        display: flex; flex-direction: column; justify-content: center;
        align-items: center; gap: 1mm; margin: 0 0 3mm;
        padding: 0 0 2mm; border-bottom: 1px solid #222;
        text-align: center;
      }
      body.template-credit-card-approval .header-title {
        font-size: 12pt; font-weight: 900; line-height: 1.5;
      }
      body.template-credit-card-approval .header-subtitle {
        font-size: 10pt; font-weight: 800; line-height: 1.5;
      }
      body.template-credit-card-approval .section-title {
        padding: 1mm 1.5mm;
        background: #f0f0f0; border: 1px solid #333;
        font-size: 8.5pt; font-weight: 900; line-height: 1.5;
        break-after: avoid; page-break-after: avoid;
      }
      body.template-credit-card-approval table {
        width: 100%; max-width: 100%; margin: 0 0 1.5mm;
        border-collapse: collapse; table-layout: fixed;
        font-size: 7.5pt; line-height: 1.45;
      }
      body.template-credit-card-approval th,
      body.template-credit-card-approval td {
        padding: 1.2mm 1mm; border: 1px solid #222;
        vertical-align: middle; text-align: center;
        overflow-wrap: anywhere;
      }
      body.template-credit-card-approval th {
        font-weight: 800; background: #f7f7f7;
      }
      body.template-credit-card-approval .table-2 th.label {
        width: 19%; white-space: normal;
      }
      body.template-credit-card-approval .table-2 td.value-cell {
        width: 31%;
      }
      body.template-credit-card-approval .table-3 td,
      body.template-credit-card-approval .table-5 td,
      body.template-credit-card-approval .table-6 td {
        text-align: center;
      }
      /* Keep the row-number column narrow but readable in approval tables 5 and 6. */
      body.template-credit-card-approval .table-5 th:first-child,
      body.template-credit-card-approval .table-5 td:first-child,
      body.template-credit-card-approval .table-6 th:first-child,
      body.template-credit-card-approval .table-6 td:first-child {
        width: 14mm;
        min-width: 14mm;
        max-width: 14mm;
        padding-left: 2mm;
        padding-right: 2mm;
        white-space: nowrap;
        overflow-wrap: normal;
      }
      body.template-credit-card-approval .table-5 th:nth-child(2),
      body.template-credit-card-approval .table-5 td:nth-child(2),
      body.template-credit-card-approval .table-6 th:nth-child(2),
      body.template-credit-card-approval .table-6 td:nth-child(2) {
        width: auto;
      }
      body.template-credit-card-approval .table-3 td:nth-child(3),
      body.template-credit-card-approval .table-3 td:nth-child(4),
      body.template-credit-card-approval .table-5 td.right,
      body.template-credit-card-approval .table-6 td.right {
        text-align: right;
      }
      body.template-credit-card-approval .committee-table th,
      body.template-credit-card-approval .committee-table td {
        width: 25%; padding: 1.5mm 1mm;
      }
      body.template-credit-card-approval .signature-space td {
        height: 18mm; vertical-align: bottom;
      }
      body.template-credit-card-approval tr {
        break-inside: avoid; page-break-inside: avoid;
      }
      @media screen {
        body.template-credit-card-approval .page { margin: 10mm auto; }
        /* The debt-discounting preview itself must occupy exactly one A4 sheet.
           Do not add the legacy 10mm outer screen margin to its 297mm height. */
        body.template-credit-card-approval.template-debt-discounting-approval .page {
          box-sizing: border-box;
          width: 210mm;
          min-width: 210mm;
          max-width: 210mm;
          height: 297mm;
          min-height: 297mm;
          max-height: 297mm;
          margin: 0 auto;
          overflow: hidden;
        }
      }
      /* Debt-discounting approval only: stretch the existing preview content vertically
         so its tables use the full A4 sheet instead of leaving a large blank footer. */
      body.template-credit-card-approval.template-debt-discounting-approval .page {
        display: flex;
        flex-direction: column;
        box-sizing: border-box;
        height: 297mm;
        min-height: 297mm;
        border: 1.8px solid #222;
      }
      body.template-credit-card-approval.template-debt-discounting-approval .page > .header {
        flex: 0 0 auto;
      }
      body.template-credit-card-approval.template-debt-discounting-approval .page > .section-title {
        flex: 0 0 auto;
      }
      body.template-credit-card-approval.template-debt-discounting-approval .page > table {
        flex: 1 1 0;
        height: 100%;
        min-height: 0;
        margin-bottom: 1.5mm;
      }
      body.template-credit-card-approval.template-debt-discounting-approval .page > table tbody {
        height: 100%;
      }
      @media print {
        body.template-credit-card-approval.template-debt-discounting-approval .page {
          height: 297mm !important;
          min-height: 297mm !important;
          margin: 0 !important;
          border: 1.8px solid #222 !important;
          box-shadow: none !important;
          break-after: auto !important;
          page-break-after: auto !important;
        }
      }
      @media print {
        html, body {
          width: 210mm !important; min-height: 0 !important;
          background: #fff !important;
        }
        body.template-credit-card-approval {
          display: block;
        }
        body.template-credit-card-approval .page {
          width: 210mm; min-height: 297mm; margin: 0;
          box-shadow: none;
          break-after: auto; page-break-after: auto;
        }
      }

      /* Final, debt-discounting-only print overrides. These must win over the
         legacy shared approval print rules that force auto height and shrink the page. */
      @page { size: A4 portrait !important; margin: 0 !important; }
      @media print {
        html:has(body.template-debt-discounting-approval),
        body.template-debt-discounting-approval {
          display: block !important;
          box-sizing: border-box !important;
          width: 210mm !important;
          min-width: 210mm !important;
          max-width: 210mm !important;
          height: 297mm !important;
          min-height: 297mm !important;
          max-height: 297mm !important;
          margin: 0 !important;
          padding: 0 !important;
          overflow: hidden !important;
          background: #fff !important;
        }
        body.template-credit-card-approval.template-debt-discounting-approval .page {
          display: flex !important;
          flex-direction: column !important;
          box-sizing: border-box !important;
          width: 210mm !important;
          min-width: 210mm !important;
          max-width: 210mm !important;
          height: 297mm !important;
          min-height: 297mm !important;
          max-height: 297mm !important;
          margin: 0 !important;
          padding: 6mm 7mm 5mm !important;
          border: 1.8px solid #222 !important;
          box-shadow: none !important;
          overflow: hidden !important;
          font-size: 7.2pt !important;
          line-height: 1.25 !important;
          page-break-after: auto !important;
          break-after: auto !important;
        }
        body.template-credit-card-approval.template-debt-discounting-approval .page > .header,
        body.template-credit-card-approval.template-debt-discounting-approval .page > .section-title {
          flex: 0 0 auto !important;
        }
        body.template-credit-card-approval.template-debt-discounting-approval .page > table {
          flex: 0 0 auto !important;
          height: auto !important;
          min-height: 0 !important;
          margin: 0 0 1mm !important;
          font-size: 7.2pt !important;
          line-height: 1.2 !important;
        }
        body.template-credit-card-approval.template-debt-discounting-approval .page > .committee-table {
          margin-top: 0 !important;
        }
        body.template-credit-card-approval.template-debt-discounting-approval .page .signature-space td {
          height: 12mm !important;
        }
      }
    </style>` : "";
  const debtDiscountingSharedStyles = template === "contract" && effectiveContractType === "DEBT_DISCOUNTING"
    ? sharedStyles.replaceAll("template-morabaha-contract", "template-debt-discounting-contract")
    : "";
  const a4DebtDiscountingPrintFix = template === "contract" && effectiveContractType === "DEBT_DISCOUNTING" ? `
    <style id="a4-debt-discounting-print-fix">
      @media screen {
        /* Measure pagination against the same printable A4 area used by print:
           190 x 277mm with 48mm reserved for the signature footer. */
        body.template-debt-discounting-contract .a4-page {
          box-sizing: border-box !important;
          width: 190mm !important;
          height: 277mm !important;
          min-height: 277mm !important;
          margin: 10mm auto !important;
          padding: 9mm 14mm 48mm 18mm !important;
          display: flex !important;
          flex-direction: column !important;
          border: 1px solid #9ca3af !important;
        }
        body.template-debt-discounting-contract .a4-page-content {
          box-sizing: border-box !important;
          display: block !important;
          flex: 1 1 auto !important;
          width: 100% !important;
          height: auto !important;
          min-height: 0 !important;
          margin: 0 !important;
          padding: 0 !important;
          overflow: visible !important;
        }
      }
      @page { size: A4 portrait; margin: 10mm !important; }
      /* Override the legacy named page too: it reserves 38mm at the bottom,
         fragmenting fixed-height A4 sheets and leaving logo-only pages. */
      @page debt-discounting { size: A4 portrait; margin: 10mm !important; }
      @media print {
        html, body.template-debt-discounting-contract {
          page: auto !important;
          width: 190mm !important;
          min-width: 0 !important;
          max-width: 190mm !important;
          margin: 0 !important;
          padding: 0 !important;
          display: block !important;
          overflow: visible !important;
          background: #fff !important;
        }
        body.template-debt-discounting-contract .document {
          width: 190mm !important;
          min-width: 190mm !important;
          max-width: 190mm !important;
          margin: 0 !important;
          padding: 0 !important;
          overflow: visible !important;
        }
        body.template-debt-discounting-contract .a4-page {
          position: relative !important;
          display: flex !important;
          box-sizing: border-box !important;
          width: 190mm !important;
          min-width: 190mm !important;
          max-width: 190mm !important;
          height: 277mm !important;
          min-height: 277mm !important;
          margin: 0 !important;
          padding: 9mm 14mm 48mm 18mm !important;
          overflow: hidden !important;
          border: none !important;
          box-shadow: none !important;
          break-after: page !important;
          page-break-after: always !important;
        }
        body.template-debt-discounting-contract .a4-page:last-child {
          break-after: auto !important;
          page-break-after: auto !important;
        }
        body.template-debt-discounting-contract .a4-page-content {
          box-sizing: border-box !important;
          display: block !important;
          flex: 1 1 auto !important;
          width: 100% !important;
          min-width: 0 !important;
          height: auto !important;
          min-height: 0 !important;
          margin: 0 !important;
          padding: 0 !important;
          overflow: visible !important;
        }
        body.template-debt-discounting-contract .signature-footer {
          position: absolute !important;
          top: auto !important;
          left: 14mm !important;
          right: 18mm !important;
          bottom: 10mm !important;
          width: auto !important;
          height: 32mm !important;
          min-height: 32mm !important;
          margin: 0 !important;
          padding: 0 !important;
          z-index: 5 !important;
          break-inside: avoid !important;
          page-break-inside: avoid !important;
        }
        body.template-debt-discounting-contract .signature-table,
        body.template-debt-discounting-contract .signature-cell {
          width: auto;
          height: 32mm !important;
          min-height: 32mm !important;
          max-height: 32mm !important;
        }
        body.template-debt-discounting-contract .signature-cell:nth-child(1),
        body.template-debt-discounting-contract .signature-cell:nth-child(2) {
          width: 20% !important;
        }
        body.template-debt-discounting-contract .signature-cell:nth-child(3) {
          width: 60% !important;
        }
      }
    </style>` : "";
  const sharedStyleTag = `${fontStyle}<style id="shared-template-styles">${sharedStyles}</style>${debtDiscountingSharedStyles ? `<style id="debt-discounting-shared-styles">${debtDiscountingSharedStyles}</style>` : ""}${a4ContractStyles}${a4DebtDiscountingStyles}${a4AnnexStyles}${a4ApprovalStyles}${a4CommitmentStyles}${a4DebtDiscountingPrintFix}`;
  const generatedHtml = /<\/head\s*>/i.test(replacedHtml)
    ? replacedHtml.replace(/<\/head\s*>/i, `${sharedStyleTag}</head>`)
    : /<html[\s>]/i.test(replacedHtml)
      ? replacedHtml.replace(/<body\b/i, `${sharedStyleTag}<body`)
      : `<!doctype html><html lang="fa" dir="rtl"><head><meta charset="utf-8">${sharedStyleTag}</head><body>${replacedHtml}</body></html>`;

  const paginationScript = template === "contract" ? `
    <script id="a4-page-builder">
      (() => {
        const buildPages = () => {
          const doc = document.querySelector("body.template-morabaha-contract .document, body.template-debt-discounting-contract .document");
          if (!doc || doc.dataset.paginationStatus === "complete" || doc.dataset.paginationStatus === "building") return;
          doc.dataset.paginationStatus = "building";

          const originalNodes = Array.from(doc.children);
          const signature = originalNodes.find((node) => node.classList.contains("signature-footer"));
          const sideText = originalNodes.find((node) => node.classList.contains("side-text"));
          const blocks = originalNodes.filter((node) =>
            !node.classList.contains("signature-footer") &&
            !node.classList.contains("side-text")
          );
          doc.replaceChildren();

          let page;
          let content;
          let section;
          const createPage = () => {
            page = document.createElement("div");
            page.className = "a4-page";
            content = document.createElement("div");
            content.className = "a4-page-content";
            page.appendChild(content);
            if (sideText) {
              const pageSideText = sideText.cloneNode(true);
              pageSideText.classList.add("a4-page-side-text");
              page.appendChild(pageSideText);
            }
            if (signature) page.appendChild(signature.cloneNode(true));
            const number = document.createElement("div");
            number.className = "a4-page-number";
            page.appendChild(number);
            doc.appendChild(page);
            section = null;
          };
          const isOverflowing = () => content.scrollHeight > content.clientHeight + 1;
          const appendSectionChild = (sectionClass, child) => {
            if (!section) {
              section = document.createElement("section");
              section.className = sectionClass;
              content.appendChild(section);
            }
            section.appendChild(child);
            if (isOverflowing() && (section.children.length > 1 || content.children.length > 1)) {
              // If the first paragraph of a new section does not fit in the
              // remaining space, move the whole paragraph to the next A4 page.
              // Shrinking it in place can leave the final guarantor paragraph
              // clipped at the bottom of the printed page.
              section.removeChild(child);
              if (!section.children.length) content.removeChild(section);
              createPage();
              section = document.createElement("section");
              section.className = sectionClass;
              section.appendChild(child);
              content.appendChild(section);
            }
            if (isOverflowing()) {
              // A single paragraph that is taller than a fresh page's content
              // area must still remain visible rather than being clipped.
              child.style.fontSize = "7.5pt";
              child.style.lineHeight = "1.25";
            }
          };

          createPage();
          blocks.forEach((block) => {
            if (block.tagName !== "SECTION") {
              const node = block.cloneNode(true);
              content.appendChild(node);
              if (isOverflowing() && content.children.length > 1) {
                content.removeChild(node);
                createPage();
                content.appendChild(node);
              }
              if (isOverflowing()) {
                node.style.fontSize = "8.5pt";
                node.style.lineHeight = "1.35";
              }
              return;
            }

            const sectionClass = block.className;
            const children = Array.from(block.childNodes).filter((child) =>
              child.nodeType === Node.ELEMENT_NODE ||
              (child.nodeType === Node.TEXT_NODE && child.textContent.trim())
            );
            children.forEach((child) => {
              appendSectionChild(sectionClass, child.cloneNode(true));
            });
            section = null;
          });

          // Remove pages that contain no printable contract content. The section
          // splitter can leave an empty page when a block is moved to the next
          // page; keeping it creates blank page 1/2 in the print preview.
          doc.querySelectorAll(".a4-page").forEach((candidate) => {
            const pageContent = candidate.querySelector(".a4-page-content");
            if (!pageContent) {
              candidate.remove();
              return;
            }
            const hasText = Boolean(pageContent.textContent?.replace(/\\s+/g, "").trim());
            const hasVisualContent = Boolean(pageContent.querySelector(
              "img, svg, canvas, table, video, iframe, input, textarea, .field, .loan-box"
            ));
            if (!hasText && !hasVisualContent) candidate.remove();
          });

          doc.querySelectorAll(".a4-page-number").forEach((element, index) => {
            element.textContent = (index + 1).toLocaleString("fa-IR");
          });
          doc.dataset.paginationStatus = "complete";
          window.dispatchEvent(new Event("a4pagesready"));
        };

        const convertVisibleDigitsToPersian = () => {
          const persianDigits = "۰۱۲۳۴۵۶۷۸۹";
          const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
          let node;
          while ((node = walker.nextNode())) {
            const parentTag = node.parentElement?.tagName;
            if (parentTag === "SCRIPT" || parentTag === "STYLE" || parentTag === "NOSCRIPT") continue;
            node.textContent = (node.textContent || "").replace(/[0-9]/g, (digit) => persianDigits[Number(digit)]);
          }
        };

        const runAfterAssetsReady = () => {
          const images = Array.from(document.images);
          Promise.all(images.map((img) => img.complete ? Promise.resolve() : new Promise((resolve) => {
            img.addEventListener("load", resolve, { once: true });
            img.addEventListener("error", resolve, { once: true });
          }))).then(() => {
            convertVisibleDigitsToPersian();
            if (document.fonts && document.fonts.ready) document.fonts.ready.then(buildPages);
            else buildPages();
          });
        };
        if (document.readyState === "loading") {
          document.addEventListener("DOMContentLoaded", runAfterAssetsReady, { once: true });
        } else {
          runAfterAssetsReady();
        }
      })();
    </script>` : "";
  const pdfDownloadScript = shouldDownloadPdf
    ? `<script id="pdf-download-trigger">
        (() => {
          const startPrint = () => {
            const run = () => setTimeout(() => window.print(), 700);
            if (document.fonts && document.fonts.ready) document.fonts.ready.then(run);
            else run();
          };
          if (document.readyState === "complete") startPrint();
          else window.addEventListener("load", startPrint, { once: true });
        })();
      </script>`
    : "";
  const persianDigitsScript = template !== "contract" ? `
    <script id="persian-digit-converter">
      (() => {
        const convertVisibleDigitsToPersian = () => {
          const persianDigits = "۰۱۲۳۴۵۶۷۸۹";
          const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
          let node;
          while ((node = walker.nextNode())) {
            const parentTag = node.parentElement?.tagName;
            if (parentTag === "SCRIPT" || parentTag === "STYLE" || parentTag === "NOSCRIPT") continue;
            node.textContent = (node.textContent || "").replace(/[0-9]/g, (digit) => persianDigits[Number(digit)]);
          }
          document.querySelectorAll("input, textarea").forEach((element) => {
            if ("value" in element) element.value = String(element.value || "").replace(/[0-9]/g, (digit) => persianDigits[Number(digit)]);
          });
        };
        if (document.readyState === "loading") {
          document.addEventListener("DOMContentLoaded", convertVisibleDigitsToPersian, { once: true });
        } else {
          convertVisibleDigitsToPersian();
        }
      })();
    </script>` : "";
  const qardCollateralEditorScript = template === "contract" && effectiveContractType === "INTEREST_FREE_LOAN"
    ? `<script id="qard-collateral-editor">
        (() => {
          const storageKey = "qard-collateral-" + ${JSON.stringify(contract.id)};
          const fields = Array.from(document.querySelectorAll("[data-qard-field]"));
          let saved = {};
          try {
            saved = JSON.parse(localStorage.getItem(storageKey) || "{}");
            fields.forEach((field) => {
              const key = field.getAttribute("data-qard-field");
              // Restore only non-empty user values so old blank entries cannot erase defaults.
              if (Object.prototype.hasOwnProperty.call(saved, key) && String(saved[key] ?? "").trim() !== "") {
                field.textContent = saved[key];
              }
            });
          } catch {}
          const persist = () => {
            const values = {};
            fields.forEach((field) => {
              values[field.getAttribute("data-qard-field")] = field.textContent || "";
            });
            try { localStorage.setItem(storageKey, JSON.stringify(values)); } catch {}
          };
          // The calculated promissory-note value must populate the note, check,
          // collateral total, and mortgage total just as it does in Morabaha.
          const requiredAmount = fields.find((field) => field.getAttribute("data-qard-field") === "noteTotalAmount")?.textContent?.trim() || "";
          if (requiredAmount && requiredAmount !== "0") {
            ["noteTotalAmount", "collateralValue", "pledgedValue", "checks", "promissoryNotes"].forEach((key) => {
              const field = fields.find((item) => item.getAttribute("data-qard-field") === key);
              if (field) field.textContent = requiredAmount;
            });
            persist();
          }
          fields.forEach((field) => field.addEventListener("input", persist));
        })();
      </script>`
    : "";
  const morabahaCollateralEditorScript = template === "contract" && effectiveContractType === "MORABAHA"
    ? `<script id="morabaha-collateral-editor">
        (() => {
          const storageKey = "morabaha-collateral-" + ${JSON.stringify(contract.id)};
          const fields = Array.from(document.querySelectorAll("[data-morabaha-collateral-field]"));
          const requiredAmount = fields.find((field) => field.getAttribute("data-morabaha-collateral-field") === "promissoryNotes")?.textContent || "";
          let saved = {};
          try {
            saved = JSON.parse(localStorage.getItem(storageKey) || "{}");
            fields.forEach((field) => {
              const key = field.getAttribute("data-morabaha-collateral-field");
              if (Object.prototype.hasOwnProperty.call(saved, key)) field.textContent = saved[key];
            });
          } catch {}
          const persist = () => {
            const values = {};
            fields.forEach((field) => {
              values[field.getAttribute("data-morabaha-collateral-field")] = field.textContent || "";
            });
            values.__requiredAmount = requiredAmount;
            try { localStorage.setItem(storageKey, JSON.stringify(values)); } catch {}
          };
          if (requiredAmount) {
            // These four amounts must always match, even when an older localStorage
            // entry already contains the current required amount marker.
            ["promissoryNotes", "checks", "collateralValue", "mortgageValue"].forEach((key) => {
              const field = fields.find((item) => item.getAttribute("data-morabaha-collateral-field") === key);
              if (field) field.textContent = requiredAmount;
            });
            persist();
          }
          fields.forEach((field) => field.addEventListener("input", persist));
        })();
      </script>`
    : "";
  const creditCardCollateralEditorScript = template === "contract" && effectiveContractType === "CREDIT_CARD"
    ? `<script id="credit-card-collateral-editor">
        (() => {
          const storageKey = "credit-card-collateral-" + ${JSON.stringify(contract.id)};
          const fields = Array.from(document.querySelectorAll("[data-credit-collateral-field]"));
          const requiredAmount = fields.find((field) => field.getAttribute("data-credit-collateral-field") === "noteAmount")?.textContent || "";
          let saved = {};
          try {
            saved = JSON.parse(localStorage.getItem(storageKey) || "{}");
            fields.forEach((field) => {
              const key = field.getAttribute("data-credit-collateral-field");
              if (Object.prototype.hasOwnProperty.call(saved, key)) field.textContent = saved[key];
            });
          } catch {}
          const persist = () => {
            const values = {};
            fields.forEach((field) => {
              values[field.getAttribute("data-credit-collateral-field")] = field.textContent || "";
            });
            values.__requiredAmount = requiredAmount;
            try { localStorage.setItem(storageKey, JSON.stringify(values)); } catch {}
          };
          if (requiredAmount && saved.__requiredAmount !== requiredAmount) {
            const noteAmountField = fields.find((field) => field.getAttribute("data-credit-collateral-field") === "noteAmount");
            if (noteAmountField) noteAmountField.textContent = requiredAmount;
            const checksField = fields.find((field) => field.getAttribute("data-credit-collateral-field") === "checks");
            if (checksField) checksField.textContent = requiredAmount;
            persist();
          }
          fields.forEach((field) => field.addEventListener("input", persist));
        })();
      </script>`
    : "";
  const finalHtml = template === "contract" && /<\/body\s*>/i.test(generatedHtml)
    ? generatedHtml.replace(/<\/body\s*>/i, `${qardCollateralEditorScript}${morabahaCollateralEditorScript}${creditCardCollateralEditorScript}${paginationScript}${pdfDownloadScript}</body>`)
    : /<\/body\s*>/i.test(generatedHtml)
      ? generatedHtml.replace(/<\/body\s*>/i, `${persianDigitsScript}${pdfDownloadScript}</body>`)
      : generatedHtml;

  return (
    <div style={{ minHeight: "100vh", background: "#f3f4f6" }}>
      <TemplateToolbar backUrl={`/template/${contract.id}`} showDownload={template !== "request"} />
      <main style={{ padding: "20px", display: "flex", justifyContent: "center", alignItems: "flex-start" }}>
        <TemplatePreviewFrame
          title={templateDefinition.title}
          srcDoc={finalHtml}
          template={template}
        />
      </main>
    </div>
  );
}