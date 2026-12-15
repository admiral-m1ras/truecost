/**
 * College name suggestions from GET /api/scorecard?q= (stream B, S7).
 * Asks only while `enabled` (the user is typing, so a prefilled name never fires a request) and gives up
 * for the rest of the session after the first failed answer: until the route exists (or when the Scorecard
 * key is missing) the field simply stays a plain text box, with no console noise.
 */
import { useEffect, useState } from "react";
import type { ScorecardSchool } from "@/lib/contracts";

const MIN_CHARS = 3;
const DEBOUNCE_MS = 300;

function isSchool(value: unknown): value is ScorecardSchool {
  if (!value || typeof value !== "object") return false;
  const s = value as Partial<ScorecardSchool>;
  return typeof s.unitid === "number" && typeof s.name === "string";
}

let unavailable = false;

export function useColleges(query: string, enabled: boolean): ScorecardSchool[] {
  const [found, setFound] = useState<{ query: string; schools: ScorecardSchool[] }>({ query: "", schools: [] });
  const q = query.trim();

  useEffect(() => {
    if (!enabled || unavailable || q.length < MIN_CHARS) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/scorecard?q=${encodeURIComponent(q)}`, { signal: controller.signal });
        if (!res.ok) {
          unavailable = true;
          return;
        }
        const body: unknown = await res.json();
        if (Array.isArray(body)) setFound({ query: q, schools: body.filter(isSchool).slice(0, 8) });
      } catch {
        // No route yet, offline, or aborted: stay a plain text field.
      }
    }, DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [q, enabled]);

  return found.query === q ? found.schools : [];
}
