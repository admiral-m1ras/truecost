/**
 * College Scorecard on the Compare step: which school an entry maps to, and the fetch of its numbers.
 * Requests happen only from Compare (the hook that calls loadScorecard mounts there). A failed request
 * switches the feature off for the session, quietly, the way useColleges does.
 */
import type { ScorecardResult } from "@/lib/contracts";
import demoMap from "@/fixtures/scorecard/demo-map.json";
import { normalizeName } from "./format";
import type { OfferEntry } from "./types";

/** The program every Scorecard figure here refers to: bachelor's in registered nursing, CIP 51.38. */
export const PROGRAM_CIP4: string = demoMap.cip4;
export const PROGRAM_LABEL = "Registered nursing, bachelor's (CIP 51.38)";

/** A common rule of thumb: borrow less in total than your first-year salary. A guideline, not a limit. */
export const RULE_SOURCE = {
  name: "Saving for College",
  url: "https://www.savingforcollege.com/article/how-much-student-loan-debt-is-too-much",
};
export const SCORECARD_URL = "https://collegescorecard.ed.gov/";

const STAND_IN_LABEL = /^(.+) \(demo stand-in for (.+)\)$/;

/** "Villanova University (demo stand-in for Whitmore University)" -> "Whitmore University"; null for any other name. */
export function fictionalNameOf(suggestion: string): string | null {
  return STAND_IN_LABEL.exec(suggestion.trim())?.[2] ?? null;
}

export interface StandIn {
  /** The real school whose numbers are shown. */
  real: string;
  /** The fictional school of the demo letter. */
  fictional: string;
}

export interface ScorecardTarget {
  unitid: number;
  standIn: StandIn | null;
}

/**
 * Which Scorecard school an entry maps to, or null when the student has not picked one.
 * - The student picked a suggestion in Review: entry.unitid. It counts as a demo stand-in when the letter's
 *   name is the fictional one (Review keeps it that way when a stand-in is picked); a letter that names the
 *   real "Villanova University" is the real school.
 * - A demo letter (the three sample letters, or the same letters uploaded) is matched by its fictional
 *   name through fixtures/scorecard/demo-map.json, and is always labelled as a stand-in.
 */
export function scorecardTarget(entry: OfferEntry): ScorecardTarget | null {
  if (entry.unitid !== null) {
    const mapped = demoMap.schools.find((s) => s.unitid === entry.unitid);
    const isFictional = mapped && (normalizeName(entry.school) === normalizeName(mapped.school) || fictionalNameOf(entry.school) !== null);
    const standIn = mapped && isFictional ? { real: mapped.real, fictional: mapped.school } : null;
    return { unitid: entry.unitid, standIn };
  }
  const key = normalizeName(entry.school);
  const mapped = key ? demoMap.schools.find((s) => normalizeName(s.school) === key) : undefined;
  return mapped ? { unitid: mapped.unitid, standIn: { real: mapped.real, fictional: mapped.school } } : null;
}

export type ScorecardOutcome = { kind: "data"; result: ScorecardResult } | { kind: "none" };

const orNull = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

function toResult(body: unknown): ScorecardResult | null {
  if (!body || typeof body !== "object") return null;
  const b = body as Partial<Record<keyof ScorecardResult, unknown>>;
  if (typeof b.unitid !== "number" || typeof b.name !== "string") return null;
  return {
    unitid: b.unitid,
    name: b.name,
    city: typeof b.city === "string" ? b.city : null,
    state: typeof b.state === "string" ? b.state : null,
    medianDebt: orNull(b.medianDebt),
    medianEarnings: orNull(b.medianEarnings),
    programEarnings: orNull(b.programEarnings),
    programDebt: orNull(b.programDebt),
    roomBoard: orNull(b.roomBoard),
    source: b.source === "live" ? "live" : "cache",
  };
}

let unavailable = false;
export const scorecardUnavailable = (): boolean => unavailable;

const settled = new Map<number, Promise<ScorecardOutcome>>();

/** One request per school per session. 404 = the school is not in Scorecard; anything else failing = off. */
export function loadScorecard(unitid: number): Promise<ScorecardOutcome> {
  const hit = settled.get(unitid);
  if (hit) return hit;
  const request = (async (): Promise<ScorecardOutcome> => {
    const res = await fetch(`/api/scorecard?unitid=${unitid}&cip4=${PROGRAM_CIP4}`);
    if (res.status === 404) return { kind: "none" };
    if (!res.ok) throw new Error(`scorecard ${res.status}`);
    const result = toResult(await res.json());
    if (!result) throw new Error("scorecard: unexpected body");
    return { kind: "data", result };
  })();
  settled.set(unitid, request);
  request.catch(() => {
    unavailable = true;
    settled.delete(unitid);
  });
  return request;
}

/** debt / salary, or null when either is missing or the salary is zero. */
export function debtToSalary(debt: number | null, salary: number | null): number | null {
  if (debt === null || salary === null || salary <= 0) return null;
  return debt / salary;
}

export const ratioLabel = (r: number): string => `${r.toFixed(2)}×`;
