/**
 * TEMPORARY. The only file in the UI that imports lib/engine/demoAnalysis.ts.
 * While analyzeOffer() throws NotImplementedError, the three demo letters are answered from the
 * saved results. When the engine is done and demoAnalysis.ts is deleted (S6.5), delete this file
 * and the one call to demoAnalysisFor() in analyze.ts.
 */
import type { ExtractedOffer, OfferAnalysis } from "@/lib/contracts";
import { DEMO_ANALYSES } from "@/lib/engine/demoAnalysis";
import { normalizeName } from "./format";

const signature = (offer: ExtractedOffer) =>
  JSON.stringify([
    offer.aidItems.map((i) => [i.label, i.amount, i.period]),
    offer.stated.netCost,
    offer.stated.totalAid,
    offer.coa.total,
  ]);

const demoSignature = (a: OfferAnalysis, offer: ExtractedOffer) =>
  JSON.stringify([
    a.items.map((i) => [i.label, i.amount, i.period]),
    offer.stated.netCost,
    offer.stated.totalAid,
    offer.coa.total,
  ]);

/**
 * The saved analysis for a demo college, matched by school name. `edited` is true when the
 * rows were changed after extraction, so the saved numbers no longer describe the letter.
 */
export function demoAnalysisFor(offer: ExtractedOffer, id: string): { analysis: OfferAnalysis; edited: boolean } | null {
  const demo = DEMO_ANALYSES.find((a) => normalizeName(a.school) === normalizeName(offer.school));
  if (!demo) return null;
  return { analysis: { ...demo, id }, edited: signature(offer) !== demoSignature(demo, offer) };
}
