# eval/ — extraction benchmark (S9)

60 synthetic aid letters with exact ground truth, read by our pipeline and by a naive one-prompt
baseline on the same model (gemma-4-31b-it through Adaption). Run 15.12.2026, `eval/results.json`.

| 60 letters: 20 text, 20 PDF, 20 phone photos | TrueCost (model reads lines, rules compute) | Same model, one prompt |
|---|---|---|
| Net price exact to $1 (GAO: cost of attendance minus grants) | **59 / 60** (98%) | 13 / 60 (22%) |
| Mean absolute error of the net price | **$53** | $11,577 |
| "You pay" that quietly subtracts loans: caught | **25 / 26** (96%) | 0 / 26: it repeats the letter's number every time |
| Parent PLUS loan found | 20 / 21 (95%) | 21 / 21 (100%) |
| Every aid line exact (amount and type) | 58 / 60 (97%) | (not asked) |

- By input, mean abs error: text $0, PDF $0, photo $158 (TrueCost) vs $11,498 / $13,030 / $10,203 (baseline).
- The baseline *sees* the loans (it reports `totalLoans > 0` on all 26 letters that hide them) but still
  returns the letter's own "you pay", which subtracts those loans. The rules engine is what fixes the number.
- False alarms: TrueCost flagged loans-as-aid on 1 of 23 honest letters that list loans separately; Parent PLUS
  false positives: 0 for both.
- Speed and cost: TrueCost median 9.6 s per letter (mean 16 s, photos slowest), baseline 3 s. The whole run used
  0.037 credits (TrueCost 0.034 for 60 letters, about 0.0006 per letter; baseline 0.002).
  Wall time 9.4 min at 2 requests at a time: at 4, Adaption's per-user rate limit answered 429 ("retry after 60 seconds").

**Line classification (keyword rules alone, model guess withheld), base table vs one extended with Adaption Invent labels:**

| Test set | Base `AID_TYPE_TABLE` | + learned from Invent | + curated subset |
|---|---|---|---|
| 333 lines of the 60 letters | 89.2% | 97.9% | 97.3% |
| 143 held-out Invent labels | 83.9% | 88.1% | 86.7% |

Invent: 1000 rows generated, 287 clean (label, type) pairs after `pipeline/validate.py`; even rows teach keywords, odd rows test.

## Method
- `pipeline/generate.py` (seed in `letters/manifest.json`) writes every letter from numbers first, so its `ExtractedOffer`
  is the truth (`letters/<id>.json`).
  - Amounts within first-year federal limits.
  - 3 templates: a letter, a portal table with Fall/Spring/Year columns, a College Financing Plan.
  - 3 "you pay" scenarios: hides loans (26), honest net price (23), none stated (11).
  - Some letters leave out cost lines (we impute them, as the GAO recommends) and some grants are first-year only.
- Truth net price = `analyzeOffer(truth).netPriceGao`.
  - TrueCost: `analyzeOffer(extractOffer(letter))`, with the server's own path (PDF text layer, photo as image).
  - Baseline: "Read this aid letter, return JSON {netCost, totalLoans, hasParentPlus}" with the same inputs and model.
- "Caught" for TrueCost is the `LOAN_IN_AWARD` flag. The baseline counts as not fooled only if its `netCost` is at least
  the cost as printed minus grants (the most a careful reader can get without imputing missing lines).

## The 3 TrueCost misses
- L28 (text): the model typed "Direct PLUS (Parent)" as an unsubsidized loan, and the base table has no keyword for that wording.
  The curated keywords (`direct plus`) fix it.
- L30 (photo): amounts shifted by one row past a "(first year only)" note, so the net price was off by $3,150.
- L43 (text, College Financing Plan): the model put grants plus loans into "total aid", so a loans-as-aid flag fired on an honest letter.

## Run it
```bash
python pipeline/validate.py        # Invent rows -> eval/invent_labels.clean.jsonl
python pipeline/generate.py        # letters + truth (needs Chrome or Edge)
npm run eval                       # needs ADAPTION_API_KEY; EVAL_CONCURRENCY=2 by default
```
