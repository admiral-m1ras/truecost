/** Conversions between API results, the editable Review state and the engine input. */
import type { ExtractResult, ExtractedOffer } from "@/lib/contracts";
import { uid } from "./ids";
import type { OfferEntry, ReviewItem } from "./types";

export function blankItem(): ReviewItem {
  return {
    key: uid(),
    label: "",
    amount: 0,
    period: "year",
    typeGuess: "other",
    renewable: "unknown",
    condition: null,
    evidence: "",
    unverified: false,
    added: true,
  };
}

function itemsFrom(id: string, offer: ExtractedOffer, unverified: ReadonlySet<number>): ReviewItem[] {
  return offer.aidItems.map((item, i) => ({ ...item, key: `${id}-${i}`, unverified: unverified.has(i), added: false }));
}

export function entryFromResult(id: string, result: ExtractResult): OfferEntry {
  const { offer } = result;
  return {
    id,
    fileName: result.fileName,
    origin: "upload",
    mock: result.mock,
    model: result.model,
    hasTextLayer: result.unverifiedItems !== null,
    unitid: null,
    school: offer.school,
    academicYear: offer.academicYear,
    termsPerYear: offer.termsPerYear,
    coa: { ...offer.coa },
    items: itemsFrom(id, offer, new Set(result.unverifiedItems ?? [])),
    stated: { ...offer.stated },
  };
}

export function entryFromSample(id: string, fileName: string, offer: ExtractedOffer): OfferEntry {
  return {
    id,
    fileName,
    origin: "sample",
    mock: true,
    model: "sample",
    hasTextLayer: true,
    unitid: null,
    school: offer.school,
    academicYear: offer.academicYear,
    termsPerYear: offer.termsPerYear,
    coa: { ...offer.coa },
    items: itemsFrom(id, offer, new Set()),
    stated: { ...offer.stated },
  };
}

/** The engine input. Rows with no name and no amount (an unused "add a line") are dropped. */
export function toExtractedOffer(entry: OfferEntry): ExtractedOffer {
  return {
    school: entry.school.trim(),
    academicYear: entry.academicYear,
    termsPerYear: entry.termsPerYear,
    coa: entry.coa,
    aidItems: entry.items
      .filter((item) => item.label.trim() !== "")
      .map(({ label, amount, period, typeGuess, renewable, condition, evidence }) => ({
        label: label.trim(),
        amount,
        period,
        typeGuess,
        renewable,
        condition: condition && condition.trim() ? condition.trim() : null,
        evidence,
      })),
    stated: entry.stated,
  };
}

export interface EntryIssues {
  ok: boolean;
  schoolMissing: boolean;
  /** Keys of rows that have an amount but no name. */
  unnamedRows: Set<string>;
  noItems: boolean;
  messages: string[];
}

export function validateEntry(entry: OfferEntry): EntryIssues {
  const schoolMissing = entry.school.trim() === "";
  const unnamedRows = new Set(entry.items.filter((i) => i.label.trim() === "" && i.amount > 0).map((i) => i.key));
  const noItems = !entry.items.some((i) => i.label.trim() !== "");
  const messages: string[] = [];
  if (schoolMissing) messages.push("Confirm the college name.");
  if (unnamedRows.size > 0) messages.push("Give every line with an amount a name.");
  if (noItems) messages.push("Add at least one aid line.");
  return { ok: messages.length === 0, schoolMissing, unnamedRows, noItems, messages };
}
