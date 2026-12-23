"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";

type DebtCheck = {
  id: number;
  createdAt: string | null;
  counterLabel: string;
  facilityNumber: string;
  customerNumber: string | null;
  serial: string | null;
  checkNumber: string | null;
  checkStatus: string | null;
  domesticForeign: string | null;
  dueDate: string | null;
  paidAmount: string | null;
  unpaidAmount: string | null;
  embeddedProfit: string | null;
  delayDays: string | null;
  delayPenalty: string | null;
  bankAgent: string | null;
  checkBranch: string | null;
  description: string | null;
  administrativeNumber: string | null;
  sourceFile: string | null;
  sheetName: string | null;
  sourceRow: number | null;
  rawData: Record<string, unknown> | null;
};

const editableFields: { key: keyof DebtCheck; label: string; type?: string; required?: boolean }[] = [
  { key: "counterLabel", label: "کدباجه - نام باجه", required: true },
  { key: "facilityNumber", label: "شماره تسهیلات", required: true },
  { key: "customerNumber", label: "شماره مشتری" },
  { key: "serial", label: "سریال سفته / چک" },
  { key: "checkNumber", label: "شماره چک" },
  { key: "administrativeNumber", label: "شماره انتظامی" },
  { key: "dueDate", label: "تاریخ سررسید" },
  { key: "paidAmount", label: "مبلغ چک / پرداخت‌شده" },
  { key: "unpaidAmount", label: "مبلغ پرداخت‌نشده" },
  { key: "embeddedProfit", label: "سود / کارمزد مستتر" },
  { key: "delayDays", label: "مدت تأخیر (روز)" },
  { key: "delayPenalty", label: "جریمه تأخیر" },
  { key: "bankAgent", label: "بانک عامل" },
  { key: "checkBranch", label: "شعبه چک" },
  { key: "domesticForeign", label: "چک داخلی یا خارجی" },
  { key: "description", label: "توضیحات" },
];

export default function DebtDocumentCheckEditPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [record, setRecord] = useState<DebtCheck | null>(null);
  const [form, setForm] = useState<Record<string, string>>({});
  const [checkStatus, setCheckStatus] = useState("درراه");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      setLoading(true);
      setError("");
      try {
        const response = await fetch(`/api/debt-documents/upload?recordId=${encodeURIComponent(id)}`, { cache: "no-store", signal: controller.signal });
        const result = await response.json();
        if (!response.ok || !result.success || !result.record) throw new Error(result.error || "دریافت اطلاعات چک ناموفق بود.");
        const loaded = result.record as DebtCheck;
        setRecord(loaded);
        const values: Record<string, string> = {};
        for (const field of editableFields) values[field.key] = String(loaded[field.key] ?? "");
        setForm(values);
        setCheckStatus(loaded.checkStatus || "درراه");
      } catch (loadError) {
        if (loadError instanceof Error && loadError.name === "AbortError") return;
        setError(loadError instanceof Error ? loadError.message : "خطا در دریافت اطلاعات چک.");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void load();
    return () => controller.abort();
  }, [id]);

  function updateField(key: string, value: string) {
    setForm((current) => ({ ...current, [key]: value }));
    setSuccess("");
  }

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!record) return;
    setSaving(true);
    setError("");
    setSuccess("");
    try {
      const response = await fetch("/api/debt-documents/upload", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: record.id, ...form, checkStatus }),
      });
      const result = await response.json();
      if (!response.ok || !result.success || !result.record) {
        throw new Error(result.error || "ذخیره تغییرات ناموفق بود.");
      }
      setRecord(result.record as DebtCheck);
      router.replace("/dashboard/debt-documents");
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "خطا در ذخیره تغییرات چک.");
    } finally {
      setSaving(false);
    }
  }

  async function deleteCheck() {
    if (!record || !window.confirm("آیا از حذف این چک مطمئن هستید؟ این عملیات قابل بازگشت نیست.")) return;
    setDeleting(true);
    setError("");
    try {
      const response = await fetch("/api/debt-documents/upload", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: record.id }),
      });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.error || "حذف چک ناموفق بود.");
      router.replace("/dashboard/debt-documents");
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : "خطا در حذف چک.");
      setDeleting(false);
    }
  }
  return (
    <main dir="rtl" className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">ویرایش چک</h1>
          <p className="mt-1 text-sm text-slate-500">ویرایش اطلاعات چک و ذخیره تغییرات در پایگاه داده</p>
        </div>
        <Link href="/dashboard/debt-documents" className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50">بازگشت به فهرست اسناد</Link>
      </header>

      {loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">در حال دریافت اطلاعات چک...</div>
      ) : error && !record ? (
        <p className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</p>
      ) : record ? (
        <form onSubmit={save} className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="border-b border-slate-100 p-5">
            <h2 className="font-bold text-slate-900">اطلاعات سند شماره {record.id.toLocaleString("fa-IR")}</h2>
            <p className="mt-1 text-sm text-slate-500">فایل مبدأ: {record.sourceFile || "—"} · شیت: {record.sheetName || "—"} · ردیف: {record.sourceRow ?? "—"}</p>
          </div>
          <div className="grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-3">
            {editableFields.map((field) => (
              <label key={field.key} className={field.key === "description" ? "space-y-1.5 sm:col-span-2 lg:col-span-3" : "space-y-1.5"}>
                <span className="block text-sm font-medium text-slate-700">{field.label}{field.required ? " *" : ""}</span>
                <input
                  type="text"
                  required={field.required}
                  value={form[field.key] ?? ""}
                  onChange={(event) => updateField(field.key, event.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                />
              </label>
            ))}
            <label className="space-y-1.5">
              <span className="block text-sm font-medium text-slate-700">وضعیت چک</span>
              <select value={checkStatus} onChange={(event) => { setCheckStatus(event.target.value); setSuccess(""); }} className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900">
                <option value="درراه">در راه</option>
                <option value="آزاد">آزاد</option>
                <option value="نقدشده">نقد شده</option>
              </select>
            </label>
          </div>
          {error && <p className="mx-5 mb-3 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}
          {success && <p className="mx-5 mb-3 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700">{success}</p>}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 bg-slate-50 p-5">
            <p className="text-xs text-slate-500">تاریخ و فایل مبدأ به‌صورت اطلاعات ثبت اولیه نگهداری می‌شوند.</p>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => router.push("/dashboard/debt-documents")} disabled={saving || deleting} className="min-w-32 rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50">انصراف</button>
              <button type="button" onClick={deleteCheck} disabled={deleting || saving} className="min-w-32 rounded-xl border border-red-600 bg-red-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:border-red-700 hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50">{deleting ? "در حال حذف..." : "حذف چک"}</button>
              <button type="submit" disabled={saving || deleting} className="min-w-32 rounded-xl border border-blue-600 bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:border-blue-700 hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50">{saving ? "در حال ذخیره..." : "ذخیره تغییرات"}</button>
            </div>
          </div>
        </form>
      ) : null}
    </main>
  );
}
