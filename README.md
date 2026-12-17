# TrueCost

**See what college really costs before you sign.** Upload your college financial aid letters (PDF, photo or portal screenshot). TrueCost separates real grants from loans dressed up as "awards", computes the net price the way the GAO recommends, projects four years of cost and debt, and drafts an appeal letter that cites your competing offers.

> 91% of colleges understate the net price in their aid offers or leave it out entirely (GAO-23-104708, 2022).

**[▶ Live demo](https://truecost-iota-steel.vercel.app)** · **[🎬 Video (1:42)](https://youtu.be/P8nDry9m364)** · [Engine rules](docs/engine-rules.md) · [Benchmark](eval/README.md)

Built for LaunchHacks V (December 2026). Press "Try with sample letters" on the live demo to see three offers compared in one click, or upload your own letter.

![The results play as a story: one fact per card, from "Whitmore looks cheapest: $15,500" to "Ask Whitmore for $38,761 more a year"](docs/media/story-cards.png)

## See it in 2 minutes
1. Open the [live demo](https://truecost-iota-steel.vercel.app) and press **Try with sample letters**.
2. The results play as a story. Whitmore's letter says **$15,500 a year**; card by card you see $18,500 of loans counted as aid, $19,000 of living costs left out, and the real price: **$55,500 a year**.
3. Over four years Whitmore costs **$155,042 more** than Lakeview State, the school that looked more expensive, and leaves the parents **$52,000 of debt**.
4. The last card says what to do: **ask Whitmore for $38,761 more a year**. Press **Draft the appeal letter**.
5. Close the story: every table is still there. Drag the what-if slider, or open X-Ray to see each line with its category, flag and source.

## Quick start
```bash
npm install
cp .env.example .env.local   # optional: without keys the app runs in mock mode on fixtures
npm run dev                  # http://localhost:3000
```

Without any key everything works on demo data: extraction returns fixtures and the appeal letter is a template.

| Variable | Needed for | Without it |
|---|---|---|
| `ADAPTION_API_KEY` | Reading uploaded letters, writing the appeal | Mock mode (fixtures, template letter) |
| `ADAPTION_MODEL` | Model choice (default `gemma-4-31b-it`) | Default model |
| `SCORECARD_API_KEY` | College Scorecard outcomes | `DEMO_KEY`, rate-limited |
| `MOCK_AI=1` | Force mock mode even with a key | — |

| Command | What it does |
|---|---|
| `npm run verify` | Type check, lint, tests |
| `npm run check:keys` | Checks the Adaption and College Scorecard keys |
| `npm test` | Runs the tests (engine spec, contracts) |

## How it works
```mermaid
flowchart LR
  L["Aid letters<br/>PDF · photo · text"] --> X["/api/extract<br/>gemma-4-31b-it on Adaption<br/>strict JSON schema + quotes"]
  X --> R["Review<br/>family checks each line"]
  R --> E["Rules engine (lib/engine)<br/>no AI: categories, GAO net price,<br/>flags with sources, 4 years, debt"]
  E --> S["Story · X-Ray · Compare · What-if"]
  E --> N["/api/negotiate<br/>model writes with placeholders,<br/>server fills the numbers"]
  C["College Scorecard API"] --> S
```

1. **Extract.** Adaption's hosted vision model (`gemma-4-31b-it`, OpenAI-compatible API) reads each letter into a strict JSON schema (`lib/contracts.ts`). We picked it after timing five Adaption models on the same letter: it was the fastest with correct amounts (`docs/adaption-notes.md`, working notes in Russian; current benchmark numbers are in `eval/README.md`).
2. **Decide.** A deterministic engine (`lib/engine`, no AI at runtime) classifies every line as gift, earned or borrowed using federal definitions, raises flags with sources, and computes the GAO net price and a 4-year projection.
3. **Tell it short.** The results open as a story: one fact per full-screen card (the letter's number, the loans inside it, the real price, the four-year gap, the amount to ask for), built from the engine's numbers. Every table is still one tap away.
4. **Compare and act.** Side-by-side comparison, College Scorecard outcomes, a what-if slider ("what if they add $X a year in grants", recomputed by the same engine) with the exact amount to ask for, and an appeal letter built only from the extracted facts.

## Does it work? Benchmark on 60 letters
60 synthetic aid letters with exact ground truth (20 text, 20 PDF, 20 phone photos; 3 templates including a College Financing Plan). Same model for both columns: `gemma-4-31b-it` through Adaption.

| | TrueCost (model reads lines, rules compute) | Same model, one prompt |
|---|---|---|
| Net price exact to $1 (GAO: cost of attendance minus grants) | **60 / 60** | 13 / 60 (22%) |
| Mean absolute error of the net price | **$0** | $11,063 |
| "You pay" that quietly subtracts loans: caught | **26 / 26** | 1 / 26 |
| Loans-as-aid flag on honest letters (false alarm) | 0 / 23 | (not asked) |
| Parent PLUS loan found | 21 / 21 | 21 / 21 |

- The one-prompt baseline *sees* the loans but repeats the letter's own "you pay". The rules engine is what fixes the number.
- Run of 17.12.2026, scored with the final engine. The first run (15.12) scored 59/60, $53, 25/26 and 20/21; its three misses are explained in [`eval/README.md`](eval/README.md). The letters are synthetic: a perfect score here means the pipeline handles these layouts, not that it never errs on a real letter.
- Cost: 0.035 Adaption credits for the whole run (both columns), about 0.0005 per letter for TrueCost. Median 6 s per letter. Method and how to rerun: [`eval/README.md`](eval/README.md) (`npm run eval`).

## How we use Adaption
- **Extraction runs on an Adaption-hosted model.** We timed five Adaption models on the same letter and picked `gemma-4-31b-it`: 6–10 s with correct amounts, against about 70 s for a reasoning model ([`docs/adaption-notes.md`](docs/adaption-notes.md), [`lib/ai/extract.ts`](lib/ai/extract.ts)).
- **Adaption Invent gave the rules a labelled dataset.** 1,000 generated aid-line labels → 287 clean pairs after [`pipeline/validate.py`](pipeline/validate.py). Keywords learned from half of them automatically raised keyword classification of aid lines from **89.8% to 97.9%** on the benchmark letters and from 85.3% to 88.1% on the held-out half ([`eval/classification.json`](eval/classification.json)). Three of them (`unsub`, `seog`, `trustee`) ship in [`lib/engine/aidTypes.ts`](lib/engine/aidTypes.ts).
- **The appeal letter is written by the Adaption model with placeholders only.** The server fills in every number and rejects any draft that contains a digit ([`lib/ai/negotiate.ts`](lib/ai/negotiate.ts)).
- **Cheap enough to give away:** the 60-letter benchmark cost 0.035 Adaption credits, about 0.0005 per letter.

## Engine rules
The engine is plain TypeScript and every rule is pinned by [`engine.spec.test.ts`](lib/engine/engine.spec.test.ts). In short: a label with "loan" is always a loan; net price = cost of attendance − grants (the GAO's definition), never minus loans or work-study; missing living costs are filled in with typical amounts; Parent PLUS is capped at $20,000 a year and $65,000 in total; payments use the Tiered Standard plan and 2026–27 rates (6.52%, 9.07% Parent PLUS). Full list: [`docs/engine-rules.md`](docs/engine-rules.md).

## Project structure
```
app/            Next.js pages and API routes (extract, negotiate, scorecard)
components/     UI: upload, review, story, X-Ray, compare, what-if, appeal
lib/engine/     the rules engine (no AI) and its spec tests
lib/ai/         Adaption client, extraction, appeal letter, rate limits
lib/client/     browser state, story cards, formatting
eval/           60-letter benchmark, results and method
pipeline/       Python: letter generator, Adaption Invent dataset and validator
fixtures/       synthetic sample letters and offers
docs/           rules, spec, demo numbers, Devpost text, video script
```

## Limitations
- The benchmark letters are synthetic (generated with exact truth); real letters can't be published. Next: real letters donated with consent.
- Photos are the weak input: in the first run (15.12) the only net-price miss was a phone photo (L30).
- Debt is principal only (no interest while in school), and typical living costs are national defaults; both are labelled in the app.
- Rate limits are in memory, per server instance.

## Status
Shipped for LaunchHacks V: the full flow (upload, review, X-Ray, story, compare, what-if, appeal) is live at https://truecost-iota-steel.vercel.app. Next steps: real (non-synthetic) letters in the benchmark, and a model fine-tuned on Adaption for line classification.

## AI disclosure
The code in this repository was written with Claude Code (Anthropic): scaffolding, UI, data scripts and the rules engine in `lib/engine`. The LaunchHacks organizers confirmed that AI-written code is allowed. The participant ([@admiral-m1ras](https://github.com/admiral-m1ras)) directed the work: chose this problem from the researched options, checked the rules with the organizers, challenged whether the product beats a plain chatbot (which led to the benchmark and the exact "ask"), asked for the story format so families can read the results, reviewed each step and deployed it. In the product, extraction and the appeal letter use `gemma-4-31b-it` hosted by Adaption Labs, and Adaption Invent generated the aid-label dataset (`pipeline/`).

## License
[MIT](LICENSE).

Sample letters in `fixtures/` are synthetic and use fictional colleges.
