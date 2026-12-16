/**
 * Spec for the engine (lib/engine/index.ts). The numbers are the ones in the demo and the video.
 * Rules: docs/rules.md. Expected numbers: docs/demo-numbers.md (computed by script, not by eye).
 */
import { describe, expect, it } from "vitest";
import { DEFAULT_ASSUMPTIONS as A, type AidItem, type ExtractedOffer, type FlagCode } from "@/lib/contracts";
import { analyzeOffer, classifyItem, compareOffers, matchAsk, monthlyPayment, repaymentYears, withExtraGrant } from "@/lib/engine";
import whitmore from "@/fixtures/offers/whitmore.json";
import lakeview from "@/fixtures/offers/lakeview.json";
import lakeside from "@/fixtures/offers/lakeside.json";

const W = whitmore as ExtractedOffer;
const V = lakeview as ExtractedOffer;
const S = lakeside as ExtractedOffer;
const codes = (o: ExtractedOffer) => analyzeOffer(o, A, "x").flags.map((f) => f.code);

describe("monthlyPayment and repaymentYears", () => {
  it("matches the standard amortisation formula", () => {
    expect(monthlyPayment(10000, 6, 10)).toBeCloseTo(111.02, 2);
  });
  it("handles a zero rate", () => {
    expect(monthlyPayment(12000, 0, 10)).toBeCloseTo(100, 6);
  });
  it("picks the Tiered Standard term from the balance", () => {
    expect(repaymentYears(0, A.repaymentTiers)).toBe(10);
    expect(repaymentYears(24999, A.repaymentTiers)).toBe(10);
    expect(repaymentYears(25000, A.repaymentTiers)).toBe(15);
    expect(repaymentYears(52000, A.repaymentTiers)).toBe(20);
    expect(repaymentYears(100000, A.repaymentTiers)).toBe(25);
  });
});

describe("classifyItem", () => {
  const item = (label: string, typeGuess: AidItem["typeGuess"]): AidItem => ({
    label,
    typeGuess,
    amount: 1000,
    period: "year",
    renewable: "unknown",
    condition: null,
    evidence: label,
  });
  it.each([
    ["Federal Pell Grant", "pell", "gift"],
    ["Presidential Scholarship", "merit_scholarship", "gift"],
    ["Federal Work-Study", "work_study", "earned"],
    ["Federal Direct Subsidized Loan", "direct_subsidized", "loan_student"],
    ["Federal Direct Unsubsidized Loan", "direct_unsubsidized", "loan_student"],
    ["Federal Parent PLUS Loan", "parent_plus", "loan_parent"],
    ["Sallie Mae Smart Option Student Loan", "private_loan", "loan_private"],
  ] as const)("%s -> %s", (label, guess, category) => {
    expect(classifyItem(item(label, guess)).category).toBe(category);
  });
  it("never turns a loan into a gift, even if the model guessed wrong", () => {
    expect(classifyItem(item("Federal Parent PLUS Loan", "institutional_grant")).category).toBe("loan_parent");
    expect(classifyItem(item("Nursing Scholarship Loan", "merit_scholarship")).category).toBe("loan_student");
  });
  it("trusts the label over the guess, but asks for review when they disagree", () => {
    const r = classifyItem(item("Whitmore Grant", "direct_unsubsidized"));
    expect(r.category).toBe("gift");
    expect(r.needsReview).toBe(true);
  });
  it("marks unknown lines for review instead of guessing", () => {
    const r = classifyItem(item("Enrollment Credit", "other"));
    expect(r.category).toBe("unknown");
    expect(r.needsReview).toBe(true);
  });
});

describe("analyzeOffer: Whitmore (cheapest on paper, most expensive in fact)", () => {
  const a = () => analyzeOffer(W, A, "whitmore");
  it("keeps the id and splits the award", () => {
    expect(a().id).toBe("whitmore");
    expect(a().totals).toMatchObject({ gift: 27000, earned: 2500, loan_student: 5500, loan_parent: 13000, unknown: 0 });
  });
  it("imputes the missing living costs", () => {
    expect(a().coa).toEqual({ total: 82500, imputed: true, missing: ["housingFood", "books", "transportation", "personal"] });
  });
  it("computes the GAO net price and explains the understatement", () => {
    expect(a().netPriceGao).toBe(55500);
    expect(a().statedNetCost).toBe(15500);
    expect(a().understatement).toEqual({
      total: 40000,
      indirectOmitted: 19000,
      loansSubtracted: 18500,
      workStudySubtracted: 2500,
      unexplained: 0,
    });
  });
  it("projects four years and the debt", () => {
    const f = a().fourYear;
    expect(f.netPriceByYear[0]).toBeCloseTo(55500, 2);
    expect(f.netPriceByYear[3]).toBeCloseTo(63149.98, 2);
    expect(f.totalNetPrice).toBeCloseTo(237149.23, 2);
    expect(f.studentDebt).toBe(22000);
    expect(f.parentDebt).toBe(52000);
    expect(a().monthly).toMatchObject({ studentYears: 10, parentYears: 20 });
    expect(a().monthly.student).toBeCloseTo(250.03, 2);
    expect(a().monthly.parent).toBeCloseTo(470.2, 2);
  });
  it("raises the right flags", () => {
    const flags = analyzeOffer(W, A, "whitmore").flags;
    const c = flags.map((f) => f.code);
    for (const f of ["LOAN_IN_AWARD", "PARENT_PLUS", "MISSING_INDIRECT", "NET_UNDERSTATED", "CONDITIONAL", "WORK_STUDY"] as FlagCode[]) {
      expect(c).toContain(f);
    }
    expect(c).not.toContain("ONE_TIME_GIFT");
    expect(c).not.toContain("PLUS_OVER_CAP");
    expect(flags.find((f) => f.code === "WORK_STUDY")?.severity).toBe("medium");
    expect(flags.find((f) => f.code === "LOAN_IN_AWARD")?.amount).toBe(18500);
  });
});

describe("analyzeOffer: Lakeview (honest letter)", () => {
  it("agrees with the letter and raises no flags", () => {
    const a = analyzeOffer(V, A, "lakeview");
    expect(a.coa).toEqual({ total: 28900, imputed: false, missing: [] });
    expect(a.netPriceGao).toBe(19200);
    expect(a.understatement).toEqual({ total: 0, indirectOmitted: 0, loansSubtracted: 0, workStudySubtracted: 0, unexplained: 0 });
    expect(a.fourYear.totalNetPrice).toBeCloseTo(82106.82, 2);
    expect(a.fourYear.studentDebt).toBe(14000);
    expect(a.flags).toEqual([]);
  });
});

describe("analyzeOffer: Lakeside (front-loaded grant)", () => {
  it("drops the one-time grant after year 1", () => {
    const a = analyzeOffer(S, A, "lakeside");
    expect(a.coa).toEqual({ total: 65600, imputed: false, missing: [] });
    expect(a.netPriceGao).toBe(26600);
    expect(a.understatement).toMatchObject({ total: 5500, loansSubtracted: 5500, indirectOmitted: 0, unexplained: 0 });
    expect(a.fourYear.netPriceByYear[1]).toBeCloseTo(33568, 2);
    expect(a.fourYear.totalNetPrice).toBeCloseTo(133445.93, 2);
    expect(a.fourYear.parentDebt).toBe(0);
  });
  it("raises the right flags", () => {
    const c = codes(S);
    for (const f of ["LOAN_IN_AWARD", "NET_UNDERSTATED", "ONE_TIME_GIFT", "CONDITIONAL"] as FlagCode[]) {
      expect(c).toContain(f);
    }
    for (const f of ["PARENT_PLUS", "MISSING_INDIRECT", "WORK_STUDY"] as FlagCode[]) {
      expect(c).not.toContain(f);
    }
  });
});

describe("analyzeOffer: edge cases", () => {
  it("converts per-term amounts to a year", () => {
    const termly: ExtractedOffer = {
      ...V,
      aidItems: V.aidItems.map((i) => ({ ...i, amount: i.amount / 2, period: "term" as const })),
    };
    expect(analyzeOffer(termly, A, "t").totals.gift).toBe(9700);
  });
  it("returns no understatement when the letter states no cost", () => {
    const silent: ExtractedOffer = { ...S, stated: { totalAid: null, netCost: null, netCostLabel: null } };
    expect(analyzeOffer(silent, A, "s").understatement).toBeNull();
  });
  it("flags Parent PLUS above the yearly cap", () => {
    const big: ExtractedOffer = {
      ...W,
      aidItems: W.aidItems.map((i) => (i.typeGuess === "parent_plus" ? { ...i, amount: 25000 } : i)),
    };
    expect(codes(big)).toContain("PLUS_OVER_CAP");
  });
});

describe("analyzeOffer: Parent PLUS limits ($20,000 a year, $65,000 in total)", () => {
  const withPlus = (perYear: number): ExtractedOffer => ({
    ...W,
    aidItems: W.aidItems.map((i) => (i.typeGuess === "parent_plus" ? { ...i, amount: perYear } : i)),
  });
  const plusFlag = (o: ExtractedOffer) => analyzeOffer(o, A, "x").flags.find((f) => f.code === "PLUS_OVER_CAP");

  it("caps the parents' debt at what they can borrow and counts the rest as a gap", () => {
    const a = analyzeOffer(withPlus(25000), A, "x");
    expect(a.fourYear.parentDebt).toBe(65000);
    expect(a.monthly.parentYears).toBe(20);
    const f = plusFlag(withPlus(25000));
    expect(f?.amount).toBe(35000);
    expect(f?.severity).toBe("medium");
    expect(f?.title).toBe("Parent PLUS above the yearly cap");
  });
  it("catches the total cap even when every year is under $20,000", () => {
    expect(analyzeOffer(withPlus(18000), A, "x").fourYear.parentDebt).toBe(65000);
    expect(plusFlag(withPlus(18000))?.amount).toBe(7000);
    expect(plusFlag(withPlus(18000))?.title).toBe("Parent PLUS would pass the $65,000 total cap");
  });
  it("raises nothing at exactly $65,000 over four years", () => {
    expect(analyzeOffer(withPlus(16250), A, "x").fourYear.parentDebt).toBe(65000);
    expect(plusFlag(withPlus(16250))).toBeUndefined();
  });
});

describe("compareOffers", () => {
  it("finds the cheapest four-year option by id", () => {
    const r = compareOffers([analyzeOffer(W, A, "w"), analyzeOffer(V, A, "v"), analyzeOffer(S, A, "s")]);
    expect(r.cheapestId).toBe("v");
    expect(r.deltas.v).toBe(0);
    expect(r.deltas.s).toBeCloseTo(51339.11, 2);
    expect(r.deltas.w).toBeCloseTo(155042.41, 2);
  });
});

describe("matchAsk and withExtraGrant (what to ask for)", () => {
  const all = [analyzeOffer(W, A, "w"), analyzeOffer(V, A, "v"), analyzeOffer(S, A, "s")];
  const c = compareOffers(all);
  const lakeviewTotal = all[1].fourYear.totalNetPrice;

  it("spreads the four-year gap over four years, rounded up", () => {
    expect(matchAsk(all[0], c)).toBe(38761); // $155,042 / 4
    expect(matchAsk(all[1], c)).toBe(0); // already the cheapest
  });
  it("with that much more grant aid Whitmore costs no more than Lakeview, and a dollar less is not enough", () => {
    const ask = matchAsk(all[0], c);
    expect(analyzeOffer(withExtraGrant(W, ask), A, "w").fourYear.totalNetPrice).toBeLessThanOrEqual(lakeviewTotal);
    expect(analyzeOffer(withExtraGrant(W, ask - 1), A, "w").fourYear.totalNetPrice).toBeGreaterThan(lakeviewTotal);
  });
  it("adds a renewable gift every year and leaves the letter itself alone", () => {
    const a = analyzeOffer(withExtraGrant(W, 5000), A, "w");
    expect(a.totals.gift).toBe(all[0].totals.gift + 5000);
    expect(a.netPriceGao).toBe(all[0].netPriceGao - 5000);
    expect(a.fourYear.totalNetPrice).toBeCloseTo(all[0].fourYear.totalNetPrice - 20000, 6);
    expect(W.aidItems).toHaveLength(all[0].items.length);
    expect(withExtraGrant(W, 0)).toBe(W);
  });
});
