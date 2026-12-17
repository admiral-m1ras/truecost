/** Cases the pre-submission audit found (17.12.2026). Each one failed before its fix. */
import { describe, expect, it } from "vitest";
import { DEFAULT_ASSUMPTIONS as A, type AidItem, type ExtractedOffer } from "@/lib/contracts";
import { analyzeOffer, classifyItem } from "@/lib/engine";

const item = (label: string, amount: number, typeGuess: AidItem["typeGuess"] = "other", period: AidItem["period"] = "year"): AidItem => ({
  label, amount, period, typeGuess, renewable: "unknown", condition: null, evidence: label,
});
const offer = (over: Partial<ExtractedOffer>): ExtractedOffer => ({
  school: "Test U",
  academicYear: "2027-2028",
  termsPerYear: 2,
  coa: { tuitionFees: null, housingFood: null, books: null, transportation: null, personal: null, other: null, total: null, period: "year" },
  aidItems: [],
  stated: { totalAid: null, netCost: null, netCostLabel: null },
  ...over,
});
const codes = (o: ExtractedOffer) => analyzeOffer(o, A, "t").flags.map((f) => f.code);

describe("classifyItem: words, not substrings", () => {
  it("a Sloan Scholarship is a gift, not a loan", () => {
    expect(classifyItem(item("Alfred P. Sloan Scholarship", 5000, "outside_scholarship")).category).toBe("gift");
  });
  it("loans and Loan still read as loans", () => {
    expect(classifyItem(item("Federal Direct Loans", 5500)).category).toBe("loan_student");
    expect(classifyItem(item("Nursing Scholarship Loan", 2000)).category).toBe("loan_student");
  });
  it("an FWS Award is work-study, not a gift", () => {
    expect(classifyItem(item("FWS Award", 2500, "work_study")).category).toBe("earned");
  });
  it("private education and private student loans are private", () => {
    expect(classifyItem(item("Private Education Loan", 8000)).category).toBe("loan_private");
    expect(classifyItem(item("Private Student Loan", 8000)).category).toBe("loan_private");
  });
});

describe("cost of attendance", () => {
  it("a letter that prints only a total already counts living costs: nothing is added", () => {
    const o = offer({
      coa: { tuitionFees: null, housingFood: null, books: null, transportation: null, personal: null, other: null, total: 78000, period: "year" },
      aidItems: [item("Presidential Scholarship", 30000, "institutional_grant")],
      stated: { totalAid: 30000, netCost: 48000, netCostLabel: "You pay" },
    });
    const a = analyzeOffer(o, A, "t");
    expect(a.coa.total).toBe(78000);
    expect(a.netPriceGao).toBe(48000);
    expect(codes(o)).not.toContain("NET_UNDERSTATED");
    expect(codes(o)).not.toContain("MISSING_INDIRECT");
  });
  it("a per-semester letter's own totals are per semester too", () => {
    const o = offer({
      coa: { tuitionFees: 20000, housingFood: 7000, books: 600, transportation: 500, personal: 1000, other: null, total: 29100, period: "term" },
      aidItems: [item("University Grant", 12000, "institutional_grant", "term")],
      stated: { totalAid: 12000, netCost: 17100, netCostLabel: "Balance due this semester" },
    });
    const a = analyzeOffer(o, A, "t");
    expect(a.netPriceGao).toBe(34200);
    expect(a.statedNetCost).toBe(34200);
    expect(codes(o)).not.toContain("NET_UNDERSTATED");
  });
});

describe("LOAN_IN_AWARD", () => {
  const base = {
    coa: { tuitionFees: 40000, housingFood: 14000, books: 1200, transportation: 1000, personal: 2000, other: null, total: 58200, period: "year" as const },
    aidItems: [item("University Grant", 20000, "institutional_grant"), item("Federal Work-Study", 5000, "work_study"), item("Federal Direct Subsidized Loan", 3500, "direct_subsidized")],
  };
  it("total aid of grants plus work-study is not loans", () => {
    expect(codes(offer({ ...base, stated: { totalAid: 25000, netCost: null, netCostLabel: null } }))).not.toContain("LOAN_IN_AWARD");
  });
  it("total aid that includes the loans, with no 'you pay', is flagged", () => {
    expect(codes(offer({ ...base, stated: { totalAid: 28500, netCost: null, netCostLabel: null } }))).toContain("LOAN_IN_AWARD");
  });
  it("an honest 'you pay' is not flagged even if a total line sums grants and loans", () => {
    expect(codes(offer({ ...base, stated: { totalAid: 23500, netCost: 38200, netCostLabel: "Net price" } }))).not.toContain("LOAN_IN_AWARD");
  });
  it("a 'you pay' that subtracts the loans is flagged", () => {
    expect(codes(offer({ ...base, stated: { totalAid: 28500, netCost: 29700, netCostLabel: "You pay" } }))).toContain("LOAN_IN_AWARD");
  });
});

describe("federal loan names without the word loan", () => {
  it("Stafford and Perkins are loans, whatever the model guessed", () => {
    expect(classifyItem(item("Federal Direct Stafford", 5500, "pell")).category).toBe("loan_student");
    expect(classifyItem(item("Perkins", 2000, "institutional_grant")).category).toBe("loan_student");
  });
});

describe("grants that replace loans", () => {
  it("No-Loan Grant, Loan Replacement Grant and Loan-Free Scholarship are gifts", () => {
    for (const label of ["No-Loan Grant", "Loan Replacement Grant", "Loan-Free Scholarship"]) {
      expect(classifyItem(item(label, 6000, "institutional_grant")).category).toBe("gift");
    }
  });
});
