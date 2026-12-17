# Devpost submission text

Copy each block into the matching Devpost field.

---

**Project name:** TrueCost

**Tagline (Elevator pitch):**
Upload your college aid letters. TrueCost finds the loans dressed up as "aid" and the costs left out, shows the real four-year price, and drafts your appeal.

---

## Inspiration
Every spring, high school seniors compare financial aid letters to decide where they can afford to go, usually before a May 1 deadline. Those letters have no standard format. Many of them count loans, including a Parent PLUS loan that the parents owe, as "aid" and subtract it from the price. Many leave out housing, books and transportation. The U.S. Government Accountability Office reviewed these offers and estimated that **91% of colleges don't include or understate the net price** ([GAO-23-104708](https://www.gao.gov/products/gao-23-104708)). Families pick the school that *looks* cheapest and find out later what it costs. We wanted a tool that tells the truth in a minute.

## What it does
1. **Upload** up to four aid letters: a PDF, a phone photo or plain text. No letters at hand? "Try with sample letters" loads three, no API needed.
2. **Review.** TrueCost reads every line of every letter and shows the exact quote it came from, so you can check and fix it.
3. **X-Ray.** Each line is sorted by federal definitions: green is a grant you keep, amber is work-study (a paycheck, not a discount), red is debt. Flags explain what's wrong, and each one cites its source (GAO, studentaid.gov).
4. **Your results, one card at a time.** Results open as a short story, like a year-in-review: nine full-screen cards with one big number each. "Whitmore looks cheapest: $15,500." "$18,500 of its aid is loans." "Not $15,500. $55,500 a year." It ends on the amount to ask for and a button that drafts the letter. Tap to go on, hold to pause; the full tables are one tap away.
5. **Compare.** The real net price, cost of attendance minus grants only, as the GAO recommends. You also see a four-year projection, the debt at graduation, the monthly payment and how long it runs. College Scorecard data puts the program's graduate debt next to its first-year earnings.
6. **What would change the answer?** Pick a college and drag a slider: "what if they add $X a year in grants". The same engine recomputes every four-year price live. A "match" point shows the exact amount that would make that college cost no more than the cheapest one: for Whitmore, **$38,761 a year**.
7. **Ask for more aid.** TrueCost drafts a polite appeal to the aid office that cites your competing offers and asks for that exact amount. Every number in it is computed. The model is never allowed to write a digit.

In the demo, Whitmore University's letter says **$15,500 a year**. TrueCost finds $18,500 of loans counted as aid, $13,000 of it Parent PLUS, and $19,000 of missing living costs. The real price is **$55,500 a year**. Over four years Whitmore costs **$237,149**, which is **$155,042 more** than the school that looked more expensive. It also leaves the parents **$52,000 of debt** at $470 a month for 20 years.

## How we built it
- **Reading (AI).** A Next.js 16 server route sends each letter to **`gemma-4-31b-it` hosted on Adaption** through its OpenAI-compatible chat completions API, with a strict JSON schema. A PDF goes as its text layer (as page images only when it is a scan), photos as images. A zod check catches bad JSON, and the model then retries once with its own answer and the error. We also check that each line's quoted evidence really appears in the letter's text and shows that line's amount, and highlight the lines where it doesn't.
- **Deciding (no AI).** A deterministic TypeScript engine (`lib/engine`) does all the math:
  - it classifies every line by keyword rules;
  - it fills in missing indirect costs;
  - it explains why the letter's "you pay" is low (missing costs, loans or work-study subtracted);
  - it projects four years with cost growth and first-year-only grants;
  - it computes debt and payments with the 2026 federal loan rules: the new Parent PLUS cap and the Tiered Standard repayment plan.

  45 engine tests, including a spec that pins every demo number.
- **Data.** The College Scorecard API (U.S. Department of Education) gives program-level graduate debt and first-year earnings. **Adaption Invent** generated 1,000 aid-line examples (label → type). After validation we kept 287 clean pairs and used them to extend the engine's keyword table.
- **Benchmark.** A Python generator writes 60 letters from numbers first, so the truth is exact: 20 text, 20 PDF and 20 phone photos, in 3 layouts including a College Financing Plan. We compare TrueCost with the same model given one prompt.
- **Stack.** Next.js, React, TypeScript, Tailwind, zod, Recharts, pdf.js, Vitest, Python, the Adaption API and Invent, the College Scorecard API.

## How we used Adaption
- **Extraction runs on an Adaption-hosted model.** We timed five Adaption models on the same letter and picked `gemma-4-31b-it`: 6–10 s with correct amounts, against about 70 s for a reasoning model.
- **Invent gave the rules a labelled dataset.** 1,000 generated aid-line labels, 287 clean after validation. Keywords learned from them automatically raised keyword classification of aid lines from **89.8% to 97.9%** on the benchmark letters, and from 85.3% to 88.1% on held-out Invent labels.
- **The appeal letter is written by the Adaption model with placeholders only.** The server fills in the numbers and rejects any draft that contains a digit.
- **The whole 60-letter benchmark cost 0.035 Adaption credits**, about 0.0005 per letter.

## Does it work?
| 60 test letters (20 text, 20 PDF, 20 photos) | TrueCost | Same model, one prompt |
|---|---|---|
| Net price exact to $1 | **60 / 60** | 13 / 60 |
| Mean error of the net price | **$0** | $11,063 |
| "You pay" that quietly subtracts loans: caught | **26 / 26** | 1 / 26 |
| Parent PLUS loan found | 21 / 21 | 21 / 21 |

The one-prompt baseline *sees* the loans, but it repeats the letter's own "you pay" anyway. Separating reading from rules is what fixes the number. Our first run (15.12) scored 59/60 with three misses, which we fixed and explain in `eval/README.md`. The letters are synthetic, so a perfect score means these layouts are handled, not that real letters never trip it.

## Challenges we ran into
- **A reasoning model spent its whole answer budget on thinking** and returned empty JSON. We measured five models and switched to one that doesn't need to think to read a table.
- **Under a strict schema, the model sometimes stopped before the last key** and padded with spaces until the token limit. We repair truncated JSON and lowered the limit. Mismatched PDF and photo reads went from 5 of 6 to 0.
- **No hosted model accepted a raw PDF**, so we send its text layer instead, and page images only for scans.
- **Invent's raw output was noisy**: 287 of 1,000 rows survived validation. We built a validator before trusting it.
- **Aid letters can't be shared publicly**, so we generate letters with known truth. We'd rather publish an honest number on synthetic letters than a pretty one on three hand-picked ones.

## Accomplishments that we're proud of
- The model only reads. Every number a family sees comes from rules with a cited source, and the appeal letter can't write a number of its own: drafts with digits or spelled-out amounts are rejected.
- A measured result against a one-prompt baseline on the same model, not a claim.
- The whole flow works end to end: upload, review, X-Ray, compare and appeal. It runs on phones too, with no horizontal scrolling at 375 px.

## What we learned
- LLMs are good at reading messy documents and bad at policy arithmetic. Splitting the two made both better.
- "Net price" means different things on different letters. Writing down one definition (the GAO's) and sticking to it mattered more than any prompt.

## What's next
- Test on real letters donated with consent and redacted, and publish the accuracy on them.
- Test on real College Financing Plans and award letters shared by families, and add Spanish.
- A counselor mode for high school and nonprofit advisers who review dozens of offers each spring.
- Retry with backoff on rate limits, and streaming extraction to cut latency.

## Built with
`nextjs` `react` `typescript` `tailwindcss` `zod` `recharts` `pdf.js` `vitest` `python` `adaption` `adaption-invent` `gemma` `college-scorecard-api` `vercel`

## AI disclosure
This project's code was written with Claude Code (Anthropic); the LaunchHacks organizers confirmed that AI-written code is allowed. In the product, `gemma-4-31b-it` hosted by Adaption Labs reads the letters and writes the appeal text. Adaption Invent generated the aid-label dataset. All numbers are computed by the deterministic engine in `lib/engine`.

## Links
- Live demo: https://truecost-iota-steel.vercel.app
- Code: https://github.com/admiral-m1ras/truecost
- Video: https://youtu.be/P8nDry9m364
