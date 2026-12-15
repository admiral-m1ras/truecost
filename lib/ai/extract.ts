/**
 * Letter -> ExtractedOffer. Skeleton from S0; S4 hardens the prompt, the retry with the
 * zod error and the PDF path (which input actually works is decided in S1b).
 */
import "server-only";
import { ExtractedOfferJsonSchema, ExtractedOfferSchema, type ExtractResult, type ExtractedOffer } from "@/lib/contracts";
import { chatJson, isMock, type ContentPart } from "@/lib/ai/adaption";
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

function toParts(input: ExtractInput): ContentPart[] {
  const parts: ContentPart[] = [];
  if (input.text) parts.push({ type: "text", text: `Letter text:\n\n${input.text}` });
  for (const img of input.images) {
    const b64 = Buffer.from(img.bytes).toString("base64");
    parts.push({ type: "image_url", image_url: { url: `data:${img.type || "image/jpeg"};base64,${b64}`, detail: "high" } });
  }
  if (input.pdf) {
    const b64 = Buffer.from(input.pdf).toString("base64");
    parts.push({ type: "file", file: { filename: input.name, file_data: `data:application/pdf;base64,${b64}` } });
  }
  if (input.images.length || input.pdf) {
    parts.unshift({ type: "text", text: "Extract the offer from this letter (all pages)." });
  }
  return parts;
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
  for (const item of o.aidItems ?? []) item.amount = toNumber(item.amount);
  o.termsPerYear = toNumber(o.termsPerYear) ?? 2;
  return o;
}

const squash = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();

/** Indices of items whose evidence is not in the text; null when there is no text to check (photos). */
export function unverifiedItems(offer: ExtractedOffer, text: string | null): number[] | null {
  if (!text) return null;
  const hay = squash(text);
  return offer.aidItems.flatMap((item, i) => (hay.includes(squash(item.evidence)) ? [] : [i]));
}

export async function extractOffer(input: ExtractInput): Promise<ExtractResult> {
  const started = Date.now();
  if (isMock()) {
    const key = Object.keys(FIXTURES).find((k) => input.name.toLowerCase().includes(k)) ?? "whitmore";
    const offer = FIXTURES[key];
    return { fileName: input.name, offer, model: "mock", ms: Date.now() - started, mock: true, unverifiedItems: unverifiedItems(offer, input.text) };
  }
  const { data, model } = await chatJson({
    system: EXTRACT_SYSTEM_PROMPT,
    parts: toParts(input),
    schemaName: "extracted_offer",
    schema: OFFER_SCHEMA,
    signal: AbortSignal.timeout(90_000),
  });
  const offer = ExtractedOfferSchema.parse(normalizeMoney(data));
  return { fileName: input.name, offer, model, ms: Date.now() - started, mock: false, unverifiedItems: unverifiedItems(offer, input.text) };
}
