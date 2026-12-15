// S7: refresh fixtures/scorecard/<unitid>.json for the demo stand-in schools (one API request).
//   node --env-file-if-exists=.env.local --disable-warning=MODULE_TYPELESS_PACKAGE_JSON scripts/cache-scorecard.mjs [unitid ...]
// Uses SCORECARD_API_KEY, else DEMO_KEY (about 10 requests an hour).
// A new unitid also needs one line in lib/scorecard/index.ts (the route imports cache files statically).
import { readFileSync, writeFileSync } from "node:fs";
import { fetchRaw, toResult } from "../lib/scorecard/scorecard.ts";

const map = JSON.parse(readFileSync("fixtures/scorecard/demo-map.json", "utf8"));
const ids = process.argv.slice(2).map(Number).filter(Boolean);
const unitids = ids.length ? ids : map.schools.map((s) => s.unitid);
const key = process.env.SCORECARD_API_KEY || "DEMO_KEY";

const rows = await fetchRaw(unitids, key);
for (const row of rows) {
  const result = toResult(row, map.cip4, "cache");
  const file = `fixtures/scorecard/${result.unitid}.json`;
  writeFileSync(file, JSON.stringify({ ...result, cip4: map.cip4, fetchedAt: new Date().toISOString().slice(0, 10) }, null, 2) + "\n");
  console.log(file, JSON.stringify(result));
  if (result.programEarnings === null) {
    const programs = row["latest.programs.cip_4_digit"];
    console.log("  no program earnings; programs field:", JSON.stringify(programs)?.slice(0, 300));
  }
}
if (rows.length < unitids.length) console.log(`only ${rows.length} of ${unitids.length} schools returned`);
