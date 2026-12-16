# TrueCost

**See what college really costs before you sign.** Upload your college financial aid letters (PDF, photo or portal screenshot). TrueCost separates real grants from loans dressed up as "awards", computes the net price the way the GAO recommends, projects four years of cost and debt, and drafts an appeal letter that cites your competing offers.

> 91% of colleges understate the net price in their aid offers or leave it out entirely (GAO-23-104708, 2022).

**Live demo: https://truecost-iota-steel.vercel.app** — press "Try with sample letters" to see three offers compared in one click, or upload your own letter.

**Demo video (1:42): https://youtu.be/P8nDry9m364**

Built for LaunchHacks V (December 2026).

![The results play as a story: one fact per card, from "Whitmore looks cheapest: $15,500" to "Ask Whitmore for $38,761 more a year"](docs/media/story-cards.png)

## Quick start
```bash
npm install
cp .env.example .env.local   # optional: without keys the app runs on demo data
npm run dev                  # http://localhost:3000
```

| Command | What it does |
|---|---|
| `npm run verify` | Type check, lint, tests |
| `npm run check:keys` | Checks the Adaption and College Scorecard keys |
| `npm test` | Runs the tests (engine spec, contracts) |

## How it works
1. **Extract.** Adaption's hosted vision model (`gemma-4-31b-it`, OpenAI-compatible API) reads each letter into a strict JSON schema (`lib/contracts.ts`). We picked it after timing five Adaption models on the same letter: it was the fastest with correct amounts (`docs/adaption-notes.md`).
2. **Decide.** A deterministic engine (`lib/engine`, no AI at runtime) classifies every line as gift, earned or borrowed using federal definitions, raises flags with sources, and computes the GAO net price and a 4-year projection.
3. **Tell it short.** The results open as a story: one fact per full-screen card (the letter's number, the loans inside it, the real price, the four-year gap, the amount to ask for), built from the engine's numbers. Every table is still one tap away.
4. **Compare and act.** Side-by-side comparison, College Scorecard outcomes, a what-if slider ("what if they add $X a year in grants", recomputed by the same engine) with the exact amount to ask for, and an appeal letter built only from the extracted facts.

## Does it work? Benchmark on 60 letters
60 synthetic aid letters with exact ground truth (20 text, 20 PDF, 20 phone photos; 3 templates including a College Financing Plan). Same model for both columns: `gemma-4-31b-it` through Adaption.

| | TrueCost (model reads lines, rules compute) | Same model, one prompt |
|---|---|---|
| Net price exact to $1 (GAO: cost of attendance minus grants) | **59 / 60** (98%) | 13 / 60 (22%) |
| Mean absolute error of the net price | **$53** | $11,577 |
| "You pay" that quietly subtracts loans: caught | **25 / 26** (96%) | 0 / 26 |
| Parent PLUS loan found | 20 / 21 (95%) | 21 / 21 (100%) |

- The one-prompt baseline *sees* the loans but repeats the letter's own "you pay". The rules engine is what fixes the number.
- Errors come from photos: mean error $0 on text and PDF, $158 on photos.
- Adaption Invent labels raised keyword classification of aid lines from 89.2% to 97.3% on these letters (83.9% to 86.7% on held-out Invent labels). Those curated keywords are now in `lib/engine/aidTypes.ts`; the table above was measured before they were added.
- Cost: 0.037 Adaption credits for the whole run, about 0.0006 per letter. Method, misses and how to rerun: [`eval/README.md`](eval/README.md) (`npm run eval`).

## Status
Shipped for LaunchHacks V: the full flow (upload, review, X-Ray, story, compare, what-if, appeal) is live at https://truecost-iota-steel.vercel.app. Next steps: real (non-synthetic) letters in the benchmark, and a model fine-tuned on Adaption for line classification.

## AI disclosure
This repository was written with Claude Code (Anthropic): scaffolding, UI, data scripts and the rules engine in `lib/engine`. The LaunchHacks organizers confirmed that AI-written code is allowed. In the product, extraction and the appeal letter use `gemma-4-31b-it` hosted by Adaption Labs, and Adaption Invent generated the aid-label dataset (`pipeline/`).

Sample letters in `fixtures/` are synthetic and use fictional colleges.
