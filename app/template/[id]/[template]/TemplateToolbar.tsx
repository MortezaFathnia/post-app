"use client";

import { useEffect } from "react";

type TemplateToolbarProps = {
  backUrl: string;
  showDownload?: boolean;
};

function getPreviewFrame() {
  return document.querySelector<HTMLIFrameElement>(".template-preview-frame");
}

async function waitForDocumentReady(doc: Document) {
  if (doc.body?.dataset.paginationStatus !== "complete") {
    await new Promise<void>((resolve) => {
      let settled = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timeout);
        doc.removeEventListener("a4pagesready", finish);
        resolve();
      };
      const timeout = window.setTimeout(finish, 10000);
      doc.addEventListener("a4pagesready", finish, { once: true });
      // Re-check after attaching the listener to avoid missing a completed event.
      if (doc.body?.dataset.paginationStatus === "complete") finish();
    });
  }

  if (doc.fonts?.ready) await doc.fonts.ready;

  await Promise.all(
    Array.from(doc.images).map((image) =>
      image.complete
        ? Promise.resolve()
        : new Promise<void>((resolve) => {
            image.addEventListener("load", () => resolve(), { once: true });
            image.addEventListener("error", () => resolve(), { once: true });
          }),
    ),
  );
}

async function printPreview() {
  const frame = getPreviewFrame();
  const previewWindow = frame?.contentWindow;
  const previewDocument = frame?.contentDocument;
  if (!previewWindow || !previewDocument?.documentElement) return;

  // Print the live iframe itself. This is the same document the user sees,
  // and avoids creating a second copy with different layout/content.
  await waitForDocumentReady(previewDocument);
  previewWindow.focus();
  previewWindow.print();
}

function downloadPreview() {
  const previewDocument = getPreviewFrame()?.contentDocument;
  if (!previewDocument?.documentElement) return;

  const html = "<!doctype html>\\n" + previewDocument.documentElement.outerHTML;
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
      if (action === "print") void printPreview();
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
      <button type="button" onClick={() => void printPreview()}>
        چاپ
      </button>
      <a href={backUrl}>بازگشت</a>
    </div>
  );
}
