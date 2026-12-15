/**
 * Text layer of a PDF on the server, with the same pdfjs-dist the browser uses.
 * Used when a raw PDF reaches /api/extract (curl, or the browser could not render it):
 * the text goes to the model and lets us verify evidence. Null for scans (no text layer).
 */
import "server-only";

type PdfjsWorkerGlobal = typeof globalThis & { pdfjsWorker?: unknown };

export async function pdfTextLayer(bytes: ArrayBuffer, maxPages = 3): Promise<string | null> {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  // Run the worker code in this thread. Importing it by a literal path lets the bundler
  // include it; pdfjs' own import of the worker file uses a runtime URL it cannot follow.
  const g = globalThis as PdfjsWorkerGlobal;
  g.pdfjsWorker ??= await import("pdfjs-dist/legacy/build/pdf.worker.mjs");

  const doc = await pdfjs.getDocument({ data: new Uint8Array(bytes.slice(0)), useSystemFonts: true }).promise;
  try {
    const pages: string[] = [];
    for (let i = 1; i <= Math.min(doc.numPages, maxPages); i++) {
      const content = await (await doc.getPage(i)).getTextContent();
      pages.push(content.items.map((it) => ("str" in it ? it.str + (it.hasEOL ? "\n" : "") : "")).join(""));
    }
    const text = pages.join("\n").trim();
    return text.length >= 40 ? text : null;
  } finally {
    await doc.cleanup();
  }
}
