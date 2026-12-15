/**
 * TEMPORARY stand-in so the UI can be built before the engine exists: results for the
 * three demo letters, same numbers as docs/demo-numbers.md and engine.spec.test.ts.
 * Delete this file (and fixtures/demo-analyses.json) once analyzeOffer() passes the spec,
 * and call the engine instead.
 */
import type { OfferAnalysis } from "@/lib/contracts";
import data from "@/fixtures/demo-analyses.json";

export const DEMO_ANALYSES = data as OfferAnalysis[];
