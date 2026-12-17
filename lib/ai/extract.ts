/**
 * Letter -> ExtractedOffer. Skeleton from S0; S4 hardens the prompt, the retry with the
 * zod error and the PDF path (which input actually works is decided in S1b).
 */
import "server-only";
import type * as z from "zod";
import { ExtractedOfferJsonSchema, ExtractedOfferSchema, type ExtractResult, type ExtractedOffer } from "@/lib/contracts";
import { AdaptionJsonError, chatJson, isMock, type ContentPart } from "@/lib/ai/adaption";
import { pdfTextLayer } from "@/lib/ai/pdfText";
import whitmore from "@/fixtures/offers/whitmore.json";
import lakeview from "@/fixtures/offers/lakeview.json";
import lakeside from "@/fixtures/offers/lakeside.json";

const FIXTURES: Record<string, ExtractedOffer> = {
  whitmore: whitmore as ExtractedOffer,
  lakeview: lakeview as ExtractedOffer,
  lakeside: lakeside as ExtractedOffer,
};

// strict json_schema does not want the "$schema" key
const { $schema: _unused, ...OFFER_SCHEMA } = ExtractedOfferJsonSchema as Record<string, unknown>;
void _unused;

export const EXTRACT_SYSTEM_PROMPT = `You extract data from a US college financial aid offer letter.
You are an extractor, not an advisor: copy what the letter says, do not judge it.
Rules:
- Every aid line becomes one aidItems entry, including loans and work-study, even if the letter calls them "awards".
- amount: the number as printed for that line, without "$" or commas.
- period: "term" only if the amount is per semester/quarter, else "year". If the letter shows Fall, Spring and Total columns, output ONE item with the yearly total and period "year".
- termsPerYear: 3 if the school uses quarters, else 2.
- evidence: copy the exact text of that line from the letter, character for character.
- coa: copy each cost line; use null for a line the letter does not show. Never invent a number.
- stated.totalAid / stated.netCost: the totals the letter itself prints (e.g. "Total Award", "You Pay", "Remaining cost"), else null.
- renewable: "no" if the letter says first-year only or one-time; "yes" if it says renewable; else "unknown". condition: the renewal condition text, else null.`;

/** One letter, as the route received it. */
export interface ExtractInput {
  name: string;
  /** Text of the letter: a .txt file or the PDF text layer the browser read. Null for photos. */
  text: string | null;
  /** Photos, screenshots, or PDF pages the browser rendered (max 3). */
  images: { type: string; bytes: ArrayBuffer }[];
  /** Raw PDF, only when the browser could not render it. Whether Adaption accepts it: S1b. */
  pdf: ArrayBuffer | null;
}

/**
 * Raw PDFs go to the model as a `file` part only if Adaption reads them (S1b decides;
 * ADAPTION_PDF_FILE=1). Otherwise the server's own text layer stands in for the PDF.
 */
const sendPdfFile = () => process.env.ADAPTION_PDF_FILE === "1";

function toParts(input: ExtractInput): ContentPart[] {
  const parts: ContentPart[] = [];
  if (input.text) parts.push({ type: "text", text: `Letter text:\n\n${input.text}` });
  for (const img of input.images) {
    const b64 = Buffer.from(img.bytes).toString("base64");
    parts.push({ type: "image_url", image_url: { url: `data:${img.type || "image/jpeg"};base64,${b64}`, detail: "high" } });
  }
  if (input.pdf && sendPdfFile()) {
    const b64 = Buffer.from(input.pdf).toString("base64");
    parts.push({ type: "file", file: { filename: input.name, file_data: `data:application/pdf;base64,${b64}` } });
  }
  if (parts.length > (input.text ? 1 : 0)) {
    parts.unshift({ type: "text", text: "Extract the offer from this letter (all pages)." });
  }
  return parts;
}

/** Short, model-readable list of what zod rejected. */
export function zodSummary(error: z.ZodError): string {
  return error.issues
    .slice(0, 12)
    .map((i) => `- ${i.path.join(".") || "(root)"}: ${i.message}`)
    .join("\n");
}

/** "$21,000" -> 21000 for the fields that must be numbers; models sometimes return strings. */
function toNumber(v: unknown): unknown {
  if (typeof v !== "string") return v;
  const n = Number(v.replace(/[$,\s]/g, ""));
  return v.trim() === "" || Number.isNaN(n) ? null : n;
}
export function normalizeMoney(raw: unknown): unknown {
  if (!raw || typeof raw !== "object") return raw;
  const o = structuredClone(raw) as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
  for (const k of Object.keys(o.coa ?? {})) if (k !== "period") o.coa[k] = toNumber(o.coa[k]);
  for (const k of ["totalAid", "netCost"]) if (o.stated) o.stated[k] = toNumber(o.stated[k]);
  // The last key of the schema; a model cut off at max_tokens drops it first.
  if (o.stated && o.stated.netCostLabel === undefined) o.stated.netCostLabel = null;
  // Some letters print aid as deductions ("-$5,000"); the line is still worth $5,000.
  for (const item of o.aidItems ?? []) {
    item.amount = toNumber(item.amount);
    if (typeof item.amount === "number" && item.amount < 0) item.amount = Math.abs(item.amount);
  }
  // Semesters or quarters only: anything else (0, 4, 2.5) would silently rescale every per-term amount.
  o.termsPerYear = toNumber(o.termsPerYear) === 3 ? 3 : 2;
  return o;
}

const squash = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();

/** Indices of items whose evidence is not in the text; null when there is no text to check (photos). */
export function unverifiedItems(offer: ExtractedOffer, text: string | null): number[] | null {
  if (!text) return null;
  const hay = squash(text);
  // No quote at all is not proof: an empty string is "in" every text.
  return offer.aidItems.flatMap((item, i) => {
    const quote = squash(item.evidence);
    // The quote must be in the letter, and the line's amount must be in the quote ("$4,950" or "4950").
    const amountInQuote = item.evidence.replace(/[$,\s]/g, "").includes(String(Math.round(item.amount)));
    return quote !== "" && hay.includes(quote) && amountInQuote ? [] : [i];
  });
}

export async function extractOffer(input: ExtractInput): Promise<ExtractResult> {
  const started = Date.now();
  if (isMock()) {
    const key = Object.keys(FIXTURES).find((k) => input.name.toLowerCase().includes(k)) ?? "whitmore";
    const offer = FIXTURES[key];
    return { fileName: input.name, offer, model: "mock", ms: Date.now() - started, mock: true, unverifiedItems: unverifiedItems(offer, input.text) };
  }
  // A raw PDF (curl, or the browser could not render it): read its text layer here.
  let text = input.text;
  if (input.pdf && !text) text = await pdfTextLayer(input.pdf).catch(() => null);
  if (input.pdf && !text && !input.images.length && !sendPdfFile()) {
    throw new UserFacingError("This PDF has no text layer (a scan?). Upload a photo or a screenshot of the letter instead.");
  }
  const parts = toParts({ ...input, text });
  if (!parts.length) throw new UserFacingError("The letter is empty.");

  // One deadline for the first try and the retry, inside the route's maxDuration.
  const signal = AbortSignal.timeout(100_000);
  const ask = (followUp?: { role: "assistant" | "user"; content: string }[]) =>
    // A letter is ~800 output tokens; the cap bounds a whitespace run-on (see closeTruncatedJson) to ~25 s.
    chatJson({ system: EXTRACT_SYSTEM_PROMPT, parts, followUp, schemaName: "extracted_offer", schema: OFFER_SCHEMA, maxTokens: 2000, signal });

  let problem: string;
  let previous: string;
  try {
    const first = await ask();
    const parsed = ExtractedOfferSchema.safeParse(normalizeMoney(first.data));
    if (parsed.success) return done(input.name, parsed.data, first.model, started, text);
    problem = `It does not match the schema:\n${zodSummary(parsed.error)}`;
    previous = JSON.stringify(first.data).slice(0, 8000);
  } catch (e) {
    if (!(e instanceof AdaptionJsonError)) throw e;
    problem = "It is not valid JSON.";
    previous = e.content.slice(0, 8000);
  }

  // One retry that shows the model its answer and what was wrong with it.
  const second = await ask([
    { role: "assistant", content: previous },
    { role: "user", content: `Your answer cannot be used. ${problem}\nReturn the corrected JSON object only, with every key of the schema.` },
  ]);
  const parsed = ExtractedOfferSchema.safeParse(normalizeMoney(second.data));
  if (!parsed.success) throw new UserFacingError(`Could not read this letter reliably. Add its lines by hand in Review.\n${zodSummary(parsed.error)}`);
  return done(input.name, parsed.data, second.model, started, text);
}

/** At least one cost, aid line or stated total: otherwise the model read something that is not an aid letter. */
export function looksLikeAidLetter(offer: ExtractedOffer): boolean {
  const costs = Object.entries(offer.coa).some(([k, v]) => k !== "period" && typeof v === "number" && v > 0);
  return costs || offer.aidItems.length > 0 || offer.stated.netCost !== null || offer.stated.totalAid !== null;
}

/** An error whose message is meant for the user (the route passes it through). */
export class UserFacingError extends Error {}

function done(fileName: string, offer: ExtractedOffer, model: string, started: number, text: string | null): ExtractResult {
  if (!looksLikeAidLetter(offer)) {
    throw new UserFacingError("This doesn't look like an aid letter: we found no costs and no aid in it. Send the financial aid award letter itself.");
  }
  return { fileName, offer, model, ms: Date.now() - started, mock: false, unverifiedItems: unverifiedItems(offer, text) };
}
