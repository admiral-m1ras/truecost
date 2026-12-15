import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { ExtractedOfferJsonSchema, ExtractedOfferSchema } from "@/lib/contracts";
import whitmore from "@/fixtures/offers/whitmore.json";
import lakeview from "@/fixtures/offers/lakeview.json";
import lakeside from "@/fixtures/offers/lakeside.json";

const cases = [
  ["whitmore", whitmore],
  ["lakeview", lakeview],
  ["lakeside", lakeside],
] as const;

describe("fixtures", () => {
  it.each(cases)("%s matches the ExtractedOffer contract", (_name, offer) => {
    expect(() => ExtractedOfferSchema.parse(offer)).not.toThrow();
  });

  it.each(cases)("%s: every evidence string is verbatim in the letter", (name, offer) => {
    const letter = readFileSync(`fixtures/letters/${name}.txt`, "utf8");
    for (const item of offer.aidItems) expect(letter).toContain(item.evidence);
  });
});

describe("JSON Schema for structured output", () => {
  it("requires every key and allows no extras", () => {
    const s = ExtractedOfferJsonSchema as { required?: string[]; additionalProperties?: boolean };
    expect(s.additionalProperties).toBe(false);
    expect(s.required).toEqual(["school", "academicYear", "termsPerYear", "coa", "aidItems", "stated"]);
  });
});
