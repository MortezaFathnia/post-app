/**
 * Shared equal-monthly-installment calculations.
 * Annual rate is expressed as a percentage (e.g. 23 for 23%).
 */
export type EqualInstallmentResult = {
  installment: number;
  totalRepayment: number;
  totalInterest: number;
  principal: number;
  annualRate: number;
  installmentCount: number;
};

const PERSIAN_DIGITS = "۰۱۲۳۴۵۶۷۸۹";
const ARABIC_DIGITS = "٠١٢٣٤٥٦٧٨٩";

export function parseLoanNumber(value: unknown): number {
  const normalized = String(value ?? "")
    .replace(/[۰-۹]/g, (digit) => String(PERSIAN_DIGITS.indexOf(digit)))
    .replace(/[٠-٩]/g, (digit) => String(ARABIC_DIGITS.indexOf(digit)))
    .replace(/[٬,\s]/g, "")
    .replace(/[٪%]/g, "")
    .replace(/[^0-9.+-]/g, "");
  if (!normalized) return 0;
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : 0;
}

/** Calculates A = P × i × (1+i)^n / ((1+i)^n - 1), where i = r/1200. */
export function calculateEqualInstallment(
  principalValue: unknown,
  annualRateValue: unknown,
  installmentCountValue: unknown,
): EqualInstallmentResult {
  const principal = Math.max(0, parseLoanNumber(principalValue));
  const annualRate = Math.max(0, parseLoanNumber(annualRateValue));
  const installmentCount = Math.floor(parseLoanNumber(installmentCountValue));

  if (principal <= 0 || installmentCount <= 0) {
    return { installment: 0, totalRepayment: 0, totalInterest: 0, principal, annualRate, installmentCount };
  }

  const monthlyRate = annualRate / 1200;
  let installment: number;

  if (monthlyRate === 0) {
    installment = principal / installmentCount;
  } else {
    const growth = Math.pow(1 + monthlyRate, installmentCount);
    installment = principal * monthlyRate * growth / (growth - 1);
  }

  const totalRepayment = installment * installmentCount;
  return {
    installment,
    totalRepayment,
    totalInterest: totalRepayment - principal,
    principal,
    annualRate,
    installmentCount,
  };
}

/** Formats a loan amount without decimals using Persian digits and grouping. */
export function formatLoanAmount(value: number): string {
  return new Intl.NumberFormat("fa-IR", { maximumFractionDigits: 0 }).format(Math.round(value));
}

/**
 * Calculates the required promissory-note amount using the Excel workbook rule.
 * The input is the total amount in toman; the returned amount is in rial.
 * It applies a 1.3 multiplier and rounds upward to two significant digits.
 */
/**
 * Calculates guarantee-letter commission using the uploaded workbook rule.
 * All monetary inputs and the returned fee are in rial; the workbook rate is 2.25%.
 */
export function calculateGuaranteeFee(
  guaranteeAmountValue: unknown,
  durationDaysValue: unknown,
  cashDepositValue: unknown = 0,
): number {
  const guaranteeAmount = Math.max(0, parseLoanNumber(guaranteeAmountValue));
  const durationDays = Math.max(0, parseLoanNumber(durationDaysValue));
  const cashDeposit = Math.max(0, parseLoanNumber(cashDepositValue));
  const netGuaranteeAmount = Math.max(0, guaranteeAmount - cashDeposit);
  return (netGuaranteeAmount * durationDays * 2.25) / 36500;
}

export function calculatePromissoryNoteRequired(totalAmountTomanValue: unknown): number {
  const totalAmountToman = Math.max(0, parseLoanNumber(totalAmountTomanValue));
  const amountRial = Math.round(totalAmountToman * 10 * 1.3);
  if (amountRial <= 0) return 0;

  const digitCount = String(Math.abs(amountRial)).length;
  const roundingUnit = Math.pow(10, Math.max(0, digitCount - 2));
  return Math.ceil(amountRial / roundingUnit) * roundingUnit;
}


/** Calculates simple interest using: principal × annual rate × days ÷ 365.
 * Rates may be supplied as 23 (percent) or 0.23 (decimal).
 */
export function calculateSimpleInterest(
  principalValue: unknown,
  annualRateValue: unknown,
  daysValue: unknown,
): number {
  const principal = Math.max(0, parseLoanNumber(principalValue));
  const rawRate = Math.max(0, parseLoanNumber(annualRateValue));
  const annualRate = rawRate > 1 ? rawRate / 100 : rawRate;
  const days = Math.max(0, parseLoanNumber(daysValue));
  return (principal * annualRate * days) / 365;
}

/**
 * Converts a duration expressed in months and/or days into the 365-day
 * financial-year convention. A month is exactly 365 / 12 days.
 *
 * Examples: 9 -> 273.75 days; "9 ماه و 15 روز" -> 288.75 days.
 * A plain numeric value is interpreted as months.
 */
export function calculateDurationInDays(
  durationValue: unknown,
  additionalDaysValue: unknown = 0,
): number {
  const text = String(durationValue ?? "")
    .replace(/[۰-۹]/g, (digit) => String(PERSIAN_DIGITS.indexOf(digit)))
    .replace(/[٠-٩]/g, (digit) => String(ARABIC_DIGITS.indexOf(digit)))
    .replace(/[يى]/g, "ی")
    .replace(/ك/g, "ک")
    .trim()
    .toLocaleLowerCase();

  const monthMatch = text.match(/(\d+(?:\.\d+)?)\s*(?:ماه|ماهه|months?|mos?)/i);
  const dayMatch = text.match(/(\d+(?:\.\d+)?)\s*(?:روز|days?)/i);
  const plainNumberMatch = text.match(/^\s*(\d+(?:\.\d+)?)\s*$/);

  const months = monthMatch
    ? Number(monthMatch[1])
    : plainNumberMatch
      ? Number(plainNumberMatch[1])
      : 0;
  const embeddedDays = dayMatch ? Number(dayMatch[1]) : 0;
  const additionalDays = Math.max(0, parseLoanNumber(additionalDaysValue));

  return Math.max(0, (months * 365) / 12 + embeddedDays + additionalDays);
}

/** Calculates and rounds Morabaha simple interest to the nearest whole rial. */
export function calculateMorabahaProfit(
  principalValue: unknown,
  annualRateValue: unknown,
  durationInDaysValue: unknown,
): number {
  return Math.round(calculateSimpleInterest(principalValue, annualRateValue, durationInDaysValue));
}


const PERSIAN_NUMBER_UNITS = [
  "", "یک", "دو", "سه", "چهار", "پنج", "شش", "هفت", "هشت", "نه",
];
const PERSIAN_NUMBER_TEENS = [
  "ده", "یازده", "دوازده", "سیزده", "چهارده", "پانزده", "شانزده", "هفده", "هجده", "نوزده",
];
const PERSIAN_NUMBER_TENS = [
  "", "", "بیست", "سی", "چهل", "پنجاه", "شصت", "هفتاد", "هشتاد", "نود",
];
const PERSIAN_NUMBER_HUNDREDS = [
  "", "یکصد", "دویست", "سیصد", "چهارصد", "پانصد", "ششصد", "هفتصد", "هشتصد", "نهصد",
];

/** Converts a non-negative integer to Persian words. */
export function numberToPersianWords(value: unknown): string {
  let number = Math.floor(Math.max(0, parseLoanNumber(value)));
  if (number === 0) return "صفر";
  if (!Number.isSafeInteger(number)) return "";

  const scales = ["", "هزار", "میلیون", "میلیارد", "تریلیون"];
  const groups: string[] = [];
  while (number > 0 && groups.length < scales.length) {
    const group = number % 1000;
    number = Math.floor(number / 1000);
    if (!group) {
      groups.unshift("");
      continue;
    }
    const parts: string[] = [];
    const hundreds = Math.floor(group / 100);
    const remainder = group % 100;
    if (hundreds) parts.push(PERSIAN_NUMBER_HUNDREDS[hundreds]);
    if (remainder >= 10 && remainder < 20) {
      parts.push(PERSIAN_NUMBER_TEENS[remainder - 10]);
    } else {
      const tens = Math.floor(remainder / 10);
      const units = remainder % 10;
      if (tens) parts.push(PERSIAN_NUMBER_TENS[tens]);
      if (units) parts.push(PERSIAN_NUMBER_UNITS[units]);
    }
    const scale = scales[groups.length] || "";
    const groupWords = parts.join(" و ");
    // Persian scale names follow the number without an extra conjunction:
    // "یک میلیارد", not "یک و میلیارد".
    groups.unshift(scale ? `${groupWords} ${scale}` : groupWords);
  }
  return groups.filter(Boolean).join(" و ");
}
