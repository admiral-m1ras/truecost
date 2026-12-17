/**
 * TrueCost engine: one extracted aid letter in, an honest analysis out.
 *
 * Pure and deterministic: no I/O, no AI, no clock. Every number the UI, the appeal letter and the
 * video show comes from here, so the model can only read a letter, never invent a figure.
 * It runs in the browser, which is why each edit in Review recalculates at once.
 *
 * Rules: docs/rules.md (section numbers below). Spec: lib/engine/engine.spec.test.ts.
 * Data: AID_TYPE_TABLE and SOURCES in ./aidTypes.ts. Written with AI assistance (see README).
 */
import {
  PARENT_PLUS_ANNUAL_CAP,
  PARENT_PLUS_TOTAL_CAP,
  type AidItem,
  type AidType,
  type Assumptions,
  type Category,
  type ClassifiedItem,
  type Comparison,
  type ExtractedOffer,
  type Flag,
  type OfferAnalysis,
  type Understatement,
} from "@/lib/contracts";
import { AID_TYPE_TABLE, SOURCES } from "@/lib/engine/aidTypes";

// ---------------------------------------------------------------------------------------------
// Loans: payment and term (rules.md, section 8)
// ---------------------------------------------------------------------------------------------

/** Standard amortised monthly payment. aprPct = 6.52 means 6.52% a year. */
export function monthlyPayment(principal: number, aprPct: number, years: number): number {
  if (principal <= 0) return 0;
  const monthlyRate = aprPct / 100 / 12;
  const months = years * 12;
  if (monthlyRate === 0) return principal / months;
  return (principal * monthlyRate) / (1 - (1 + monthlyRate) ** -months);
}

/** Tiered Standard plan: the first tier whose cap is above the balance; the last tier has no cap. */
export function repaymentYears(balance: number, tiers: Assumptions["repaymentTiers"]): number {
  const tier = tiers.find((t) => t.maxBalance === null || balance < t.maxBalance);
  if (!tier) throw new Error("repaymentTiers must end with a tier whose maxBalance is null");
  return tier.years;
}

// ---------------------------------------------------------------------------------------------
// Classification of one aid line (rules.md, section 2)
// ---------------------------------------------------------------------------------------------

const typeInfo = (type: AidType) => AID_TYPE_TABLE.find((t) => t.type === type);
const categoryOf = (type: AidType): Category => typeInfo(type)?.category ?? "unknown";
const keywordsOf = (type: AidType): string[] => typeInfo(type)?.keywords ?? [];

/**
 * Decides what a line really is, from its label first and the model's guess last:
 * 1. A label with the word "loan" is a loan, whatever else it says ("Nursing Scholarship Loan").
 *    A whole word: "Sloan Scholarship" is not a loan.
 * 2. Otherwise the longest keyword match in AID_TYPE_TABLE wins; disagreeing with the guess means
 *    a human should look.
 * 3. With no keyword, the guess decides and a human should look.
 */
export function classifyItem(item: AidItem): Pick<ClassifiedItem, "category" | "ruleId" | "needsReview"> {
  const label = item.label.toLowerCase();

  // "No-Loan Grant", "Loan Replacement Grant", "Loan-Free Scholarship": gifts that replace loans, not loans.
  const replacesLoans = /\bno[- ]loans?\b|\bloans?[- ](replacement|free)\b/.test(label);
  if (/\bloans?\b/.test(label) && !replacesLoans) {
    const category: Category = keywordsOf("parent_plus").some((k) => label.includes(k))
      ? "loan_parent"
      : keywordsOf("private_loan").some((k) => label.includes(k))
        ? "loan_private"
        : "loan_student";
    return { category, ruleId: "label-loan", needsReview: false };
  }

  let best: { type: AidType; length: number } | null = null;
  for (const info of AID_TYPE_TABLE) {
    for (const keyword of info.keywords) {
      if (label.includes(keyword) && (!best || keyword.length > best.length)) {
        best = { type: info.type, length: keyword.length };
      }
    }
  }
  if (best) {
    const category = categoryOf(best.type);
    return { category, ruleId: `kw:${best.type}`, needsReview: category !== categoryOf(item.typeGuess) };
  }

  return { category: categoryOf(item.typeGuess), ruleId: "guess", needsReview: true };
}

// ---------------------------------------------------------------------------------------------
// Cost of attendance (rules.md, section 3)
// ---------------------------------------------------------------------------------------------

/** The indirect cost lines a letter often leaves out, with how a flag names them. */
const INDIRECT_LINES = {
  housingFood: "housing and food",
  books: "books",
  transportation: "transportation",
  personal: "personal costs",
} as const;
type IndirectLine = keyof typeof INDIRECT_LINES;

interface CoaResult {
  /** What the letter itself counts, per year. */
  letter: number;
  /** Typical amounts added for lines the letter leaves out, per year. */
  imputed: number;
  missing: IndirectLine[];
}

function costOfAttendance(offer: ExtractedOffer, assumptions: Assumptions): CoaResult {
  const coa = offer.coa;
  const perYear = coa.period === "term" ? offer.termsPerYear : 1;
  const lines = [coa.tuitionFees, coa.housingFood, coa.books, coa.transportation, coa.personal, coa.other];
  const letter = (coa.total ?? lines.reduce<number>((sum, v) => sum + (v ?? 0), 0)) * perYear;

  // An "other" line may already hold the living costs, so impute only when it is absent. A letter that prints
  // only a total, with no lines at all, has already counted them: nothing to add.
  const onlyTotal = coa.total !== null && lines.every((v) => v === null);
  const missing =
    coa.other === null && !onlyTotal
      ? (Object.keys(INDIRECT_LINES) as IndirectLine[]).filter((line) => coa[line] === null)
      : [];
  const imputed = missing.reduce((sum, line) => sum + assumptions.imputedIndirect[line], 0);
  return { letter, imputed, missing };
}

// ---------------------------------------------------------------------------------------------
// Why the letter's number is low (rules.md, section 5)
// ---------------------------------------------------------------------------------------------

/**
 * The letter's "you pay" figure is letter COA minus something. We find which sum of
 * grants (G), work-study (E) and loans (L) explains it, to within $1, and split the gap.
 */
function explainUnderstatement(
  stated: number,
  letterCoa: number,
  imputed: number,
  netPrice: number,
  sums: { G: number; E: number; L: number },
): Understatement {
  const { G, E, L } = sums;
  const subtracted = letterCoa - stated;
  const candidates = [
    { value: G + E + L, loans: true, workStudy: true },
    { value: G + L, loans: true, workStudy: false },
    { value: G + E, loans: false, workStudy: true },
    { value: G, loans: false, workStudy: false },
  ];
  const match = candidates.find((c) => Math.abs(c.value - subtracted) <= 1);
  const loansSubtracted = match?.loans ? L : 0;
  const workStudySubtracted = match?.workStudy ? E : 0;
  const total = netPrice - stated;
  return {
    total,
    indirectOmitted: imputed,
    loansSubtracted,
    workStudySubtracted,
    unexplained: total - imputed - loansSubtracted - workStudySubtracted,
  };
}

// ---------------------------------------------------------------------------------------------
// Parent PLUS limits (rules.md, section 8)
// ---------------------------------------------------------------------------------------------

interface ParentPlusPlan {
  /** What the letter asks the parents to borrow, per year and over all years. */
  perYear: number;
  wanted: number;
  /** What they can legally borrow for a new student: $20,000 a year, $65,000 in total. */
  allowed: number;
  /** wanted - allowed: money that has to come from savings or a private loan. */
  gap: number;
}

function parentPlusPlan(perYear: number, years: number): ParentPlusPlan {
  const wanted = perYear * years;
  const allowed = Math.min(Math.min(perYear, PARENT_PLUS_ANNUAL_CAP) * years, PARENT_PLUS_TOTAL_CAP);
  return { perYear, wanted, allowed, gap: wanted - allowed };
}

// ---------------------------------------------------------------------------------------------
// Flags (rules.md, section 6)
// ---------------------------------------------------------------------------------------------

const usd = (n: number) => `$${Math.round(n).toLocaleString("en-US")}`;

/** "a", "a and b", "a, b and c". */
function listWords(words: string[]): string {
  if (words.length <= 1) return words.join("");
  return `${words.slice(0, -1).join(", ")} and ${words[words.length - 1]}`;
}

interface FlagInput {
  items: ClassifiedItem[];
  totals: Record<Category, number>;
  coa: CoaResult;
  understatement: Understatement | null;
  statedTotalAid: number | null;
  parentPlus: ParentPlusPlan;
  years: number;
}

function buildFlags({ items, totals, coa, understatement, statedTotalAid, parentPlus, years }: FlagInput): Flag[] {
  const G = totals.gift;
  const E = totals.earned;
  const L = totals.loan_student + totals.loan_parent + totals.loan_private;
  const flags: Flag[] = [];
  const add = (flag: Omit<Flag, "itemIndex"> & { itemIndex?: number }) =>
    flags.push({ ...flag, itemIndex: flag.itemIndex ?? null });

  // Loans count as "aid" if the letter's "you pay" subtracted them. A letter with no "you pay" is judged by its
  // total aid instead: more than grants and work-study together, or exactly grants plus loans. When there is a
  // "you pay", total aid is not used: a letter can sum grants and loans in a separate line and still price honestly.
  const totalHasLoans =
    understatement === null &&
    statedTotalAid !== null &&
    (statedTotalAid > G + E + 1 || Math.abs(statedTotalAid - (G + L)) <= 1);
  const loansCountedAsAid = (understatement?.loansSubtracted ?? 0) > 0 || totalHasLoans;
  if (L > 0 && loansCountedAsAid) {
    add({
      code: "LOAN_IN_AWARD",
      severity: "high",
      title: `${usd(L)} of this "aid" is loans`,
      detail: "The letter counts loans as aid. Loans must be repaid, with interest.",
      amount: L,
      source: SOURCES.gaoNetPrice,
    });
  }

  if (totals.loan_parent > 0) {
    add({
      code: "PARENT_PLUS",
      severity: "high",
      title: `${usd(totals.loan_parent)} a year is a Parent PLUS loan`,
      detail: "Your parents borrow this after a credit check and owe it themselves.",
      amount: totals.loan_parent,
      source: SOURCES.parentPlus,
    });
  }

  if (parentPlus.gap > 0) {
    add({
      code: "PLUS_OVER_CAP",
      severity: "medium",
      title:
        parentPlus.perYear > PARENT_PLUS_ANNUAL_CAP
          ? "Parent PLUS above the yearly cap"
          : `Parent PLUS would pass the ${usd(PARENT_PLUS_TOTAL_CAP)} total cap`,
      detail:
        `New Parent PLUS loans allow at most ${usd(PARENT_PLUS_ANNUAL_CAP)} a year and ${usd(PARENT_PLUS_TOTAL_CAP)} in total per student. ` +
        `At ${usd(parentPlus.perYear)} a year for ${years} years your parents would need ${usd(parentPlus.wanted)}, but they can borrow ${usd(parentPlus.allowed)}. ` +
        `The other ${usd(parentPlus.gap)} would have to come from savings or a private loan.`,
      amount: parentPlus.gap,
      source: SOURCES.parentPlus,
    });
  }

  if (coa.missing.length > 0) {
    add({
      code: "MISSING_INDIRECT",
      severity: "medium",
      title: "Living costs are missing",
      detail: `The letter leaves out ${listWords(coa.missing.map((line) => INDIRECT_LINES[line]))}. We added ${usd(coa.imputed)} of typical costs.`,
      amount: coa.imputed,
      source: SOURCES.costOfAttendance,
    });
  }

  if (understatement && understatement.total >= 100) {
    add({
      code: "NET_UNDERSTATED",
      severity: "high",
      title: `The letter understates your cost by ${usd(understatement.total)}`,
      detail: "Real net price is the full cost of attendance minus grants and scholarships only, as the GAO recommends.",
      amount: understatement.total,
      source: SOURCES.gaoNetPrice,
    });
  }

  items.forEach((item, index) => {
    if (item.category === "gift" && item.renewable === "no") {
      add({
        code: "ONE_TIME_GIFT",
        severity: "medium",
        title: `${item.label} is for the first year only`,
        detail: `After year 1 you pay ${usd(item.annualAmount)} more each year.`,
        amount: item.annualAmount,
        itemIndex: index,
        source: SOURCES.types,
      });
    }
  });

  items.forEach((item, index) => {
    if (item.category === "gift" && item.condition) {
      add({
        code: "CONDITIONAL",
        severity: "info",
        title: `${item.label} has conditions`,
        detail: `It renews only if: ${item.condition}.`,
        amount: item.annualAmount,
        itemIndex: index,
        source: SOURCES.types,
      });
    }
  });

  if (E > 0) {
    add({
      code: "WORK_STUDY",
      severity: (understatement?.workStudySubtracted ?? 0) > 0 ? "medium" : "info",
      title: "Work-study is a paycheck, not a discount",
      detail: `You earn ${usd(E)} by working, and the job is not guaranteed.`,
      amount: E,
      source: SOURCES.workStudy,
    });
  }

  return flags;
}

// ---------------------------------------------------------------------------------------------
// One offer (rules.md, sections 1, 3-8)
// ---------------------------------------------------------------------------------------------

/** `id` is kept as is (file name or uuid). */
export function analyzeOffer(offer: ExtractedOffer, assumptions: Assumptions, id: string): OfferAnalysis {
  // 1. Every amount per year: a per-term line is paid every term.
  const items: ClassifiedItem[] = offer.aidItems.map((item) => ({
    ...item,
    ...classifyItem(item),
    annualAmount: item.period === "term" ? item.amount * offer.termsPerYear : item.amount,
  }));

  const totals: Record<Category, number> = { gift: 0, earned: 0, loan_student: 0, loan_parent: 0, loan_private: 0, unknown: 0 };
  for (const item of items) totals[item.category] += item.annualAmount;
  const G = totals.gift;
  const E = totals.earned;
  const L = totals.loan_student + totals.loan_parent + totals.loan_private;

  // 3-4. Full cost of attendance, and net price the GAO way: COA minus gifts only.
  const coa = costOfAttendance(offer, assumptions);
  const coaTotal = coa.letter + coa.imputed;
  const netPriceGao = coaTotal - G;

  // 5. How far the letter's own "you pay" is from it, and why.
  // A letter that prices one term prints its own totals per term too: compare them per year.
  const statedPerYear = offer.coa.period === "term" ? offer.termsPerYear : 1;
  const stated = offer.stated.netCost === null ? null : offer.stated.netCost * statedPerYear;
  const understatement =
    stated === null ? null : explainUnderstatement(stated, coa.letter, coa.imputed, netPriceGao, { G, E, L });

  // 7. Four years: costs grow, gifts stay flat, a first-year-only gift counts once.
  const growth = assumptions.tuitionGrowthPct / 100;
  const netPriceByYear = Array.from({ length: assumptions.years }, (_, year) => {
    const gifts = items
      .filter((item) => item.category === "gift" && (year === 0 || item.renewable !== "no"))
      .reduce((sum, item) => sum + item.annualAmount, 0);
    return coaTotal * (1 + growth) ** year - gifts;
  });

  // 8. Debt is the principal borrowed over all years; the term follows the balance.
  // Parent PLUS stops at the legal limits; the rest is a gap the family has to fill (flag PLUS_OVER_CAP).
  const studentDebt = (totals.loan_student + totals.loan_private) * assumptions.years;
  const parentPlus = parentPlusPlan(totals.loan_parent, assumptions.years);
  const parentDebt = parentPlus.allowed;
  const studentYears = repaymentYears(studentDebt, assumptions.repaymentTiers);
  const parentYears = repaymentYears(parentDebt, assumptions.repaymentTiers);

  return {
    id,
    school: offer.school,
    items,
    totals,
    coa: { total: coaTotal, imputed: coa.missing.length > 0, missing: [...coa.missing] },
    netPriceGao,
    statedNetCost: stated,
    understatement,
    fourYear: {
      netPriceByYear,
      totalNetPrice: netPriceByYear.reduce((sum, v) => sum + v, 0),
      studentDebt,
      parentDebt,
    },
    monthly: {
      student: monthlyPayment(studentDebt, assumptions.studentLoanAprPct, studentYears),
      parent: monthlyPayment(parentDebt, assumptions.parentPlusAprPct, parentYears),
      studentYears,
      parentYears,
    },
    flags: buildFlags({
      items,
      totals,
      coa,
      understatement,
      statedTotalAid: offer.stated.totalAid === null ? null : offer.stated.totalAid * statedPerYear,
      parentPlus,
      years: assumptions.years,
    }),
  };
}

// ---------------------------------------------------------------------------------------------
// Several offers (rules.md, section 9)
// ---------------------------------------------------------------------------------------------

/** The cheapest offer over four years, and how much more each one costs than it. */
export function compareOffers(analyses: OfferAnalysis[]): Comparison {
  if (analyses.length === 0) throw new Error("compareOffers needs at least one analysis");
  const cheapest = analyses.reduce((min, a) => (a.fourYear.totalNetPrice < min.fourYear.totalNetPrice ? a : min));
  return {
    cheapestId: cheapest.id,
    deltas: Object.fromEntries(analyses.map((a) => [a.id, a.fourYear.totalNetPrice - cheapest.fourYear.totalNetPrice])),
  };
}

// ---------------------------------------------------------------------------------------------
// What to ask for (rules.md, section 10)
// ---------------------------------------------------------------------------------------------

/** Label of the line `withExtraGrant` adds. */
export const WHAT_IF_LABEL = "Additional grant (what-if)";

/**
 * The same offer with `extraPerYear` more grant aid, renewable every year: the slider's "what if they add $X".
 * Running it through analyzeOffer keeps one engine for every number on the page.
 */
export function withExtraGrant(offer: ExtractedOffer, extraPerYear: number): ExtractedOffer {
  if (!(extraPerYear > 0)) return offer;
  const line: AidItem = {
    label: WHAT_IF_LABEL,
    amount: extraPerYear,
    period: "year",
    typeGuess: "institutional_grant",
    renewable: "yes",
    condition: null,
    evidence: "",
  };
  return { ...offer, aidItems: [...offer.aidItems, line] };
}

/**
 * Extra grant aid per year that would make `target` cost no more than the cheapest offer over four years.
 * A renewable grant lowers every year's net price by its full amount, so this is the four-year gap divided
 * by the number of years, rounded up to the dollar. 0 for the cheapest offer.
 */
export function matchAsk(target: OfferAnalysis, comparison: Comparison): number {
  const gap = comparison.deltas[target.id] ?? 0;
  const years = target.fourYear.netPriceByYear.length;
  return gap >= 1 && years > 0 ? Math.ceil(gap / years) : 0;
}
