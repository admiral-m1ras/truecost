/**
 * Appeal letter. The model never writes numbers: the server computes every allowed fact,
 * the text uses {{fact_id}} placeholders, and fillFacts() puts the numbers in.
 * S0: the template below (works without a key, is also the fallback).
 * S8: the model writes the text with placeholders; reject it if hasRawNumbers().
 */
import "server-only";
import type { NegotiateRequest, NegotiateResponse, OfferAnalysis } from "@/lib/contracts";

const usd = (n: number) => `$${Math.round(n).toLocaleString("en-US")}`;

export type Facts = Record<string, string>;

/** Every number the letter is allowed to mention, already formatted. */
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
export const hasRawNumbers = (text: string) => /\d/.test(text.replace(/\{\{\w+\}\}/g, ""));

const TEMPLATE_INTRO = `Dear {{target_school}} Financial Aid Office,

Thank you for my financial aid offer. {{target_school}} is one of my top choices. I am writing to ask for a professional judgment review of my grant aid.

My offer includes {{target_grants}} a year in grants and scholarships, which leaves a net price of {{target_net_price}} a year before loans.`;
const TEMPLATE_RIVAL = `{{rival_school}} has offered me {{rival_grants}} a year in grants and scholarships, {{grant_gap}} more than your offer.`;
const TEMPLATE_GAP = `Over four years, attending {{target_school}} would cost my family {{four_year_gap}} more than {{cheapest_school}}.`;
const TEMPLATE_END = `I can send the competing offer and any documents you need. Is there any additional grant aid you could consider?

Thank you for your time.

Sincerely,
[Your name]`;

export function templateLetter(req: NegotiateRequest): NegotiateResponse {
  const facts = buildFacts(req.target, req.competitors);
  const blocks = [TEMPLATE_INTRO];
  if (facts.rival_school) blocks.push(TEMPLATE_RIVAL);
  if (facts.cheapest_school) blocks.push(TEMPLATE_GAP);
  if (req.student.circumstance) blocks.push(`I would also like you to know about my situation: ${req.student.circumstance}`);
  blocks.push(TEMPLATE_END);
  const { text, used } = fillFacts(blocks.join("\n\n"), facts);
  return {
    letter: text,
    questions: [
      "Which of my grants renew every year, and what conditions apply?",
      "Does the cost of attendance include housing, books, transportation and personal expenses?",
      "Will an outside scholarship reduce my grants or my loans first?",
      "Is the Parent PLUS loan required to enroll, or optional?",
    ],
    factsUsed: used,
    mock: true,
  };
}

export async function negotiate(req: NegotiateRequest): Promise<NegotiateResponse> {
  // TODO(S8): chatText() writes the body with {{placeholders}}; if hasRawNumbers() or
  // fillFacts().missing is not empty, fall back to the template.
  return templateLetter(req);
}
