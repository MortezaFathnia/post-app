"use client";

import { useState } from "react";

type PrintAllDocumentsButtonProps = {
  contractId: number;
  documents: { id: string; title: string }[];
};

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

function scopeDocumentStyles(document: Document): string {
  return Array.from(document.querySelectorAll("style"))
    .map((style) => style.textContent || "")
    .map((css) => css
      .replace(/html\s*,\s*body/gi, ".print-document")
      .replace(/\bhtml\s*,\s*body\b/gi, ".print-document")
      .replace(/\bhtml\b(?=\s*\{)/gi, ".print-document")
      .replace(/\bbody(?=[.#:[\s>])/gi, ".print-document"))
    .join("\n");
}

export default function PrintAllDocumentsButton({
  contractId,
  documents,
}: PrintAllDocumentsButtonProps) {
  const [printing, setPrinting] = useState(false);

  const printAll = async () => {
    if (printing || documents.length === 0) return;

    // Open synchronously from the click so the browser does not block the print window.
    const printWindow = window.open("", "_blank");
    if (!printWindow) {
      window.alert("مرورگر اجازه باز کردن پنجره چاپ را نداد. لطفاً پنجره‌های بازشو را فعال کنید.");
      return;
    }

    setPrinting(true);
    printWindow.document.open();
    printWindow.document.write("<!doctype html><html lang='fa' dir='rtl'><head><meta charset='utf-8'><title>چاپ همه اسناد قرارداد</title><style>body{margin:0;background:#fff}.print-document{position:relative;width:210mm;min-height:297mm;margin:0 auto;background:#fff;break-after:page;page-break-after:always}.print-document:last-child{break-after:auto;page-break-after:auto}.print-loading{padding:32px;text-align:center;font-family:Tahoma,Arial,sans-serif}</style></head><body><p class='print-loading'>در حال آماده‌سازی اسناد برای چاپ…</p></body></html>");
    printWindow.document.close();

    const hiddenFrames: HTMLIFrameElement[] = [];
    try {
      const prepared: { className: string; html: string; styles: string }[] = [];

      for (const documentItem of documents) {
        const frame = window.document.createElement("iframe");
        frame.style.position = "fixed";
        frame.style.left = "-10000px";
        frame.style.top = "0";
        frame.style.width = "1200px";
        frame.style.height = "900px";
        frame.style.border = "0";
        frame.src = `/template/${contractId}/${encodeURIComponent(documentItem.id)}`;
        hiddenFrames.push(frame);
        window.document.body.appendChild(frame);

        const previewDocument = await waitForFrame(frame);
        prepared.push({
          className: previewDocument.body.className || "",
          html: previewDocument.body.innerHTML,
          styles: scopeDocumentStyles(previewDocument),
        });
      }

      const output = printWindow.document;
      output.head.insertAdjacentHTML("beforeend", prepared.map((item) => `<style>${item.styles}</style>`).join(""));
      output.body.innerHTML = prepared.map((item) =>
        `<section class="print-document ${item.className}">${item.html}</section>`,
      ).join("");

      await Promise.all(Array.from(output.images).map((img) =>
        img.complete ? Promise.resolve() : new Promise<void>((resolve) => {
          img.addEventListener("load", () => resolve(), { once: true });
          img.addEventListener("error", () => resolve(), { once: true });
        }),
      ));
      if (output.fonts?.ready) await output.fonts.ready;
      printWindow.focus();
      window.setTimeout(() => printWindow.print(), 400);
    } catch (error) {
      printWindow.document.body.innerHTML = `<p class="print-loading">${error instanceof Error ? error.message : "آماده‌سازی اسناد برای چاپ ناموفق بود."}</p>`;
    } finally {
      hiddenFrames.forEach((frame) => frame.remove());
      setPrinting(false);
    }
  };

  return (
    <button
      type="button"
      onClick={printAll}
      disabled={printing || documents.length === 0}
      className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-sm font-bold text-white transition hover:bg-emerald-700 disabled:cursor-wait disabled:opacity-60"
    >
      {printing ? "آماده‌سازی اسناد…" : "چاپ همه اسناد"}
    </button>
  );
}
