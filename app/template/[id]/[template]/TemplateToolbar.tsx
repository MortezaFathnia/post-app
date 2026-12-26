"use client";

import { useEffect } from "react";

type TemplateToolbarProps = {
  backUrl: string;
  showDownload?: boolean;
};

function getPreviewFrame() {
  return document.querySelector<HTMLIFrameElement>(".template-preview-frame");
}

function printPreview() {
  const frame = getPreviewFrame();
  const previewWindow = frame?.contentWindow;
  const previewDocument = frame?.contentDocument;
  if (!previewWindow || !previewDocument?.documentElement) return;

  // Open the print document synchronously from the click handler so popup
  // blockers do not prevent printing. Printing a top-level document also
  // avoids browser-specific iframe print behavior.
  const printWindow = window.open("", "_blank");
  if (!printWindow) {
    previewWindow.focus();
    previewWindow.print();
    return;
  }

  const html = "<!doctype html>\\n" + previewDocument.documentElement.outerHTML;
  printWindow.document.open();
  printWindow.document.write(html);
  printWindow.document.close();

  const waitForImages = () => Promise.all(
    Array.from(printWindow.document.images).map((image) =>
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
      if (printWindow.document.fonts?.ready) await printWindow.document.fonts.ready;
      await waitForImages();
      await new Promise<void>((resolve) => window.setTimeout(resolve, 250));
      printWindow.focus();
      printWindow.print();
      printWindow.addEventListener("afterprint", () => printWindow.close(), { once: true });
    } catch {
      printWindow.close();
      previewWindow.focus();
      previewWindow.print();
    }
  };

  if (printWindow.document.readyState === "complete") {
    void startPrint();
  } else {
    printWindow.addEventListener("load", () => void startPrint(), { once: true });
  }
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
