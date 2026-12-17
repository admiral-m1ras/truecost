/**
 * Appeal letter. The model never writes numbers: the server computes every allowed fact,
 * the text uses {{fact_id}} placeholders, and fillFacts() puts the numbers in.
 * S0: the template below (works without a key, is also the fallback).
 * S8: the model writes the text with placeholders; reject it if hasRawNumbers().
 */
import "server-only";
import type { NegotiateRequest, NegotiateResponse, OfferAnalysis } from "@/lib/contracts";
import { chatText, isMock } from "@/lib/ai/adaption";
import { compareOffers, matchAsk } from "@/lib/engine";
import * as z from "zod";

const usd = (n: number) => `$${Math.round(n).toLocaleString("en-US")}`;

export type Facts = Record<string, string>;

/** Every number the letter is allowed to mention, already formatted. */
const money = z.number().finite();
/** The parts of an analysis the letter reads. The rest passes through untouched. */
const offerShape = z.looseObject({
  id: z.string().min(1).max(100),
  school: z.string().trim().min(1).max(200),
  netPriceGao: money,
  totals: z.looseObject({ gift: money }),
  fourYear: z.looseObject({ totalNetPrice: money, netPriceByYear: z.array(money).min(1).max(8) }),
});
const requestShape = z.object({
  target: offerShape,
  competitors: z.array(offerShape).max(10),
  student: z
    .object({ major: z.string().optional(), circumstance: z.string().optional() })
    .optional()
    .transform((s) => ({ major: s?.major?.trim().slice(0, 80) || undefined, circumstance: s?.circumstance?.trim().slice(0, 600) || undefined })),
});

/** Validates a request body from the public route; null if it is not a usable request. */
export function parseNegotiateRequest(body: unknown): NegotiateRequest | null {
  const r = requestShape.safeParse(body);
  return r.success ? (r.data as unknown as NegotiateRequest) : null;
}

export function buildFacts(target: OfferAnalysis, competitors: OfferAnalysis[]): Facts {
  const facts: Facts = {
    target_school: target.school,
    target_grants: usd(target.totals.gift),
    target_net_price: usd(target.netPriceGao),
  };
  const best = [...competitors].sort((a, b) => b.totals.gift - a.totals.gift)[0];
  if (best && best.totals.gift > target.totals.gift) {
    facts.rival_school = best.school;
    facts.rival_grants = usd(best.totals.gift);
    facts.grant_gap = usd(best.totals.gift - target.totals.gift);
  }
  const cheapest = [...competitors].sort((a, b) => a.fourYear.totalNetPrice - b.fourYear.totalNetPrice)[0];
  if (cheapest && cheapest.fourYear.totalNetPrice < target.fourYear.totalNetPrice) {
    facts.cheapest_school = cheapest.school;
    facts.four_year_gap = usd(target.fourYear.totalNetPrice - cheapest.fourYear.totalNetPrice);
    const ask = matchAsk(target, compareOffers([target, ...competitors]));
    if (ask > 0) facts.match_ask = usd(ask);
  }
  return facts;
}

export function fillFacts(text: string, facts: Facts): { text: string; used: string[]; missing: string[] } {
  const used = new Set<string>();
  const missing = new Set<string>();
  const out = text.replace(/\{\{(\w+)\}\}/g, (_, id: string) => {
    if (id in facts) {
      used.add(id);
      return facts[id];
    }
    missing.add(id);
    return `[${id}]`;
  });
  return { text: out, used: [...used], missing: [...missing] };
}

/** True if the model wrote a digit outside placeholders (it must not invent numbers). */
/** Digits or spelled-out amounts ("fifty thousand dollars", "ten percent") outside the placeholders. */
export const hasRawNumbers = (text: string) => {
  const prose = text.replace(/\{\{\w+\}\}/g, "");
  return /\d/.test(prose) || /\b(twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand|million|percent)\b/i.test(prose);
};

const TEMPLATE_INTRO = `Dear {{target_school}} Financial Aid Office,

Thank you for my financial aid offer. {{target_school}} is one of my top choices. I am writing to ask for a professional judgment review of my grant aid.

My offer includes {{target_grants}} a year in grants and scholarships, which leaves a net price of {{target_net_price}} a year before loans.`;
const TEMPLATE_RIVAL = `{{rival_school}} has offered me {{rival_grants}} a year in grants and scholarships, {{grant_gap}} more than your offer.`;
const TEMPLATE_GAP = `Over four years, attending {{target_school}} would cost my family {{four_year_gap}} more than {{cheapest_school}}.`;
const TEMPLATE_ASK = `Would it be possible to add about {{match_ask}} a year in grant aid? That would make {{target_school}} cost no more than {{cheapest_school}} over four years.`;
const TEMPLATE_END = `I can send the competing offer and any documents you need. Is there any additional grant aid you could consider?

Thank you for your time.

Sincerely,
[Your name]`;

/** Questions for the aid office; the Parent PLUS one only when the offer has a Parent PLUS loan. */
function questionsFor(target: OfferAnalysis): string[] {
  return [
    "Which of my grants renew every year, and what conditions apply?",
    "Does the cost of attendance include housing, books, transportation and personal expenses?",
    "Will an outside scholarship reduce my grants or my loans first?",
    ...(target.totals?.loan_parent > 0 ? ["Is the Parent PLUS loan required to enroll, or optional?"] : []),
  ];
}

export function templateLetter(req: NegotiateRequest): NegotiateResponse {
  const facts = buildFacts(req.target, req.competitors);
  const blocks = [TEMPLATE_INTRO];
  if (facts.rival_school) blocks.push(TEMPLATE_RIVAL);
  if (facts.cheapest_school) blocks.push(TEMPLATE_GAP);
  if (facts.match_ask) blocks.push(TEMPLATE_ASK);
  if (req.student.circumstance) blocks.push(`I would also like you to know about my situation: ${req.student.circumstance}`);
  blocks.push(TEMPLATE_END);
  const { text, used } = fillFacts(blocks.join("\n\n"), facts);
  return { letter: text, questions: questionsFor(req.target), factsUsed: used, mock: true };
}

/** What each fact means, for the model. The model sees ids and meanings, never the values. */
const FACT_MEANING: Record<string, string> = {
  target_school: "name of the college this email is sent to",
  target_grants: "grants and scholarships per year in this college's offer",
  target_net_price: "this college's net price per year: full cost of attendance minus grants (before loans)",
  rival_school: "name of a competing college that offered more grant aid",
  rival_grants: "grants and scholarships per year from the competing college",
  grant_gap: "how much more grant aid per year the competing college offered",
  cheapest_school: "name of the college with the lowest four-year net price",
  four_year_gap: "how much more this college costs over four years than the cheapest one",
  match_ask: "additional grant aid per year that would make this college cost no more than the cheapest one over four years: the amount to ask for",
  student_major: "the student's intended major",
  student_circumstance: "the student's special circumstance, in their own words",
};

export const NEGOTIATE_SYSTEM_PROMPT = `You write a short email from a high school senior to a US college financial aid office, asking for a professional judgment review of the grant aid in their offer.
Hard rules:
- Never write a digit or an amount. Every school name, amount and figure must be a placeholder from the list, written exactly as {{id}}. Never invent other placeholders.
- Only use facts from the list. Do not add details, dates or claims that are not there.
- If {{match_ask}} is in the list, ask once, politely, whether about {{match_ask}} a year in additional grant aid would be possible, and say it would make the college cost no more than {{cheapest_school}} over four years.
- Tone: grateful, specific, brief (150 to 250 words, 3 to 5 short paragraphs). Say the college is a top choice, give the facts, ask whether additional grant aid could be considered, offer to send the competing offer or documents.
- No ultimatums or threats, no "unless", no demands. Ask for grants, not for more loans or work-study.
- End with "Sincerely," and then "[Your name]" on its own line.
- Output only the email body: no subject line, no notes, no markdown.`;

function negotiateUserPrompt(facts: Facts): string {
  const list = Object.keys(facts)
    .map((id) => `- {{${id}}}: ${FACT_MEANING[id] ?? id}`)
    .join("\n");
  return `Placeholders you may use:\n${list}\n\nWrite the email now.`;
}

const LETTER_MIN = 300;
const LETTER_MAX = 3000;

/** Why the model's text cannot be used, or null if it can. */
export function rejectReason(text: string, facts: Facts): string | null {
  if (text.length < LETTER_MIN || text.length > LETTER_MAX) return `length ${text.length}`;
  if (hasRawNumbers(text)) return "raw numbers";
  const { missing } = fillFacts(text, facts);
  if (missing.length) return `unknown placeholders: ${missing.join(", ")}`;
  if (!text.includes("{{target_school}}")) return "no target school";
  return null;
}

/** Facts plus what the student told us (their own words go in verbatim, through placeholders). */
function factsFor(req: NegotiateRequest): Facts {
  const facts = buildFacts(req.target, req.competitors);
  const major = req.student.major?.trim().slice(0, 80);
  const circumstance = req.student.circumstance?.trim().slice(0, 600);
  if (major) facts.student_major = major;
  if (circumstance) facts.student_circumstance = circumstance;
  return facts;
}

export async function negotiate(req: NegotiateRequest): Promise<NegotiateResponse> {
  if (isMock()) return templateLetter(req);
  const facts = factsFor(req);
  let text: string;
  try {
    text = await chatText(NEGOTIATE_SYSTEM_PROMPT, negotiateUserPrompt(facts), { signal: AbortSignal.timeout(60_000) });
  } catch (e) {
    console.warn("negotiate: model call failed, using the template:", e instanceof Error ? e.message : e);
    return templateLetter(req);
  }
  text = text.replace(/^```\w*\s*|\s*```$/g, "").trim();
  const reason = rejectReason(text, facts);
  if (reason) {
    console.warn(`negotiate: model text rejected (${reason}), using the template`);
    return templateLetter(req);
  }
  const { text: letter, used } = fillFacts(text, facts);
  return { letter, questions: questionsFor(req.target), factsUsed: used, mock: false };
}
