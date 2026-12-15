/**
 * College Scorecard API (api.data.gov), pure part: no Next, no "server-only", so
 * scripts/cache-scorecard.mjs can import it with plain Node. The route uses lib/scorecard/index.ts.
 * Field names: College Scorecard Data Dictionary (institution and field-of-study files).
 * Privacy-suppressed values come back as null (or a string in some exports): both become null here.
 */
import type { ScorecardResult, ScorecardSchool } from "@/lib/contracts";

export const SCORECARD_URL = "https://api.data.gov/ed/collegescorecard/v1/schools";

/** Bachelor's degree in the field-of-study data (credential.level). */
export const BACHELOR_LEVEL = 3;

const SCHOOL_FIELDS = ["id", "school.name", "school.city", "school.state"];
const DETAIL_FIELDS = [
  ...SCHOOL_FIELDS,
  "latest.cost.roomboard.oncampus",
  "latest.cost.roomboard.offcampus",
  "latest.aid.median_debt.completers.overall",
  "latest.earnings.10_yrs_after_entry.median",
  "latest.programs.cip_4_digit.code",
  "latest.programs.cip_4_digit.credential.level",
  "latest.programs.cip_4_digit.earnings.1_yr.overall_median_earnings",
  "latest.programs.cip_4_digit.debt.staff_grad_plus.all.eval_inst.median",
];

type Raw = Record<string, unknown>;

/** obj["a.b.c"] if the API flattened the key, else obj.a.b.c. */
function get(obj: unknown, path: string): unknown {
  if (!obj || typeof obj !== "object") return undefined;
  const o = obj as Raw;
  if (path in o) return o[path];
  let cur: unknown = o;
  for (const k of path.split(".")) {
    if (!cur || typeof cur !== "object") return undefined;
    cur = (cur as Raw)[k];
  }
  return cur;
}

/** A dollar figure, or null when missing / privacy-suppressed. */
const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const str = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v : null);

export function toSchool(raw: Raw): ScorecardSchool {
  return {
    unitid: Number(get(raw, "id")),
    name: String(get(raw, "school.name") ?? ""),
    city: str(get(raw, "school.city")),
    state: str(get(raw, "school.state")),
  };
}

/**
 * One API row -> ScorecardResult. programEarnings: median earnings one year after completing
 * the bachelor's in `cip4` at this school (the "first salary"), null if no such program or suppressed.
 */
export function toResult(raw: Raw, cip4: string, source: ScorecardResult["source"]): ScorecardResult {
  const programs = get(raw, "latest.programs.cip_4_digit");
  const program = Array.isArray(programs)
    ? programs.find((p) => String(get(p, "code")) === cip4 && Number(get(p, "credential.level")) === BACHELOR_LEVEL)
    : undefined;
  return {
    ...toSchool(raw),
    medianDebt: num(get(raw, "latest.aid.median_debt.completers.overall")),
    medianEarnings: num(get(raw, "latest.earnings.10_yrs_after_entry.median")),
    programEarnings: num(get(program, "earnings.1_yr.overall_median_earnings")),
    programDebt: num(get(program, "debt.staff_grad_plus.all.eval_inst.median")),
    roomBoard: num(get(raw, "latest.cost.roomboard.oncampus")) ?? num(get(raw, "latest.cost.roomboard.offcampus")),
    source,
  };
}

async function call(params: Record<string, string>, apiKey: string, signal?: AbortSignal): Promise<Raw[]> {
  const url = `${SCORECARD_URL}?${new URLSearchParams({ api_key: apiKey, ...params })}`;
  const res = await fetch(url, { signal: signal ?? AbortSignal.timeout(10_000) });
  if (!res.ok) throw new Error(`Scorecard API ${res.status}`);
  const json = (await res.json()) as { results?: Raw[] };
  return json.results ?? [];
}

/** Schools whose name matches `q`, largest first. */
export async function searchLive(q: string, apiKey: string, limit = 8): Promise<ScorecardSchool[]> {
  const rows = await call(
    { "school.search": q, fields: SCHOOL_FIELDS.join(","), per_page: String(limit), sort: "latest.student.size:desc" },
    apiKey,
  );
  return rows.map(toSchool).filter((s) => s.unitid && s.name);
}

/** Raw rows for several schools in one request (the DEMO_KEY allows only ~10 requests an hour). */
export async function fetchRaw(unitids: number[], apiKey: string): Promise<Raw[]> {
  return call({ id: unitids.join(","), fields: DETAIL_FIELDS.join(","), per_page: String(unitids.length) }, apiKey);
}

export async function fetchLive(unitid: number, cip4: string, apiKey: string): Promise<ScorecardResult | null> {
  const [row] = await fetchRaw([unitid], apiKey);
  return row ? toResult(row, cip4, "live") : null;
}
