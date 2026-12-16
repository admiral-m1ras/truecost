import { beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_ASSUMPTIONS, type ExtractedOffer } from "@/lib/contracts";
import { analyzeOffer } from "@/lib/engine";
import whitmoreOffer from "@/fixtures/offers/whitmore.json";
import lakeviewOffer from "@/fixtures/offers/lakeview.json";
import lakesideOffer from "@/fixtures/offers/lakeside.json";
import { buildFacts, negotiate, templateLetter } from "@/lib/ai/negotiate";
import { chatText } from "@/lib/ai/adaption";

vi.mock("@/lib/ai/adaption", () => ({ isMock: () => false, chatText: vi.fn() }));
const model = vi.mocked(chatText);

const [W, V, S] = (
  [
    ["whitmore", whitmoreOffer],
    ["lakeview", lakeviewOffer],
    ["lakeside", lakesideOffer],
  ] as const
).map(([id, offer]) => analyzeOffer(offer as ExtractedOffer, DEFAULT_ASSUMPTIONS, id));
const req = { target: W, competitors: [V, S], student: {} };

const GOOD = `Dear {{target_school}} Financial Aid Office,

Thank you for admitting me. {{target_school}} is my first choice, and I am writing to ask for a professional judgment review of my grant aid.

My offer includes {{target_grants}} a year in grants and scholarships. {{rival_school}} has offered me {{rival_grants}} a year, which is {{grant_gap}} more. Over four years, {{target_school}} would cost my family {{four_year_gap}} more than {{cheapest_school}}.

Could you consider any additional grant aid? I am happy to send the competing offer and any documents you need.

Sincerely,
[Your name]`;

// The fallbacks log why they fired; capture that instead of printing it.
const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
const warned = () => warn.mock.calls.map((c) => c.join(" ")).join("\n");

beforeEach(() => {
  model.mockReset();
  warn.mockClear();
});

describe("buildFacts: the ask", () => {
  it("asks for the four-year gap spread over four years, and the template uses it", () => {
    const facts = buildFacts(W, [V, S]);
    expect(facts.match_ask).toBe("$38,761");
    const letter = templateLetter(req).letter;
    expect(letter).toContain("about $38,761 a year in grant aid");
    expect(templateLetter(req).factsUsed).toContain("match_ask");
  });
  it("has no ask for the cheapest college", () => {
    expect(buildFacts(V, [W, S]).match_ask).toBeUndefined();
  });
});

describe("negotiate with the model", () => {
  it("fills the model's placeholders with server facts", async () => {
    model.mockResolvedValue(GOOD);
    const res = await negotiate(req);
    const facts = buildFacts(W, [V, S]);
    expect(res.mock).toBe(false);
    expect(res.letter).toContain(facts.four_year_gap);
    expect(res.letter).not.toMatch(/\{\{/);
    for (const a of res.letter.match(/\$[\d,]+/g) ?? []) expect(Object.values(facts)).toContain(a);
    expect(res.factsUsed).toEqual(expect.arrayContaining(["target_school", "grant_gap", "four_year_gap"]));
  });

  it("falls back to the template when the model writes numbers itself", async () => {
    model.mockResolvedValue(GOOD.replace("{{grant_gap}}", "$12,500"));
    const res = await negotiate(req);
    expect(res).toEqual(templateLetter(req));
    expect(res.mock).toBe(true);
    expect(warned()).toContain("raw numbers");
  });

  it("falls back when the model invents a placeholder", async () => {
    model.mockResolvedValue(GOOD.replace("{{grant_gap}}", "{{scholarship_gap}}"));
    expect((await negotiate(req)).mock).toBe(true);
    expect(warned()).toContain("unknown placeholders: scholarship_gap");
  });

  it("falls back when the model call fails", async () => {
    model.mockRejectedValue(new Error("Adaption API 503"));
    expect((await negotiate(req)).mock).toBe(true);
    expect(warned()).toContain("Adaption API 503");
  });

  it("falls back when the model text is too short to be a letter", async () => {
    model.mockResolvedValue("Dear {{target_school}}, please help.");
    expect((await negotiate(req)).mock).toBe(true);
  });

  it("ignores digits in the student's own words: they arrive through a placeholder", async () => {
    model.mockResolvedValue(GOOD.replace("Could you", "{{student_circumstance}}\n\nCould you"));
    const res = await negotiate({ ...req, student: { circumstance: "My father was laid off in March 2027." } });
    expect(res.mock).toBe(false);
    expect(res.letter).toContain("laid off in March 2027");
  });

  it("never shows the model the dollar values", async () => {
    model.mockResolvedValue(GOOD);
    await negotiate(req);
    const [system, user] = model.mock.calls[0];
    expect(system + user).not.toMatch(/\$\d/);
  });
});
