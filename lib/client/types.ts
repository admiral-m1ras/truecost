import type { AidItem, ExtractedOffer } from "@/lib/contracts";

export type Step = "upload" | "review" | "xray" | "compare";

/** One aid line on the Review screen: the extracted line plus what the UI needs to flag it. */
export interface ReviewItem extends AidItem {
  /** Stable React key; survives edits and deletes. */
  key: string;
  /** The quote was not found in the letter's text layer (never true for photos: they have none). */
  unverified: boolean;
  /** Added by the user, not read from the letter. */
  added: boolean;
}

/** One letter after extraction. Editable in Review; the engine input is derived from it. */
export interface OfferEntry {
  id: string;
  fileName: string;
  origin: "sample" | "upload";
  /** The extraction API answered in mock mode (no key): the data comes from a fixture. */
  mock: boolean;
  model: string;
  /** False for photos: there was no text to check the quotes against. */
  hasTextLayer: boolean;
  /** College Scorecard id, set when the user picks a suggestion. */
  unitid: number | null;
  school: string;
  academicYear: string | null;
  termsPerYear: number;
  coa: ExtractedOffer["coa"];
  items: ReviewItem[];
  stated: ExtractedOffer["stated"];
}

export type LetterStatus = "preparing" | "reading" | "error" | "done";

/** A row of the upload list: a file in flight, a failed file, or a finished letter. */
export interface Letter {
  id: string;
  fileName: string;
  fileSize: number | null;
  status: LetterStatus;
  message?: string;
  /** Failed while reading: the file is still in memory, so "Try again" works. */
  retryable?: boolean;
  entry?: OfferEntry;
}
