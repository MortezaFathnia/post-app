import { ContractType, LoanType } from "@prisma/client";
import type { DbExcelRow } from "./types";

function value(row: DbExcelRow, header: string): string | null {
  const raw = row[header];
  if (raw === undefined || raw === null) return null;
  const result = String(raw).trim();
  return result.length ? result : null;
}

function firstValue(row: DbExcelRow, headers: string[]): string | null {
  for (const header of headers) {
    const result = value(row, header);
    if (result) return result;
  }
  return null;
}

function dateValue(row: DbExcelRow, header: string): string | null {
  const result = value(row, header);
  if (!result || result === "0") return null;

  const normalized = result
    .replace(/[۰-۹]/g, (digit) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(digit)))
    .replace(/[٠-٩]/g, (digit) => String("٠١٢٣٤٥٦٧٨٩".indexOf(digit)));

  // Ignore formula/error text and other placeholders instead of displaying
  // malformed dates inside the generated contract documents.
  return /^\d{4}[/-]\d{1,2}[/-]\d{1,2}$/.test(normalized) ? result : null;
}

function mapLoanType(row: DbExcelRow): LoanType | null {
  const normalize = (input: string | null) => (input ?? "")
    .replace(/[يى]/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/\s+/g, " ")
    .trim();

  const explicit = normalize(firstValue(row, ["نوع تسهیلات(انتخاب شود)", "نوع تسهیلات", "نوع وام"]));
  if (explicit.includes("سررسیدی")) return LoanType.MATURITY;
  if (explicit === "اقساط" || explicit.includes("تسهیلات اقساط") || explicit.startsWith("اقساط ")) {
    return LoanType.INSTALLMENT;
  }

  const repayment = normalize(firstValue(row, ["نحوه بازپرداخت(انتخاب شود)", "نحوه بازپرداخت"]));
  if (!repayment) return null;
  if (["یکجا", "یکجایی", "سررسیدی", "در سررسید"].includes(repayment) || repayment.includes("سررسیدی")) {
    return LoanType.MATURITY;
  }
  if (repayment.includes("اقساط")) return LoanType.INSTALLMENT;
  return null;
}

function normalizeHeader(input: string): string {
  return input.replace(/[يى]/g, "ی").replace(/ك/g, "ک").replace(/[\u200c\s/\-_:()]/g, "").trim();
}

function mapGuarantor(row: DbExcelRow, n: 1 | 2 | 3) {
  const suffix = String(n);
  const variants: Record<string, string[]> = {
    Name: [`نام و نام خانوادگی ضامن${suffix}`, `نام ضامن${suffix}`, `نام و نام خانوادگی ضامن ${suffix}`],
    Gender: [`جنسیت ضامن ${suffix}`, `جنسیت ضامن${suffix}`],
    NationalCode: [`کدملی/شناسه ملی ضامن ${suffix}`, `کدملی/شناسه ملی ضامن${suffix}`, `کد ملی ضامن ${suffix}`],
    PostalCode: [`کد پستی ضامن ${suffix}`],
    BirthCertificate: [`شماره شناسنامه/ثبت ضامن ${suffix}`],
    BirthCertificateSerial: [`سریال شناسنامه ضامن ${suffix}`],
    BirthDate: [`تاریخ تولد/ثبت ضامن ${suffix}`],
    FatherName: [`نام پدر ضامن ${suffix}`],
    BirthPlace: [`صادر/محل ثبت ضامن ${suffix}`, `صادره/محل ثبت ضامن ${suffix}`],
    Residence: [`مقیم ضامن ${suffix}`],
    Address: [`آدرس منزل ضامن ${suffix}`],
    WorkAddress: [`آدرس محل کار ضامن ${suffix}`],
    Landline: [`تلفن منزل ضامن ${suffix}`],
    WorkPhone: [`تلفن محل کار ضامن ${suffix}`],
    Mobile: [`موبایل ضامن ${suffix}`],
    Occupation: [`شغل ضامن ${suffix}`],
    AccountNumber: [`شماره حساب ضامن ${suffix}`],
    AccountOpeningDate: [`تاریخ افتتاح حساب ضامن ${suffix}`],
    LongTermDepositNumber: [`شماره سپرده بلندمدت ضامن ${suffix}`, `شماره سپرده بلند مدت ضامن ${suffix}`],
    LongTermDepositAmount: [`مبلغ سپرده بلندمدت ضامن ${suffix}`, `مبلغ سپرده بلند مدت ضامن ${suffix}`],
    CustomerNumber: [`شماره مشتری ضامن ${suffix}`],
  };
  const normalizedRow = new Map(Object.entries(row).map(([key, val]) => [normalizeHeader(key), val]));
  return Object.fromEntries(Object.entries(variants).map(([field, headers]) => {
    const result = headers.map(normalizeHeader).map(header => normalizedRow.get(header)).find(v => v != null && String(v).trim() !== "");
    return [`guarantor${suffix}${field}`, result == null ? null : String(result).trim()];
  }));
}

export function mapDbExcelRow(row: DbExcelRow) {
  const debtorFullName = value(row, "نام و نام خانوادگی مدیون");
  const debtorNameParts = (debtorFullName ?? "").split(/\s+/).filter(Boolean);
  const debtorFirstName = debtorNameParts.shift() ?? null;
  const debtorLastName = debtorNameParts.join(" ") || null;
  const loanType = mapLoanType(row);

  const facilityType = (firstValue(row, ["نوع تسهیلات(انتخاب شود)", "نوع تسهیلات", "نوع وام"]) ?? "")
    .replace(/[يى]/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/[\u200c\s]+/g, " ")
    .trim();
  const normalizedFacilityType = facilityType.replace(/[\u200c\s]+/g, " ").trim();
  const contractType = normalizedFacilityType.includes("قرض الحسنه")
    ? ContractType.INTEREST_FREE_LOAN
    : normalizedFacilityType.includes("مرابحه کارت اعتباری")
      ? ContractType.CREDIT_CARD
      : normalizedFacilityType.includes("خرید دین") || normalizedFacilityType.includes("خریدِ دین")
        ? ContractType.DEBT_DISCOUNTING
        : ContractType.MORABAHA;

  const mapped = {
    contractType,
    loanType,
    name: debtorFirstName,
    lastName: debtorLastName,
    gender: value(row, "جنسیت مدیون") ?? value(row, "جنسیت"),
    nationalCode: value(row, "کدملی/شناسه ملی مدیون"),
    residence: value(row, "مقیم مدیون"),
    postalCode: value(row, "کد پستی مدیون"),
    birthCertificateNumber: value(row, "شماره شناسنامه/ثبت مدیون"),
    birthCertificateSerial: value(row, "سریال شناسنامه مدیون"),
    birthDate: value(row, "تاریخ تولد/ثبت مدیون"),
    fatherName: value(row, "نام پدر مدیون"),
    birthPlace: firstValue(row, ["صادره/محل ثبت مدیون", "صادر/محل ثبت مدیون"]),
    address: value(row, "آدرس منزل مدیون"),
    workAddress: value(row, "آدرس محل کار مدیون"),
    landline: value(row, "تلفن منزل مدیون"),
    workPhone: value(row, "تلفن محل کار مدیون"),
    mobile: value(row, "موبایل مدیون"),
    occupation: value(row, "شغل مدیون"),
    debtorAccountNumber: value(row, "شماره حساب مدیون"),
    debtorAccountOpeningDate: dateValue(row, "تاریخ افتتاح حساب مدیون"),
    debtorLongTermDepositNumber: firstValue(row, ["شماره سپرده بلند مدت مدیون", "شماره سپرده بلندمدت مدیون"]),
    debtorLongTermDepositAmount: value(row, "مبلغ سپرده بلند مدت مدیون"),
    debtorCustomerNumber: value(row, "شماره مشتری مدیون"),
    requestDate: dateValue(row, "تاریخ درخواست"),
    requestNumber: value(row, "شماره درخواست"),
    approvalDate: dateValue(row, "تاریخ مصوبه"),
    approvalNumber: value(row, "شماره مصوبه"),
    contractDate: dateValue(row, "تاریخ قرارداد/اعطاء"),
    maturityDate: dateValue(row, "تاریخ سررسید"),
    contractNumber: value(row, "قرارداد(شماره پیگیری بانک مرکزی)"),
    contractCode: value(row, "شماره اندیکاتور(برای فرم قرارداد)"),
    facilityAmount: value(row, "مبلغ تسهیلات اعطایی(سهم بانک)"),
    prepayment: value(row, "پیش دریافت(سهم20%مشتری)"),
    payableAmount: value(row, "مبلغ تسهیلات/فاکتور(سهم بانک و پیش دریافت)"),
    facilityDescription: value(row, "مورد مصرف(انتخاب شود)"),
    economicSector: value(row, "بخش اقتصادی"),
    useOfFunds: value(row, "مورد مصرف(انتخاب شود)"),
    transactionDescription: value(row, "شرح معامله و مشخصات فاکتور"),
    interestRate: value(row, "نرخ تسهیلات"),
    latePaymentRate: value(row, "نرخ وجه التزام تاخیر تادیه"),
    contractDuration: value(row, "مدت تسهیلات(به ماه)"),
    repaymentMethod: firstValue(row, ["نحوه بازپرداخت(انتخاب شود)", "نحوه بازپرداخت", "سررسیدی یا اقساط"]),
    gracePeriod: value(row, "دوران تنفس"),
    installmentCount: value(row, "تعداد اقساط"),
    installmentInterval: firstValue(row, ["فاصله اقساط به ماه", "فاصله اقساط مبادله ای", "فاصله اقساط"]),
    firstInstallmentDate: dateValue(row, "تاریخ سررسید اولین قسط"),
    installmentAmount: value(row, "قسط تسهیلات مرابحه/جعاله"),
    firstQardInstallmentDate: dateValue(row, "سررسید اولین قسط قرض الحسنه"),
    bankParticipationPercent: value(row, "درصد شراکت بانک در تسهیلات مشارکتی"),
    proposedPartnershipProfit: value(row, "سود پیشنهادی تسهیلات مشارکتی"),
    proposedMudarabahProfit: value(row, "سود پیشنهادی تسهیلات مضاربه"),
    collateralType: value(row, "نوع وثیقه"),
    collateralDescription: value(row, "توضیحات کامل وثیقه"),
    bankName: value(row, "نام بانک"),
    branchName: value(row, "نام شعبه"),
    branchPostalCode: value(row, "کد پستی"),
    branchPhone: value(row, "تلفن شعبه"),
    branchCode: value(row, "کد شعبه"),
    branchManager: value(row, "رییس شعبه"),
    branchAddress: value(row, "آدرس شعبه"),
    counterName: value(row, "نام باجه"),
    counterCode: value(row, "کد باجه"),
    brokerName: value(row, "نام کارگزار"),
    brokerCustomerCode: value(row, "کدمعرف(شماره مشتری کارگزار)"),
    ...mapGuarantor(row, 1),
    ...mapGuarantor(row, 2),
    ...mapGuarantor(row, 3),
  };

  return mapped;
}