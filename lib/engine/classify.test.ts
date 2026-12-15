/**
 * Keywords added after the S9 benchmark (eval/README.md): wordings the base table missed.
 * The benchmark numbers in README were measured before these were added.
 */
import { describe, expect, it } from "vitest";
import type { AidItem } from "@/lib/contracts";
import { classifyItem } from "@/lib/engine";

const line = (label: string, typeGuess: AidItem["typeGuess"] = "other"): AidItem => ({
  label,
  amount: 1000,
  period: "year",
  typeGuess,
  renewable: "unknown",
  condition: null,
  evidence: label,
});

describe("classifyItem: wordings from the benchmark", () => {
  it("reads 'Direct PLUS (Parent)' as a parent loan even when the model guessed a student loan (miss L28)", () => {
    expect(classifyItem(line("Direct PLUS (Parent)", "direct_unsubsidized"))).toEqual({
      category: "loan_parent",
      ruleId: "kw:parent_plus",
      needsReview: true,
    });
  });
  it("reads a 'Direct PLUS Loan' line as a parent loan", () => {
    expect(classifyItem(line("Federal Direct PLUS Loan")).category).toBe("loan_parent");
  });
  it("knows short and campus wordings", () => {
    expect(classifyItem(line("Direct Unsub")).ruleId).toBe("kw:direct_unsubsidized");
    expect(classifyItem(line("Federal SEOG")).ruleId).toBe("kw:fseog");
    expect(classifyItem(line("Trustee Award")).ruleId).toBe("kw:merit_scholarship");
    expect(classifyItem(line("Student Employment")).category).toBe("earned");
    expect(classifyItem(line("Campus Job Program")).category).toBe("earned");
  });
});
