"use client";

import { useEffect } from "react";

type TemplateToolbarProps = {
  backUrl: string;
  showDownload?: boolean;
};

function getPreviewFrame() {
  return document.querySelector<HTMLIFrameElement>(".template-preview-frame");
}

async function printPreview() {
  const frame = getPreviewFrame();
  const previewWindow = frame?.contentWindow;
  const previewDocument = frame?.contentDocument;
  if (!previewWindow || !previewDocument) return;

  // Wait until the template's pagination script has finished creating all A4 pages.
  if (previewDocument.body?.classList.contains("template-morabaha-contract")
    || previewDocument.body?.classList.contains("template-debt-discounting-contract")) {
    if (previewDocument.querySelector(".document")?.getAttribute("data-pagination-status") !== "complete") {
      await new Promise<void>((resolve) => {
        const finish = () => resolve();
        previewWindow.addEventListener("a4pagesready", finish, { once: true });
        window.setTimeout(finish, 5000);
      });
    }
  }

  if (previewDocument.fonts?.ready) await previewDocument.fonts.ready;
  await new Promise<void>((resolve) => window.setTimeout(resolve, 150));
  previewWindow.focus();
  previewWindow.print();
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
