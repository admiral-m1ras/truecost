# TrueCost

**See what college really costs before you sign.** Upload your college financial aid letters (PDF, photo or portal screenshot). TrueCost separates real grants from loans dressed up as "awards", computes the net price the way the GAO recommends, projects four years of cost and debt, and drafts an appeal letter that cites your competing offers.

> 91% of colleges understate the net price in their aid offers or leave it out entirely (GAO-23-104708, 2022).

Built for LaunchHacks V (December 11–15, 2026).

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
1. **Extract.** Adaption's hosted vision model (`qwen3.5-397b`, OpenAI-compatible API) reads each letter into a strict JSON schema (`lib/contracts.ts`).
2. **Decide.** A deterministic engine written by the team (`lib/engine`) classifies every line as gift, earned or borrowed using federal definitions, raises flags with sources, and computes the GAO net price and a 4-year projection.
3. **Compare and act.** Side-by-side comparison, College Scorecard outcomes, and an appeal letter built only from the extracted facts.

## Status
Work in progress. See `docs/PLAN.md` and `docs/TASKS.md`.

## AI disclosure
Parts of this repository were written with Claude Code (Anthropic): scaffolding, UI and data scripts. The rules engine in `lib/engine` is written by the team. In the product, extraction and the appeal letter use models hosted by Adaption Labs.

Sample letters in `fixtures/` are synthetic and use fictional colleges.
