/**
 * Contracts shared by every part of TrueCost. FROZEN after S0:
 * only stream C changes this file, and announces it first. The UI, the API routes,
 * the engine and the eval pipeline all depend on it. Rules: docs/rules.md.
 */
import * as z from "zod";

// ---------- What the model extracts from one aid letter ----------

export const AID_TYPES = [
  "pell",
  "fseog",
  "state_grant",
  "institutional_grant",
  "merit_scholarship",
  "outside_scholarship",
  "work_study",
  "direct_subsidized",
  "direct_unsubsidized",
  "parent_plus",
  "private_loan",
  "institutional_loan",
  "other",
] as const;
export const AidTypeSchema = z.enum(AID_TYPES);
export type AidType = z.infer<typeof AidTypeSchema>;

/** Unit of an amount: per academic year, or per term (semester/quarter). Renewal is `renewable`, not this. */
export const PeriodSchema = z.enum(["year", "term"]);
export type Period = z.infer<typeof PeriodSchema>;

export const AidItemSchema = z.object({
  label: z.string().describe("Line label exactly as printed in the letter"),
  amount: z.number().describe("Dollar amount as printed, no currency sign or commas"),
  period: PeriodSchema.describe("year = per academic year; term = per semester/quarter"),
  typeGuess: AidTypeSchema.describe("Best guess of the federal/institutional aid type"),
  renewable: z.enum(["yes", "no", "unknown"]).describe("no = first-year only / one-time"),
  condition: z.string().nullable().describe("Renewal or eligibility condition, e.g. 'maintain 3.0 GPA'"),
  evidence: z.string().describe("Verbatim text from the letter that shows this line"),
});
export type AidItem = z.infer<typeof AidItemSchema>;

const money = z.number().nullable();

export const ExtractedOfferSchema = z.object({
  school: z.string(),
  academicYear: z.string().nullable(),
  /** 2 for semesters, 3 for quarters. Used only when an amount has period = "term". */
  termsPerYear: z.number(),
  coa: z.object({
    tuitionFees: money,
    housingFood: money,
    books: money,
    transportation: money,
    personal: money,
    other: money,
    total: money,
    period: PeriodSchema,
  }),
  aidItems: z.array(AidItemSchema),
  stated: z.object({
    totalAid: money.describe("The 'total aid/award' the letter itself claims"),
    netCost: money.describe("The 'you pay / remaining cost' the letter itself claims"),
    netCostLabel: z.string().nullable(),
  }),
});
export type ExtractedOffer = z.infer<typeof ExtractedOfferSchema>;

/** JSON Schema for `response_format: { type: "json_schema" }` (all keys required, no extras). */
export const ExtractedOfferJsonSchema = z.toJSONSchema(ExtractedOfferSchema);

// ---------- What the engine computes (lib/engine, plain TypeScript, no AI) ----------

export const CATEGORIES = ["gift", "earned", "loan_student", "loan_parent", "loan_private", "unknown"] as const;
export type Category = (typeof CATEGORIES)[number];

export type FlagCode =
  | "LOAN_IN_AWARD"
  | "PARENT_PLUS"
  | "MISSING_INDIRECT"
  | "NET_UNDERSTATED"
  | "ONE_TIME_GIFT"
  | "CONDITIONAL"
  | "WORK_STUDY"
  | "PLUS_OVER_CAP";

export interface Source {
  label: string;
  url: string;
}

export interface Flag {
  code: FlagCode;
  severity: "high" | "medium" | "info";
  title: string;
  detail: string;
  amount: number | null;
  itemIndex: number | null;
  source: Source;
}

export interface ClassifiedItem extends AidItem {
  category: Category;
  ruleId: string;
  needsReview: boolean;
  /** Amount for one academic year (term amounts x termsPerYear). */
  annualAmount: number;
}

export interface Assumptions {
  years: number;
  /** Yearly growth of the whole cost of attendance, in percent. */
  tuitionGrowthPct: number;
  studentLoanAprPct: number;
  parentPlusAprPct: number;
  /** Tiered Standard plan: first tier whose maxBalance is above the balance (null = no cap). */
  repaymentTiers: { maxBalance: number | null; years: number }[];
  /** Used for each cost line the letter leaves out (see docs/rules.md, MISSING_INDIRECT). */
  imputedIndirect: { housingFood: number; books: number; transportation: number; personal: number };
}

/** Why the letter's "you pay" is lower than the GAO net price. Parts add up to `total`. */
export interface Understatement {
  total: number;
  indirectOmitted: number;
  loansSubtracted: number;
  workStudySubtracted: number;
  unexplained: number;
}

export interface OfferAnalysis {
  /** Stable id (file name or uuid); schools can be renamed in Review. */
  id: string;
  school: string;
  items: ClassifiedItem[];
  /** Per academic year, year 1. */
  totals: Record<Category, number>;
  coa: { total: number; imputed: boolean; missing: string[] };
  /** GAO best practice: cost of attendance minus grants and scholarships only. */
  netPriceGao: number;
  statedNetCost: number | null;
  /** Null when the letter states no cost. */
  understatement: Understatement | null;
  fourYear: { netPriceByYear: number[]; totalNetPrice: number; studentDebt: number; parentDebt: number };
  /** Principal borrowed over all years, repaid on the Tiered Standard plan (no in-school interest). */
  monthly: { student: number; parent: number; studentYears: number; parentYears: number };
  flags: Flag[];
}

export interface Comparison {
  cheapestId: string;
  /** Four-year net price minus the cheapest one, keyed by OfferAnalysis.id. */
  deltas: Record<string, number>;
}

/**
 * Defaults, checked on studentaid.gov on 2026-12-16:
 * - Rates for loans first disbursed 2026-07-01 to 2027-06-30: undergraduate Direct 6.52%, Direct PLUS for
 *   parents 9.07% (https://studentaid.gov/understand-aid/types/loans/interest-rates).
 * - Tiered Standard Plan, maximum repayment period by principal balance: under $25,000 10 years, under $50,000
 *   15, under $100,000 20, otherwise 25. Parent PLUS taken after 2026-07-01 may only use this plan
 *   (https://studentaid.gov/announcements-events/big-updates/definitions#tiered-standard).
 * Not modelled: loan fees (1.057% Direct, 4.228% PLUS) and the $50 minimum monthly payment.
 */
export const DEFAULT_ASSUMPTIONS: Assumptions = {
  years: 4,
  tuitionGrowthPct: 3,
  studentLoanAprPct: 6.52,
  parentPlusAprPct: 9.07,
  repaymentTiers: [
    { maxBalance: 25000, years: 10 },
    { maxBalance: 50000, years: 15 },
    { maxBalance: 100000, years: 20 },
    { maxBalance: null, years: 25 },
  ],
  imputedIndirect: { housingFood: 14500, books: 1300, transportation: 1200, personal: 2000 },
};

/**
 * Parent PLUS limit for academic years starting on or after 2026-07-01 (OBBBA): $20,000 a year per dependent
 * student, $65,000 per child in total (https://studentaid.gov/understand-aid/types/loans/plus/parent).
 */
export const PARENT_PLUS_ANNUAL_CAP = 20000;
export const PARENT_PLUS_TOTAL_CAP = 65000;

// ---------- API payloads ----------

export interface ExtractResult {
  fileName: string;
  offer: ExtractedOffer;
  model: string;
  ms: number;
  mock: boolean;
  /** Indices of aid items whose evidence is not in the letter's text layer; null if there is no text layer (photos). */
  unverifiedItems: number[] | null;
}
/** POST /api/extract: one file per request (Vercel body limit ~4.5 MB). */
export type ExtractResponse = { ok: true; result: ExtractResult } | { ok: false; fileName: string; message: string };

export interface NegotiateRequest {
  target: OfferAnalysis;
  competitors: OfferAnalysis[];
  student: { major?: string; circumstance?: string };
}
export interface NegotiateResponse {
  letter: string;
  questions: string[];
  /** Ids of the server-computed facts the letter uses; the model never writes numbers itself. */
  factsUsed: string[];
  mock: boolean;
}

export interface ScorecardSchool {
  unitid: number;
  name: string;
  city: string | null;
  state: string | null;
}
export interface ScorecardResult extends ScorecardSchool {
  medianDebt: number | null;
  medianEarnings: number | null;
  programEarnings: number | null;
  /** Median federal debt of this program's graduates (Stafford + Grad PLUS), null if suppressed. */
  programDebt: number | null;
  roomBoard: number | null;
  source: "live" | "cache";
}
