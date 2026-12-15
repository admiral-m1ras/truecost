/**
 * Runs the engine on every letter. The engine (lib/engine, written by hand) is pure and runs in the
 * browser, so every edit in Review recalculates instantly.
 *
 * While the engine is unfinished (NotImplementedError) the demo letters are answered from saved results
 * (demoFallback.ts) and flagged `preview`, so the UI never shows invented numbers as real ones.
 */
import { DEFAULT_ASSUMPTIONS, type Comparison, type OfferAnalysis } from "@/lib/contracts";
import { NotImplementedError, analyzeOffer, compareOffers } from "@/lib/engine";
import { demoAnalysisFor } from "./demoFallback";
import { toExtractedOffer } from "./entries";
import type { OfferEntry } from "./types";

export interface EntryAnalysis {
  id: string;
  analysis: OfferAnalysis | null;
  /** "engine" = computed now; "preview" = saved demo result; "none" = could not be analysed. */
  source: "engine" | "preview" | "none";
  /** Preview only: the rows were edited, so the saved numbers don't follow the edit. */
  edited: boolean;
  message?: string;
}

export interface AnalysisBundle {
  byId: Record<string, EntryAnalysis>;
  /** Analyses that exist, in the order of the letters. */
  list: OfferAnalysis[];
  comparison: Comparison | null;
  /** At least one number comes from saved demo results instead of the engine. */
  preview: boolean;
}

function analyzeEntry(entry: OfferEntry): EntryAnalysis {
  const offer = toExtractedOffer(entry);
  try {
    return { id: entry.id, analysis: analyzeOffer(offer, DEFAULT_ASSUMPTIONS, entry.id), source: "engine", edited: false };
  } catch (e) {
    if (!(e instanceof NotImplementedError)) {
      return { id: entry.id, analysis: null, source: "none", edited: false, message: "The calculation failed for this letter. Check its amounts in Review." };
    }
    const demo = demoAnalysisFor(offer, entry.id);
    if (demo) return { id: entry.id, analysis: demo.analysis, source: "preview", edited: demo.edited };
    return {
      id: entry.id,
      analysis: null,
      source: "none",
      edited: false,
      message: "The calculation engine isn't connected yet, and this college has no saved demo result.",
    };
  }
}

/** Cheapest by four-year net price; the same rule as the engine's compareOffers (rules.md, section 9). */
function compareLocally(list: OfferAnalysis[]): Comparison {
  const min = Math.min(...list.map((a) => a.fourYear.totalNetPrice));
  const cheapest = list.find((a) => a.fourYear.totalNetPrice === min) ?? list[0];
  return {
    cheapestId: cheapest.id,
    deltas: Object.fromEntries(list.map((a) => [a.id, a.fourYear.totalNetPrice - min])),
  };
}

export function analyzeEntries(entries: OfferEntry[]): AnalysisBundle {
  const results = entries.map(analyzeEntry);
  const list = results.flatMap((r) => (r.analysis ? [r.analysis] : []));
  let comparison: Comparison | null = null;
  if (list.length > 0) {
    try {
      comparison = compareOffers(list);
    } catch {
      comparison = compareLocally(list);
    }
  }
  return {
    byId: Object.fromEntries(results.map((r) => [r.id, r])),
    list,
    comparison,
    preview: results.some((r) => r.source === "preview"),
  };
}
