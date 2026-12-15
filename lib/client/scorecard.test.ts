import { describe, expect, it } from "vitest";
import type { ExtractedOffer } from "@/lib/contracts";
import whitmore from "@/fixtures/offers/whitmore.json";
import { entryFromSample } from "./entries";
import { debtToSalary, fictionalNameOf, ratioLabel, scorecardTarget } from "./scorecard";
import type { OfferEntry } from "./types";

function entry(patch: Partial<OfferEntry>): OfferEntry {
  return { ...entryFromSample("whitmore", "whitmore.txt", whitmore as ExtractedOffer), ...patch };
}

describe("scorecardTarget", () => {
  it("maps a demo letter to its stand-in by the fictional name", () => {
    expect(scorecardTarget(entry({}))).toEqual({
      unitid: 216597,
      standIn: { real: "Villanova University", fictional: "Whitmore University" },
    });
  });

  it("ignores case, spacing and punctuation in the name", () => {
    expect(scorecardTarget(entry({ school: "  whitmore  university. " }))?.unitid).toBe(216597);
  });

  it("returns null for a college that is neither picked nor a demo school", () => {
    expect(scorecardTarget(entry({ school: "Some Unknown College" }))).toBeNull();
    expect(scorecardTarget(entry({ school: "" }))).toBeNull();
  });

  it("uses the id the student picked, and labels it a stand-in only for the fictional name", () => {
    expect(scorecardTarget(entry({ unitid: 216597 }))?.standIn?.real).toBe("Villanova University");
    expect(scorecardTarget(entry({ unitid: 216597, school: "Villanova University" }))).toEqual({ unitid: 216597, standIn: null });
    expect(scorecardTarget(entry({ unitid: 123456, school: "Any College" }))).toEqual({ unitid: 123456, standIn: null });
  });
});

describe("fictionalNameOf", () => {
  it("reads the fictional name out of a stand-in suggestion", () => {
    expect(fictionalNameOf("Villanova University (demo stand-in for Whitmore University)")).toBe("Whitmore University");
    expect(fictionalNameOf("Villanova University")).toBeNull();
  });
});

describe("debtToSalary", () => {
  it("divides debt by the first salary", () => {
    expect(debtToSalary(24878, 95659)).toBeCloseTo(0.26, 2);
    expect(ratioLabel(24878 / 95659)).toBe("0.26×");
  });

  it("is null when either figure is missing or the salary is not positive", () => {
    expect(debtToSalary(null, 90000)).toBeNull();
    expect(debtToSalary(20000, null)).toBeNull();
    expect(debtToSalary(20000, 0)).toBeNull();
  });
});
