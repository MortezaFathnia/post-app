"use client";

import { useMemo, useState } from "react";

type DocumentItem = { id: string; title: string; description?: string | null };
type Props = { contractId: number; documents: DocumentItem[] };

export default function DocumentPrintPanel({ contractId, documents }: Props) {
  const [selected, setSelected] = useState<string[]>([]);
  const [printing, setPrinting] = useState(false);
  const [error, setError] = useState("");
  const [progress, setProgress] = useState("");
  const allSelected = documents.length > 0 && selected.length === documents.length;
  const selectedDocuments = useMemo(
    () => documents.filter((document) => selected.includes(document.id)),
    [documents, selected],
  );

  const toggleDocument = (id: string, checked: boolean) => {
    setSelected((current) => checked
      ? (current.includes(id) ? current : [...current, id])
      : current.filter((item) => item !== id));
    setError("");
  };

  const printSelected = async () => {
    if (printing || selectedDocuments.length === 0) return;

    setPrinting(true);
    setError("");
    setProgress("در حال تولید PDF اسناد انتخاب‌شده به ترتیب…");

    try {
      const response = await fetch("/api/templates/print-pdf", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contractId,
          documents: selectedDocuments.map(({ id }) => id),
        }),
      });

      if (!response.ok) {
        const payload = await response.json().catch(() => null);
        throw new Error(payload?.error || "تولید فایل PDF ناموفق بود.");
      }

      setProgress("PDF همه اسناد ساخته و با هم ادغام شد؛ در حال باز کردن فایل…");
      const pdfBlob = await response.blob();
      const pdfUrl = URL.createObjectURL(pdfBlob);
      const opened = window.open(pdfUrl, "_blank");
      if (!opened) {
        const link = window.document.createElement("a");
        link.href = pdfUrl;
        link.download = `contract-${contractId}-documents.pdf`;
        link.click();
      } else {
        opened.addEventListener("beforeunload", () => URL.revokeObjectURL(pdfUrl), { once: true });
      }
      setProgress("فایل PDF یکپارچه آماده است. از پنجره PDF فرمان چاپ را اجرا کنید.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "آماده‌سازی PDF ناموفق بود.");
      setProgress("");
    } finally {
      setPrinting(false);
    }
  };

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 bg-slate-50 px-5 py-4">
        <label className="inline-flex cursor-pointer items-center gap-2 text-sm font-bold text-slate-700">
          <input
            type="checkbox"
            checked={allSelected}
            onChange={(event) => {
              setSelected(event.target.checked ? documents.map((document) => document.id) : []);
              setError("");
              setProgress("");
            }}
            className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
          />
          انتخاب همه اسناد
        </label>
        <button
          type="button"
          onClick={printSelected}
          disabled={printing || selectedDocuments.length === 0}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {printing ? "در حال ساخت PDF…" : `ساخت PDF و چاپ اسناد انتخاب‌شده (${new Intl.NumberFormat("fa-IR").format(selectedDocuments.length)})`}
        </button>
      </div>
      {progress ? <p aria-live="polite" className="px-5 py-3 text-sm text-blue-700">{progress}</p> : null}
      {error ? <p role="alert" className="px-5 py-3 text-sm text-red-600">{error}</p> : null}
      <div className="overflow-x-auto">
        <table className="w-full min-w-[760px] text-right">
          <thead className="bg-white text-xs font-bold text-slate-500">
            <tr>
              <th className="w-14 px-5 py-4 text-center">چاپ</th>
              <th className="whitespace-nowrap px-5 py-4">ردیف</th>
              <th className="whitespace-nowrap px-5 py-4">عنوان سند</th>
              <th className="px-5 py-4">جزئیات</th>
              <th className="whitespace-nowrap px-5 py-4">عملیات</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {documents.map((document, index) => {
              const documentUrl = `/template/${contractId}/${document.id}`;
              return (
                <tr key={document.id} className="align-middle transition hover:bg-slate-50/80">
                  <td className="px-5 py-4 text-center">
                    <input
                      type="checkbox"
                      aria-label={`انتخاب ${document.title} برای چاپ`}
                      checked={selected.includes(document.id)}
                      onChange={(event) => toggleDocument(document.id, event.target.checked)}
                      className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                    />
                  </td>
                  <td className="px-5 py-4 text-sm font-semibold tabular-nums text-slate-500">
                    {new Intl.NumberFormat("fa-IR").format(index + 1)}
                  </td>
                  <td className="px-5 py-4">
                    <div className="flex items-center gap-3">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-lg text-blue-700" aria-hidden="true">
                        {document.id === "request" ? "▧" : document.id === "contract" ? "▤" : document.id === "approval" ? "▣" : "✎"}
                      </span>
                      <div>
                        <p className="font-bold text-slate-900">{document.title}</p>
                        <p className="mt-1 text-xs text-slate-400">سند {new Intl.NumberFormat("fa-IR").format(index + 1)}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-5 py-4 text-sm leading-6 text-slate-600">{document.description || "سند مرتبط با قرارداد"}</td>
                  <td className="px-5 py-4">
                    <div className="flex flex-wrap items-center gap-2">
                      <a href={documentUrl} className="inline-flex items-center justify-center rounded-lg bg-blue-600 px-3 py-2 text-xs font-bold text-white transition hover:bg-blue-700">مشاهده</a>
                      <a href={`${documentUrl}?action=pdf`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 transition hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-700">دانلود PDF</a>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
