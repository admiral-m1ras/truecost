/**
 * S4 live check: real extraction of the 3 demo letters as .txt, .pdf and .png vs fixtures/offers:
 * amounts within $1, the letter's own "you pay", and loan / work-study lines typed as such.
 * Runs only through `npm run extract:check` (needs ADAPTION_API_KEY in .env.local);
 * skipped in the normal `npm test`.
 * - pdf: the raw file, as curl sends it. The server reads its text layer (and sends the file
 *   itself when ADAPTION_PDF_FILE=1). The browser path (pages as JPEG + text) is covered by png + txt.
 * - png: the phone photo from pipeline/render_letters.py, image only.
 */
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { extractOffer, type ExtractInput } from "@/lib/ai/extract";
import type { AidType, ExtractedOffer } from "@/lib/contracts";

const live = process.env.npm_lifecycle_event === "extract:check" && !!process.env.ADAPTION_API_KEY && process.env.MOCK_AI !== "1";

const LOANS: AidType[] = ["direct_subsidized", "direct_unsubsidized", "parent_plus", "private_loan", "institutional_loan"];
const kind = (t: AidType) => (LOANS.includes(t) ? (t === "parent_plus" ? "parent_loan" : "loan") : t === "work_study" ? "work" : "gift");

function input(name: string, ext: "txt" | "pdf" | "png"): ExtractInput {
  const path = `fixtures/letters/${name}.${ext}`;
  if (ext === "txt") return { name: `${name}.txt`, text: readFileSync(path, "utf8"), images: [], pdf: null };
  const buf = readFileSync(path);
  const bytes = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer;
  if (ext === "pdf") return { name: `${name}.pdf`, text: null, images: [], pdf: bytes };
  return { name: `${name}.png`, text: null, images: [{ type: "image/png", bytes }], pdf: null };
}

const CASES = ["whitmore", "lakeview", "lakeside"].flatMap((n) => (["txt", "pdf", "png"] as const).map((e) => [n, e] as const));

describe.runIf(live)("live extraction", () => {
  it.each(CASES)("%s.%s matches the fixture", async (name, ext) => {
    const expected = JSON.parse(readFileSync(`fixtures/offers/${name}.json`, "utf8")) as ExtractedOffer;
    const { offer, ms, model, unverifiedItems } = await extractOffer(input(name, ext));
    console.log(`${name}.${ext}: ${model}, ${ms} ms, unverified ${JSON.stringify(unverifiedItems)}`);

    expect(offer.stated.netCost ?? NaN).toBeCloseTo(expected.stated.netCost ?? NaN, 0);
    expect(offer.coa.total ?? NaN).toBeCloseTo(expected.coa.total ?? NaN, 0);
    const lines = (o: ExtractedOffer) => o.aidItems.map((i) => `${Math.round(i.amount)}:${kind(i.typeGuess)}`).sort();
    expect(lines(offer)).toEqual(lines(expected));
    if (ext !== "png") expect(unverifiedItems).toEqual([]);
  }, 150_000);
});
