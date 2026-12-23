"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";

type Field = { key: string; label: string; type?: "select" | "date" | "number"; required?: boolean; options?: string[]; placeholder?: string };
type Step = { id: string; title: string; fields: Field[] };
type BankDetails = {
  id: number; bankName: string | null; branchName: string | null; branchCode: string | null;
  branchPostalCode: string | null; branchPhone: string | null; branchAddress: string | null;
  branchManager: string | null; ChairCreditCommittee: string | null;
  CreditCommitteeMember1: string | null; CreditCommitteeMember2: string | null;
};
type CounterDetails = {
  id: number; counterName: string | null; counterCode: string | null;
  brokerName: string | null; brokerCustomerCode: string | null; bankRepresentative: string | null;
};

const facilityFields: Field[] = [
  { key: "قرارداد(شماره پیگیری بانک مرکزی)", label: "شماره قرارداد", required: true },
  { key: "نوع تسهیلات(انتخاب شود)", label: "نوع تسهیلات", type: "select", required: true, options: ["مرابحه", "مرابحه کارت اعتباری", "قرض الحسنه", "خرید دین", "ضمان", "رحمت غیر حضوری", "رحمت حضوری"] },
  { key: "نحوه بازپرداخت(انتخاب شود)", label: "نحوه بازپرداخت", type: "select", required: true, options: ["اقساط", "سررسیدی"] },
  { key: "مبلغ تسهیلات اعطایی(سهم بانک)", label: "مبلغ تسهیلات اعطایی (سهم بانک)", type: "number", required: true },
  { key: "پیش دریافت(سهم20%مشتری)", label: "پیش‌دریافت (سهم مشتری)", type: "number" },
  { key: "مبلغ تسهیلات/فاکتور(سهم بانک و پیش دریافت)", label: "مبلغ تسهیلات / فاکتور", type: "number" },
  { key: "تعداد اقساط", label: "تعداد اقساط", type: "number" },
  { key: "بخش اقتصادی", label: "بخش اقتصادی" },
  { key: "شرح معامله و مشخصات فاکتور", label: "شرح معامله و مشخصات فاکتور" },
  { key: "نرخ تسهیلات", label: "نرخ تسهیلات", type: "number" },
  { key: "نرخ وجه التزام تاخیر تادیه", label: "نرخ وجه التزام تأخیر تأدیه", type: "number" },
  { key: "مدت تسهیلات(به ماه)", label: "مدت تسهیلات (ماه)", type: "number" },
  { key: "دوران تنفس", label: "دوران تنفس (ماه)", type: "number" },
  { key: "فاصله اقساط مبادله ای", label: "فاصله اقساط (ماه)", type: "number" },
  { key: "تاریخ سررسید اولین قسط", label: "تاریخ سررسید اولین قسط", type: "date" },
  { key: "قسط تسهیلات مرابحه/جعاله", label: "مبلغ هر قسط", type: "number" },
  { key: "درصد شراکت بانک در تسهیلات مشارکتی", label: "درصد شراکت بانک", type: "number" },
  { key: "سود پیشنهادی تسهیلات مشارکتی", label: "سود پیشنهادی تسهیلات مشارکتی", type: "number" },
  { key: "سود پیشنهادی تسهیلات مضاربه", label: "سود پیشنهادی تسهیلات مضاربه", type: "number" },
  { key: "نوع وثیقه", label: "نوع وثیقه" },
  { key: "توضیحات کامل وثیقه", label: "توضیحات کامل وثیقه" },
  { key: "نام بانک", label: "نام بانک" },
  { key: "نام شعبه", label: "نام شعبه" },
  { key: "کد شعبه", label: "کد شعبه" },
  { key: "کد پستی", label: "کد پستی شعبه" },
  { key: "تلفن شعبه", label: "تلفن شعبه" },
  { key: "آدرس شعبه", label: "آدرس شعبه" },
  { key: "رییس شعبه", label: "رئیس شعبه" },
  { key: "رئیس کمیته اعتباری", label: "رئیس کمیته اعتباری" },
  { key: "عضو اول کمیته اعتباری", label: "عضو اول کمیته اعتباری" },
  { key: "عضو دوم کمیته اعتباری", label: "عضو دوم کمیته اعتباری" },
  { key: "نام باجه", label: "نام باجه" },
  { key: "کد باجه", label: "کد باجه" },
  { key: "نام کارگزار", label: "نام کارگزار" },
  { key: "کدمعرف(شماره مشتری کارگزار)", label: "کد معرف / شماره مشتری کارگزار" },
  { key: "نماینده بانک", label: "نماینده بانک" },
];

const personFields = (suffix: "مدیون" | "ضامن 1" | "ضامن 2" | "ضامن 3"): Field[] => {
  const guarantor = suffix !== "مدیون";
  const n = guarantor ? suffix.slice(-1) : "";
  const name = guarantor ? `نام و نام خانوادگی ضامن${n}` : "نام و نام خانوادگی مدیون";
  const field = (base: string, label: string, type?: Field["type"], required = false): Field => ({
    key: guarantor ? `${base} ضامن ${n}` : `${base} مدیون`, label, type, required,
  });
  return [
    { key: name, label: "نام و نام خانوادگی", required: true },
    { key: guarantor ? `جنسیت ضامن ${n}` : "جنسیت مدیون", label: "جنسیت", type: "select", options: ["مرد", "زن"] },
    { key: guarantor ? `کدملی/شناسه ملی ضامن ${n}` : "کدملی/شناسه ملی مدیون", label: "کد ملی / شناسه ملی", required: true },
    field("کد پستی", "کد پستی"),
    field("شماره شناسنامه/ثبت", "شماره شناسنامه / ثبت"),
    field("سریال شناسنامه", "سریال شناسنامه"),
    field("تاریخ تولد/ثبت", "تاریخ تولد / ثبت", "date"),
    field("نام پدر", "نام پدر"),
    field("صادر/محل ثبت", "صادره / محل ثبت"),
    field("مقیم", "مقیم"),
    field("آدرس منزل", "آدرس منزل"),
    field("آدرس محل کار", "آدرس محل کار"),
    field("تلفن منزل", "تلفن منزل"),
    field("تلفن محل کار", "تلفن محل کار"),
    field("موبایل", "موبایل"),
    field("شغل", "شغل"),
    field("شماره حساب", "شماره حساب"),
    field("تاریخ افتتاح حساب", "تاریخ افتتاح حساب", "date"),
    field("شماره سپرده بلندمدت", "شماره سپرده بلندمدت"),
    field("مبلغ سپرده بلندمدت", "مبلغ سپرده بلندمدت", "number"),
    field("شماره مشتری", "شماره مشتری", undefined, true),
  ];
};

const applicantFields = personFields("مدیون");
const guarantorFields = [personFields("ضامن 1"), personFields("ضامن 2"), personFields("ضامن 3")];

function normalizeDigits(value: string) {
  return value
    .replace(/[۰-۹]/g, digit => String("۰۱۲۳۴۵۶۷۸۹".indexOf(digit)))
    .replace(/[٠-٩]/g, digit => String("٠١٢٣٤٥٦٧٨٩".indexOf(digit)))
    .replace(/\D/g, "");
}

export default function ManualContractWizard() {
  const router = useRouter();
  const [values, setValues] = useState<Record<string, string>>({});
  const [activeStep, setActiveStep] = useState("facility");
  const [enabledGuarantors, setEnabledGuarantors] = useState([true, false, false]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [bankRecords, setBankRecords] = useState<BankDetails[]>([]);
  const [counterRecords, setCounterRecords] = useState<CounterDetails[]>([]);
  const [selectedBankId, setSelectedBankId] = useState("");
  const [selectedCounterId, setSelectedCounterId] = useState("");
  const [bankLoading, setBankLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    async function loadReferenceDetails() {
      try {
        const [bankResponse, counterResponse] = await Promise.all([
          fetch("/api/bank-details", { cache: "no-store" }),
          fetch("/api/counter-details", { cache: "no-store" }),
        ]);
        const [bankData, counterData] = await Promise.all([bankResponse.json(), counterResponse.json()]);
        if (!bankResponse.ok || !bankData.success) throw new Error(bankData.error || "دریافت اطلاعات بانک و شعبه ناموفق بود.");
        if (!counterResponse.ok || !counterData.success) throw new Error(counterData.error || "دریافت اطلاعات باجه ناموفق بود.");
        if (cancelled) return;
        const banks = (bankData.records ?? []) as BankDetails[];
        const counters = (counterData.records ?? []) as CounterDetails[];
        setBankRecords(banks);
        setCounterRecords(counters);
        const bank = banks[0];
        const counter = counters[0];
        if (bank) {
          setSelectedBankId(String(bank.id));
          setValues(current => ({
            ...current,
            "نام بانک": bank.bankName ?? "",
            "نام شعبه": bank.branchName ?? "",
            "کد شعبه": bank.branchCode ?? "",
            "کد پستی": bank.branchPostalCode ?? "",
            "تلفن شعبه": bank.branchPhone ?? "",
            "آدرس شعبه": bank.branchAddress ?? "",
            "رییس شعبه": bank.branchManager ?? "",
            "رئیس کمیته اعتباری": bank.ChairCreditCommittee ?? "",
            "عضو اول کمیته اعتباری": bank.CreditCommitteeMember1 ?? "",
            "عضو دوم کمیته اعتباری": bank.CreditCommitteeMember2 ?? "",
          }));
        }
        if (counter) {
          setSelectedCounterId(String(counter.id));
          setValues(current => ({
            ...current,
            "نام باجه": counter.counterName ?? "",
            "کد باجه": counter.counterCode ?? "",
            "نام کارگزار": counter.brokerName ?? "",
            "کدمعرف(شماره مشتری کارگزار)": counter.brokerCustomerCode ?? "",
            "نماینده بانک": counter.bankRepresentative ?? "",
          }));
        }
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : "خطا در دریافت اطلاعات بانک و باجه.");
      } finally {
        if (!cancelled) setBankLoading(false);
      }
    }
    void loadReferenceDetails();
    return () => { cancelled = true; };
  }, []);

  function applyBankDetails(bank: BankDetails) {
    setSelectedBankId(String(bank.id));
    setValues(current => ({
      ...current,
      "نام بانک": bank.bankName ?? "",
      "نام شعبه": bank.branchName ?? "",
      "کد شعبه": bank.branchCode ?? "",
      "کد پستی": bank.branchPostalCode ?? "",
      "تلفن شعبه": bank.branchPhone ?? "",
      "آدرس شعبه": bank.branchAddress ?? "",
      "رییس شعبه": bank.branchManager ?? "",
      "رئیس کمیته اعتباری": bank.ChairCreditCommittee ?? "",
      "عضو اول کمیته اعتباری": bank.CreditCommitteeMember1 ?? "",
      "عضو دوم کمیته اعتباری": bank.CreditCommitteeMember2 ?? "",
    }));
  }

  function applyCounterDetails(counter: CounterDetails) {
    setSelectedCounterId(String(counter.id));
    setValues(current => ({
      ...current,
      "نام باجه": counter.counterName ?? "",
      "کد باجه": counter.counterCode ?? "",
      "نام کارگزار": counter.brokerName ?? "",
      "کدمعرف(شماره مشتری کارگزار)": counter.brokerCustomerCode ?? "",
      "نماینده بانک": counter.bankRepresentative ?? "",
    }));
  }

  const steps: Step[] = useMemo(() => [
    { id: "facility", title: "اطلاعات تسهیلات", fields: facilityFields },
    { id: "applicant", title: "اطلاعات متقاضی", fields: applicantFields },
    ...guarantorFields.flatMap((fields, index) => enabledGuarantors[index]
      ? [{ id: `guarantor-${index + 1}`, title: `اطلاعات ضامن ${index + 1}`, fields }]
      : []),
  ], [enabledGuarantors]);

  const currentIndex = steps.findIndex(step => step.id === activeStep);
  const currentStep = steps[Math.max(0, currentIndex)];

  function setField(key: string, value: string) {
    setValues(current => ({ ...current, [key]: value }));
  }

  function validateStep(step: Step) {
    const missing = step.fields.find(field => field.required && !values[field.key]?.trim());
    if (missing) {
      setError(`تکمیل فیلد «${missing.label}» الزامی است.`);
      return false;
    }
    if (step.id === "applicant") {
      const nationalCode = normalizeDigits(values["کدملی/شناسه ملی مدیون"] ?? "");
      if (nationalCode.length !== 10) {
        setError("کد ملی متقاضی باید ۱۰ رقم باشد.");
        return false;
      }
    }
    if (step.id.startsWith("guarantor-")) {
      const n = step.id.slice(-1);
      const nationalCode = normalizeDigits(values[`کدملی/شناسه ملی ضامن ${n}`] ?? "");
      if (nationalCode.length !== 10) {
        setError(`کد ملی ضامن ${n} باید ۱۰ رقم باشد.`);
        return false;
      }
    }
    setError("");
    return true;
  }

  function nextStep() {
    if (!validateStep(currentStep)) return;
    setActiveStep(steps[Math.min(currentIndex + 1, steps.length - 1)].id);
  }

  async function submit() {
    if (!steps.every(validateStep)) return;
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/contracts/manual", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ row: values, enabledGuarantors }),
      });
      const result = await response.json();
      if (!response.ok || !result.success || !result.contractDetailsId) {
        throw new Error(result.error || "ثبت قرارداد انجام نشد.");
      }
      router.push(`/template/${result.contractDetailsId}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "خطا در ثبت قرارداد");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div dir="rtl" className="mx-auto max-w-6xl">
      <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">ثبت قرارداد جدید</h1>
          <p className="mt-1 text-sm text-slate-500">اطلاعات را مطابق عناوین فایل درخواست قرارداد تکمیل کنید.</p>
        </div>
        <button type="button" onClick={() => router.push("/dashboard/contracts")} className="rounded-lg border border-slate-300 px-4 py-2 text-sm text-slate-700 hover:bg-slate-50">بازگشت به قراردادها</button>
      </div>

      <div className="mb-5 flex flex-wrap gap-2">
        {steps.map((step, index) => (
          <button key={step.id} type="button" onClick={() => { if (index <= currentIndex || validateStep(currentStep)) { setError(""); setActiveStep(step.id); } }}
            className={`rounded-xl border px-4 py-3 text-sm font-semibold transition ${activeStep === step.id ? "border-blue-600 bg-blue-600 text-white" : "border-slate-200 bg-white text-slate-600 hover:border-blue-300"}`}>
            {index + 1}. {step.title}
          </button>
        ))}
      </div>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900">{currentStep.title}</h2>
            <p className="mt-1 text-xs text-slate-500">مرحله {currentIndex + 1} از {steps.length}</p>
          </div>
          {currentStep.id === "guarantor-1" && (
            <div className="flex flex-wrap gap-2">
              {[2, 3].map(n => (
                <button key={n} type="button" onClick={() => { setEnabledGuarantors(current => current.map((v, i) => i === n - 1 ? !v : v)); setError(""); }}
                  className={`rounded-lg border px-3 py-2 text-xs font-semibold ${enabledGuarantors[n - 1] ? "border-blue-200 bg-blue-50 text-blue-700" : "border-slate-200 text-slate-600"}`}>
                  {enabledGuarantors[n - 1] ? `حذف ضامن ${n}` : `افزودن ضامن ${n}`}
                </button>
              ))}
            </div>
          )}
        </div>

        {currentStep.id === "facility" && (
          <div className="mb-6 grid gap-4 rounded-xl border border-blue-100 bg-blue-50/60 p-4 md:grid-cols-2">
            <label className="block">
              <span className="mb-2 block text-sm font-semibold text-slate-700">انتخاب بانک و شعبه از اطلاعات ثبت‌شده</span>
              <select value={selectedBankId} onChange={event => {
                const selected = bankRecords.find(record => String(record.id) === event.target.value);
                if (selected) applyBankDetails(selected);
                else setSelectedBankId("");
              }} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-3 text-sm text-slate-800">
                <option value="">{bankLoading ? "در حال دریافت..." : bankRecords.length ? "انتخاب بانک / شعبه" : "اطلاعاتی ثبت نشده است"}</option>
                {bankRecords.map(record => <option key={record.id} value={record.id}>{[record.bankName, record.branchName, record.branchCode].filter(Boolean).join(" - ")}</option>)}
              </select>
            </label>
            <label className="block">
              <span className="mb-2 block text-sm font-semibold text-slate-700">انتخاب باجه</span>
              <select value={selectedCounterId} onChange={event => {
                const selected = counterRecords.find(record => String(record.id) === event.target.value);
                if (selected) applyCounterDetails(selected);
                else setSelectedCounterId("");
              }} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-3 text-sm text-slate-800">
                <option value="">{bankLoading ? "در حال دریافت..." : counterRecords.length ? "انتخاب باجه" : "اطلاعات باجه ثبت نشده است"}</option>
                {counterRecords.map(record => <option key={record.id} value={record.id}>{[record.counterCode, record.counterName].filter(Boolean).join(" - ")}</option>)}
              </select>
            </label>
            <p className="text-xs text-slate-600 md:col-span-2">اطلاعات انتخاب‌شده به‌صورت خودکار در فیلدهای فرم قرار می‌گیرد و در صورت نیاز قابل ویرایش است.</p>
          </div>
        )}

        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
          {currentStep.fields.map(field => (
            <label key={field.key} className="block">
              <span className="mb-2 block text-sm font-medium text-slate-700">{field.label}{field.required && <span className="mr-1 text-red-500">*</span>}</span>
              {field.type === "select" ? (
                <select value={values[field.key] ?? ""} onChange={event => setField(field.key, event.target.value)} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-3 text-sm text-slate-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100">
                  <option value="">انتخاب کنید</option>
                  {field.options?.map(option => <option key={option} value={option}>{option}</option>)}
                </select>
              ) : (
                <input type="text" inputMode={field.type === "number" ? "decimal" : "text"} value={values[field.key] ?? ""} onChange={event => setField(field.key, event.target.value)} placeholder={field.type === "date" ? "۱۴۰۵/۰۱/۰۱" : field.placeholder ?? ""} className="w-full rounded-lg border border-slate-300 px-3 py-3 text-sm text-slate-800 outline-none transition placeholder:text-slate-300 focus:border-blue-500 focus:ring-2 focus:ring-blue-100" />
              )}
            </label>
          ))}
        </div>

        {currentStep.id === "guarantor-1" && (
          <div className="mt-6 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-4">
            <p className="mb-3 text-sm font-semibold text-slate-700">ضامن‌های بیشتر (اختیاری)</p>
            <div className="flex flex-wrap gap-2">
              {[2, 3].map(n => (
                <button key={n} type="button" onClick={() => { setEnabledGuarantors(current => current.map((v, i) => i === n - 1 ? !v : v)); setError(""); }}
                  className={`rounded-lg px-4 py-2 text-sm font-medium ${enabledGuarantors[n - 1] ? "bg-blue-100 text-blue-800" : "bg-white text-slate-700 ring-1 ring-slate-300"}`}>
                  {enabledGuarantors[n - 1] ? `ضامن ${n} فعال است` : `افزودن اطلاعات ضامن ${n}`}
                </button>
              ))}
            </div>
          </div>
        )}

        {error && <div className="mt-5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}

        <div className="mt-7 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-5">
          <button type="button" disabled={currentIndex === 0 || loading} onClick={() => { setError(""); setActiveStep(steps[currentIndex - 1].id); }} className="rounded-lg border border-slate-300 px-5 py-3 text-sm font-medium text-slate-700 disabled:opacity-40">مرحله قبل</button>
          <div className="flex gap-2">
            {currentIndex < steps.length - 1 ? (
              <button type="button" onClick={nextStep} disabled={loading} className="rounded-lg bg-blue-600 px-6 py-3 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50">مرحله بعد</button>
            ) : (
              <button type="button" onClick={submit} disabled={loading} className="rounded-lg bg-emerald-600 px-6 py-3 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50">{loading ? "در حال ثبت..." : "ثبت نهایی قرارداد"}</button>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
