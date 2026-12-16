/**
 * The short version of the results, one fact per card, in story order. Pure: every number comes from
 * the engine's analyses, and a card is left out when its fact doesn't apply to these letters.
 */
import type { Comparison, OfferAnalysis } from "@/lib/contracts";
import { matchAsk } from "@/lib/engine";
import { COA_LABEL } from "./category";

export type StoryTheme = "night" | "paper" | "accent" | "blue" | "green";

type Base = { id: string; theme: StoryTheme };
export type StoryCard = Base &
  (
    | { kind: "intro"; schools: string[] }
    | { kind: "looks"; school: string; stated: number; count: number }
    | { kind: "loans"; school: string; loans: number; parent: number }
    | { kind: "missing"; school: string; amount: number; lines: string[] }
    | { kind: "real"; school: string; stated: number | null; real: number; gap: number }
    | {
        kind: "fourYears";
        school: string;
        total: number;
        extra: number;
        cheapest: string;
        rows: { id: string; school: string; total: number; focus: boolean; cheapest: boolean }[];
      }
    | { kind: "parents"; school: string; debt: number; monthly: number; years: number }
    | { kind: "winner"; school: string; total: number; honest: boolean }
    | { kind: "ask"; school: string; ask: number; cheapest: string }
    | { kind: "end"; school: string }
  );

type CardOf<K extends StoryCard["kind"]> = Extract<StoryCard, { kind: K }>;
type Draft = { [K in StoryCard["kind"]]: Omit<CardOf<K>, "id" | "theme"> }[StoryCard["kind"]];

const THEME: Record<StoryCard["kind"], StoryTheme> = {
  intro: "night",
  looks: "paper",
  loans: "accent",
  missing: "night",
  real: "paper",
  fourYears: "night",
  parents: "blue",
  winner: "green",
  ask: "accent",
  end: "paper",
};
/** When a card is skipped, two neighbours can share a colour; the second one switches. */
const ALT: Record<StoryTheme, StoryTheme> = { night: "paper", paper: "night", accent: "night", blue: "night", green: "night" };

const understated = (a: OfferAnalysis) => a.understatement?.total ?? 0;

/**
 * The college the story is about: the letter that hides the most. If no letter hides anything,
 * the one that costs the most over four years (it has the most to gain from asking).
 */
export function storyFocus(analyses: OfferAnalysis[], comparison: Comparison): OfferAnalysis {
  const most = analyses.reduce((m, a) => (understated(a) > understated(m) ? a : m), analyses[0]);
  if (understated(most) >= 100) return most;
  return analyses.reduce((m, a) => ((comparison.deltas[a.id] ?? 0) > (comparison.deltas[m.id] ?? 0) ? a : m), analyses[0]);
}

export function buildStory(analyses: OfferAnalysis[], comparison: Comparison): StoryCard[] {
  if (analyses.length === 0) return [];
  const many = analyses.length > 1;
  const focus = storyFocus(analyses, comparison);
  const cheapest = analyses.find((a) => a.id === comparison.cheapestId) ?? analyses[0];
  const drafts: Draft[] = [{ kind: "intro", schools: analyses.map((a) => a.school) }];

  const stated = analyses.filter((a) => a.statedNetCost !== null);
  if (many && stated.length > 1) {
    const looks = stated.reduce((m, a) => ((a.statedNetCost ?? 0) < (m.statedNetCost ?? 0) ? a : m));
    drafts.push({ kind: "looks", school: looks.school, stated: looks.statedNetCost ?? 0, count: analyses.length });
  }

  const codes = new Set(focus.flags.map((f) => f.code));
  if (codes.has("LOAN_IN_AWARD")) {
    const t = focus.totals;
    drafts.push({ kind: "loans", school: focus.school, loans: t.loan_student + t.loan_parent + t.loan_private, parent: t.loan_parent });
  }
  const missing = focus.flags.find((f) => f.code === "MISSING_INDIRECT");
  if (missing) {
    const lines = focus.coa.missing.map((k) => (COA_LABEL[k as keyof typeof COA_LABEL] ?? k).toLowerCase());
    drafts.push({ kind: "missing", school: focus.school, amount: missing.amount ?? 0, lines });
  }

  drafts.push({ kind: "real", school: focus.school, stated: focus.statedNetCost, real: focus.netPriceGao, gap: Math.max(0, understated(focus)) });

  if (many) {
    drafts.push({
      kind: "fourYears",
      school: focus.school,
      total: focus.fourYear.totalNetPrice,
      extra: comparison.deltas[focus.id] ?? 0,
      cheapest: cheapest.school,
      rows: analyses.map((a) => ({
        id: a.id,
        school: a.school,
        total: a.fourYear.totalNetPrice,
        focus: a.id === focus.id,
        cheapest: a.id === cheapest.id,
      })),
    });
  }

  if (focus.fourYear.parentDebt > 0) {
    drafts.push({
      kind: "parents",
      school: focus.school,
      debt: focus.fourYear.parentDebt,
      monthly: focus.monthly.parent,
      years: focus.monthly.parentYears,
    });
  }

  if (many && cheapest.id !== focus.id) {
    drafts.push({ kind: "winner", school: cheapest.school, total: cheapest.fourYear.totalNetPrice, honest: understated(cheapest) < 100 });
  }

  const ask = many ? matchAsk(focus, comparison) : 0;
  if (ask > 0) drafts.push({ kind: "ask", school: focus.school, ask, cheapest: cheapest.school });
  else drafts.push({ kind: "end", school: focus.school });

  const cards: StoryCard[] = [];
  for (const d of drafts) {
    let theme = THEME[d.kind];
    if (cards.length > 0 && cards[cards.length - 1].theme === theme) theme = ALT[theme];
    cards.push({ ...d, id: d.kind, theme } as StoryCard);
  }
  return cards;
}
