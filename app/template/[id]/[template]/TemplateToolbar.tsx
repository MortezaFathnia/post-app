"use client";

type TemplateToolbarProps = {
  backUrl: string;
};

export default function TemplateToolbar({
  backUrl,
}: TemplateToolbarProps) {
  return (
    <div className="template-toolbar">
      <button
        type="button"
        onClick={() => {
          const previewFrame = document.querySelector<HTMLIFrameElement>(".template-preview-frame");
          const previewWindow = previewFrame?.contentWindow;

          if (previewWindow) {
            previewWindow.focus();
            previewWindow.print();
          }
        }}
      >
        چاپ
      </button>

      <a href={backUrl}>
        بازگشت
      </a>
    </div>
  );
}