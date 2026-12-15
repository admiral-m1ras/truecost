/**
 * TrueCost engine. WRITTEN BY HAND by the team (hackathon rule: the project must
 * contain code created by the participants). AI may review, not generate.
 * Commit it under your own git name, in small commits.
 *
 * Rules: docs/rules.md (the single source). Spec: lib/engine/engine.spec.test.ts.
 * Remove `.skip` from a block once the function it covers is done, then run
 * `npx vitest run lib/engine`.
 *
 * Suggested order: monthlyPayment + repaymentYears -> classifyItem -> analyzeOffer
 * (annual amounts, totals, COA, net price, understatement, four years, debt, flags)
 * -> compareOffers. Data you need: AID_TYPE_TABLE and SOURCES in ./aidTypes.ts,
 * PARENT_PLUS_ANNUAL_CAP in lib/contracts.ts.
 */
import type {
  AidItem,
  Assumptions,
  Category,
  Comparison,
  ExtractedOffer,
  OfferAnalysis,
} from "@/lib/contracts";

export class NotImplementedError extends Error {
  constructor(fn: string) {
    super(`${fn} is not implemented yet (lib/engine is written by hand)`);
  }
}

/** Standard amortised monthly payment. aprPct = 6.52 means 6.52% a year. */
export function monthlyPayment(principal: number, aprPct: number, years: number): number {
  void principal;
  void aprPct;
  void years;
  throw new NotImplementedError("monthlyPayment");
}

/** Tiered Standard plan: the term for a balance (rules.md, section 8). */
export function repaymentYears(balance: number, tiers: Assumptions["repaymentTiers"]): number {
  void balance;
  void tiers;
  throw new NotImplementedError("repaymentYears");
}

/** rules.md, section 2. */
export function classifyItem(item: AidItem): { category: Category; ruleId: string; needsReview: boolean } {
  void item;
  throw new NotImplementedError("classifyItem");
}

/** rules.md, sections 1 and 3-8. `id` is kept as is (file name or uuid). */
export function analyzeOffer(offer: ExtractedOffer, assumptions: Assumptions, id: string): OfferAnalysis {
  void offer;
  void assumptions;
  void id;
  throw new NotImplementedError("analyzeOffer");
}

/** rules.md, section 9. */
export function compareOffers(analyses: OfferAnalysis[]): Comparison {
  void analyses;
  throw new NotImplementedError("compareOffers");
}
