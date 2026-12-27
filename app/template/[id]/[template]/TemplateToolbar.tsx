"use client";

import { useEffect } from "react";

type TemplateToolbarProps = {
  backUrl: string;
  showDownload?: boolean;
};

function getPreviewFrame() {
  return document.querySelector<HTMLIFrameElement>(".template-preview-frame");
}

function applyMorabahaRequestPrintFix(doc: Document) {
  if (!doc.body?.classList.contains("template-morabaha-request-form")) return;
  const style = doc.createElement("style");
  style.id = "morabaha-request-final-print-width";
  style.textContent = "@media print {\n  @page { size: A4 portrait; margin: 0 !important; }\n  html, body.template-morabaha-request-form { width:210mm!important; min-width:210mm!important; max-width:210mm!important; margin:0!important; padding:0!important; overflow:visible!important; }\n  body.template-morabaha-request-form .morabaha-request-sheet { box-sizing:border-box!important; width:210mm!important; min-width:210mm!important; max-width:210mm!important; height:297mm!important; min-height:297mm!important; max-height:297mm!important; margin:0!important; padding:4mm!important; overflow:hidden!important; break-inside:avoid!important; page-break-inside:avoid!important; box-shadow:none!important; }\n  body.template-morabaha-request-form .morabaha-request-frame { box-sizing:border-box!important; width:100%!important; min-width:0!important; max-width:100%!important; height:100%!important; overflow:hidden!important; }\n  body.template-morabaha-request-form .morabaha-request-frame *, body.template-morabaha-request-form .morabaha-request-frame *::before, body.template-morabaha-request-form .morabaha-request-frame *::after { box-sizing:border-box!important; max-width:100%!important; min-width:0!important; }\n  body.template-morabaha-request-form .morabaha-request-frame table { width:100%!important; table-layout:fixed!important; }\n  body.template-morabaha-request-form .morabaha-request-frame th, body.template-morabaha-request-form .morabaha-request-frame td, body.template-morabaha-request-form .morabaha-request-frame p, body.template-morabaha-request-form .morabaha-request-frame span, body.template-morabaha-request-form .morabaha-request-frame b, body.template-morabaha-request-form .morabaha-request-frame div { overflow-wrap:anywhere!important; word-break:normal!important; }\n  body.template-morabaha-request-form .morabaha-request-page-two { break-before:page!important; page-break-before:always!important; }\n  body.template-morabaha-request-form .morabaha-request-page-two:last-of-type { break-after:auto!important; page-break-after:auto!important; }\n}";
  doc.head?.appendChild(style);
}
function printPreview() {
  const frame = getPreviewFrame();
  const previewWindow = frame?.contentWindow;
  const previewDocument = frame?.contentDocument;
  if (!previewWindow || !previewDocument?.documentElement) return;

  // Open synchronously from the click handler so popup blockers do not
  // prevent printing. Do not copy the iframe until its A4 pagination is done.
  const printWindow = window.open("", "_blank");
  if (!printWindow) {
    const printWhenReady = () => {
      applyMorabahaRequestPrintFix(previewDocument);
      previewWindow.focus();
      previewWindow.print();
    };
    if (previewDocument.body?.dataset.paginationStatus === "complete") {
      printWhenReady();
    } else {
      previewDocument.addEventListener("a4pagesready", printWhenReady, { once: true });
    }
    return;
  }

  const waitForPagination = () => new Promise<void>((resolve) => {
    const body = previewDocument.body;
    if (!body || body.dataset.paginationStatus === "complete") {
      resolve();
      return;
    }
    const timeout = window.setTimeout(resolve, 5000);
    previewDocument.addEventListener("a4pagesready", () => {
      window.clearTimeout(timeout);
      resolve();
    }, { once: true });
  });

  const waitForImages = (doc: Document) => Promise.all(
    Array.from(doc.images).map((image) =>
      image.complete
        ? Promise.resolve()
        : new Promise<void>((resolve) => {
            image.addEventListener("load", () => resolve(), { once: true });
            image.addEventListener("error", () => resolve(), { once: true });
          }),
    ),
  );

  const startPrint = async () => {
    try {
      await waitForPagination();
      if (previewDocument.fonts?.ready) await previewDocument.fonts.ready;
      await waitForImages(previewDocument);

      // Copy the fully populated, paginated live DOM, not the pre-pagination
      // source document. This keeps all contract text and party fields intact.
      const html = "<!doctype html>\n" + previewDocument.documentElement.outerHTML;
      printWindow.document.open();
      printWindow.document.write(html);
      printWindow.document.close();
      applyMorabahaRequestPrintFix(printWindow.document);

      if (printWindow.document.fonts?.ready) await printWindow.document.fonts.ready;
      await waitForImages(printWindow.document);
      await new Promise<void>((resolve) => window.setTimeout(resolve, 250));
      printWindow.addEventListener("afterprint", () => printWindow.close(), { once: true });
      printWindow.focus();
      printWindow.print();
    } catch {
      printWindow.close();
      previewWindow.focus();
      previewWindow.print();
    }
  };

  void startPrint();
}
function downloadPreview() {
  const previewDocument = getPreviewFrame()?.contentDocument;
  if (!previewDocument?.documentElement) return;

  const html = "<!doctype html>\n" + previewDocument.documentElement.outerHTML;
  const blob = new Blob([html], { type: "text/html;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  const title = previewDocument.title?.trim() || "contract-document";
  link.href = url;
  link.download = `${title.replace(/[\\\\/:*?"<>|]+/g, "-")}.html`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function TemplateToolbar({
  backUrl,
  showDownload = true,
}: TemplateToolbarProps) {
  useEffect(() => {
    const action = new URLSearchParams(window.location.search).get("action");
    if (action !== "print" && action !== "download") return;

    const frame = getPreviewFrame();
    if (!frame) return;

    let handled = false;
    const runAction = () => {
      if (handled) return;
      handled = true;
      if (action === "print") printPreview();
      if (action === "download") downloadPreview();
    };

    if (frame.contentDocument?.readyState === "complete" && frame.contentDocument.body?.innerHTML.trim()) {
      runAction();
    } else {
      frame.addEventListener("load", runAction, { once: true });
    }

    return () => frame.removeEventListener("load", runAction);
  }, []);

  return (
    <div className="template-toolbar">

      <button type="button" onClick={printPreview}>
        چاپ
      </button>

      <a href={backUrl}>
        بازگشت
      </a>
    </div>
  );
}
