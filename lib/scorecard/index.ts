/**
 * College Scorecard for the route: live API when SCORECARD_API_KEY is set, else the cache in
 * fixtures/scorecard (refresh: scripts/cache-scorecard.mjs). Live results are also kept in memory
 * for a day so the API key's hourly limit is not spent on repeats.
 * Demo letters name fictional schools; fixtures/scorecard/demo-map.json maps each to a real one.
 */
import "server-only";
import type { ScorecardResult, ScorecardSchool } from "@/lib/contracts";
import { fetchLive, searchLive } from "@/lib/scorecard/scorecard";
import demoMap from "@/fixtures/scorecard/demo-map.json";
import villanova from "@/fixtures/scorecard/216597.json";
import ohioState from "@/fixtures/scorecard/204796.json";
import saintAnselm from "@/fixtures/scorecard/183239.json";

type Cached = ScorecardResult & { cip4: string; fetchedAt: string };
const CACHE = new Map<number, Cached>([villanova, ohioState, saintAnselm].map((c) => [c.unitid, c as Cached]));

const DAY = 24 * 60 * 60 * 1000;
const memory = new Map<string, { at: number; value: unknown }>();
function remember<T>(key: string, value: T): T {
  if (memory.size > 500) memory.clear();
  memory.set(key, { at: Date.now(), value });
  return value;
}
function recall<T>(key: string): T | undefined {
  const hit = memory.get(key);
  return hit && Date.now() - hit.at < DAY ? (hit.value as T) : undefined;
}

/** DEMO_KEY works without signing up but allows about 10 requests an hour. */
const apiKey = () => process.env.SCORECARD_API_KEY || "DEMO_KEY";
const hasKey = () => !!process.env.SCORECARD_API_KEY;

/** Demo stand-ins whose fictional name matches the query, labelled as stand-ins. */
function demoMatches(q: string): ScorecardSchool[] {
  const needle = q.toLowerCase();
  return demoMap.schools
    .filter((s) => s.school.toLowerCase().includes(needle) || needle.includes(s.id))
    .map((s) => {
      const c = CACHE.get(s.unitid);
      return { unitid: s.unitid, name: `${s.real} (demo stand-in for ${s.school})`, city: c?.city ?? null, state: c?.state ?? null };
    });
}

export async function searchSchools(q: string): Promise<ScorecardSchool[]> {
  const query = q.trim().slice(0, 80);
  if (query.length < 2) return [];
  const demo = demoMatches(query);
  const key = `q:${query.toLowerCase()}`;
  let live = recall<ScorecardSchool[]>(key);
  if (!live) {
    try {
      live = remember(key, await searchLive(query, apiKey()));
    } catch {
      live = [];
    }
  }
  const seen = new Set(demo.map((s) => s.unitid));
  return [...demo, ...live.filter((s) => !seen.has(s.unitid))];
}

/**
 * Scorecard numbers for one school and one program (CIP 4 digits, bachelor's).
 * Without a key, or if the API fails, the cache answers; null if neither has the school.
 */
export async function getSchool(unitid: number, cip4: string): Promise<ScorecardResult | null> {
  const cached = CACHE.get(unitid);
  const fromCache = (): ScorecardResult | null => {
    if (!cached) return null;
    const { cip4: cachedCip, fetchedAt: _at, ...result } = cached;
    void _at;
    // The cache holds one program; for another one the program figure is unknown.
    const same = cachedCip === cip4;
    return {
      ...result,
      programEarnings: same ? result.programEarnings : null,
      programDebt: same ? (result.programDebt ?? null) : null,
      source: "cache",
    };
  };
  if (cached && !hasKey()) return fromCache();

  const key = `id:${unitid}:${cip4}`;
  const hit = recall<ScorecardResult | null>(key);
  if (hit !== undefined) return hit;
  try {
    const live = await fetchLive(unitid, cip4, apiKey());
    return remember(key, live ?? fromCache());
  } catch {
    return fromCache();
  }
}
