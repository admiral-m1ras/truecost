/**
 * College name suggestions from GET /api/scorecard?q= (stream B, S7).
 * Until that route exists (or when the Scorecard key is missing) every failure is silent
 * and the field stays a plain text box.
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

export function useColleges(query: string): ScorecardSchool[] {
  const [found, setFound] = useState<{ query: string; schools: ScorecardSchool[] }>({ query: "", schools: [] });
  const q = query.trim();

  useEffect(() => {
    if (q.length < MIN_CHARS) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/scorecard?q=${encodeURIComponent(q)}`, { signal: controller.signal });
        if (!res.ok) return;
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
  }, [q]);

  return found.query === q ? found.schools : [];
}
