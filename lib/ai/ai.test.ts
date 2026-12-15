import { describe, expect, it } from "vitest";
import { normalizeMoney, unverifiedItems } from "@/lib/ai/extract";
import { buildFacts, fillFacts, hasRawNumbers, templateLetter } from "@/lib/ai/negotiate";
import { DEMO_ANALYSES } from "@/lib/engine/demoAnalysis";
import { ExtractedOfferSchema } from "@/lib/contracts";
import whitmore from "@/fixtures/offers/whitmore.json";
import { readFileSync } from "node:fs";

const [W, V, S] = ["whitmore", "lakeview", "lakeside"].map((id) => DEMO_ANALYSES.find((a) => a.id === id)!);

describe("normalizeMoney", () => {
  it("turns '$21,000' strings into numbers so zod accepts them", () => {
    const raw = structuredClone(whitmore) as Record<string, unknown> & { aidItems: { amount: unknown }[]; stated: Record<string, unknown> };
    raw.aidItems[0].amount = "$21,000";
    raw.stated.netCost = "15,500";
    const offer = ExtractedOfferSchema.parse(normalizeMoney(raw));
    expect(offer.aidItems[0].amount).toBe(21000);
    expect(offer.stated.netCost).toBe(15500);
  });
});

describe("unverifiedItems", () => {
  const letter = readFileSync("fixtures/letters/whitmore.txt", "utf8");
  const offer = ExtractedOfferSchema.parse(whitmore);
  it("finds every evidence line in the letter text", () => {
    expect(unverifiedItems(offer, letter)).toEqual([]);
  });
  it("reports an invented line", () => {
    const fake = { ...offer, aidItems: [...offer.aidItems, { ...offer.aidItems[0], evidence: "Bonus Grant $9,999" }] };
    expect(unverifiedItems(fake, letter)).toEqual([6]);
  });
  it("cannot check photos", () => {
    expect(unverifiedItems(offer, null)).toBeNull();
  });
});

describe("appeal letter", () => {
  it("every dollar amount in the letter comes from server facts", () => {
    const facts = buildFacts(S, [W, V]);
    const { letter, factsUsed } = templateLetter({ target: S, competitors: [W, V], student: {} });
    const amounts = letter.match(/\$[\d,]+/g) ?? [];
    expect(amounts.length).toBeGreaterThan(0);
    for (const a of amounts) expect(Object.values(facts)).toContain(a);
    expect(factsUsed).toContain("four_year_gap");
  });
  it("rejects model text that writes numbers itself", () => {
    expect(hasRawNumbers("You offered {{target_grants}}.")).toBe(false);
    expect(hasRawNumbers("You offered $5.5k.")).toBe(true);
  });
  it("marks placeholders it cannot fill", () => {
    expect(fillFacts("{{nope}}", {}).missing).toEqual(["nope"]);
  });
});
