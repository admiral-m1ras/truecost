/** Display copy for categories, aid types and flag severities. Shared by Review, X-Ray and Compare. */
import type { AidType, Category, Flag } from "@/lib/contracts";

export type Tone = "gift" | "earned" | "debt" | "unknown" | "neutral" | "info";

export interface CategoryMeta {
  label: string;
  /** One sentence for a family reading the letter, not a banker. */
  explain: string;
  tone: Tone;
}

export const CATEGORY_META: Record<Category, CategoryMeta> = {
  gift: { label: "Gift", explain: "Money you keep. You never pay it back.", tone: "gift" },
  earned: {
    label: "Earned",
    explain: "Work-study is a paycheck for hours you work. It doesn't lower the bill.",
    tone: "earned",
  },
  loan_student: { label: "Student loan", explain: "Borrowed in the student's name and repaid with interest.", tone: "debt" },
  loan_parent: { label: "Parent loan", explain: "Parent PLUS: borrowed by your parents, who repay it.", tone: "debt" },
  loan_private: { label: "Private loan", explain: "A bank loan with its own terms. Not federal aid.", tone: "debt" },
  unknown: {
    label: "Not counted",
    explain: "We couldn't tell what this line is, so it's left out of the totals. Check it.",
    tone: "unknown",
  },
};

export const AID_TYPE_LABEL: Record<AidType, string> = {
  pell: "Pell Grant",
  fseog: "FSEOG grant",
  state_grant: "State grant",
  institutional_grant: "College grant",
  merit_scholarship: "Merit scholarship",
  outside_scholarship: "Outside scholarship",
  work_study: "Work-study",
  direct_subsidized: "Direct Subsidized loan",
  direct_unsubsidized: "Direct Unsubsidized loan",
  parent_plus: "Parent PLUS loan",
  private_loan: "Private loan",
  institutional_loan: "College loan",
  other: "Other / not sure",
};

export const SEVERITY_META: Record<Flag["severity"], { label: string; tone: Tone }> = {
  high: { label: "High", tone: "debt" },
  medium: { label: "Medium", tone: "earned" },
  info: { label: "Note", tone: "info" },
};

export const COA_LABEL = {
  tuitionFees: "Tuition and fees",
  housingFood: "Housing and food",
  books: "Books and supplies",
  transportation: "Transportation",
  personal: "Personal expenses",
  other: "Other",
} as const;

export type CoaKey = keyof typeof COA_LABEL;
