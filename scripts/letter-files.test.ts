/**
 * S2: the rendered demo letters (pipeline/render_letters.py) are usable as uploads.
 * The PDF text layer, read with the same pdfjs-dist the browser uses, must contain every
 * evidence line, so unverifiedItems() works on PDFs as it does on .txt files.
 */
import { describe, expect, it } from "vitest";
import { readFileSync, statSync } from "node:fs";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { ExtractedOfferSchema } from "@/lib/contracts";
import { unverifiedItems } from "@/lib/ai/extract";

const NAMES = ["whitmore", "lakeview", "lakeside"];

/** Text layer of a PDF, items joined like a browser would (lines on new lines). */
async function pdfText(path: string): Promise<string> {
  const doc = await getDocument({ data: new Uint8Array(readFileSync(path)), useSystemFonts: true }).promise;
  const pages: string[] = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const content = await (await doc.getPage(i)).getTextContent();
    pages.push(content.items.map((it) => ("str" in it ? it.str + (it.hasEOL ? "\n" : "") : "")).join(""));
  }
  await doc.cleanup();
  return pages.join("\n");
}

describe.each(NAMES)("%s letter files", (name) => {
  const offer = ExtractedOfferSchema.parse(JSON.parse(readFileSync(`fixtures/offers/${name}.json`, "utf8")));

  it("PDF text layer contains every evidence line", async () => {
    const text = await pdfText(`fixtures/letters/${name}.pdf`);
    expect(text).toContain(offer.school.split(" ")[0]);
    expect(unverifiedItems(offer, text)).toEqual([]);
  });

  it("photo PNG fits one upload (route limit 4 MB)", () => {
    const size = statSync(`fixtures/letters/${name}.png`).size;
    expect(size).toBeGreaterThan(50_000);
    expect(size).toBeLessThan(4 * 1024 * 1024);
  });
});
