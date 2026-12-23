import { NextRequest, NextResponse } from "next/server";
import { chromium, type Browser, type Page } from "playwright";
import { PDFDocument } from "pdf-lib";

export const runtime = "nodejs";
export const maxDuration = 300;

type BrowserGlobal = typeof globalThis & { __templatePdfBrowser?: Promise<Browser> };
const browserGlobal = globalThis as BrowserGlobal;

function getBrowser() {
  if (!browserGlobal.__templatePdfBrowser) {
    browserGlobal.__templatePdfBrowser = chromium.launch({
      headless: true,
      args: ["--no-sandbox", "--disable-dev-shm-usage"],
      ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH
        ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH }
        : {}),
    }).catch((error) => {
      browserGlobal.__templatePdfBrowser = undefined;
      throw error;
    });
  }
  return browserGlobal.__templatePdfBrowser;
}

async function waitForDocument(page: Page, origin: string) {
  await page.waitForSelector("iframe.template-preview-frame", { timeout: 90000 });
  const preview = page.frameLocator("iframe.template-preview-frame");
  await preview.locator("body").waitFor({ state: "attached", timeout: 90000 });
  await page.waitForFunction(() => {
    const iframe = document.querySelector<HTMLIFrameElement>("iframe.template-preview-frame");
    const doc = iframe?.contentDocument;
    if (!doc?.body || doc.readyState !== "complete") return false;
    const root = doc.querySelector<HTMLElement>("body.template-morabaha-contract .document, body.template-debt-discounting-contract .document");
    return !root || (
      root.dataset.paginationStatus === "complete" &&
      Boolean(root.querySelector(".a4-page")) &&
      !root.querySelector(".a4-page-builder-pending")
    );
  }, undefined, { timeout: 90000 });

  const html = await preview.locator("html").evaluate((element) => element.outerHTML.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ""));
  const renderPage = await page.context().newPage();
  await renderPage.setContent("<!doctype html>" + html.replace("<head>", `<head><base href="${origin}/">`), { waitUntil: "networkidle", timeout: 90000 });
  await renderPage.waitForFunction(() => {
    const root = document.querySelector<HTMLElement>("body.template-morabaha-contract .document, body.template-debt-discounting-contract .document");
    return !root || (
      root.dataset.paginationStatus === "complete" &&
      Boolean(root.querySelector(".a4-page")) &&
      !root.querySelector(".a4-page-builder-pending")
    );
  }, undefined, { timeout: 90000 });
  await renderPage.evaluate(async () => {
    if (document.fonts?.ready) await document.fonts.ready;
    await Promise.all(Array.from(document.images).map((image) =>
      image.complete ? Promise.resolve() : new Promise<void>((resolve) => {
        image.addEventListener("load", () => resolve(), { once: true });
        image.addEventListener("error", () => resolve(), { once: true });
      }),
    ));
  });
  return renderPage;
}

export async function POST(request: NextRequest) {
  let browser: Browser | undefined;
  const renderPages: Page[] = [];

  try {
    const body = await request.json() as { contractId?: unknown; documentIds?: unknown };
    const contractId = Number(body.contractId);
    const documentIds = Array.isArray(body.documentIds)
      ? [...new Set(body.documentIds.filter((id): id is string =>
          typeof id === "string" && /^[a-zA-Z0-9_-]{1,80}$/.test(id),
        ))]
      : [];

    if (!Number.isSafeInteger(contractId) || contractId <= 0 || !documentIds.length || documentIds.length > 20) {
      return NextResponse.json({ error: "شناسه قرارداد یا فهرست اسناد معتبر نیست." }, { status: 400 });
    }

    browser = await getBrowser();
    const mergedPdf = await PDFDocument.create();
    const origin = new URL(request.url).origin;
    const cookie = request.headers.get("cookie") ?? "";

    // Render sequentially: one active document page keeps Chromium memory usage low.
    for (const documentId of documentIds) {
      const sourcePage = await browser.newPage();
      renderPages.push(sourcePage);
      await sourcePage.setExtraHTTPHeaders({ cookie });
      const response = await sourcePage.goto(
        `${origin}/template/${contractId}/${encodeURIComponent(documentId)}`,
        { waitUntil: "domcontentloaded", timeout: 90000 },
      );
      if (!response?.ok()) throw new Error(`بارگذاری سند «${documentId}» ناموفق بود.`);

      const renderPage = await waitForDocument(sourcePage, origin);
      renderPages.push(renderPage);
      const bytes = await renderPage.pdf({
        format: "A4",
        printBackground: true,
        preferCSSPageSize: true,
        displayHeaderFooter: false,
        margin: { top: "0", right: "0", bottom: "0", left: "0" },
      });
      const documentPdf = await PDFDocument.load(bytes);
      const copiedPages = await mergedPdf.copyPages(documentPdf, documentPdf.getPageIndices());
      copiedPages.forEach((pdfPage) => mergedPdf.addPage(pdfPage));
      await sourcePage.close();
      await renderPage.close();
      renderPages.splice(renderPages.indexOf(sourcePage), 1);
      renderPages.splice(renderPages.indexOf(renderPage), 1);
    }

    const output = await mergedPdf.save({ useObjectStreams: true });
    return new NextResponse(Buffer.from(output), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `inline; filename="contract-${contractId}-documents.pdf"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    console.error("Combined document PDF generation failed:", error);
    return NextResponse.json({
      error: error instanceof Error ? error.message : "ساخت فایل PDF ناموفق بود.",
    }, { status: 500 });
  } finally {
    await Promise.all(renderPages.map((page) => page.close().catch(() => undefined)));
  }
}
