// Checks that the keys in .env.local work. Run: npm run check:keys
const adaptionKey = process.env.ADAPTION_API_KEY;
const scorecardKey = process.env.SCORECARD_API_KEY;
const base = process.env.ADAPTION_BASE_URL ?? "https://api.prod.adaptionlabs.ai";
let ok = true;

if (!adaptionKey) {
  console.log("adaption: ADAPTION_API_KEY is not set (the app will run in mock mode)");
  ok = false;
} else {
  const res = await fetch(`${base}/api/v1/models?type=hosted`, { headers: { Authorization: `Bearer ${adaptionKey}` } });
  const body = await res.json().catch(() => ({}));
  const ids = (body.data ?? []).map((m) => m.id);
  console.log(`adaption: HTTP ${res.status}, ${ids.length} models${ids.length ? ": " + ids.join(", ") : ""}`);
  ok &&= res.ok;
}

const scKey = scorecardKey || "DEMO_KEY";
const sc = await fetch(
  `https://api.data.gov/ed/collegescorecard/v1/schools?api_key=${scKey}&per_page=1&fields=school.name`,
);
console.log(`scorecard: HTTP ${sc.status}${scorecardKey ? "" : " (DEMO_KEY, rate-limited)"}`);
ok &&= sc.ok;

process.exitCode = ok ? 0 : 1;
