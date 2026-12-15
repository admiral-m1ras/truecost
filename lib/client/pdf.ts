/**
 * PDF -> up to 3 page images (JPEG, <= 1600 px) plus the text layer.
 * Browser only. pdfjs-dist touches DOMMatrix at import time, so it is loaded with a dynamic
 * import() the first time a PDF is read; never import it at the top of a module.
 */
import { UserError } from "./errors";
import { MAX_SIDE, encodeToFit } from "./image";

export const MAX_PDF_PAGES = 3;
/** Text is read from more pages than we render, so quotes from page 4+ can still be verified. */
const MAX_TEXT_PAGES = 10;
const MAX_TEXT_CHARS = 60_000;

export interface PreparedPdf {
  /** JPEG pages, first page first. */
  pages: Blob[];
  /** Text layer of the whole document ("" for a scanned PDF). */
  text: string;
  pageCount: number;
}

type PdfJs = typeof import("pdfjs-dist");
let pdfjsPromise: Promise<PdfJs> | null = null;

function loadPdfjs(): Promise<PdfJs> {
  pdfjsPromise ??= import("pdfjs-dist").then((pdfjs) => {
    pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
    return pdfjs;
  });
  return pdfjsPromise;
}

function pdfErrorMessage(e: unknown): string {
  const name = e instanceof Error ? e.name : "";
  if (name === "PasswordException") return "This PDF is password-protected. Remove the password and try again.";
  if (name === "InvalidPDFException") return "This file isn't a valid PDF.";
  return "We couldn't read this PDF. Try a screenshot of the letter instead.";
}

export async function preparePdf(file: File, totalBudgetBytes = 3.5 * 1024 * 1024): Promise<PreparedPdf> {
  const pdfjs = await loadPdfjs();
  const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
  let doc: Awaited<typeof task.promise>;
  try {
    doc = await task.promise;
  } catch (e) {
    void task.destroy();
    throw new UserError(pdfErrorMessage(e));
  }

  try {
    const renderCount = Math.min(doc.numPages, MAX_PDF_PAGES);
    const perPageBudget = totalBudgetBytes / renderCount;
    const pages: Blob[] = [];
    let text = "";

    for (let n = 1; n <= Math.min(doc.numPages, MAX_TEXT_PAGES); n++) {
      const page = await doc.getPage(n);

      const content = await page.getTextContent();
      let pageText = "";
      for (const item of content.items) {
        if ("str" in item) pageText += item.str + (item.hasEOL ? "\n" : " ");
      }
      text += pageText + "\n";

      if (n <= renderCount) {
        const base = page.getViewport({ scale: 1 });
        const scale = Math.min(3, MAX_SIDE / Math.max(base.width, base.height));
        const viewport = page.getViewport({ scale });
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.floor(viewport.width));
        canvas.height = Math.max(1, Math.floor(viewport.height));
        await page.render({ canvas, viewport }).promise;
        pages.push(await encodeToFit(canvas, perPageBudget));
      }
      page.cleanup();
    }

    return { pages, text: text.trim().slice(0, MAX_TEXT_CHARS), pageCount: doc.numPages };
  } catch (e) {
    if (e instanceof UserError) throw e;
    throw new UserError(pdfErrorMessage(e));
  } finally {
    void task.destroy();
  }
}
