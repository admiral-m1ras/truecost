/**
 * GET /api/scorecard?q=villanova           -> ScorecardSchool[] (demo stand-ins first, then the API)
 * GET /api/scorecard?unitid=216597&cip4=5138 -> ScorecardResult, 404 if there is no data
 * cip4 defaults to 5138 (Registered Nursing). Only the bachelor's program counts.
 * Without SCORECARD_API_KEY the demo schools come from fixtures/scorecard (source: "cache").
 */
import { getSchool, searchSchools } from "@/lib/scorecard";
import { clientIp, scorecardLimiter } from "@/lib/ai/rateLimit";

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  // Each new query spends the shared api.data.gov quota (about 1,000 calls an hour).
  const gate = scorecardLimiter.take(clientIp(request));
  if (!gate.ok) return Response.json({ error: gate.message }, { status: 429, headers: { "Retry-After": String(gate.retryAfterSec) } });
  const q = params.get("q");
  if (q !== null) return Response.json(await searchSchools(q));

  const unitid = params.get("unitid") ?? "";
  const cip4 = params.get("cip4") ?? "5138";
  if (!/^\d{6,8}$/.test(unitid)) return Response.json({ error: "Pass ?q=<name> or ?unitid=<6-digit IPEDS id>." }, { status: 400 });
  if (!/^\d{4}$/.test(cip4)) return Response.json({ error: "cip4 is a 4-digit CIP code, e.g. 5138." }, { status: 400 });

  const result = await getSchool(Number(unitid), cip4);
  if (!result) return Response.json({ error: "No College Scorecard data for this school." }, { status: 404 });
  return Response.json(result);
}
