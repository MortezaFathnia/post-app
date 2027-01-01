import type { Prisma } from "@prisma/client";
import type { DbExcelRow } from "./types";

function normalize(value: string): string {
  return value
    .replace(/[يى]/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/[\u200c\s]+/g, " ")
    .trim()
    .toLocaleLowerCase();
}

function read(row: DbExcelRow, ...headers: string[]): string | null {
  const entries = new Map(Object.entries(row).map(([key, value]) => [normalize(key), value]));
  for (const header of headers) {
    const value = entries.get(normalize(header));
    if (value !== undefined && value !== null && String(value).trim() !== "") {
      return String(value).trim();
    }
  }
  return null;
}

function readDate(row: DbExcelRow, ...headers: string[]): string | null {
  const result = read(row, ...headers);
  if (!result || result === "0") return null;
  const normalized = normalizeDigits(result);
  return /^\d{4}[/-]\d{1,2}[/-]\d{1,2}$/.test(normalized) ? result : null;
}

function readByHeaderPart(row: DbExcelRow, ...parts: string[]): string | null {
  const normalizedParts = parts.map(normalize);
  for (const [header, value] of Object.entries(row)) {
    const key = normalize(header);
    if (normalizedParts.every((part) => key.includes(part)) &&
        value !== null && value !== undefined && String(value).trim()) {
      return String(value).trim();
    }
  }
  return null;
}

function normalizeDigits(value: string): string {
  return value
    .replace(/[۰-۹]/g, (digit) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(digit)))
    .replace(/[٠-٩]/g, (digit) => String("٠١٢٣٤٥٦٧٨٩".indexOf(digit)));
}

function serialSortValue(serial: string | null): bigint | null {
  if (!serial) return null;
  const digits = normalizeDigits(serial).replace(/[^0-9]/g, "");
  if (!digits || digits.length > 18) return null;
  try {
    return BigInt(digits);
  } catch {
    return null;
  }
}

/** Maps the uploaded DB-sheet row into persisted archive columns. rawData remains the untouched source row. */
export function mapBayeganiExcelRow(
  row: DbExcelRow,
  rawData: Prisma.InputJsonObject,
) {
  const fullApplicantName = read(
    row,
    "نام و نام خانوادگی مدیون",
    "نام و نام خانوادگی متقاضی",
    "نام و نام خانوادگی مشتری",
    "نام مدیون",
    "نام متقاضی",
  );
  const applicantName = fullApplicantName ||
    [read(row, "نام مدیون", "نام متقاضی", "نام"), read(row, "نام خانوادگی مدیون", "نام خانوادگی متقاضی", "نام خانوادگی")]
      .filter(Boolean).join(" ") || null;
  const facilityType = read(
    row,
    "نوع تسهیلات",
    "نوع تسهیلات(انتخاب شود)",
    "نوع وام",
    "عنوان تسهیلات",
    "عنوان قرارداد",
  );
  const explicitTitle = read(row, "عنوان تسهیلات", "عنوان تسهيلات", "عنوان قرارداد");
  const facilityTitle = [facilityType, applicantName].filter(Boolean).join(" ") || explicitTitle;

  const serial =
    read(row, "سریال", "شماره سریال", "سریال تسهیلات", "سریال پرونده", "شماره سریال تسهیلات") ??
    readByHeaderPart(row, "سریال");

  const counterCode = read(row, "کد باجه", "کد باجه عامل", "کدباجه");
  const counterName = read(row, "نام باجه", "نام باجه عامل");
  const counterLabel = counterCode && counterName
    ? `${counterCode}-${counterName}`
    : counterCode || counterName;

  const facilityTypeValue = read(row, "نوع تسهیلات", "نوع تسهيلات", "نوع تسهیلات(انتخاب شود)");
  const facilityCode = facilityTypeValue?.match(/^(\d+)\s*-/)?.[1] ?? null;

  const facilityNumber = read(
    row,
    "شماره تسهیلات",
    "شماره تسهیلات اعطایی",
    "شماره پرونده تسهیلات",
    "شماره قرارداد تسهیلات",
    "شماره تسهیلات/قرارداد",
  );
  const customerNumber = read(
    row,
    "شماره مشتری مدیون",
    "شماره مشتری",
    "شماره مشتری تسهیلات",
    "کد مشتری",
  );

  // Keep the original DB columns and expose normalized keys used by the
  // Bayegani edit form (notably gender and separate applicant name fields).
  const applicantNameParts = (fullApplicantName ?? "").trim().split(/\s+/).filter(Boolean);
  const normalizedArchiveData: Record<string, unknown> = {
    ...(rawData as Record<string, unknown>),
    ...(applicantNameParts.length ? {
      "نام": applicantNameParts.shift() ?? "",
      "نام خانوادگی": applicantNameParts.join(" "),
    } : {}),
  };
  const archiveAliases: Array<[string, string | null]> = [
    ["جنسیت", read(row, "جنسیت مدیون", "جنسیت")],
    ["کد ملی", read(row, "کدملی/شناسه ملی مدیون", "کد ملی مدیون", "کد ملی", "شناسه ملی")],
    ["شماره مشتری", customerNumber],
    ["نام باجه", counterName],
    ["کد باجه", counterCode],
    ["نوع تسهیلات", facilityType],
    ["تاریخ شروع", readDate(row, "تاریخ شروع", "تاریخ شروع تسهیلات", "تاریخ شروع قرارداد", "تاریخ قرارداد/اعطاء", "تاریخ اعطاء")],
    ["مدت", read(row, "مدت", "مدت تسهیلات", "مدت تسهیلات(به ماه)", "مدت تسهیلات (به ماه)", "مدت قرارداد")],
    ["پایان قرارداد", readDate(row, "تاریخ پایان", "تاریخ پایان تسهیلات", "تاریخ پایان قرارداد", "تاریخ سررسید", "پایان قرارداد")],
    ["تعداد اقساط", read(row, "تعداد اقساط", "تعداد قسط", "تعداد اقساط تسهیلات")],
    ["مبلغ مصوب", read(row, "مبلغ مصوب", "مبلغ تسهیلات", "مبلغ تسهیلات اعطایی(سهم بانک)", "مبلغ تسهیلات اعطایی")],
    ["نحوه بازپرداخت", read(row, "نحوه بازپرداخت", "نحوه بازپرداخت(انتخاب شود)", "سررسیدی یا اقساط")],
    ["توضیحات", read(row, "توضیحات", "شرح معامله و مشخصات فاکتور", "توضیحات کامل وثیقه")],
  ];
  for (const [key, value] of archiveAliases) {
    if (value !== null && value !== undefined && String(value).trim() !== "") {
      normalizedArchiveData[key] = value;
    }
  }

  return {
    nationalId: read(row, "کدملی/شناسه ملی مدیون", "کد ملی مدیون", "کد ملی", "شناسه ملی"),
    customerNumber,
    facilityNumber,
    facilityCode,
    archiveCode: read(row, "کد بایگانی", "شماره بایگانی", "کد آرشیو"),
    facilityTitle,
    serial,
    serialSort: serialSortValue(serial),
    classification: read(row, "طبقه", "طبقه تسهیلات", "طبقه‌بندی", "طبقه بندی", "طبقه بایگانی"),
    counterName,
    counterCode,
    counterLabel,
    status: read(row, "وضعیت", "وضعیت تسهیلات", "وضعیت کنونی") ?? "فعال",
    startDate: readDate(row, "تاریخ شروع", "تاریخ شروع تسهیلات", "تاریخ شروع قرارداد", "تاریخ قرارداد/اعطاء", "تاریخ اعطاء"),
    endDate: readDate(row, "تاریخ پایان", "تاریخ پایان تسهیلات", "تاریخ پایان قرارداد", "تاریخ سررسید", "پایان قرارداد"),
    duration: read(row, "مدت", "مدت تسهیلات", "مدت تسهیلات(به ماه)", "مدت تسهیلات (به ماه)", "مدت قرارداد"),
    installmentCount: read(row, "تعداد اقساط", "تعداد قسط", "تعداد اقساط تسهیلات"),
    repaymentMethod: read(row, "نحوه بازپرداخت", "نحوه بازپرداخت(انتخاب شود)", "سررسیدی یا اقساط"),
    approvedAmount: read(row, "مبلغ مصوب", "مبلغ تسهیلات", "مبلغ تسهیلات اعطایی(سهم بانک)", "مبلغ تسهیلات اعطایی"),
    remainingAmount: read(row, "مانده تسهیلات", "مانده بدهی", "مانده اصل تسهیلات"),
    rawData: normalizedArchiveData as Prisma.InputJsonObject,
  };
}
