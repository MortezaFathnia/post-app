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
          // The contract route builds its A4 pages asynchronously after fonts and images load.
          // Do not snapshot the iframe while its original, unpaginated contract is still in the DOM.
          const contractDocument = document.body.classList.contains("template-morabaha-contract")
            || Boolean(document.querySelector("body.template-morabaha-contract .document"));
          const contractRoot = document.querySelector("body.template-morabaha-contract .document");
          const paginationFinished = !contractDocument
            || (contractRoot?.dataset.paginationStatus === "complete"
              && Boolean(contractRoot.querySelector(".a4-page"))
              && !contractRoot.querySelector(".a4-page-builder-pending"));
          if (paginationFinished) {
            resolve(document);
            return;
          }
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


async function waitForPageAssets(page: Element): Promise<void> {
  const images = Array.from(page.querySelectorAll("img"));
  await Promise.all(images.map((image) => {
    if (image.complete) return Promise.resolve();
    return new Promise<void>((resolve) => {
      image.addEventListener("load", () => resolve(), { once: true });
      image.addEventListener("error", () => resolve(), { once: true });
    });
  }));
  if (page.ownerDocument.fonts?.ready) await page.ownerDocument.fonts.ready;
  await new Promise<void>((resolve) => requestAnimationFrame(() =>
    requestAnimationFrame(() => resolve()),
  ));
}

async function waitForPagesSequentially(document: Document): Promise<void> {
  const pages = Array.from(document.querySelectorAll(
    ".a4-page, .page, .morabaha-commitment-page",
  ));
  // Each page gets an independent promise; do not begin the next page until
  // the current page has completed its image/font/layout work.
  for (const page of pages) {
    await waitForPageAssets(page);
  }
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

  const [printProgress, setPrintProgress] = useState("");

  const printSelected = async () => {
    if (printing || selectedDocuments.length === 0) return;

    const printWindow = window.open("", "_blank");
    if (!printWindow) {
      setError("مرورگر اجازه باز کردن پنجره چاپ را نداد. لطفاً پنجره‌های بازشو را فعال کنید.");
      return;
    }

    setPrinting(true);
    setError("");
    setPrintProgress("در حال آماده‌سازی اسناد…");
    printWindow.document.open();
    printWindow.document.write(`<!doctype html><html lang="fa" dir="rtl"><head><meta charset="utf-8"><title>چاپ اسناد قرارداد</title><style>
      @page{size:A4 portrait;margin:0}
      html,body{margin:0;padding:0;width:210mm;background:#fff}
      body{direction:rtl}
      .print-document{display:block;width:210mm;margin:0;padding:0;background:#fff}
      .print-document+.print-document{break-before:page;page-break-before:always}
      /* Keep each generated contract A4 sheet in sequence without clipping its content. */
      .print-document .a4-page{
        box-sizing:border-box;width:210mm!important;height:297mm!important;min-height:297mm!important;
        max-height:none!important;margin:0!important;overflow:visible!important;
        break-after:page;page-break-after:always;box-shadow:none!important;
      }
      .print-document .a4-page-content{min-height:0!important;height:auto!important;overflow:visible!important}
      .print-document .a4-page:last-child{break-after:auto;page-break-after:auto}
      /* Other templates may naturally span multiple A4 sheets; never force them into one clipped sheet. */
      .print-document .page,.print-document .morabaha-commitment-page{
        box-sizing:border-box;width:210mm!important;min-height:297mm!important;height:auto!important;
        max-height:none!important;margin:0!important;overflow:visible!important;box-shadow:none!important;
      }
      .print-document .page{break-after:auto;page-break-after:auto}
      .print-document .morabaha-commitment-page{break-after:page;page-break-after:always}
      .print-document .morabaha-commitment-page:last-child{break-after:auto;page-break-after:auto}
      .print-loading{padding:32px;text-align:center;font-family:Tahoma,Arial,sans-serif}
      @media print{html,body{width:210mm}.print-document{width:210mm}}
    </style></head><body><p class="print-loading">در حال بارگذاری همه اسناد…</p></body></html>`);
    printWindow.document.close();

    const frames: HTMLIFrameElement[] = [];
    try {
      const prepared: { html: string; styles: string; bodyClass: string }[] = [];
      for (let index = 0; index < selectedDocuments.length; index += 1) {
        const item = selectedDocuments[index];
        setPrintProgress(`در حال بارگذاری سند ${index + 1} از ${selectedDocuments.length}: ${item.title}`);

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
        await waitForPagesSequentially(preview);
        prepared.push({ html: preview.body.innerHTML, styles: scopedStyles(preview), bodyClass: preview.body.className || "" });
        setPrintProgress(`بارگذاری سند ${index + 1} از ${selectedDocuments.length} انجام شد.`);
      }

      const output = printWindow.document;
      output.body.replaceChildren();
      prepared.forEach((item, index) => {
        const style = output.createElement("style");
        style.dataset.documentStyle = String(index);
        style.textContent = item.styles;
        output.head.appendChild(style);

        const section = output.createElement("section");
        section.className = `print-document ${item.bodyClass}`.trim();
        section.innerHTML = item.html;
        output.body.appendChild(section);
      });

      setPrintProgress("در حال تکمیل تصاویر، فونت‌ها و صفحه‌بندی…");
      await Promise.all(Array.from(output.images).map((img) =>
        img.complete ? Promise.resolve() : new Promise<void>((resolve) => {
          img.addEventListener("load", () => resolve(), { once: true });
          img.addEventListener("error", () => resolve(), { once: true });
        }),
      ));
      if (output.fonts?.ready) await output.fonts.ready;
      await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));

      setPrintProgress("همه اسناد آماده شدند؛ پنجره چاپ در حال نمایش است.");
      printWindow.focus();
      printWindow.print();
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "آماده‌سازی اسناد برای چاپ ناموفق بود.";
      setError(message);
      setPrintProgress("");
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
          {printing ? "در حال چاپ اسناد…" : `چاپ اسناد انتخاب‌شده (${new Intl.NumberFormat("fa-IR").format(selectedDocuments.length)})`}
        </button>
      </div>
      {printProgress ? <p aria-live="polite" className="px-5 py-3 text-sm text-blue-700">{printProgress}</p> : null}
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
