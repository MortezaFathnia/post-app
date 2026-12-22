"use client";

import { useMemo, useState } from "react";
import { calculateEqualInstallment, calculateGuaranteeFee, calculateMorabahaProfit, calculatePromissoryNoteRequired } from "@/lib/finance/loan-calculations";

type LoanMode = "standard" | "qard" | "due" | "guarantee";

type InstallmentRow = {
  month: number;
  installment: number;
  principal: number;
  interest: number;
  remaining: number;
};

const money = (value: number) =>
  new Intl.NumberFormat("fa-IR", { maximumFractionDigits: 0 }).format(Math.round(value));

const normalizeDigits = (value: string) =>
  value
    .replace(/[۰-۹]/g, (digit) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(digit)))
    .replace(/[٠-٩]/g, (digit) => String("٠١٢٣٤٥٦٧٨٩".indexOf(digit)));

const numberValue = (value: string, fallback: number) => {
  const normalized = normalizeDigits(value).replace(/,/g, "").trim();
  if (!normalized) return fallback;
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : fallback;
};

// Match the amount field on the new-check page: show thousands separators
// while keeping a clean numeric string for the calculation.
const formatAmount = (value: string) => {
  // Support the same shortcut as the checks page: typing 25* means 25,000.
  const normalized = normalizeDigits(value).replace(/,/g, "").replace(/[^0-9*]/g, "");
  const raw = normalized.endsWith("*")
    ? normalized.slice(0, -1).replace(/\*/g, "") + "000"
    : normalized.replace(/\*/g, "");
  const clean = raw.replace(/^0+(?=\d)/, "");
  return clean ? clean.replace(/\B(?=(\d{3})+(?!\d))/g, ",") : "";
};

export default function LoanInstallmentCalculatorPage() {
  const [mode, setMode] = useState<LoanMode>("standard");
  const [amount, setAmount] = useState("1,000,000,000");
  const [annualRate, setAnnualRate] = useState("23");
  const [months, setMonths] = useState("36");
  const [durationDays, setDurationDays] = useState("365");
  const [dueDurationUnit, setDueDurationUnit] = useState<"day" | "month">("day");
  const [guaranteeAmount, setGuaranteeAmount] = useState("");
  const [cashDeposit, setCashDeposit] = useState("0");
  const [guaranteeDurationDays, setGuaranteeDurationDays] = useState("90");
  const [calculated, setCalculated] = useState(true);

  const result = useMemo(() => {
    const principal = Math.max(0, numberValue(amount, 0));
    const rate = Math.max(0, numberValue(annualRate, 0));
    const count = Math.min(600, Math.max(1, Math.floor(numberValue(months, 1))));
    const monthlyRate = rate / 1200;

    let installment = 0;
    let totalInterest = 0;
    if (mode === "due") {
      const enteredDuration = Math.max(0, numberValue(durationDays, 0));
      // The due-date Excel sheet calculates in days; use a 30-day banking month.
      const days = dueDurationUnit === "month" ? enteredDuration * 30 : enteredDuration;
      totalInterest = calculateMorabahaProfit(principal, rate, days);
      installment = totalInterest;
    } else if (mode === "qard") {
      totalInterest = principal * (rate / 100) * (count + 1) / 24;
      installment = (principal + totalInterest) / count;
    } else {
      const loanCalculation = calculateEqualInstallment(principal, rate, count);
      installment = loanCalculation.installment;
      totalInterest = loanCalculation.totalInterest;
    }

    let remaining = principal;
    const rows: InstallmentRow[] = [];
    for (let month = 1; month <= count; month += 1) {
      const interest = mode === "qard" ? totalInterest / count : remaining * monthlyRate;
      const principalPart = Math.min(remaining, Math.max(0, installment - interest));
      remaining = Math.max(0, remaining - principalPart);
      rows.push({
        month,
        installment: month === count ? remaining + principalPart + interest : installment,
        principal: principalPart,
        interest,
        remaining,
      });
    }

    const totalPayment = principal + totalInterest;
    // Excel workbook outputs (amounts displayed in rial):
    // Installment tab: note = ROUNDUP(ROUND(total installments * 1.3, 0), -(LEN(value) - 2))
    // Due-date tab: note = ROUNDUP(ROUND(total settlement * 1.3, 0), -(LEN(value) - 2))
    // All calculator amounts are entered and calculated in rial.
    // The shared promissory-note helper accepts toman, so convert only
    // its input while preserving its rial output.
    const amountForNoteRial = mode === "due" ? totalPayment : installment * count;
    const promissoryNoteRequired = calculatePromissoryNoteRequired(amountForNoteRial / 10);
    const installmentInvoiceAmount = principal * 1.25;

    return {
      installment,
      totalInterest,
      totalPayment,
      promissoryNoteRequired,
      installmentInvoiceAmount,
      effectiveRate: mode === "standard" ? (Math.pow(1 + monthlyRate, 12) - 1) * 100 : rate,
      rows,
      principal,
      count,
    };
  }, [amount, annualRate, months, durationDays, dueDurationUnit, mode]);

  const guaranteeFee = calculateGuaranteeFee(guaranteeAmount, guaranteeDurationDays, cashDeposit);
  const guaranteeInputsValid = numberValue(guaranteeAmount, 0) > 0
    && numberValue(guaranteeDurationDays, 0) > 0
    && numberValue(cashDeposit, 0) >= 0
    && numberValue(cashDeposit, 0) <= numberValue(guaranteeAmount, 0);
  const dueDurationInDays = dueDurationUnit === "month"
    ? numberValue(durationDays, 0) * 30
    : numberValue(durationDays, 0);
  const valid = mode === "guarantee"
    ? guaranteeInputsValid
    : result.principal > 0 && (mode === "due" ? dueDurationInDays > 0 : result.count > 0);

  return (
    <div dir="rtl" className="space-y-6">
      <header>
        <p className="text-sm font-semibold text-blue-700">ماشین حساب</p>
        <h1 className="mt-1 text-2xl font-extrabold text-slate-900">محاسبه اقساط وام</h1>
        <p className="mt-2 text-sm leading-6 text-slate-500">
          اقساط وام، سود تسهیلات سررسیدی و کارمزد ضمان‌نامه را محاسبه کنید.
        </p>
      </header>

      <section className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(320px,0.85fr)]">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <div className="mb-6 grid grid-cols-2 gap-2 rounded-xl bg-slate-100 p-1 sm:grid-cols-4">
            <button type="button" onClick={() => setMode("standard")} className={`rounded-lg px-3 py-3 text-sm font-bold transition ${mode === "standard" ? "bg-white text-blue-700 shadow-sm" : "text-slate-500 hover:text-slate-800"}`}>
              وام عادی بانکی
            </button>
            <button type="button" onClick={() => setMode("qard")} className={`rounded-lg px-3 py-3 text-sm font-bold transition ${mode === "qard" ? "bg-white text-blue-700 shadow-sm" : "text-slate-500 hover:text-slate-800"}`}>
              قرض‌الحسنه
            </button>
            <button type="button" onClick={() => setMode("due")} className={`rounded-lg px-3 py-3 text-sm font-bold transition ${mode === "due" ? "bg-white text-blue-700 shadow-sm" : "text-slate-500 hover:text-slate-800"}`}>
              تسهیلات سررسیدی
            </button>
            <button type="button" onClick={() => setMode("guarantee")} className={`rounded-lg px-3 py-3 text-sm font-bold transition ${mode === "guarantee" ? "bg-white text-blue-700 shadow-sm" : "text-slate-500 hover:text-slate-800"}`}>
              کارمزد ضمان
            </button>
          </div>

          <div className="space-y-5">
            {mode === "guarantee" ? (
              <>
                <label className="block">
                  <span className="mb-2 block text-sm font-semibold text-slate-700">مبلغ ضمان‌نامه (ریال)</span>
                  <input inputMode="numeric" type="text" value={guaranteeAmount} onChange={(event) => { setGuaranteeAmount(formatAmount(event.target.value)); setCalculated(false); }} className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-left text-lg font-semibold text-slate-900 outline-none transition focus:border-blue-500 focus:ring-4 focus:ring-blue-100" />
                </label>
                <label className="block">
                  <span className="mb-2 block text-sm font-semibold text-slate-700">مدت قرارداد (روز)</span>
                  <input inputMode="numeric" type="text" value={guaranteeDurationDays} onChange={(event) => { setGuaranteeDurationDays(event.target.value); setCalculated(false); }} className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-left text-lg font-semibold text-slate-900 outline-none transition focus:border-blue-500 focus:ring-4 focus:ring-blue-100" />
                  <div className="mt-2 flex flex-wrap gap-2">
                    {[30, 60, 90, 180, 270, 365].map((value) => (
                      <button key={value} type="button" onClick={() => { setGuaranteeDurationDays(String(value)); setCalculated(false); }} className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700">{value.toLocaleString("fa-IR")} روز</button>
                    ))}
                  </div>
                </label>
                <label className="block">
                  <span className="mb-2 block text-sm font-semibold text-slate-700">پیش‌دریافت نقدی (ریال)</span>
                  <input inputMode="numeric" type="text" value={cashDeposit} onChange={(event) => { setCashDeposit(formatAmount(event.target.value)); setCalculated(false); }} className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-left text-lg font-semibold text-slate-900 outline-none transition focus:border-blue-500 focus:ring-4 focus:ring-blue-100" />
                  <div className="mt-2 flex flex-wrap gap-2">
                    {[10, 20].map((percentage) => (
                      <button
                        key={percentage}
                        type="button"
                        disabled={numberValue(guaranteeAmount, 0) <= 0}
                        onClick={() => {
                          const deposit = Math.round(numberValue(guaranteeAmount, 0) * percentage / 100);
                          setCashDeposit(formatAmount(String(deposit)));
                          setCalculated(false);
                        }}
                        className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 transition hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        {percentage.toLocaleString("fa-IR")}٪ مبلغ ضمان‌نامه
                      </button>
                    ))}
                  </div>
                </label>
                <p className="text-xs leading-6 text-slate-400">نرخ کارمزد طبق فایل اکسل ثابت و برابر ۲٫۲۵ درصد است. مبالغ ورودی و خروجی به ریال هستند.</p>
                <button type="button" onClick={() => setCalculated(true)} className="w-full rounded-xl bg-blue-600 px-5 py-3.5 text-sm font-bold text-white shadow-sm transition hover:bg-blue-700">
                  محاسبه کارمزد
                </button>
              </>
            ) : (
            <>
            <label className="block">
              <span className="mb-2 block text-sm font-semibold text-slate-700">مبلغ وام (ریال)</span>
              <input inputMode="numeric" type="text" min="1" value={amount} onChange={(event) => { setAmount(formatAmount(event.target.value)); setCalculated(false); }} className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-left text-lg font-semibold text-slate-900 outline-none transition focus:border-blue-500 focus:ring-4 focus:ring-blue-100" />
            </label>
            <label className="block">
              <span className="mb-2 block text-sm font-semibold text-slate-700">{mode === "qard" ? "کارمزد سالانه (درصد)" : "نرخ سود سالانه (درصد)"}</span>
              <input type="text" inputMode="decimal" value={annualRate} onChange={(event) => { setAnnualRate(event.target.value); setCalculated(false); }} className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-left text-lg font-semibold text-slate-900 outline-none transition focus:border-blue-500 focus:ring-4 focus:ring-blue-100" />
              <span className="mt-1 block text-xs text-slate-400">{mode === "qard" ? "کارمزد پیش‌فرض را می‌توانید روی ۴ درصد قرار دهید." : "برای مثال نرخ سود ۲۳ درصد را وارد کنید."}</span>
            </label>
            {mode === "due" ? (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-100 p-1">
                  <button type="button" onClick={() => { setDueDurationUnit("day"); setDurationDays("90"); setCalculated(false); }} className={`rounded-lg px-3 py-2 text-sm font-bold transition ${dueDurationUnit === "day" ? "bg-white text-blue-700 shadow-sm" : "text-slate-500 hover:text-slate-800"}`}>روز</button>
                  <button type="button" onClick={() => { setDueDurationUnit("month"); setDurationDays("3"); setCalculated(false); }} className={`rounded-lg px-3 py-2 text-sm font-bold transition ${dueDurationUnit === "month" ? "bg-white text-blue-700 shadow-sm" : "text-slate-500 hover:text-slate-800"}`}>ماه</button>
                </div>
                <label className="block">
                  <span className="mb-2 block text-sm font-semibold text-slate-700">مدت تسهیلات ({dueDurationUnit === "month" ? "ماه" : "روز"})</span>
                  <input type="text" inputMode="numeric" value={durationDays} onChange={(event) => { setDurationDays(event.target.value); setCalculated(false); }} className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-left text-lg font-semibold text-slate-900 outline-none transition focus:border-blue-500 focus:ring-4 focus:ring-blue-100" />
                  <span className="mt-1 block text-xs text-slate-400">{dueDurationUnit === "month" ? "هر ماه معادل ۳۰ روز در فرمول اکسل محاسبه می‌شود." : "مدت مستقیماً بر حسب روز در فرمول اکسل استفاده می‌شود."}</span>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {(dueDurationUnit === "month" ? [1, 2, 3, 6, 9, 12] : [30, 60, 90, 180, 270, 365]).map((value) => (
                      <button key={value} type="button" onClick={() => { setDurationDays(String(value)); setCalculated(false); }} className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700">{value.toLocaleString("fa-IR")} {dueDurationUnit === "month" ? "ماه" : "روز"}</button>
                    ))}
                  </div>
                </label>
              </div>
            ) : (
            <label className="block">
              <span className="mb-2 block text-sm font-semibold text-slate-700">تعداد اقساط (ماه)</span>
              <input type="text" inputMode="numeric" value={months} onChange={(event) => { setMonths(event.target.value); setCalculated(false); }} className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-left text-lg font-semibold text-slate-900 outline-none transition focus:border-blue-500 focus:ring-4 focus:ring-blue-100" />
              <div className="mt-2 flex flex-wrap gap-2">
                {[12, 24, 36, 48, 60, 120].map((value) => (
                  <button key={value} type="button" onClick={() => { setMonths(String(value)); setCalculated(false); }} className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700">{value.toLocaleString("fa-IR")} ماه</button>
                ))}
              </div>
            </label>
            )}
            <button type="button" onClick={() => setCalculated(true)} className="w-full rounded-xl bg-blue-600 px-5 py-3.5 text-sm font-bold text-white shadow-sm transition hover:bg-blue-700">
              محاسبه اقساط
            </button>
            </>
            )}
          </div>
        </div>

        <div className="space-y-4">
          {mode === "guarantee" ? (
            <>
              <div className="rounded-2xl bg-gradient-to-br from-blue-700 to-indigo-800 p-6 text-white shadow-sm">
                <p className="text-sm font-medium text-blue-100">کارمزد ضمانت‌نامه</p>
                <p className="mt-3 text-3xl font-extrabold tabular-nums">{valid && calculated ? money(guaranteeFee) : "—"}</p>
                <p className="mt-2 text-xs text-blue-100">ریال</p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-5 text-sm leading-7 text-slate-600">
                <h2 className="font-bold text-slate-900">روش محاسبه</h2>
                <p className="mt-2">کارمزد بر اساس مبلغ ضمان‌نامه پس از کسر پیش‌دریافت نقدی، مدت قرارداد و نرخ ثابت ۲٫۲۵ درصد محاسبه می‌شود.</p>
                <p dir="ltr" className="mt-3 rounded-lg bg-slate-50 p-3 text-center font-semibold text-slate-800">کارمزد = (مبلغ ضمان‌نامه − پیش‌دریافت نقدی) × مدت روز × ۲٫۲۵ ÷ ۳۶۵۰۰</p>
                {valid && calculated && <p className="mt-3 text-xs text-slate-500">مبلغ مبنای کارمزد: {money(Math.max(0, numberValue(guaranteeAmount, 0) - numberValue(cashDeposit, 0)))} ریال</p>}
              </div>
            </>
          ) : (
          <>
          <div className="rounded-2xl bg-gradient-to-br from-blue-700 to-indigo-800 p-6 text-white shadow-sm">
            <p className="text-sm font-medium text-blue-100">{mode === "due" ? "سود تسهیلات" : "مبلغ هر قسط"}</p>
            <p className="mt-3 text-3xl font-extrabold tabular-nums">{valid && calculated ? money(result.installment) : "—"}</p>
            <p className="mt-2 text-xs text-blue-100">تومان · {mode === "due" ? `${numberValue(durationDays, 0).toLocaleString("fa-IR")} ${dueDurationUnit === "month" ? "ماه" : "روز"}` : `${result.count.toLocaleString("fa-IR")} قسط`}</p>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <p className="text-xs text-slate-500">مجموع بازپرداخت</p>
              <p className="mt-2 text-lg font-extrabold text-slate-900">{valid && calculated ? money(result.totalPayment) : "—"}</p>
              <p className="mt-1 text-[11px] text-slate-400">ریال</p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <p className="text-xs text-slate-500">{mode === "qard" ? "مجموع کارمزد" : "مجموع سود"}</p>
              <p className="mt-2 text-lg font-extrabold text-slate-900">{valid && calculated ? money(result.totalInterest) : "—"}</p>
              <p className="mt-1 text-[11px] text-slate-400">تومان</p>
            </div>
          </div>
          {(mode === "standard" || mode === "due") && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                <p className="text-xs leading-6 text-slate-500">مبلغ مورد نیاز سفته به ریال</p>
                <p className="mt-2 text-lg font-extrabold text-slate-900">{valid && calculated ? money(result.promissoryNoteRequired) : "—"}</p>
                <p className="mt-1 text-[11px] text-slate-400">ریال</p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                <p className="text-xs leading-6 text-slate-500">{mode === "due" ? "مبلغ فاکتور به ریال" : "مبلغ فاکتور فروش اقساطی و مرابحه به ریال"}</p>
                <p className="mt-2 text-lg font-extrabold text-slate-900">{valid && calculated ? money(result.installmentInvoiceAmount) : "—"}</p>
                <p className="mt-1 text-[11px] text-slate-400">ریال</p>
              </div>
            </div>
          )}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 text-sm leading-7 text-slate-600">
            <h2 className="font-bold text-slate-900">روش محاسبه</h2>
            {mode === "standard" ? (
              <p className="mt-2">در وام عادی، قسط ثابت با فرمول اقساط مساوی محاسبه می‌شود. نرخ ماهانه برابر نرخ سالانه تقسیم بر ۱۲۰۰ است.</p>
            ) : mode === "qard" ? (
              <p className="mt-2">در این برآورد، کارمزد کل قرض‌الحسنه با فرمول مبلغ وام × نرخ سالانه × (تعداد اقساط + ۱) ÷ ۲۴۰۰ محاسبه و بین اقساط تقسیم می‌شود.</p>
            ) : (
              <div className="mt-2 space-y-2">
                <p>سود تسهیلات سررسیدی بر اساس اصل مبلغ، نرخ سالانه و مدت قرارداد محاسبه می‌شود. در حالت ماه، هر ماه ۳۰ روز در نظر گرفته می‌شود.</p>
                <p dir="ltr" className="rounded-lg bg-slate-50 p-3 text-center font-semibold text-slate-800">سود = (اصل مبلغ × نرخ × مدت به روز) ÷ ۳۶۵۰۰</p>
              </div>
            )}
          </div>
          </>
          )}
        </div>
      </section>

      {mode !== "due" && mode !== "guarantee" && valid && calculated && (
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-col gap-3 border-b border-slate-100 p-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-bold text-slate-900">جدول بازپرداخت اقساط</h2>
              <p className="mt-1 text-xs text-slate-500">تمام مبالغ به ریال نمایش داده شده‌اند.</p>
            </div>
            <button type="button" onClick={() => window.print()} className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 print:hidden">چاپ / ذخیره PDF</button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[700px] text-sm">
              <thead className="bg-slate-50 text-slate-600">
                <tr>
                  <th className="px-4 py-3 text-right">قسط</th>
                  <th className="px-4 py-3 text-right">مبلغ قسط</th>
                  <th className="px-4 py-3 text-right">اصل مبلغ</th>
                  <th className="px-4 py-3 text-right">{mode === "qard" ? "کارمزد" : "سود"}</th>
                  <th className="px-4 py-3 text-right">مانده بدهی</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {result.rows.map((row) => (
                  <tr key={row.month} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-semibold">{row.month.toLocaleString("fa-IR")}</td>
                    <td className="px-4 py-3 tabular-nums">{money(row.installment)}</td>
                    <td className="px-4 py-3 tabular-nums">{money(row.principal)}</td>
                    <td className="px-4 py-3 tabular-nums">{money(row.interest)}</td>
                    <td className="px-4 py-3 tabular-nums">{money(row.remaining)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <p className="text-xs leading-6 text-slate-400">
        این محاسبه‌گر برای برآورد است. مبلغ قطعی اقساط ممکن است با توجه به روش محاسبه بانک، تاریخ شروع بازپرداخت، نحوه گرد کردن و هزینه‌های جانبی متفاوت باشد.
      </p>
      <style jsx global>{`
        @media print {
          aside, header, button { display: none !important; }
          main { margin: 0 !important; padding: 0 !important; }
          body { background: white !important; }
        }
      `}</style>
    </div>
  );
}
