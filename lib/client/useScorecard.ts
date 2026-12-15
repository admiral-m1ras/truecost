import { useEffect, useState } from "react";
import { loadScorecard, scorecardUnavailable, type ScorecardOutcome } from "./scorecard";

/**
 * Scorecard outcomes for some schools. A school that has not answered yet is missing from `byId`.
 * `failed` turns true after any request fails for a reason other than "no such school": the caller hides
 * the whole block then, with nothing written to the console.
 */
export function useScorecard(unitids: number[]): { byId: Record<number, ScorecardOutcome>; failed: boolean } {
  const [byId, setById] = useState<Record<number, ScorecardOutcome>>({});
  const [failed, setFailed] = useState(scorecardUnavailable);
  const key = [...new Set(unitids)].sort((a, b) => a - b).join(",");

  useEffect(() => {
    if (!key || scorecardUnavailable()) return;
    let alive = true;
    for (const id of key.split(",").map(Number)) {
      loadScorecard(id).then(
        (outcome) => {
          if (alive) setById((prev) => ({ ...prev, [id]: outcome }));
        },
        () => {
          if (alive) setFailed(true);
        },
      );
    }
    return () => {
      alive = false;
    };
  }, [key]);

  return { byId, failed };
}
