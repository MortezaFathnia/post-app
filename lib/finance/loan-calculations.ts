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
    groups.unshift([...parts, scale].filter(Boolean).join(" و "));
  }
  return groups.filter(Boolean).join(" و ");
}
