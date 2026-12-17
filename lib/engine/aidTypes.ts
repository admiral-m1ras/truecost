/**
 * Reference table of aid types: which category each belongs to, the words that
 * usually name it in a letter, and the official source to cite in a flag.
 * Data only. The matching logic is classifyItem() in ./index.ts.
 */
import type { AidType, Category, Source } from "@/lib/contracts";

export interface AidTypeInfo {
  type: AidType;
  category: Category;
  /** Lower-case fragments that usually appear in the label. */
  keywords: string[];
  source: Source;
}

const FSA_TYPES: Source = {
  label: "Federal Student Aid: Types of aid",
  url: "https://studentaid.gov/understand-aid/types",
};

export const AID_TYPE_TABLE: AidTypeInfo[] = [
  {
    type: "pell",
    category: "gift",
    keywords: ["pell"],
    source: { label: "Federal Pell Grants", url: "https://studentaid.gov/understand-aid/types/grants/pell" },
  },
  {
    type: "fseog",
    category: "gift",
    keywords: ["fseog", "seog", "supplemental educational opportunity"],
    source: { label: "FSEOG", url: "https://studentaid.gov/understand-aid/types/grants/fseog" },
  },
  { type: "state_grant", category: "gift", keywords: ["state grant", "state opportunity", "cal grant", "tap award"], source: FSA_TYPES },
  { type: "institutional_grant", category: "gift", keywords: ["grant", "award", "tuition discount"], source: FSA_TYPES },
  { type: "merit_scholarship", category: "gift", keywords: ["scholarship", "merit", "presidential", "dean", "trustee"], source: FSA_TYPES },
  { type: "outside_scholarship", category: "gift", keywords: ["outside scholarship", "private scholarship", "external scholarship"], source: FSA_TYPES },
  {
    type: "work_study",
    category: "earned",
    keywords: ["work-study", "work study", "fws", "fws award", "work-study award", "work study award", "student employment", "campus employment", "campus job"],
    source: { label: "Federal Work-Study", url: "https://studentaid.gov/understand-aid/types/work-study" },
  },
  {
    type: "direct_subsidized",
    category: "loan_student",
    keywords: ["subsidized"],
    source: {
      label: "Direct Subsidized and Unsubsidized Loans",
      url: "https://studentaid.gov/understand-aid/types/loans/subsidized-unsubsidized",
    },
  },
  {
    type: "direct_unsubsidized",
    category: "loan_student",
    keywords: ["unsubsidized", "unsub", "stafford"],
    source: {
      label: "Direct Subsidized and Unsubsidized Loans",
      url: "https://studentaid.gov/understand-aid/types/loans/subsidized-unsubsidized",
    },
  },
  {
    type: "parent_plus",
    category: "loan_parent",
    keywords: ["parent plus", "plus loan", "parent loan", "direct plus", "plus (parent)"],
    source: { label: "Direct PLUS Loans for parents", url: "https://studentaid.gov/understand-aid/types/loans/plus/parent" },
  },
  {
    type: "private_loan",
    category: "loan_private",
    keywords: ["private loan", "private education loan", "private student loan", "alternative loan", "sallie mae", "discover student", "college ave"],
    source: { label: "Federal vs. private loans", url: "https://studentaid.gov/understand-aid/types/loans/federal-vs-private" },
  },
  { type: "institutional_loan", category: "loan_student", keywords: ["institutional loan", "university loan", "college loan", "perkins"], source: FSA_TYPES },
  { type: "other", category: "unknown", keywords: [], source: FSA_TYPES },
];

/** Sources the flags cite. */
export const SOURCES = {
  gaoNetPrice: {
    label: "GAO-23-104708: Financial Aid Offers (2022)",
    url: "https://www.gao.gov/products/gao-23-104708",
  },
  costOfAttendance: {
    label: "Federal Student Aid: Cost of attendance",
    url: "https://studentaid.gov/help-center/answers/article/what-is-cost-of-attendance",
  },
  parentPlus: AID_TYPE_TABLE.find((t) => t.type === "parent_plus")!.source,
  workStudy: AID_TYPE_TABLE.find((t) => t.type === "work_study")!.source,
  types: FSA_TYPES,
} satisfies Record<string, Source>;
