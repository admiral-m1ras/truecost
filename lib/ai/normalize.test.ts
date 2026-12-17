/** Model output clean-up that the audit found missing (17.12.2026). */
import { describe, expect, it, vi } from "vitest";
import type { ExtractedOffer } from "@/lib/contracts";
import whitmore from "@/fixtures/offers/whitmore.json";

vi.mock("server-only", () => ({}));
const { normalizeMoney, unverifiedItems, looksLikeAidLetter } = await import("./extract");

const W = whitmore as ExtractedOffer;
const norm = (patch: Record<string, unknown>) => normalizeMoney({ ...structuredClone(W), ...patch }) as ExtractedOffer;

describe("normalizeMoney", () => {
  it("keeps 2 or 3 terms a year and nothing else", () => {
    expect(norm({ termsPerYear: 3 }).termsPerYear).toBe(3);
    for (const bad of [0, 4, 2.5, "x", null]) expect(norm({ termsPerYear: bad }).termsPerYear).toBe(2);
  });
  it("reads a deduction printed as a negative amount as the same amount", () => {
    const o = norm({ aidItems: [{ ...W.aidItems[0], amount: "-$5,000" }] });
    expect(o.aidItems[0].amount).toBe(5000);
  });
});

describe("unverifiedItems", () => {
  it("a line with no quote is not verified", () => {
    const o = { ...W, aidItems: [{ ...W.aidItems[0], evidence: "" }, W.aidItems[1]] };
    expect(unverifiedItems(o, `${W.aidItems[1].evidence}`)).toEqual([0]);
  });
  it("a quote that is in the letter but shows another amount is not verified", () => {
    const text = W.aidItems.map((x) => x.evidence).join("\n");
    const o = { ...W, aidItems: [{ ...W.aidItems[0], amount: W.aidItems[0].amount + 1 }, ...W.aidItems.slice(1)] };
    expect(unverifiedItems(o, text)).toEqual([0]);
    expect(unverifiedItems(W, text)).toEqual([]);
  });
});

describe("looksLikeAidLetter", () => {
  it("a file with no costs, no aid and no totals is not an aid letter", () => {
    const empty = norm({ aidItems: [], coa: { ...W.coa, tuitionFees: null, housingFood: null, books: null, transportation: null, personal: null, other: null, total: null }, stated: { totalAid: null, netCost: null, netCostLabel: null } });
    expect(looksLikeAidLetter(empty)).toBe(false);
    expect(looksLikeAidLetter(W)).toBe(true);
  });
});
