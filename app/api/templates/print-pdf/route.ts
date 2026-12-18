import { NextRequest, NextResponse } from "next/server";
import { chromium } from "playwright";
import { PDFDocument } from "pdf-lib";

export const runtime = "nodejs";
export const maxDuration = 300;

const MAX_DOCUMENTS = 30;
const TEMPLATE_ID_PATTERN = /^[a-z0-9-]+$/i;

type RequestBody = {
  contractId?: number;
  documents?: string[];
};

export async function POST(request: NextRequest) {
  let browser: Awaited<ReturnType<typeof chromium.launch>> | undefined;

  try {
    const body = await request.json() as RequestBody;
    const contractId = Number(body.contractId);
    const documents = Array.isArray(body.documents) ? body.documents : [];

    if (!Number.isInteger(contractId) || contractId <= 0) {
      return NextResponse.json({ error: "شناسه قرارداد معتبر نیست." }, { status: 400 });
    }
    if (!documents.length || documents.length > MAX_DOCUMENTS
      || documents.some((id) => typeof id !== "string" || !TEMPLATE_ID_PATTERN.test(id))) {
      return NextResponse.json({ error: "فهرست اسناد انتخاب‌شده معتبر نیست." }, { status: 400 });
    }

    const origin = request.nextUrl.origin;
    const cookie = request.headers.get("cookie") || "";
    browser = await chromium.launch({ headless: true });
    const context = await browser.newContext({
      extraHTTPHeaders: cookie ? { cookie } : undefined,
      viewport: { width: 1440, height: 1100 },
    });
    const sourcePage = await context.newPage();
    const mergedPdf = await PDFDocument.create();

    // Generate each document completely before starting the next one.
    for (const templateId of documents) {
      const url = `${origin}/template/${contractId}/${encodeURIComponent(templateId)}`;
      const navigation = await sourcePage.goto(url, { waitUntil: "domcontentloaded", timeout: 60000 });
      if (!navigation?.ok()) {
        throw new Error(`بارگذاری سند «${templateId}» با خطا مواجه شد.`);
      }

      const preview = sourcePage.locator("iframe.template-preview-frame");
      await preview.waitFor({ state: "attached", timeout: 30000 });
      const frame = await preview.contentFrame();
      if (!frame) throw new Error(`محتوای سند «${templateId}» در دسترس نیست.`);

      await frame.waitForFunction(() => {
        if (document.readyState !== "complete" || !document.body?.innerHTML.trim()) return false;
        const isContract = document.body.classList.contains("template-morabaha-contract")
          || Boolean(document.querySelector("body.template-morabaha-contract .document"));
        if (!isContract) return true;
        const root = document.querySelector<HTMLElement>("body.template-morabaha-contract .document");
        return root?.dataset.paginationStatus === "complete"
          && Boolean(root.querySelector(".a4-page"))
          && !root.querySelector(".a4-page-builder-pending");
      }, undefined, { timeout: 90000 });

      await frame.evaluate(async () => {
        await Promise.all(Array.from(document.images).map((image) => {
          if (image.complete) return Promise.resolve();
          return new Promise<void>((resolve) => {
            image.addEventListener("load", () => resolve(), { once: true });
            image.addEventListener("error", () => resolve(), { once: true });
          });
        }));
        if (document.fonts?.ready) await document.fonts.ready;
      });

      let html = await frame.content();
      const baseTag = `<base href="${origin}/">`;
      html = /<head[^>]*>/i.test(html)
        ? html.replace(/<head[^>]*>/i, (head) => `${head}${baseTag}`)
        : `<!doctype html><html><head>${baseTag}</head><body>${html}</body></html>`;

      const pdfPage = await context.newPage();
      await pdfPage.setContent(html, { waitUntil: "networkidle", timeout: 90000 });
      await pdfPage.emulateMedia({ media: "print" });
      await pdfPage.evaluate(async () => {
        if (document.fonts?.ready) await document.fonts.ready;
        await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
      });

      const pdfBytes = await pdfPage.pdf({
        format: "A4",
        printBackground: true,
        preferCSSPageSize: true,
        displayHeaderFooter: false,
        margin: { top: "0", right: "0", bottom: "0", left: "0" },
      });
      const documentPdf = await PDFDocument.load(pdfBytes);
      const copiedPages = await mergedPdf.copyPages(documentPdf, documentPdf.getPageIndices());
      copiedPages.forEach((page) => mergedPdf.addPage(page));
      await pdfPage.close();
    }

    const output = await mergedPdf.save();
    return new NextResponse(Buffer.from(output), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `inline; filename="contract-${contractId}-documents.pdf"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "تولید PDF اسناد ناموفق بود.";
    return NextResponse.json({ error: message }, { status: 500 });
  } finally {
    if (browser) await browser.close().catch(() => undefined);
  }
}
