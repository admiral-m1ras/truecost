/**
 * Runs the engine on every letter. The engine (lib/engine) is pure and runs in the browser,
 * so every edit in Review recalculates instantly.
 */
import { DEFAULT_ASSUMPTIONS, type Comparison, type OfferAnalysis } from "@/lib/contracts";
import { analyzeOffer, compareOffers, withExtraGrant } from "@/lib/engine";
import { toExtractedOffer } from "./entries";
import type { OfferEntry } from "./types";

export interface EntryAnalysis {
  id: string;
  /** null when this letter could not be analysed; `message` says why. */
  analysis: OfferAnalysis | null;
  message?: string;
}

export interface AnalysisBundle {
  byId: Record<string, EntryAnalysis>;
  /** Analyses that exist, in the order of the letters. */
  list: OfferAnalysis[];
  comparison: Comparison | null;
}

function analyzeEntry(entry: OfferEntry): EntryAnalysis {
  try {
    return { id: entry.id, analysis: analyzeOffer(toExtractedOffer(entry), DEFAULT_ASSUMPTIONS, entry.id) };
  } catch {
    return { id: entry.id, analysis: null, message: "The calculation failed for this letter. Check its amounts in Review." };
  }
}

export function analyzeEntries(entries: OfferEntry[]): AnalysisBundle {
  const results = entries.map(analyzeEntry);
  const list = results.flatMap((r) => (r.analysis ? [r.analysis] : []));
  return {
    byId: Object.fromEntries(results.map((r) => [r.id, r])),
    list,
    comparison: list.length > 0 ? compareOffers(list) : null,
  };
}

/**
 * "What if this college adds `extraPerYear` in grants": the same engine on the same letters, with one
 * extra renewable grant on one of them. Null if that letter has no analysis.
 */
export function whatIf(
  entries: OfferEntry[],
  bundle: AnalysisBundle,
  id: string,
  extraPerYear: number,
): { list: OfferAnalysis[]; comparison: Comparison } | null {
  const entry = entries.find((e) => e.id === id);
  if (!entry || !bundle.byId[id]?.analysis) return null;
  const changed = analyzeOffer(withExtraGrant(toExtractedOffer(entry), extraPerYear), DEFAULT_ASSUMPTIONS, id);
  const list = bundle.list.map((a) => (a.id === id ? changed : a));
  return { list, comparison: compareOffers(list) };
}
