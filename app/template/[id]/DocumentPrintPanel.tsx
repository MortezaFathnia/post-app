"use client";

import { useMemo, useState } from "react";
import html2canvas from "html2canvas";
import { jsPDF } from "jspdf";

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
    setProgress("در حال آماده‌سازی PDF اسناد…");
    const frames: HTMLIFrameElement[] = [];

    try {
      const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4", compress: true });
      let addedPage = false;

      for (let index = 0; index < selectedDocuments.length; index += 1) {
        const item = selectedDocuments[index];
        setProgress(`در حال آماده‌سازی سند ${index + 1} از ${selectedDocuments.length}: ${item.title}`);

        const frame = window.document.createElement("iframe");
        frame.style.cssText = "position:fixed;left:-20000px;top:0;width:1200px;height:1600px;border:0;background:#fff";
        frame.src = `/template/${contractId}/${encodeURIComponent(item.id)}`;
        frames.push(frame);
        window.document.body.appendChild(frame);

        const previewDoc = await waitForFrame(frame);
        const pages = getDocumentPages(previewDoc);

        // Render each physical page fully before moving to the next page/document.
        for (let pageIndex = 0; pageIndex < pages.length; pageIndex += 1) {
          const page = pages[pageIndex];
          await waitForAssets(previewDoc);
          const canvas = await html2canvas(page, {
            scale: 2,
            useCORS: true,
            backgroundColor: "#ffffff",
            logging: false,
            windowWidth: 1200,
          });
          const image = canvas.toDataURL("image/jpeg", 0.96);
          if (addedPage) pdf.addPage("a4", "portrait");
          pdf.addImage(image, "JPEG", 0, 0, 210, 297, undefined, "FAST");
          addedPage = true;
          canvas.width = 0;
          canvas.height = 0;
          setProgress(`سند ${index + 1} از ${selectedDocuments.length}، صفحه ${pageIndex + 1} از ${pages.length} آماده شد.`);
        }
        frame.remove();
      }

      if (!addedPage) throw new Error("هیچ صفحه‌ای برای تولید PDF پیدا نشد.");
      setProgress("همه صفحات آماده شدند؛ در حال باز کردن PDF یکپارچه…");
      const blob = pdf.output("blob");
      const url = URL.createObjectURL(blob);
      const opened = window.open(url, "_blank");
      if (!opened) {
        const link = window.document.createElement("a");
        link.href = url;
        link.download = `contract-${contractId}-documents.pdf`;
        link.click();
      } else {
        window.setTimeout(() => URL.revokeObjectURL(url), 60000);
      }
      setProgress("PDF یکپارچه آماده است. از پنجره PDF فرمان چاپ را اجرا کنید.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "تولید PDF ناموفق بود.");
      setProgress("");
    } finally {
      frames.forEach((frame) => frame.remove());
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
          {printing ? "در حال ساخت PDF…" : `ساخت PDF و چاپ اسناد انتخاب‌شده (${new Intl.NumberFormat("fa-IR").format(selectedDocuments.length)})`}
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
