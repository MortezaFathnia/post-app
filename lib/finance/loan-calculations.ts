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
