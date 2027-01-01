"use client";

import Link from "next/link";
import PersianDatePicker from "@/components/PersianDatePicker";
import { useEffect, useMemo, useState } from "react";

type CounterOption = { id: number; code: string; name: string };
type BankOption = { id: number; bankId: string; name: string };
type FacilityPersonOption = { name: string; facilityNumbers: string[] };
type CheckRow = {
  id: string;
  checkNumber: string;
  amount: string;
  day: string;
  month: string;
  year: string;
  serial: string;
  bankCode: string;
  bankSearch: string;
  branchCode: string;
  accountNumber: string;
  saved: boolean;
  days: number | null;
  deduction: number;
  payment: number;
  valid: boolean;
  violation: boolean;
};
type ApiResult = { success?: boolean; error?: string; createdCount?: number; duplicateCheckNumbers?: string[]; textContent?: string; textFileName?: string };

const inputClass = "w-full min-w-[72px] rounded-lg border border-slate-300 bg-white px-2 py-2 text-right text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100";
const digits = (value: string) => value.replace(/[۰-۹]/g, d => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d))).replace(/[٠-٩]/g, d => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)));
const numberValue = (value: string) => Number(digits(value).replace(/[^0-9]/g, "")) || 0;
const formatAmount = (value: string) => {
  const normalized = digits(value).replace(/,/g, "").replace(/[^0-9*]/g, "");
  const raw = normalized.endsWith("*")
    ? normalized.slice(0, -1).replace(/\*/g, "") + "000"
    : normalized.replace(/\*/g, "");
  const clean = raw.replace(/^0+(?=\d)/, "");
  return clean ? clean.replace(/\B(?=(\d{3})+(?!\d))/g, ",") : "";
};
function isLeapJalali(year: number) { return [1,5,9,13,17,22,26,30].includes(year % 33); }
function monthDays(year: number, month: number) { return month <= 6 ? 31 : month <= 11 ? 30 : isLeapJalali(year) ? 30 : 29; }
function jalaliDayNumber(year: number, month: number, day: number) {
  const e = year - 474, ep = 474 + (e % 2820), offset = month <= 7 ? (month - 1) * 31 : (month - 1) * 30 + 6;
  return day + offset + Math.floor((ep * 682 - 110) / 2816) + (ep - 1) * 365 + Math.floor(e / 2820) * 1029983 + 1948320 - 1;
}
function todayJalali() {
  const parts = new Intl.DateTimeFormat("en-US-u-ca-persian-nu-latn", { year:"numeric", month:"numeric", day:"numeric" }).formatToParts(new Date());
  const get = (key: string) => Number(parts.find(p => p.type === key)?.value);
  return { year: get("year"), month: get("month"), day: get("day") };
}
function newId() { return `row-${Date.now()}-${Math.random().toString(36).slice(2)}`; }
function addOneDayToJalaliDate(year: number, month: number, day: number) {
  const target = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  const formatter = new Intl.DateTimeFormat("en-US-u-ca-persian-nu-latn", {
    timeZone: "UTC", year: "numeric", month: "2-digit", day: "2-digit",
  });
  const formatted = (date: Date) => {
    const parts = formatter.formatToParts(date);
    const part = (type: Intl.DateTimeFormatPartTypes) => parts.find(item => item.type === type)?.value ?? "";
    return `${part("year")}-${part("month")}-${part("day")}`;
  };
  const start = Date.UTC(year + 621, 0, 1, 12);
  for (let offset = 0; offset < 400; offset += 1) {
    const date = new Date(start + offset * 86_400_000);
    if (formatted(date) === target) return formatted(new Date(date.getTime() + 86_400_000));
  }
  return target;
}
function downloadText(content: string, fileName: string) {
  const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  anchor.click();
  URL.revokeObjectURL(url);
}
function blankRow(base: {year:number;month:number;day:number}): CheckRow {
  let year = base.year, month = base.month + 1;
  if (month > 12) { month = 1; year += 1; }
  return { id:newId(), checkNumber:"", amount:"100,000,000", day:String(Math.min(base.day, monthDays(year,month))), month:String(month), year:String(year), serial:"", bankCode:"", bankSearch:"", branchCode:"", accountNumber:"", saved:false, days:null, deduction:0, payment:0, valid:false, violation:false };
}

export default function AddDebtCheckPage() {
  const initialDate = useMemo(() => todayJalali(), []);
  const [baseDay,setBaseDay] = useState(String(initialDate.day));
  const [baseMonth,setBaseMonth] = useState(String(initialDate.month));
  const [baseYear,setBaseYear] = useState(String(initialDate.year));
  const [profitRate,setProfitRate] = useState("23");
  const [maxAmount,setMaxAmount] = useState("5,000,000,000");
  const [rows,setRows] = useState<CheckRow[]>([blankRow(initialDate)]);
  const [counters,setCounters] = useState<CounterOption[]>([]);
  const [banks,setBanks] = useState<BankOption[]>([]);
  const [bankOpenId,setBankOpenId] = useState<string | null>(null);
  const [facilityPeople,setFacilityPeople] = useState<FacilityPersonOption[]>([]);
  const [counterLabel,setCounterLabel] = useState("");
  const [counterOpen,setCounterOpen] = useState(false);
  const [facilityName,setFacilityName] = useState("");
  const [facilityNumber,setFacilityNumber] = useState("");
  const [facilityOpen,setFacilityOpen] = useState(false);
  const [loadingOptions,setLoadingOptions] = useState(true);
  const [loadingFacilities,setLoadingFacilities] = useState(false);
  const [saving,setSaving] = useState(false);
  const [error,setError] = useState("");
  const [message,setMessage] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    Promise.all([
      fetch("/api/bayegani/counters",{cache:"no-store",signal:controller.signal}).then(r=>r.json()),
      fetch("/api/banks",{cache:"no-store",signal:controller.signal}).then(r=>r.json())
    ]).then(([counterResult,bankResult]) => {
      if (!counterResult.success) throw new Error(counterResult.error || "دریافت باجه‌ها ناموفق بود.");
      if (!bankResult.success) throw new Error(bankResult.error || "دریافت بانک‌ها ناموفق بود.");
      setCounters(counterResult.counters || []);
      setBanks(bankResult.banks || []);
    }).catch(e => { if(!controller.signal.aborted) setError(e instanceof Error ? e.message : "دریافت اطلاعات اولیه ناموفق بود."); })
      .finally(() => { if(!controller.signal.aborted) setLoadingOptions(false); });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const query = facilityName.trim();
    if (query.length < 2) { setFacilityPeople([]); return; }
    const controller = new AbortController();
    const timeout = window.setTimeout(async () => {
      setLoadingFacilities(true);
      try {
        const response = await fetch(`/api/debt-discounting-facilities/search?q=${encodeURIComponent(query)}`,{cache:"no-store",signal:controller.signal});
        const result = await response.json();
        if(!response.ok || !result.success) throw new Error(result.error || "جست‌وجوی تسهیلات ناموفق بود.");
        setFacilityPeople(result.people || []);
      } catch(e) {
        if(!controller.signal.aborted) setError(e instanceof Error ? e.message : "جست‌وجوی تسهیلات ناموفق بود.");
      } finally { if(!controller.signal.aborted) setLoadingFacilities(false); }
    },250);
    return () => { window.clearTimeout(timeout); controller.abort(); };
  },[facilityName]);

  const base = { year:numberValue(baseYear), month:numberValue(baseMonth), day:numberValue(baseDay) };
  const baseValid = base.year >= 1300 && base.month >= 1 && base.month <= 12 && base.day >= 1 && base.day <= monthDays(base.year,base.month);
  const totalAmount = rows.reduce((sum,row)=>sum + numberValue(row.amount),0);
  const maxAmountValue = numberValue(maxAmount);
  const totalViolation = maxAmountValue > 0 && totalAmount > maxAmountValue;
  const duplicate = rows.some((row,index)=>row.checkNumber.trim() && rows.findIndex(other=>other.checkNumber.trim()===row.checkNumber.trim())!==index);
  const pendingRows = rows.filter(row=>!row.saved);
  const validPending = pendingRows.filter(row=>row.valid && !row.violation && row.checkNumber.trim() && row.serial.trim() && row.bankCode && row.accountNumber.trim());
  const filteredCounters = counters.filter(counter => {
    const query = counterLabel.trim().toLocaleLowerCase();
    return !query || `${counter.code} ${counter.name}`.toLocaleLowerCase().includes(query)
      || `${counter.code}-${counter.name}`.toLocaleLowerCase().includes(query);
  });
  const canSaveAll = !saving && !!counterLabel && !!facilityNumber && pendingRows.length > 0 && validPending.length === pendingRows.length && !duplicate && !totalViolation && !pendingRows.some(row=>row.violation);

  function recalculate(source: CheckRow[], settings = {baseDay,baseMonth,baseYear,profitRate}) {
    const b = {year:numberValue(settings.baseYear),month:numberValue(settings.baseMonth),day:numberValue(settings.baseDay)};
    const okBase = b.year >= 1300 && b.month>=1 && b.month<=12 && b.day>=1 && b.day<=monthDays(b.year,b.month);
    return source.map(row=>{
      const year=numberValue(row.year), month=numberValue(row.month), day=numberValue(row.day), amount=numberValue(row.amount);
      const validDate = year>=1300 && month>=1 && month<=12 && day>=1 && day<=monthDays(year,month);
      if(!okBase || !validDate || amount<=0) return {...row,valid:false,days:null,deduction:0,payment:0,violation:false};
      const days=jalaliDayNumber(year,month,day)-jalaliDayNumber(b.year,b.month,b.day)-1;
      if(days<0) return {...row,valid:false,days, deduction:0,payment:0,violation:false};
      const daily=(Number(settings.profitRate)||0)/100/365, rt=daily*days;
      const deduction=amount*(rt/(1+rt)), payment=amount/(1+rt);
      return {...row,valid:true,days,deduction,payment,violation:false};
    });
  }
  function updateSettings(change: Partial<{baseDay:string;baseMonth:string;baseYear:string;profitRate:string}>) {
    const settings={baseDay,baseMonth,baseYear,profitRate,...change};
    setBaseDay(settings.baseDay); setBaseMonth(settings.baseMonth); setBaseYear(settings.baseYear);
    setProfitRate(settings.profitRate);
    setRows(current=>recalculate(current,settings));
  }
  function updateRow(id:string,patch:Partial<CheckRow>) {
    setRows(current=>recalculate(current.map(row=>row.id===id ? {...row,...patch} : row)));
  }
  function exportTxt() {
    const lines = rows.filter(row => row.checkNumber.trim()).map(row => {
      const year = numberValue(row.year), month = numberValue(row.month), day = numberValue(row.day);
      const date = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
      const nextDate = addOneDayToJalaliDate(year, month, day);
      const cells = [
        row.checkNumber || "0",
        String(numberValue(row.amount)),
        row.serial || "0",
        date,
        "L",
        "0",
        nextDate,
        "0",
        "0",
        "17",
        "8881",
        "TRUE",
        row.accountNumber || "0",
        row.serial || "0",
      ];
      return cells.join(",");
    });
    if (!lines.length) return;
    downloadText(lines.join("\r\n") + "\r\n", "تنزیل_چک.txt");
  }
  function importTxt() {
    const picker=document.createElement("input");
    picker.type="file"; picker.accept=".txt,text/plain";
    picker.onchange=()=>{
      const file=picker.files?.[0]; if(!file) return;
      const reader=new FileReader();
      reader.onload=()=>{
        const imported=(String(reader.result||"")).replace(/^\uFEFF/,"").split(/\r?\n/).flatMap(line=>{
          const parts=line.trim().split(",");
          if(parts.length<14) return [];
          const date=(parts[3]||"").trim().replace(/\//g,"-").split("-");
          if(date.length!==3) return [];
          return [{
            id:newId(),checkNumber:(parts[0]||"").trim(),amount:formatAmount(parts[1]||""),
            day:date[2],month:date[1],year:date[0],serial:(parts[2]||"").trim(),
            bankCode:(parts[9]||"").trim(),bankSearch:"",branchCode:(parts[10]||"").trim(),
            accountNumber:(parts[12]||"").trim(),saved:false,
            days:null,deduction:0,payment:0,valid:false,violation:false
          } satisfies CheckRow];
        });
        if(imported.length) {
          setRows(current=>recalculate([...current.filter(row=>row.checkNumber||row.serial||numberValue(row.amount)!==100000000),...imported]));
          setMessage(`${imported.length.toLocaleString("fa-IR")} چک از فایل متنی بارگذاری شد.`);
          setError("");
        } else setError("هیچ ردیف معتبر در فایل متنی پیدا نشد.");
      };
      reader.readAsText(file,"UTF-8");
    };
    picker.click();
  }


  function startNewCustomer() {
    if (saving) return;
    setBaseDay(String(initialDate.day));
    setBaseMonth(String(initialDate.month));
    setBaseYear(String(initialDate.year));
    setProfitRate("23");
    setMaxAmount("5,000,000,000");
    setRows([blankRow(initialDate)]);
    setBankOpenId(null);
    setCounterLabel("");
    setCounterOpen(false);
    setFacilityName("");
    setFacilityNumber("");
    setFacilityOpen(false);
    setFacilityPeople([]);
    setError("");
    setMessage("");
  }

  async function saveAllRows() {
    if(!counterLabel || !facilityNumber) { setError("ابتدا کدباجه و کد تسهیلات را انتخاب کنید."); return; }
    if(duplicate || totalViolation || pendingRows.some(row=>row.violation)) { setError("شماره چک تکراری یا محدودیت مبلغ/تاریخ وجود دارد؛ ابتدا آن را اصلاح کنید."); return; }
    if(!pendingRows.length) { setError("چکی برای ذخیره وجود ندارد."); return; }
    if(validPending.length !== pendingRows.length) { setError("اطلاعات همه چک‌ها، از جمله شماره حساب، باید کامل و تاریخ آن‌ها در محدوده مجاز باشد."); return; }
    setSaving(true); setError(""); setMessage("");
    try {
      const response=await fetch("/api/debt-documents/checks",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({
        mode:"discount-calculator",counterLabel,facilityNumber,facilityName:facilityName.trim(),baseDate:`${base.year}-${String(base.month).padStart(2,"0")}-${String(base.day).padStart(2,"0")}`,
        records:validPending.map(row=>({
          checkNumber:row.checkNumber,amount:String(numberValue(row.amount)),day:numberValue(row.day),month:numberValue(row.month),year:numberValue(row.year),
          serial:row.serial,bankCode:row.bankCode,bankName:banks.find(b=>b.bankId===row.bankCode)?.name || "",
          branchCode:row.branchCode,accountNumber:row.accountNumber,days:row.days,deduction:Math.floor(row.deduction),payment:Math.floor(row.payment)
        }))
      })});
      const result=(await response.json()) as ApiResult;
      if(!response.ok || !result.success) throw new Error(result.error || "ذخیره چک‌ها ناموفق بود.");
      const savedCount=result.createdCount || 0;
      if (result.textContent) downloadText(result.textContent, result.textFileName || "تنزیل_چک.txt");
      const duplicateNumbers=new Set(result.duplicateCheckNumbers||[]);
      setRows(current=>current.map(row=>!row.saved && validPending.some(saved=>saved.id===row.id) && !duplicateNumbers.has(row.checkNumber) ? {...row,saved:true} : row));
      const duplicates=result.duplicateCheckNumbers?.length ? ` شماره‌های تکراری رد شدند: ${result.duplicateCheckNumbers.join("، ")}.` : "";
      setMessage(`${savedCount.toLocaleString("fa-IR")} چک در پایگاه داده ذخیره شد.${duplicates}`);
    } catch(e) { setError(e instanceof Error ? e.message : "ذخیره چک‌ها ناموفق بود."); }
    finally { setSaving(false); }
  }

  const amountViolation = totalViolation;
  return (
    <div dir="rtl" className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <p className="text-sm font-medium text-indigo-700">خرید دین</p>
          <h1 className="mt-1 text-2xl font-extrabold text-slate-900">تنزیل چک (خرید دین)</h1>
          <p className="mt-2 text-sm text-slate-500">محاسبه مبلغ کسرشده و مبلغ پرداختی؛ ذخیره در پایگاه داده فقط با انتخاب چک‌ها انجام می‌شود.</p>
        </div>
        <Link href="/dashboard/debt-documents" className="inline-flex items-center justify-center rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50">مشاهده فهرست اسناد</Link>
      </div>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-4">
          <h2 className="font-bold text-slate-900">اطلاعات تسهیلات و تنظیمات محاسبه</h2>
          <p className="mt-1 text-xs text-slate-500">نام شخص، شماره تسهیلات و کدباجه را انتخاب کنید و سپس تنظیمات محاسبه را وارد کنید.</p>
        </div>
        <div className="grid gap-5 md:grid-cols-2">
          <div>
            <label htmlFor="facility-person" className="mb-2 block text-sm font-semibold text-slate-700">نام شخص</label>
            <div className="relative">
              <input id="facility-person" role="combobox" aria-autocomplete="list" aria-expanded={facilityOpen} aria-controls="check-calculator-facility-options" value={facilityName}
                onFocus={() => setFacilityOpen(true)}
                onChange={event => { setFacilityName(event.target.value); setFacilityNumber(""); setFacilityOpen(true); }}
                onKeyDown={event => {
                  if (event.key === "Escape") setFacilityOpen(false);
                  if (event.key === "Enter" && facilityOpen) {
                    const first = facilityPeople.find(person => person.name.toLocaleLowerCase().includes(facilityName.trim().toLocaleLowerCase()));
                    if (first) { event.preventDefault(); setFacilityName(first.name); setFacilityNumber(first.facilityNumbers.length === 1 ? first.facilityNumbers[0] : ""); setFacilityOpen(false); }
                  }
                }}
                disabled={loadingOptions} placeholder="نام شخص را جست‌وجو کنید..." autoComplete="off"
                className="w-full rounded-xl border border-slate-300 px-4 py-3 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500"
              />
              {facilityOpen && facilityName.trim().length >= 2 && !loadingOptions && (
                <div id="check-calculator-facility-options" role="listbox" className="absolute inset-x-0 top-full z-50 mt-1 max-h-60 overflow-y-auto rounded-xl border border-slate-200 bg-white p-1 shadow-xl">
                  {loadingFacilities ? <p className="px-3 py-4 text-center text-sm text-slate-500">در حال جست‌وجو...</p> :
                    facilityPeople.filter(person => person.name.toLocaleLowerCase().includes(facilityName.trim().toLocaleLowerCase())).length ? (
                      facilityPeople.filter(person => person.name.toLocaleLowerCase().includes(facilityName.trim().toLocaleLowerCase())).slice(0, 50).map(person => (
                        <button key={person.name} type="button" role="option" aria-selected={facilityName.trim() === person.name} onMouseDown={event => event.preventDefault()} onClick={() => { setFacilityName(person.name); setFacilityNumber(person.facilityNumbers.length === 1 ? person.facilityNumbers[0] : ""); setFacilityOpen(false); }} className="flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-right text-sm text-slate-700 transition hover:bg-blue-50 focus:bg-blue-50 focus:outline-none">
                          <span className="font-medium">{person.name}</span>{facilityName.trim() === person.name && <span className="text-xs text-blue-600">انتخاب‌شده</span>}
                        </button>
                      ))
                    ) : <p className="px-3 py-4 text-center text-sm text-slate-500">موردی پیدا نشد.</p>}
                </div>
              )}
            </div>
            <p className="mt-1 text-xs text-slate-500">{loadingFacilities ? "در حال جست‌وجو..." : facilityName.trim().length < 2 ? "برای جست‌وجو حداقل دو حرف وارد کنید." : facilityPeople.some(person => person.name === facilityName.trim()) ? "نام شخص انتخاب شد." : "نام شخص را از فهرست پیشنهادها انتخاب کنید."}</p>
          </div>
          <div>
            <label htmlFor="check-calculator-facility-number" className="mb-2 block text-sm font-semibold text-slate-700">انتخاب شماره تسهیلات</label>
            <select id="check-calculator-facility-number" required value={facilityNumber} onChange={event => setFacilityNumber(event.target.value)}
              disabled={loadingOptions || !facilityPeople.some(person => person.name === facilityName.trim()) || !(facilityPeople.find(person => person.name === facilityName.trim())?.facilityNumbers.length)}
              className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500">
              <option value="">{facilityPeople.some(person => person.name === facilityName.trim()) ? "شماره تسهیلات را انتخاب کنید" : "ابتدا نام شخص را انتخاب کنید"}</option>
              {facilityPeople.find(person => person.name === facilityName.trim())?.facilityNumbers.map(number => <option key={number} value={number}>{number}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="check-calculator-counter" className="mb-2 block text-sm font-semibold text-slate-700">کدباجه - نام باجه</label>
            <div className="relative">
              <input id="check-calculator-counter" role="combobox" aria-autocomplete="list" aria-expanded={counterOpen} aria-controls="check-calculator-counter-options" value={counterLabel}
                onFocus={() => setCounterOpen(true)}
                onChange={event => { setCounterLabel(event.target.value); setCounterOpen(true); }}
                onKeyDown={event => {
                  if (event.key === "Escape") setCounterOpen(false);
                  if (event.key === "Enter" && counterOpen) {
                    const first = filteredCounters[0];
                    if (first) { event.preventDefault(); setCounterLabel(`${first.code}-${first.name}`); setCounterOpen(false); }
                  }
                }}
                disabled={loadingOptions} placeholder="کد یا نام باجه را جستجو کنید..." autoComplete="off"
                className="w-full rounded-xl border border-slate-300 px-4 py-3 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500"
              />
              {counterOpen && !loadingOptions && (
                <div id="check-calculator-counter-options" role="listbox" className="absolute inset-x-0 top-full z-50 mt-1 max-h-60 overflow-y-auto rounded-xl border border-slate-200 bg-white p-1 shadow-xl">
                  {counters.length === 0 ? <p className="px-3 py-4 text-center text-sm text-slate-500">هیچ باجه‌ای در فهرست ثبت نشده است.</p> :
                    filteredCounters.length === 0 ? <p className="px-3 py-4 text-center text-sm text-slate-500">موردی پیدا نشد.</p> :
                    filteredCounters.slice(0, 50).map(counter => (
                      <button key={counter.id} type="button" role="option" aria-selected={counterLabel === `${counter.code}-${counter.name}`} onMouseDown={event => event.preventDefault()} onClick={() => { setCounterLabel(`${counter.code}-${counter.name}`); setCounterOpen(false); }} className="w-full rounded-lg px-3 py-2.5 text-right text-sm text-slate-700 transition hover:bg-blue-50 focus:bg-blue-50 focus:outline-none">
                        {counter.code}-{counter.name}
                      </button>
                    ))}
                </div>
              )}
            </div>
          </div>
          <div>
            <label htmlFor="calculation-base-date" className="mb-2 block text-sm font-semibold text-slate-700">تاریخ مبنا محاسبه</label>
            <PersianDatePicker value={baseYear + "/" + String(numberValue(baseMonth)).padStart(2,"0") + "/" + String(numberValue(baseDay)).padStart(2,"0")}
              onChange={value => { const parts = value.split("/"); if (parts.length === 3) updateSettings({baseYear:parts[0],baseMonth:String(Number(parts[1])),baseDay:String(Number(parts[2]))}); else updateSettings({baseYear:"",baseMonth:"",baseDay:""}); }}
              className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-right outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100" placeholder="انتخاب تاریخ مبنا" inputId="calculation-base-date" aria-label="تاریخ مبنا محاسبه" />
          </div>
          <div>
            <label htmlFor="check-profit-rate" className="mb-2 block text-sm font-semibold text-slate-700">درصد سود سالانه (٪)</label>
            <input id="check-profit-rate" className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-right outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100" type="number" min="0" step="0.001" value={profitRate} onChange={event => updateSettings({profitRate:event.target.value})}/>
          </div>
          <div>
            <label htmlFor="check-max-amount" className="mb-2 block text-sm font-semibold text-slate-700">حداکثر جمع مبلغ چک (ریال)</label>
            <input id="check-max-amount" className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-right outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100" inputMode="numeric" value={maxAmount} onChange={event => setMaxAmount(formatAmount(event.target.value))}/>
          </div>
        </div>
        {!baseValid && <p className="mt-3 text-sm text-red-600">تاریخ مبنا معتبر نیست.</p>}
      </section>

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-col justify-between gap-3 border-b border-slate-200 p-5 sm:flex-row sm:items-center">
          <div><h2 className="text-lg font-bold text-slate-900">فهرست چک‌ها</h2><p className="mt-1 text-xs text-slate-500">برای افزودن ردیف جدید، دکمه + در ستون وضعیت را بزنید. ردیف‌ها فقط با دکمه ذخیره همه چک‌ها در پایگاه داده ثبت می‌شوند.</p></div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={startNewCustomer} disabled={saving} className="rounded-xl border border-amber-300 bg-white px-4 py-2.5 text-sm font-semibold text-amber-700 hover:bg-amber-50 disabled:cursor-not-allowed disabled:opacity-50">شروع ثبت برای مشتری جدید</button>
            <button type="button" onClick={importTxt} className="rounded-xl bg-cyan-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-cyan-800">ورود از TXT</button>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-[1340px] w-full border-collapse text-center text-sm">
            <thead className="bg-slate-50 text-slate-700"><tr>{["","ردیف","شماره چک","مبلغ چک (ریال)","روز","ماه","سال","سری چک","بانک (کد - نام)","شماره حساب","تعداد روز","مبلغ کسرشده","مبلغ پرداختی","عملیات"].map(h=><th key={h} className="whitespace-nowrap border-b border-slate-200 px-4 py-3 font-semibold">{h}</th>)}</tr></thead>
            <tbody>
              {rows.map((row,index)=><tr key={row.id} className={`${row.violation?"bg-red-50":index%2?"bg-slate-50":"bg-white"} border-b border-slate-100 transition-colors hover:bg-slate-100/70`}>
                <td className="px-2 py-2">
                  {row.saved
                    ? <span className="text-xs font-semibold text-teal-700">ذخیره شد</span>
                    : <button type="button" onClick={()=>setRows(current=>recalculate([...current,blankRow(base)]))} disabled={saving} aria-label="افزودن ردیف جدید" title="افزودن ردیف جدید" className="inline-flex items-center justify-center rounded-lg bg-green-600 p-2.5 text-white hover:bg-green-700 disabled:cursor-not-allowed disabled:bg-slate-300">
                        <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 5v14M5 12h14"/></svg>
                      </button>}
                </td>
                <td className="px-2 py-2">{(index+1).toLocaleString("fa-IR")}</td>
                <td className="px-1 py-2"><input className={inputClass} value={row.checkNumber} disabled={row.saved} onChange={e=>updateRow(row.id,{checkNumber:e.target.value})}/></td>
                <td className="px-1 py-2"><input className={inputClass} inputMode="numeric" value={row.amount} disabled={row.saved} onChange={e=>updateRow(row.id,{amount:formatAmount(e.target.value)})}/></td>
                <td className="px-1 py-2"><input className={inputClass} type="number" min="1" max="31" value={row.day} disabled={row.saved} onChange={e=>updateRow(row.id,{day:e.target.value})}/></td>
                <td className="px-1 py-2"><input className={inputClass} type="number" min="1" max="12" value={row.month} disabled={row.saved} onChange={e=>updateRow(row.id,{month:e.target.value})}/></td>
                <td className="px-1 py-2"><input className={inputClass} type="number" min="1300" max="1500" value={row.year} disabled={row.saved} onChange={e=>updateRow(row.id,{year:e.target.value})}/></td>
                <td className="px-1 py-2"><input className={inputClass} value={row.serial} disabled={row.saved} onChange={e=>updateRow(row.id,{serial:e.target.value})}/></td>
                <td className="relative min-w-[230px] px-1 py-2">
                  <input className={inputClass+" text-right"} value={row.bankSearch || (banks.find(b=>b.bankId===row.bankCode) ? banks.find(b=>b.bankId===row.bankCode)!.bankId+" - "+banks.find(b=>b.bankId===row.bankCode)!.name : "")} placeholder="جست‌وجوی کد یا نام بانک" autoComplete="off" disabled={row.saved||loadingOptions} onFocus={()=>setBankOpenId(row.id)} onChange={e=>{updateRow(row.id,{bankCode:"",bankSearch:e.target.value});setBankOpenId(row.id);}} onKeyDown={e=>{if(e.key==="Escape")setBankOpenId(null);if(e.key==="Enter"&&banks.filter(b=>(b.bankId+" "+b.name).toLocaleLowerCase().includes(row.bankSearch.toLocaleLowerCase()))[0]){e.preventDefault();const b=banks.filter(x=>(x.bankId+" "+x.name).toLocaleLowerCase().includes(row.bankSearch.toLocaleLowerCase()))[0];updateRow(row.id,{bankCode:b.bankId,bankSearch:b.bankId+" - "+b.name});setBankOpenId(null);}}}/>
                  {bankOpenId===row.id&&!row.saved&&<div className="absolute inset-x-1 top-full z-40 mt-1 max-h-56 overflow-y-auto rounded-xl border border-slate-200 bg-white p-1 text-right shadow-xl">
                    {banks.filter(b=>!row.bankSearch.trim()||(b.bankId+" "+b.name).toLocaleLowerCase().includes(row.bankSearch.toLocaleLowerCase())).map(b=><button type="button" key={b.id} onMouseDown={e=>e.preventDefault()} onClick={()=>{updateRow(row.id,{bankCode:b.bankId,bankSearch:b.bankId+" - "+b.name});setBankOpenId(null);}} className="block w-full rounded-lg px-3 py-2 text-right text-sm text-slate-700 hover:bg-indigo-50">{b.bankId} - {b.name}</button>)}
                    {!banks.length&&<p className="p-2 text-xs text-slate-500">فهرست بانک‌ها در دسترس نیست.</p>}
                    {banks.length>0&&row.bankSearch.trim()&&!banks.some(b=>(b.bankId+" "+b.name).toLocaleLowerCase().includes(row.bankSearch.toLocaleLowerCase()))&&<p className="p-2 text-xs text-slate-500">بانکی یافت نشد.</p>}
                  </div>}
                </td>
                <td className="px-1 py-2"><input className={inputClass} value={row.accountNumber} disabled={row.saved} onChange={e=>updateRow(row.id,{accountNumber:e.target.value})}/></td>
                <td className="whitespace-nowrap px-2 py-2">{row.days===null?"—":row.days.toLocaleString("fa-IR")}</td>
                <td className="whitespace-nowrap px-2 py-2 font-semibold">{row.valid?Math.floor(row.deduction).toLocaleString("fa-IR"):"—"}</td>
                <td className="whitespace-nowrap px-2 py-2 font-semibold">{row.valid?Math.floor(row.payment).toLocaleString("fa-IR"):"—"}</td>
                <td className="px-2 py-2"><button type="button" disabled={row.saved||saving} onClick={()=>setRows(current=>current.filter(r=>r.id!==row.id))} className="rounded-lg bg-red-50 px-3 py-2 font-semibold text-red-700 hover:bg-red-100 disabled:opacity-40">حذف</button></td>
              </tr>)}
            </tbody>
            <tfoot className="bg-slate-50 font-bold text-slate-800"><tr><td colSpan={3} className="px-3 py-3">جمع کل</td><td className="px-3 py-3">{totalAmount.toLocaleString("fa-IR")}</td><td colSpan={7}></td><td className="px-3 py-3">{Math.floor(rows.reduce((s,r)=>s+r.deduction,0)).toLocaleString("fa-IR")}</td><td className="px-3 py-3">{Math.floor(rows.reduce((s,r)=>s+r.payment,0)).toLocaleString("fa-IR")}</td><td></td></tr></tfoot>
          </table>
        </div>
        <div className="space-y-1 border-t border-slate-200 p-4 text-sm">
          <p className="text-slate-700">جمع مبلغ چک‌ها: <strong>{totalAmount.toLocaleString("fa-IR")} ریال</strong>{maxAmountValue>0&&<> | حداکثر مجاز: {maxAmountValue.toLocaleString("fa-IR")} ریال | باقی‌مانده: {Math.max(0,maxAmountValue-totalAmount).toLocaleString("fa-IR")} ریال</>}</p>
          {(duplicate||amountViolation||rows.some(r=>r.violation))&&<p className="text-red-600">{duplicate?"شماره چک تکراری وجود دارد. ":""}{amountViolation?"جمع مبلغ چک‌ها از سقف مجاز بیشتر است. ":""}</p>}
          <p className="text-slate-500">تعداد چک‌های در انتظار ذخیره: {pendingRows.length.toLocaleString("fa-IR")} | تعداد ذخیره‌شده: {rows.filter(r=>r.saved).length.toLocaleString("fa-IR")}</p>
        </div>
        <div className="flex flex-col-reverse gap-3 border-t border-slate-100 bg-slate-50 p-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-slate-500">خروجی TXT شامل تمام ردیف‌های جدول است؛ برای ثبت اطلاعات در پایگاه داده از دکمه ذخیره همه چک‌ها استفاده کنید.</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={exportTxt} disabled={!rows.length} className="rounded-lg border border-violet-300 bg-white px-4 py-2.5 text-sm font-semibold text-violet-700 hover:bg-violet-50 disabled:cursor-not-allowed disabled:opacity-40">خروجی TXT</button>
            <button type="button" onClick={saveAllRows} disabled={!canSaveAll} className="rounded-lg bg-green-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-green-700 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-500 disabled:shadow-none">{saving?"در حال ذخیره...":`ذخیره همه چک‌ها (${pendingRows.length})`}</button>
          </div>
        </div>
      </section>
      {error&&<div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</div>}
      {message&&<div role="status" className="rounded-xl border border-green-200 bg-green-50 p-3 text-sm text-green-700">{message}</div>}
    </div>
  );
}
