"use client";

import { useMemo, useState } from "react";

type DocumentItem = { id: string; title: string; description?: string | null };
type Props = { contractId: number; documents: DocumentItem[] };

function waitForFrame(frame: HTMLIFrameElement, timeoutMs = 30000): Promise<Document> {
  return new Promise((resolve, reject) => {
    const startedAt = Date.now();
    const check = () => {
      try {
        const preview = frame.contentDocument?.querySelector<HTMLIFrameElement>(".template-preview-frame");
        const document = preview?.contentDocument;
        if (document?.readyState === "complete" && document.body?.innerHTML.trim()) {
          resolve(document);
          return;
        }
      } catch {
        reject(new Error("بارگذاری یکی از اسناد امکان‌پذیر نبود."));
        return;
      }
      if (Date.now() - startedAt > timeoutMs) {
        reject(new Error("زمان بارگذاری یکی از اسناد به پایان رسید."));
        return;
      }
      window.setTimeout(check, 150);
    };
    frame.addEventListener("load", check, { once: true });
    check();
  });
}

function scopedStyles(document: Document): string {
  return Array.from(document.querySelectorAll("style"))
    .map((style) => style.textContent || "")
    .map((css) => css
      .replace(/html\s*,\s*body/gi, ".print-document")
      .replace(/\bhtml\s*,\s*body\b/gi, ".print-document")
      .replace(/\bhtml\b(?=\s*\{)/gi, ".print-document")
      .replace(/\bbody(?=[.#:\s>])/gi, ".print-document"))
    .join("\n");
}

export default function DocumentPrintPanel({ contractId, documents }: Props) {
  const [selected, setSelected] = useState<string[]>([]);
  const [printing, setPrinting] = useState(false);
  const [error, setError] = useState("");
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

    // Open synchronously in the click handler so popup protection does not block printing.
    const printWindow = window.open("", "_blank");
    if (!printWindow) {
      setError("مرورگر اجازه باز کردن پنجره چاپ را نداد. لطفاً پنجره‌های بازشو را فعال کنید.");
      return;
    }

    setPrinting(true);
    setError("");
    printWindow.document.open();
    printWindow.document.write("<!doctype html><html lang='fa' dir='rtl'><head><meta charset='utf-8'><title>چاپ اسناد قرارداد</title><style>@page{size:A4 portrait;margin:0}html,body{margin:0;padding:0;background:#fff}.print-document{position:relative;width:210mm;min-height:297mm;margin:0 auto;background:#fff;break-after:page;page-break-after:always}.print-document:last-child{break-after:auto;page-break-after:auto}.print-loading{padding:32px;text-align:center;font-family:Tahoma,Arial,sans-serif}@media print{.print-document{margin:0!important}}</style></head><body><p class='print-loading'>در حال آماده‌سازی اسناد انتخاب‌شده برای چاپ…</p></body></html>");
    printWindow.document.close();

    const frames: HTMLIFrameElement[] = [];
    try {
      const prepared: { className: string; html: string; styles: string }[] = [];
      for (const item of selectedDocuments) {
        const frame = window.document.createElement("iframe");
        frame.style.position = "fixed";
        frame.style.left = "-10000px";
        frame.style.top = "0";
        frame.style.width = "1200px";
        frame.style.height = "900px";
        frame.style.border = "0";
        frame.src = `/template/${contractId}/${encodeURIComponent(item.id)}`;
        frames.push(frame);
        window.document.body.appendChild(frame);
        const preview = await waitForFrame(frame);
        prepared.push({
          className: preview.body.className || "",
          html: preview.body.innerHTML,
          styles: scopedStyles(preview),
        });
      }

      const output = printWindow.document;
      prepared.forEach((item) => {
        const style = output.createElement("style");
        style.textContent = item.styles;
        output.head.appendChild(style);
      });
      output.body.replaceChildren();
      prepared.forEach((item) => {
        const section = output.createElement("section");
        section.className = `print-document ${item.className}`.trim();
        section.innerHTML = item.html;
        output.body.appendChild(section);
      });

      await Promise.all(Array.from(output.images).map((img) =>
        img.complete ? Promise.resolve() : new Promise<void>((resolve) => {
          img.addEventListener("load", () => resolve(), { once: true });
          img.addEventListener("error", () => resolve(), { once: true });
        }),
      ));
      if (output.fonts?.ready) await output.fonts.ready;
      printWindow.focus();
      window.setTimeout(() => printWindow.print(), 400);
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "آماده‌سازی اسناد برای چاپ ناموفق بود.";
      setError(message);
      printWindow.document.body.textContent = message;
    } finally {
      frames.forEach((frame) => frame.remove());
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
          {printing ? "آماده‌سازی برای چاپ…" : `چاپ اسناد انتخاب‌شده (${new Intl.NumberFormat("fa-IR").format(selectedDocuments.length)})`}
        </button>
      </div>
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
