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
type CounterOption = { id: number; code: string; name: string };

function normalizeCounterSearch(value: string) {
  return value
    .replace(/[۰-۹]/g, digit => String("۰۱۲۳۴۵۶۷۸۹".indexOf(digit)))
    .replace(/[٠-٩]/g, digit => String("٠١٢٣٤٥٦٧٨٩".indexOf(digit)))
    .replace(/[يى]/g, "ی")
    .replace(/ك/g, "ک")
    .trim()
    .toLocaleLowerCase();
}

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

const applicantFields: Field[] = [
  { key: "نام مدیون", label: "نام", required: true },
  { key: "نام خانوادگی مدیون", label: "نام خانوادگی", required: true },
  ...personFields("مدیون").filter(item => item.key !== "نام و نام خانوادگی مدیون"),
];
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
  const [enabledGuarantors, setEnabledGuarantors] = useState([true, false, false]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [selectedBankId, setSelectedBankId] = useState("");
  const [bankLoading, setBankLoading] = useState(true);
  const [savingBank, setSavingBank] = useState(false);
  const [counterRecords, setCounterRecords] = useState<CounterDetails[]>([]);
  const [counterOptions, setCounterOptions] = useState<CounterOption[]>([]);
  const [counterQuery, setCounterQuery] = useState("");
  const [counterFilter, setCounterFilter] = useState("");
  const [counterOpen, setCounterOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function loadReferenceDetails() {
      try {
        const [bankResponse, counterResponse, counterOptionsResponse] = await Promise.all([
          fetch("/api/bank-details", { cache: "no-store" }),
          fetch("/api/counter-details", { cache: "no-store" }),
          fetch("/api/bayegani/counters", { cache: "no-store" }),
        ]);
        const [bankData, counterData, counterOptionsData] = await Promise.all([
          bankResponse.json(), counterResponse.json(), counterOptionsResponse.json(),
        ]);
        if (!bankResponse.ok || !bankData.success) throw new Error(bankData.error || "دریافت اطلاعات بانک و شعبه ناموفق بود.");
        if (!counterResponse.ok || !counterData.success) throw new Error(counterData.error || "دریافت اطلاعات باجه ناموفق بود.");
        if (!counterOptionsResponse.ok || !counterOptionsData.success) throw new Error(counterOptionsData.error || "دریافت فهرست باجه‌ها ناموفق بود.");
        if (cancelled) return;
        const banks = (bankData.records ?? []) as BankDetails[];
        const counters = (counterData.records ?? []) as CounterDetails[];
        const options = (counterOptionsData.counters ?? []) as CounterOption[];
        setCounterRecords(counters);
        const mergedOptions = [
          ...options,
          ...counters
            .filter(record => record.counterCode && record.counterName)
            .map((record, index) => ({
              id: -((record.id ?? index + 1)),
              code: String(record.counterCode),
              name: String(record.counterName),
            })),
        ];
        const uniqueOptions = mergedOptions.filter((option, index, all) =>
          all.findIndex(item =>
            normalizeCounterSearch(item.code) === normalizeCounterSearch(option.code)
            && normalizeCounterSearch(item.name) === normalizeCounterSearch(option.name)
          ) === index
        );
        setCounterOptions(uniqueOptions);
        const bank = banks[0];
        const counter = counters[0];
        if (bank) {
          setSelectedBankId(String(bank.id));
          setValues(current => ({
            ...current,
            "نام بانک": bank.bankName ?? "",
            "نام شعبه": bank.branchName ?? "",
            "کد شعبه": bank.branchCode ?? "",
            "کد پستی شعبه": bank.branchPostalCode ?? "",
            "تلفن شعبه": bank.branchPhone ?? "",
            "آدرس شعبه": bank.branchAddress ?? "",
            "رییس شعبه": bank.branchManager ?? "",
            "رئیس کمیته اعتباری": bank.ChairCreditCommittee ?? "",
            "عضو اول کمیته اعتباری": bank.CreditCommitteeMember1 ?? "",
            "عضو دوم کمیته اعتباری": bank.CreditCommitteeMember2 ?? "",
          }));
        }
        if (counter) {
          setCounterQuery([counter.counterCode, counter.counterName].filter(Boolean).join("-"));
          setCounterFilter("");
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

  const steps: Step[] = useMemo(() => [
    { id: "facility", title: "اطلاعات تسهیلات", fields: facilityFields },
    { id: "applicant", title: "اطلاعات متقاضی", fields: applicantFields },
    ...guarantorFields.flatMap((fields, index) => enabledGuarantors[index]
      ? [{ id: `guarantor-${index + 1}`, title: `اطلاعات ضامن ${index + 1}`, fields }]
      : []),
  ], [enabledGuarantors]);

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

  async function submit() {
    if (!steps.every(validateStep)) return;
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/contracts/manual", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          row: {
            ...values,
            "نام و نام خانوادگی مدیون": [values["نام مدیون"], values["نام خانوادگی مدیون"]]
              .map(value => (value ?? "").trim())
              .filter(Boolean)
              .join(" "),
          },
          enabledGuarantors,
        }),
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

  async function saveBankDetails() {
    setSavingBank(true);
    setError("");
    try {
      const payload = {
        bankName: values["نام بانک"] ?? "",
        branchName: values["نام شعبه"] ?? "",
        branchCode: values["کد شعبه"] ?? "",
        branchPostalCode: values["کد پستی شعبه"] ?? "",
        branchPhone: values["تلفن شعبه"] ?? "",
        branchAddress: values["آدرس شعبه"] ?? "",
        branchManager: values["رییس شعبه"] ?? "",
        ChairCreditCommittee: values["رئیس کمیته اعتباری"] ?? "",
        CreditCommitteeMember1: values["عضو اول کمیته اعتباری"] ?? "",
        CreditCommitteeMember2: values["عضو دوم کمیته اعتباری"] ?? "",
      };
      const response = await fetch("/api/bank-details", {
        method: selectedBankId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(selectedBankId ? { id: Number(selectedBankId), ...payload } : payload),
      });
      const result = await response.json();
      if (!response.ok || !result.success || !result.record?.id) {
        throw new Error(result.error || "ذخیره اطلاعات بانک و شعبه انجام نشد.");
      }
      const record = result.record as BankDetails;
      setSelectedBankId(String(record.id));
      setSuccess("اطلاعات بانک و شعبه در جدول اطلاعات بانک ذخیره شد.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "خطا در ذخیره اطلاعات بانک و شعبه.");
    } finally {
      setSavingBank(false);
    }
  }

  const bankFields: Field[] = [
    { key: "نام بانک", label: "نام بانک" },
    { key: "نام شعبه", label: "نام شعبه" },
    { key: "کد شعبه", label: "کد شعبه" },
    { key: "کد پستی شعبه", label: "کد پستی شعبه" },
    { key: "تلفن شعبه", label: "تلفن شعبه" },
    { key: "آدرس شعبه", label: "آدرس شعبه" },
    { key: "رییس شعبه", label: "رئیس شعبه" },
    { key: "رئیس کمیته اعتباری", label: "رئیس کمیته اعتباری" },
    { key: "عضو اول کمیته اعتباری", label: "عضو اول کمیته اعتباری" },
    { key: "عضو دوم کمیته اعتباری", label: "عضو دوم کمیته اعتباری" },
  ];
  const counterFields: Field[] = [
    { key: "نام باجه", label: "کد باجه-نام باجه" },
    { key: "نام کارگزار", label: "نام کارگزار" },
    { key: "کدمعرف(شماره مشتری کارگزار)", label: "کد معرف / شماره مشتری کارگزار" },
    { key: "نماینده بانک", label: "نماینده بانک" },
  ];
  const inputClass = "w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-100";
  const renderFields = (fields: Field[]) => fields.map(field => (
    <div key={field.key} className="block">
      <span className="mb-1.5 block text-sm font-medium text-slate-700">
        {field.label}{field.required && <span className="mr-1 text-red-500">*</span>}
      </span>
      {field.key === "نام باجه" ? (
        <div className="relative z-40">
          <div className="relative">
          <input
            role="combobox"
            aria-autocomplete="list"
            aria-expanded={counterOpen}
            aria-controls="manual-contract-counter-options"
            value={counterQuery}
            onFocus={() => { setCounterFilter(""); setCounterOpen(true); }}
            onChange={event => {
              const query = event.target.value;
              setCounterQuery(query);
              setCounterFilter(query);
              setCounterOpen(true);
              const normalized = normalizeCounterSearch(query);
              const exact = counterOptions.find(option =>
                normalizeCounterSearch(`${option.code}-${option.name}`) === normalized
              );
              if (exact) {
                const details = counterRecords.find(record =>
                  normalizeCounterSearch(record.counterCode ?? "") === normalizeCounterSearch(exact.code)
                  || normalizeCounterSearch(record.counterName ?? "") === normalizeCounterSearch(exact.name)
                );
                setValues(current => ({
                  ...current,
                  "نام باجه": exact.name,
                  "کد باجه": exact.code,
                  "نام کارگزار": details?.brokerName ?? current["نام کارگزار"] ?? "",
                  "کدمعرف(شماره مشتری کارگزار)": details?.brokerCustomerCode ?? current["کدمعرف(شماره مشتری کارگزار)"] ?? "",
                  "نماینده بانک": details?.bankRepresentative ?? current["نماینده بانک"] ?? "",
                }));
              } else {
                setValues(current => ({ ...current, "نام باجه": "", "کد باجه": "" }));
              }
            }}
            onKeyDown={event => {
              if (event.key === "Escape") setCounterOpen(false);
              if (event.key === "Enter" && counterOpen) {
                const query = normalizeCounterSearch(counterFilter);
                const first = counterOptions.find(option =>
                  normalizeCounterSearch(`${option.code} ${option.name}`).includes(query)
                  || normalizeCounterSearch(`${option.code}-${option.name}`).includes(query)
                );
                if (first) {
                  event.preventDefault();
                  const details = counterRecords.find(record =>
                    normalizeCounterSearch(record.counterCode ?? "") === normalizeCounterSearch(first.code)
                    || normalizeCounterSearch(record.counterName ?? "") === normalizeCounterSearch(first.name)
                  );
                  setCounterQuery(`${first.code}-${first.name}`);
                  setValues(current => ({
                    ...current,
                    "نام باجه": first.name,
                    "کد باجه": first.code,
                    "نام کارگزار": details?.brokerName ?? current["نام کارگزار"] ?? "",
                    "کدمعرف(شماره مشتری کارگزار)": details?.brokerCustomerCode ?? current["کدمعرف(شماره مشتری کارگزار)"] ?? "",
                    "نماینده بانک": details?.bankRepresentative ?? current["نماینده بانک"] ?? "",
                  }));
                  setCounterOpen(false);
                }
              }
            }}
            onBlur={() => window.setTimeout(() => setCounterOpen(false), 120)}
            className={`${inputClass} pl-10`}
            placeholder="برای انتخاب کلیک کنید یا کد/نام باجه را جستجو کنید..."
            autoComplete="off"
          />
          <button
            type="button"
            aria-label="نمایش فهرست باجه‌ها"
            aria-expanded={counterOpen}
            onMouseDown={event => event.preventDefault()}
            onClick={() => {
              setCounterFilter("");
              setCounterOpen(open => !open);
            }}
            className="absolute inset-y-0 left-0 flex w-10 items-center justify-center rounded-l-xl text-slate-500 hover:bg-slate-50"
          >
            <svg viewBox="0 0 20 20" fill="currentColor" className="h-4 w-4" aria-hidden="true"><path fillRule="evenodd" d="M5.22 7.22a.75.75 0 0 1 1.06 0L10 10.94l3.72-3.72a.75.75 0 1 1 1.06 1.06l-4.25 4.25a.75.75 0 0 1-1.06 0L5.22 8.28a.75.75 0 0 1 0-1.06Z" clipRule="evenodd" /></svg>
          </button>
          </div>
          {counterOpen && (
            <div id="manual-contract-counter-options" role="listbox" className="absolute inset-x-0 top-full z-50 mt-1 max-h-60 overflow-y-auto rounded-xl border border-slate-200 bg-white p-1 shadow-xl">
              {counterOptions.filter(option => {
                const query = normalizeCounterSearch(counterFilter);
                return !query || normalizeCounterSearch(`${option.code} ${option.name}`).includes(query)
                  || normalizeCounterSearch(`${option.code}-${option.name}`).includes(query);
              }).slice(0, 50).map(option => (
                <button
                  key={option.id}
                  type="button"
                  role="option"
                  aria-selected={values["کد باجه"] === option.code && values["نام باجه"] === option.name}
                  onMouseDown={event => event.preventDefault()}
                  onClick={() => {
                    const details = counterRecords.find(record =>
                      normalizeCounterSearch(record.counterCode ?? "") === normalizeCounterSearch(option.code)
                      || normalizeCounterSearch(record.counterName ?? "") === normalizeCounterSearch(option.name)
                    );
                    setCounterQuery(`${option.code}-${option.name}`);
                    setValues(current => ({
                      ...current,
                      "نام باجه": option.name,
                      "کد باجه": option.code,
                      "نام کارگزار": details?.brokerName ?? "",
                      "کدمعرف(شماره مشتری کارگزار)": details?.brokerCustomerCode ?? "",
                      "نماینده بانک": details?.bankRepresentative ?? "",
                    }));
                    setCounterOpen(false);
                  }}
                  className="flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-right text-sm text-slate-700 transition hover:bg-blue-50 focus:bg-blue-50 focus:outline-none"
                >
                  <span className="font-medium">{option.code}-{option.name}</span>
                  {values["کد باجه"] === option.code && values["نام باجه"] === option.name && <span className="text-xs text-blue-600">انتخاب‌شده</span>}
                </button>
              ))}
              {counterOptions.filter(option => {
                const query = normalizeCounterSearch(counterFilter);
                return !query || normalizeCounterSearch(`${option.code} ${option.name}`).includes(query)
                  || normalizeCounterSearch(`${option.code}-${option.name}`).includes(query);
              }).length === 0 && <p className="px-3 py-4 text-center text-sm text-slate-500">موردی پیدا نشد.</p>}
            </div>
          )}
        </div>
      ) : field.type === "select" ? (
        <select value={values[field.key] ?? ""} onChange={event => setField(field.key, event.target.value)} className={inputClass}>
          <option value="">انتخاب کنید</option>
          {field.options?.map(option => <option key={option} value={option}>{option}</option>)}
        </select>
      ) : (
        <input
          type="text"
          inputMode={field.type === "number" ? "decimal" : "text"}
          value={values[field.key] ?? ""}
          onChange={event => setField(field.key, event.target.value)}
          placeholder={field.type === "date" ? "۱۴۰۵/۰۱/۰۱" : field.placeholder ?? ""}
          className={inputClass}
        />
      )}
    </div>
  ));

  return (
    <div dir="rtl" className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">ثبت قرارداد جدید</h1>
          <p className="mt-2 text-sm text-slate-500">اطلاعات قرارداد، متقاضی، ضامنین و شعبه را در همین صفحه تکمیل کنید.</p>
        </div>
        <button type="button" onClick={() => router.push("/dashboard/contracts")} className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50">بازگشت به فهرست</button>
      </header>

      <form onSubmit={event => { event.preventDefault(); void submit(); }} className="space-y-6">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <div className="mb-5 border-b border-slate-100 pb-4">
            <h2 className="text-lg font-bold text-slate-900">اطلاعات تسهیلات و قرارداد</h2>
            <p className="mt-1 text-xs text-slate-500">مشخصات اصلی قرارداد و شرایط بازپرداخت</p>
          </div>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">{renderFields(facilityFields)}</div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div>
              <h2 className="text-lg font-bold text-slate-900">اطلاعات بانک و شعبه</h2>
              <p className="mt-1 text-xs text-slate-500">اطلاعات مستقیماً از جدول بانک و شعبه خوانده می‌شود و از همین قسمت قابل ویرایش و ذخیره است.</p>
            </div>
            <button type="button" onClick={() => void saveBankDetails()} disabled={bankLoading || savingBank} className="rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50">
              {savingBank ? "در حال ذخیره..." : selectedBankId ? "ذخیره تغییرات اطلاعات بانک" : "ثبت اطلاعات بانک در جدول"}
            </button>
          </div>
          {bankLoading ? (
            <p className="py-4 text-sm text-slate-500">در حال دریافت اطلاعات بانک و شعبه...</p>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">{renderFields(bankFields)}</div>
          )}
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <div className="mb-5 border-b border-slate-100 pb-4">
            <h2 className="text-lg font-bold text-slate-900">اطلاعات باجه و کارگزار</h2>
          </div>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">{renderFields(counterFields)}</div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <div className="mb-5 border-b border-slate-100 pb-4">
            <h2 className="text-lg font-bold text-slate-900">اطلاعات متقاضی</h2>
          </div>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">{renderFields(applicantFields)}</div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div>
              <h2 className="text-lg font-bold text-slate-900">اطلاعات ضامنین</h2>
              <p className="mt-1 text-xs text-slate-500">ضامن اول فعال است؛ در صورت نیاز ضامن‌های دیگر را اضافه کنید.</p>
            </div>
            <div className="flex flex-wrap gap-2">
              {[2, 3].map(n => (
                <button key={n} type="button" onClick={() => setEnabledGuarantors(current => current.map((enabled, index) => index === n - 1 ? !enabled : enabled))}
                  className={`rounded-lg border px-3 py-2 text-xs font-semibold ${enabledGuarantors[n - 1] ? "border-blue-200 bg-blue-50 text-blue-700" : "border-slate-200 bg-white text-slate-600"}`}>
                  {enabledGuarantors[n - 1] ? `حذف ضامن ${n}` : `افزودن ضامن ${n}`}
                </button>
              ))}
            </div>
          </div>
          <div className="space-y-6">
            {enabledGuarantors.map((enabled, index) => enabled ? (
              <div key={index} className="border-b border-slate-100 pb-6 last:border-0 last:pb-0">
                <h3 className="mb-4 text-sm font-bold text-slate-800">ضامن {index + 1}</h3>
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">{renderFields(guarantorFields[index])}</div>
              </div>
            ) : null)}
          </div>
        </section>

        {error && <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
        {success && <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">{success}</div>}

        <div className="flex flex-wrap items-center justify-end gap-3">
          <button type="button" onClick={() => router.push("/dashboard/contracts")} disabled={loading || savingBank} className="rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50">انصراف</button>
          <button type="submit" disabled={loading || savingBank} className="rounded-xl bg-emerald-600 px-6 py-3 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50">
            {loading ? "در حال ثبت..." : "ثبت نهایی قرارداد"}
          </button>
        </div>
      </form>
    </div>
  );
}
