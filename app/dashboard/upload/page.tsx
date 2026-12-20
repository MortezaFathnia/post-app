"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import UploadLoadingOverlay from "@/components/UploadLoadingOverlay";

type UploadResponse = {
  success: boolean;
  contractDetailsId?: number;
  lastSerial?: string | null;
  error?: string;
  warning?: string | null;
};

export default function UploadPage() {
  const router = useRouter();

  const [file, setFile] = useState<File | null>(null);
  const [contractNumber, setContractNumber] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [lastSerial, setLastSerial] = useState<string | null>(null);
  const [uploadWarning, setUploadWarning] = useState("");
  const [uploadedContractId, setUploadedContractId] = useState<number | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setError("");
    setLastSerial(null);
    setUploadWarning("");
    setUploadedContractId(null);

    if (!contractNumber.trim()) {
      setError("شماره قرارداد الزامی است.");
      return;
    }

    if (!file) {
      setError("لطفاً فایل Excel را انتخاب کنید.");
      return;
    }

    setLoading(true);

    try {
      const formData = new FormData();

      formData.append("file", file);
      formData.append("contractNumber", contractNumber.trim());

      const response = await fetch("/api/upload", {
        method: "POST",
        body: formData,
      });

      const result =
        (await response.json()) as UploadResponse;

      if (!response.ok || !result.success || !result.contractDetailsId) {
        throw new Error(
          result.error || "خطا در ثبت قرارداد",
        );
      }

      // Show the import result first so the user can see any missing-field warning.
      // The button below opens the generated contract document/template list.
      setLastSerial(result.lastSerial ?? null);
      setUploadWarning(result.warning ?? "");
      setUploadedContractId(result.contractDetailsId);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "خطا در ثبت قرارداد",
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <UploadLoadingOverlay
        open={loading}
        title="در حال ثبت قرارداد..."
        description="فایل Excel در حال بارگذاری و اطلاعات قرارداد در حال ذخیره‌سازی است. لطفاً منتظر بمانید."
      />
      <div dir="rtl" className="min-h-screen">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900">
          ثبت قرارداد جدید
        </h1>

        <p className="mt-2 text-sm text-gray-500">
          فایل Excel را انتخاب کنید؛ اطلاعات از جدول اول صفحه DB استخراج و در قرارداد و بایگانی ثبت می‌شود.
        </p>
      </div>

      <div className="mx-auto max-w-3xl">
        <form
          onSubmit={handleSubmit}
          className="rounded-xl border bg-white p-6 shadow-sm"
        >
          <div className="space-y-6">
            {/* Contract Number */}
            <div>
              <label
                htmlFor="contractNumber"
                className="mb-2 block text-sm font-medium text-gray-700"
              >
                شماره قرارداد
                <span className="mr-1 text-red-500">*</span>
              </label>

              <input
                id="contractNumber"
                type="text"
                value={contractNumber}
                onChange={(event) =>
                  setContractNumber(event.target.value)
                }
                placeholder="شماره قرارداد را وارد کنید"
                className="w-full rounded-lg border border-gray-300 px-4 py-3 text-right outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                disabled={loading}
              />
            </div>

            {/* Excel */}
            <div>
              <label
                htmlFor="excelFile"
                className="mb-2 block text-sm font-medium text-gray-700"
              >
                فایل Excel
                <span className="mr-1 text-red-500">*</span>
              </label>

              <input
                id="excelFile"
                type="file"
                accept=".xlsx,.xls"
                onChange={(event) =>
                  setFile(event.target.files?.[0] ?? null)
                }
                disabled={loading}
                className="block w-full cursor-pointer rounded-lg border border-gray-300 bg-white text-sm text-gray-700 file:mr-4 file:rounded-r-lg file:border-0 file:border-l file:border-gray-300 file:bg-gray-50 file:px-4 file:py-3 file:text-sm file:font-medium"
              />

              <p className="mt-2 text-xs text-gray-500">
                فایل باید شامل برگه DB و جدول اول اطلاعات قرارداد باشد. شماره قرارداد را در کادر بالا وارد کنید.
              </p>

              {file && (
                <p className="mt-2 text-sm text-green-600">
                  فایل انتخاب‌شده: {file.name}
                </p>
              )}
            </div>


            {uploadedContractId !== null && (
              <div className="rounded-lg border border-green-200 bg-green-50 px-4 py-4 text-sm text-green-800">
                <p className="mb-3 font-semibold">اطلاعات جدول اول صفحه DB با موفقیت ثبت شد و قالب‌های قرارداد آماده مشاهده هستند.</p>
                {uploadWarning && (
                  <p className="mb-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-amber-800">
                    {uploadWarning}
                  </p>
                )}
                <label htmlFor="lastSerial" className="mb-2 block font-medium text-gray-700">
                  سریال
                </label>
                <input
                  id="lastSerial"
                  type="text"
                  value={lastSerial ?? ""}
                  readOnly
                  dir="ltr"
                  className="w-full rounded-lg border border-green-300 bg-white px-4 py-3 text-left font-bold text-gray-900"
                  placeholder="سریالی ثبت نشد"
                />
                <button
                  type="button"
                  onClick={() => router.push(`/template/${uploadedContractId}`)}
                  className="mt-3 rounded-lg bg-green-700 px-4 py-2 font-medium text-white transition hover:bg-green-800"
                >
                  مشاهده قرارداد
                </button>
              </div>
            )}

            {/* Error */}
            {error && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                {error}
              </div>
            )}

            {/* Submit */}
            <div className="flex items-center justify-end gap-3 border-t pt-6">
              <button
                type="button"
                onClick={() =>
                  router.push("/dashboard/contracts")
                }
                disabled={loading}
                className="rounded-lg border border-gray-300 px-5 py-3 text-sm font-medium text-gray-700 transition hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
              >
                انصراف
              </button>

              <button
                type="submit"
                disabled={loading}
                className="rounded-lg bg-blue-600 px-6 py-3 text-sm font-medium text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {loading
                  ? "در حال ثبت..."
                  : "ثبت قرارداد"}
              </button>
            </div>
          </div>
        </form>
      </div>
      </div>
    </>
  );
}