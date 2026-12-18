"use client";

import { useMemo, useState } from "react";

type DocumentItem = { id: string; title: string; description?: string | null };
type Props = { contractId: number; documents: DocumentItem[] };

function waitForFrame(frame: HTMLIFrameElement, timeoutMs = 90000): Promise<Document> {
  return new Promise((resolve, reject) => {
    const startedAt = Date.now();
    const check = () => {
      try {
        const preview = frame.contentDocument?.querySelector<HTMLIFrameElement>(".template-preview-frame");
        const document = preview?.contentDocument;
        if (document?.readyState === "complete" && document.body?.innerHTML.trim()) {
          const isContract = document.body.classList.contains("template-morabaha-contract")
            || Boolean(document.querySelector("body.template-morabaha-contract .document"));
          const root = document.querySelector<HTMLElement>("body.template-morabaha-contract .document");
          const ready = !isContract || (root?.dataset.paginationStatus === "complete"
            && Boolean(root.querySelector(".a4-page"))
            && !root.querySelector(".a4-page-builder-pending"));
          if (ready) return resolve(document);
        }
      } catch {
        return reject(new Error("بارگذاری یکی از اسناد امکان‌پذیر نبود."));
      }
      if (Date.now() - startedAt > timeoutMs) return reject(new Error("زمان آماده‌سازی یکی از اسناد به پایان رسید."));
      window.setTimeout(check, 150);
    };
    frame.addEventListener("load", check, { once: true });
    check();
  });
}

async function waitForAssets(doc: Document) {
  await Promise.all(Array.from(doc.images).map((img) => img.complete
    ? Promise.resolve()
    : new Promise<void>((resolve) => {
      img.addEventListener("load", () => resolve(), { once: true });
      img.addEventListener("error", () => resolve(), { once: true });
    })));
  if (doc.fonts?.ready) await doc.fonts.ready;
  await new Promise<void>((resolve) => requestAnimationFrame(() =>
    requestAnimationFrame(() => resolve())));
}

function getDocumentPages(doc: Document): HTMLElement[] {
  const contractPages = Array.from(doc.querySelectorAll<HTMLElement>(".a4-page"));
  if (contractPages.length) return contractPages;
  const commitmentPages = Array.from(doc.querySelectorAll<HTMLElement>(".morabaha-commitment-page"));
  if (commitmentPages.length) return commitmentPages;
  const approvalPages = Array.from(doc.querySelectorAll<HTMLElement>(".page"));
  if (approvalPages.length) return approvalPages;
  return [doc.body];
}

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
    setProgress("در حال آماده‌سازی اسناد برای ارسال به چاپگر…");
    const sourceFrames: HTMLIFrameElement[] = [];
    let printFrame: HTMLIFrameElement | null = null;

    try {
      const loadedDocuments: Document[] = [];

      // Load and paginate every selected document before opening the print dialog.
      for (let index = 0; index < selectedDocuments.length; index += 1) {
        const item = selectedDocuments[index];
        setProgress(`در حال آماده‌سازی سند ${index + 1} از ${selectedDocuments.length}: ${item.title}`);

        const frame = window.document.createElement("iframe");
        frame.style.cssText = "position:fixed;left:-20000px;top:0;width:1200px;height:1600px;border:0;background:#fff";
        frame.src = `/template/${contractId}/${encodeURIComponent(item.id)}`;
        sourceFrames.push(frame);
        window.document.body.appendChild(frame);

        const sourceDoc = await waitForFrame(frame);
        await waitForAssets(sourceDoc);
        loadedDocuments.push(sourceDoc);
      }

      printFrame = window.document.createElement("iframe");
      printFrame.style.cssText = "position:fixed;left:-20000px;top:0;width:0;height:0;border:0";
      window.document.body.appendChild(printFrame);
      const printDoc = printFrame.contentDocument;
      if (!printDoc) throw new Error("ساخت صفحه چاپ امکان‌پذیر نبود.");

      printDoc.open();
      printDoc.write("<!doctype html><html><head><meta charset='utf-8'><base href='" + window.location.origin + "/'><title>چاپ اسناد</title></head><body></body></html>");
      printDoc.close();

      const head = printDoc.head;
      const body = printDoc.body;
      const styleKeys = new Set<string>();

      for (const sourceDoc of loadedDocuments) {
        sourceDoc.head.querySelectorAll<HTMLLinkElement | HTMLStyleElement>('link[rel="stylesheet"], style').forEach((styleNode) => {
          const key = styleNode.tagName === "LINK"
            ? (styleNode as HTMLLinkElement).href
            : styleNode.textContent || "";
          if (styleKeys.has(key)) return;
          styleKeys.add(key);
          head.appendChild(printDoc.importNode(styleNode, true));
        });

        sourceDoc.body.classList.forEach((className) => body.classList.add(className));
        const pages = getDocumentPages(sourceDoc);
        pages.forEach((page, pageIndex) => {
          const clone = printDoc.importNode(page, true) as HTMLElement;
          clone.style.breakAfter = "page";
          clone.style.pageBreakAfter = "always";
          clone.dataset.printPage = String(pageIndex + 1);
          body.appendChild(clone);
        });
      }

      const printStyle = printDoc.createElement("style");
      printStyle.textContent = `
        @page { size: A4 portrait; margin: 0; }
        @media print {
          html, body { margin: 0 !important; padding: 0 !important; background: #fff !important; }
          [data-print-page] { break-after: page !important; page-break-after: always !important; }
          [data-print-page]:last-child { break-after: auto !important; page-break-after: auto !important; }
          * { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
        }
      `;
      head.appendChild(printStyle);

      await Promise.all(Array.from(head.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]')).map((link) => {
        if (link.sheet) return Promise.resolve();
        return new Promise<void>((resolve) => {
          link.addEventListener("load", () => resolve(), { once: true });
          link.addEventListener("error", () => resolve(), { once: true });
          window.setTimeout(resolve, 15000);
        });
      }));
      await waitForAssets(printDoc);
      await new Promise<void>((resolve) => window.setTimeout(resolve, 400));
      setProgress("همه صفحات آماده‌اند؛ پنجره چاپ در حال باز شدن است…");
      printFrame.contentWindow?.focus();
      printFrame.contentWindow?.print();
      setProgress("فرمان چاپ ارسال شد. چاپگر را در پنجره بازشده انتخاب کنید.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "آماده‌سازی اسناد برای چاپ ناموفق بود.");
      setProgress("");
    } finally {
      sourceFrames.forEach((frame) => frame.remove());
      // Keep the print frame alive briefly so the browser can finish the print job.
      window.setTimeout(() => printFrame?.remove(), 60000);
      setPrinting(false);
    }
  };

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 bg-slate-50 px-5 py-4">
        <label className="inline-flex cursor-pointer items-center gap-2 text-sm font-bold text-slate-700">
          <input type="checkbox" checked={allSelected}
            onChange={(event) => {
              setSelected(event.target.checked ? documents.map((document) => document.id) : []);
              setError(""); setProgress("");
            }}
            className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500" />
          انتخاب همه اسناد
        </label>
        <button type="button" onClick={printSelected}
          disabled={printing || selectedDocuments.length === 0}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50">
          {printing ? "در حال آماده‌سازی چاپ…" : `چاپ اسناد انتخاب‌شده (${new Intl.NumberFormat("fa-IR").format(selectedDocuments.length)})`}
        </button>
      </div>
      {progress ? <p aria-live="polite" className="px-5 py-3 text-sm text-blue-700">{progress}</p> : null}
      {error ? <p role="alert" className="px-5 py-3 text-sm text-red-600">{error}</p> : null}
      <div className="overflow-x-auto">
        <table className="w-full min-w-[760px] text-right">
          <thead className="bg-white text-xs font-bold text-slate-500"><tr>
            <th className="w-14 px-5 py-4 text-center">چاپ</th><th className="whitespace-nowrap px-5 py-4">ردیف</th>
            <th className="whitespace-nowrap px-5 py-4">عنوان سند</th><th className="px-5 py-4">جزئیات</th>
            <th className="whitespace-nowrap px-5 py-4">عملیات</th>
          </tr></thead>
          <tbody className="divide-y divide-slate-100">
            {documents.map((document, index) => {
              const url = `/template/${contractId}/${document.id}`;
              return <tr key={document.id} className="align-middle transition hover:bg-slate-50/80">
                <td className="px-5 py-4 text-center"><input type="checkbox"
                  aria-label={`انتخاب ${document.title} برای چاپ`} checked={selected.includes(document.id)}
                  onChange={(event) => toggleDocument(document.id, event.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500" /></td>
                <td className="px-5 py-4 text-sm font-semibold tabular-nums text-slate-500">{new Intl.NumberFormat("fa-IR").format(index + 1)}</td>
                <td className="px-5 py-4"><div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-lg text-blue-700" aria-hidden="true">
                    {document.id === "request" ? "▧" : document.id === "contract" ? "▤" : document.id === "approval" ? "▣" : "✎"}
                  </span><div><p className="font-bold text-slate-900">{document.title}</p>
                    <p className="mt-1 text-xs text-slate-400">سند {new Intl.NumberFormat("fa-IR").format(index + 1)}</p></div>
                </div></td>
                <td className="px-5 py-4 text-sm leading-6 text-slate-600">{document.description || "سند مرتبط با قرارداد"}</td>
                <td className="px-5 py-4"><div className="flex flex-wrap items-center gap-2">
                  <a href={url} className="inline-flex items-center justify-center rounded-lg bg-blue-600 px-3 py-2 text-xs font-bold text-white transition hover:bg-blue-700">مشاهده</a>
                  <a href={`${url}?action=pdf`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 transition hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-700">دانلود PDF</a>
                </div></td>
              </tr>;
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
