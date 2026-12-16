import { describe, expect, it } from "vitest";
import { DEFAULT_ASSUMPTIONS as A, type ExtractedOffer } from "@/lib/contracts";
import { analyzeOffer, compareOffers } from "@/lib/engine";
import whitmore from "@/fixtures/offers/whitmore.json";
import lakeview from "@/fixtures/offers/lakeview.json";
import lakeside from "@/fixtures/offers/lakeside.json";
import { buildStory, type StoryCard } from "./story";

const W = analyzeOffer(whitmore as ExtractedOffer, A, "w");
const V = analyzeOffer(lakeview as ExtractedOffer, A, "v");
const S = analyzeOffer(lakeside as ExtractedOffer, A, "s");
const card = <K extends StoryCard["kind"]>(cards: StoryCard[], kind: K) =>
  cards.find((c) => c.kind === kind) as Extract<StoryCard, { kind: K }>;

describe("buildStory: the three sample letters", () => {
  const cards = buildStory([W, V, S], compareOffers([W, V, S]));

  it("tells the Whitmore story in order", () => {
    expect(cards.map((c) => c.kind)).toEqual(["intro", "looks", "loans", "missing", "real", "fourYears", "parents", "winner", "ask"]);
  });
  it("uses the engine's numbers", () => {
    expect(card(cards, "looks")).toMatchObject({ school: "Whitmore University", stated: 15500, count: 3 });
    expect(card(cards, "loans")).toMatchObject({ loans: 18500, parent: 13000 });
    expect(card(cards, "missing")).toMatchObject({ amount: 19000 });
    expect(card(cards, "real")).toMatchObject({ stated: 15500, real: 55500, gap: 40000 });
    expect(Math.round(card(cards, "fourYears").total)).toBe(237149);
    expect(Math.round(card(cards, "fourYears").extra)).toBe(155042);
    expect(card(cards, "parents")).toMatchObject({ debt: 52000, years: 20 });
    expect(Math.round(card(cards, "parents").monthly)).toBe(470);
    expect(card(cards, "winner")).toMatchObject({ school: "Lakeview State University", honest: true });
    expect(card(cards, "ask")).toMatchObject({ school: "Whitmore University", ask: 38761, cheapest: "Lakeview State University" });
  });
  it("never puts two cards of the same colour side by side", () => {
    cards.slice(1).forEach((c, i) => expect(c.theme).not.toBe(cards[i].theme));
  });
});

describe("buildStory: other letter sets", () => {
  it("one letter: no comparison cards, ends without an ask", () => {
    const kinds = buildStory([W], compareOffers([W])).map((c) => c.kind);
    expect(kinds).toEqual(["intro", "loans", "missing", "real", "parents", "end"]);
  });
  it("Lakeview and Lakeside: the story is about the letter that hides more, then the winner and the ask", () => {
    const cards = buildStory([V, S], compareOffers([V, S]));
    const kinds = cards.map((c) => c.kind);
    expect(kinds[0]).toBe("intro");
    expect(kinds).toContain("winner");
    expect(card(cards, "ask").cheapest).toBe("Lakeview State University");
    cards.slice(1).forEach((c, i) => expect(c.theme).not.toBe(cards[i].theme));
  });
  it("no letters, no story", () => {
    expect(buildStory([], { cheapestId: "", deltas: {} })).toEqual([]);
  });
});
