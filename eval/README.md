# eval/ — extraction benchmark (S9)

60 synthetic aid letters with exact ground truth, read by our pipeline and by a naive one-prompt
baseline on the same model (gemma-4-31b-it through Adaption). Run 17.12.2026, scored with the final engine: `eval/results.json`.

| 60 letters: 20 text, 20 PDF, 20 phone photos | TrueCost (model reads lines, rules compute) | Same model, one prompt |
|---|---|---|
| Net price exact to $1 (GAO: cost of attendance minus grants) | **60 / 60** | 13 / 60 (22%) |
| Mean absolute error of the net price | **$0** | $11,063 |
| "You pay" that quietly subtracts loans: caught | **26 / 26** | 1 / 26: it repeats the letter's number |
| Loans-as-aid flag on the 23 honest letters that list loans | 0 / 23 | (not asked) |
| Parent PLUS loan found (false positives) | 21 / 21 (0) | 21 / 21 (0) |
| Every aid line exact (amount and category) | 60 / 60 | (not asked) |

- By input, mean abs error: text $0, PDF $0, photo $0 (TrueCost) vs $11,498 / $11,490 / $10,200 (baseline).
- The baseline *sees* the loans (it reports `totalLoans > 0` on all 26 letters that hide them) but still
  returns the letter's own "you pay", which subtracts those loans. The rules engine is what fixes the number.
- Measured against the cost *as printed* (no imputed living costs, the most a careful reader could do), the baseline's
  mean error is still $7,363.
- Speed and cost: TrueCost median 6.0 s per letter (mean 11 s, photos slowest), baseline 1 s. The whole run used
  0.035 credits (TrueCost 0.033 for 60 letters, about 0.0005 per letter; baseline 0.002). 3 of 60 letters needed the
  one retry. Wall time 6.6 min at 2 requests at a time: at 4, Adaption's per-user rate limit answered 429.
- The letters are synthetic. A perfect score means the pipeline handles these layouts and traps, not that it never errs.

**Line classification (keyword rules alone, model guess withheld), base table vs one extended with Adaption Invent labels:**

| Test set | Base table (before Invent) | + learned from Invent automatically | + shipped subset |
|---|---|---|---|
| 333 lines of the 60 letters | 89.8% | 97.9% | 97.9% |
| 143 held-out Invent labels | 85.3% | 88.1% | 88.1% |

The shipped subset (`CURATED` in `benchmark.test.ts`) is 3 learned keywords (`unsub`, `seog`, `trustee`) plus 5 written by
hand after the first run's misses (`direct plus`, `plus (parent)`, `student employment`, `campus employment`, `campus job`),
so its score on the 60 letters is not an independent test; the automatic column is.

Invent: 1000 rows generated, 287 clean (label, type) pairs after `pipeline/validate.py`; even rows teach keywords, odd rows test.

## Method
- `pipeline/generate.py` (seed in `letters/manifest.json`) writes every letter from numbers first, so its `ExtractedOffer`
  is the truth (`letters/<id>.json`).
  - Amounts within first-year federal limits.
  - 3 templates: a letter, a portal table with Fall/Spring/Year columns, a College Financing Plan.
  - 3 "you pay" scenarios: hides loans (26), honest net price (23), none stated (11).
  - Some letters leave out cost lines (we impute them, as the GAO recommends) and some grants are first-year only.
- Truth net price = `analyzeOffer(truth).netPriceGao`.
  - TrueCost: `analyzeOffer(extractOffer(letter))`, with the server's own path (PDF text layer, photo as image; the browser sends the same text layer).
  - Baseline: "Read this aid letter, return JSON {netCost, totalLoans, hasParentPlus}" with the same inputs and model.
- "Caught" for TrueCost is the `LOAN_IN_AWARD` flag. The baseline counts as not fooled only if its `netCost` is at least
  the cost as printed minus grants (the most a careful reader can get without imputing missing lines).

## Misses
None in the 17.12 run. The first run (15.12.2026: 59/60, MAE $53, 25/26 hidden loans, 20/21 Parent PLUS) missed three,
and each led to a fix:
- L28 (text): the model typed "Direct PLUS (Parent)" as an unsubsidized loan, and the table had no keyword for that
  wording. Fixed with the `direct plus` / `plus (parent)` keywords.
- L30 (photo): amounts shifted by one row past a "(first year only)" note, so the net price was off by $3,150. Did not
  recur; photos remain the riskiest input, which is why every line shows its quote and can be edited in Review.
- L43 (text, College Financing Plan): the letter's "total aid" line sums grants and loans, so a loans-as-aid flag fired
  on an honest letter. Fixed in the engine: when a letter states a "you pay", only that number decides the flag.

Engine changes after a run are re-scored for free on the saved extractions: `EVAL_RESCORE=1 npm run eval`.

## Run it
```bash
python pipeline/validate.py        # Invent rows -> eval/invent_labels.clean.jsonl
python pipeline/generate.py        # letters + truth (needs Chrome or Edge)
npm run eval                       # needs ADAPTION_API_KEY; EVAL_CONCURRENCY=2 by default
```
