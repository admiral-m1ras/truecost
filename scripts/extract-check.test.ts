/**
 * S4 live check: real extraction of the demo letters vs fixtures/offers (amounts within $1).
 * Runs only through `npm run extract:check` (needs ADAPTION_API_KEY in .env.local);
 * skipped in the normal `npm test`. Stream B adds the .pdf and .png variants after S2.
 */
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { extractOffer } from "@/lib/ai/extract";
import type { ExtractedOffer } from "@/lib/contracts";

const live = process.env.npm_lifecycle_event === "extract:check" && !!process.env.ADAPTION_API_KEY && process.env.MOCK_AI !== "1";

describe.runIf(live)("live extraction", () => {
  it.each(["whitmore", "lakeview", "lakeside"])("%s.txt matches the fixture", async (name) => {
    const expected = JSON.parse(readFileSync(`fixtures/offers/${name}.json`, "utf8")) as ExtractedOffer;
    const { offer, ms, model } = await extractOffer({
      name: `${name}.txt`,
      text: readFileSync(`fixtures/letters/${name}.txt`, "utf8"),
      images: [],
      pdf: null,
    });
    console.log(`${name}: ${model}, ${ms} ms`);
    expect(offer.stated.netCost).toBeCloseTo(expected.stated.netCost ?? NaN, 0);
    const amounts = (o: ExtractedOffer) => o.aidItems.map((i) => i.amount).sort((a, b) => a - b);
    expect(amounts(offer)).toEqual(amounts(expected));
  }, 120_000);
});
