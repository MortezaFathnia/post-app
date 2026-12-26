"use client";

import { useEffect, useRef } from "react";

type TemplatePreviewFrameProps = {
  title: string;
  srcDoc: string;
  template: string;
};

export default function TemplatePreviewFrame({ title, srcDoc, template }: TemplatePreviewFrameProps) {
  const iframeRef = useRef<HTMLIFrameElement>(null);

  useEffect(() => {
    const iframe = iframeRef.current;
    if (!iframe) return;

    let observer: ResizeObserver | null = null;

    const resizeToDocument = () => {
      const doc = iframe.contentDocument;
      if (!doc) return;

      const height = Math.max(
        doc.documentElement?.scrollHeight ?? 0,
        doc.body?.scrollHeight ?? 0,
        doc.documentElement?.offsetHeight ?? 0,
        doc.body?.offsetHeight ?? 0,
      );

      if (height > 0) {
        iframe.style.height = `${height}px`;
      }

      if (!observer && typeof ResizeObserver !== "undefined") {
        observer = new ResizeObserver(resizeToDocument);
        if (doc.documentElement) observer.observe(doc.documentElement);
        if (doc.body) observer.observe(doc.body);
      }
    };

    iframe.addEventListener("load", resizeToDocument);
    if (iframe.contentDocument?.readyState === "complete") resizeToDocument();

    return () => {
      iframe.removeEventListener("load", resizeToDocument);
      observer?.disconnect();
    };
  }, [srcDoc]);

  const isApproval = template === "approval";

  return (
    <iframe
      ref={iframeRef}
      title={title}
      srcDoc={srcDoc}
      className="template-preview-frame"
      scrolling="no"
      style={{
        display: "block",
        width: isApproval ? "210mm" : "100%",
        maxWidth: isApproval ? "calc(100vw - 40px)" : "100%",
        minHeight: "calc(100vh - 90px)",
        height: "calc(100vh - 90px)",
        margin: "0 auto",
        border: "none",
        background: "white",
        overflow: "hidden",
        boxShadow: "0 0 10px rgba(0, 0, 0, 0.1)",
      }}
    />
  );
}
