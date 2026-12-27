"use client";

import { useEffect, useRef } from "react";

type TemplatePreviewFrameProps = {
  title: string;
  srcDoc: string;
  template: string;
};

export default function TemplatePreviewFrame({ title, srcDoc, template }: TemplatePreviewFrameProps) {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const isApproval = template === "approval";

  useEffect(() => {
    const iframe = iframeRef.current;
    const wrapper = iframe?.parentElement;
    if (!iframe || !wrapper) return;

    let observer: ResizeObserver | null = null;
    let animationFrame = 0;

    const resizeToDocument = () => {
      const doc = iframe.contentDocument;
      if (!doc) return;

      cancelAnimationFrame(animationFrame);
      animationFrame = requestAnimationFrame(() => {
        const contentWidth = Math.max(
          doc.documentElement?.scrollWidth ?? 0,
          doc.body?.scrollWidth ?? 0,
          doc.documentElement?.offsetWidth ?? 0,
          doc.body?.offsetWidth ?? 0,
        );
        const availableWidth = wrapper.clientWidth;
        const naturalWidth = Math.max(contentWidth, isApproval ? 794 : iframe.clientWidth);
        const scale = availableWidth > 0 && naturalWidth > availableWidth
          ? availableWidth / naturalWidth
          : 1;
        const naturalHeight = Math.max(
          doc.documentElement?.scrollHeight ?? 0,
          doc.body?.scrollHeight ?? 0,
          doc.documentElement?.offsetHeight ?? 0,
          doc.body?.offsetHeight ?? 0,
        );

        iframe.style.width = `${naturalWidth}px`;
        iframe.style.height = `${naturalHeight}px`;
        iframe.style.transform = `scale(${scale})`;
        iframe.style.transformOrigin = "top center";
        wrapper.style.height = `${naturalHeight * scale}px`;
      });
    };

    const observeDocument = () => {
      const doc = iframe.contentDocument;
      if (!doc) return;
      resizeToDocument();
      if (typeof ResizeObserver !== "undefined") {
        observer?.disconnect();
        observer = new ResizeObserver(resizeToDocument);
        if (doc.documentElement) observer.observe(doc.documentElement);
        if (doc.body) observer.observe(doc.body);
      }
    };

    iframe.addEventListener("load", observeDocument);
    window.addEventListener("resize", resizeToDocument);
    if (iframe.contentDocument?.readyState === "complete") observeDocument();

    return () => {
      iframe.removeEventListener("load", observeDocument);
      window.removeEventListener("resize", resizeToDocument);
      observer?.disconnect();
      cancelAnimationFrame(animationFrame);
    };
  }, [srcDoc, isApproval]);

  return (
    <div
      className="template-preview-frame-wrapper"
      style={{
        width: "100%",
        minHeight: "calc(100vh - 90px)",
        margin: "0 auto",
        overflow: "hidden",
        display: "flex",
        justifyContent: "center",
        alignItems: "flex-start",
      }}
    >
      <iframe
        ref={iframeRef}
        title={title}
        srcDoc={srcDoc}
        className="template-preview-frame"
        scrolling="no"
        style={{
          display: "block",
          flex: "0 0 auto",
          width: isApproval ? "210mm" : "100%",
          maxWidth: "none",
          minHeight: "calc(100vh - 90px)",
          height: "calc(100vh - 90px)",
          margin: "0 auto",
          border: "none",
          background: "white",
          overflow: "hidden",
          boxShadow: "0 0 10px rgba(0, 0, 0, 0.1)",
          transformOrigin: "top center",
        }}
      />
    </div>
  );
}
