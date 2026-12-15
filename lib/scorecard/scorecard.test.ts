import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { toResult } from "@/lib/scorecard/scorecard";
import { getSchool, searchSchools } from "@/lib/scorecard";
import { GET } from "@/app/api/scorecard/route";
import type { ScorecardResult } from "@/lib/contracts";

const row = {
  id: 216597,
  "school.name": "Villanova University",
  "school.city": "Villanova",
  "school.state": "PA",
  "latest.cost.roomboard.oncampus": null,
  "latest.cost.roomboard.offcampus": 16000,
  "latest.aid.median_debt.completers.overall": "PrivacySuppressed",
  "latest.earnings.10_yrs_after_entry.median": 115382,
  "latest.programs.cip_4_digit": [
    { code: "5138", credential: { level: 5 }, earnings: { "1_yr": { overall_median_earnings: 130000 } } },
    {
      code: "5138",
      credential: { level: 3 },
      earnings: { "1_yr": { overall_median_earnings: 95659 } },
      debt: { staff_grad_plus: { all: { eval_inst: { median: 24878 } } } },
    },
    { code: "5201", credential: { level: 3 }, earnings: { "1_yr": { overall_median_earnings: 70000 } } },
  ],
};

describe("toResult", () => {
  it("takes the bachelor's program for the CIP code, not the master's", () => {
    expect(toResult(row, "5138", "live").programEarnings).toBe(95659);
    expect(toResult(row, "5138", "live").programDebt).toBe(24878);
  });
  it("turns privacy-suppressed values into null", () => {
    expect(toResult(row, "5138", "live").medianDebt).toBeNull();
    const suppressed = { ...row, "latest.programs.cip_4_digit": [{ code: "5138", credential: { level: 3 }, earnings: { "1_yr": { overall_median_earnings: null } } }] };
    expect(toResult(suppressed, "5138", "live").programEarnings).toBeNull();
  });
  it("is null when the school has no such program", () => {
    expect(toResult(row, "1107", "live").programEarnings).toBeNull();
    expect(toResult(row, "1107", "live").programDebt).toBeNull();
  });
  it("uses off-campus room and board when on-campus is missing", () => {
    expect(toResult(row, "5138", "live").roomBoard).toBe(16000);
  });
});

describe("without SCORECARD_API_KEY", () => {
  const key = process.env.SCORECARD_API_KEY;
  beforeEach(() => {
    delete process.env.SCORECARD_API_KEY;
    vi.stubGlobal("fetch", vi.fn(() => Promise.reject(new Error("offline"))));
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    if (key) process.env.SCORECARD_API_KEY = key;
  });

  it("answers a demo school from the cache, without the network", async () => {
    const r = await getSchool(216597, "5138");
    expect(r).toMatchObject({ unitid: 216597, source: "cache" });
    expect(r?.programEarnings).toBeGreaterThan(0);
    expect(r?.roomBoard).toBeGreaterThan(0);
    expect(fetch).not.toHaveBeenCalled();
  });
  it("does not reuse the cached program figure for another program", async () => {
    expect((await getSchool(216597, "1107"))?.programEarnings).toBeNull();
  });
  it("finds the stand-in for a fictional demo school even when the API is down", async () => {
    const list = await searchSchools("Whitmore");
    expect(list[0]).toMatchObject({ unitid: 216597 });
    expect(list[0].name).toContain("Whitmore University");
  });
  it("route: ?unitid= gives a ScorecardResult, a bad id gives 400, an unknown school 404", async () => {
    const ok = await GET(new Request("http://x/api/scorecard?unitid=204796&cip4=5138"));
    expect(ok.status).toBe(200);
    expect(((await ok.json()) as ScorecardResult).source).toBe("cache");
    expect((await GET(new Request("http://x/api/scorecard?unitid=abc"))).status).toBe(400);
    expect((await GET(new Request("http://x/api/scorecard?unitid=999999"))).status).toBe(404);
  });
});
