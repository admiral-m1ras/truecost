# TrueCost engine rules (English)

The rules the deterministic engine in [`lib/engine`](../lib/engine/index.ts) follows. The original working version is [`rules.md`](rules.md) (in Russian); where they differ, `rules.md` wins. Every rule is pinned by [`engine.spec.test.ts`](../lib/engine/engine.spec.test.ts); the demo's reference numbers are in [`demo-numbers.md`](demo-numbers.md).

**The model only reads.** It turns a letter into lines (label, amount, period, quote). Everything below is plain TypeScript: no AI decides a category or a number.

## 1. Yearly amount of a line
- `annual = amount × termsPerYear` when the period is a term, otherwise `amount`.
- Whether a grant renews is only the `renewable` field, never the period.

## 2. Category of a line (`classifyItem`), in this order
1. **A label with the word "loan" or "loans" is a loan** (a whole word: "Sloan Scholarship" is not; "No-Loan Grant", "Loan Replacement Grant" and "Loan-Free Scholarship" are gifts), even next to "scholarship" or "grant" ("Nursing Scholarship Loan"). Parent PLUS words → parent loan; private-loan words → private loan; otherwise a student loan.
2. **Otherwise the keyword table** ([`aidTypes.ts`](../lib/engine/aidTypes.ts), extended with Adaption Invent labels). The longest matching keyword wins ("unsubsidized" beats "subsidized"). If the model's guess disagrees, the line is marked for review.
3. **Otherwise the model's guess**, always marked for review.

A loan never becomes a gift. Unknown lines count as neither grant nor loan and are shown as "not counted, check it".

## 3. Cost of attendance (COA)
- The letter's total, or the sum of its cost lines. A per-term cost is multiplied by the terms per year.
- **Missing living costs are filled in** (flag `MISSING_INDIRECT`): empty housing and food, books, transportation or personal lines get typical amounts ($14,500, $1,300, $1,200, $2,000; type the real line in Review to replace one), unless an "other" line could already cover them. A letter that prints only a total, with no lines, already counts living costs: nothing is added.

## 4. Net price, the GAO way
`net price = cost of attendance − grants and scholarships` (first year). Loans and work-study are **not** subtracted: that is the GAO's recommended practice ([GAO-23-104708](https://www.gao.gov/products/gao-23-104708)).

## 5. Why the letter's "you pay" is low
When a letter states what you pay (per term letters: times the terms per year), the gap to the GAO net price is split into: living costs it left out, loans it subtracted, work-study it subtracted, and whatever is left unexplained. The engine finds what the letter subtracted by matching its own arithmetic (grants + work-study + loans, grants + loans, grants + work-study, grants), to within $1.

## 6. Flags (each with a cited source)
| Flag | When |
|---|---|
| Loans counted as aid | There are loans and the letter's "you pay" subtracted them; with no "you pay", its "total aid" is more than grants and work-study or equals grants plus loans |
| Parent PLUS | A loan in the parents' name |
| Parent PLUS over the cap | More than $20,000 a year or $65,000 in total for a new student (OBBBA, from July 1, 2026) |
| Living costs missing | Costs were filled in (rule 3) |
| Net price understated | The letter's number is at least $100 below the GAO net price |
| One-time grant | A grant that does not renew |
| Conditional grant | A grant with a condition (GPA, major) |
| Work-study | A line of earned aid (a paycheck, not a discount) |

## 7. Four years
The whole COA grows by the tuition growth rate each year; grants stay flat; a one-time grant counts only in year one. `total = Σ (COA of year i − grants of year i)`.

## 8. Debt and monthly payment
- Student debt = yearly student and private loans × years. Parent debt = Parent PLUS × years, capped at $20,000 a year and $65,000 in total.
- Principal only: no interest during school. Labelled as such in the app.
- Repayment length follows the Tiered Standard plan by balance: under $25k 10 years, under $50k 15, under $100k 20, otherwise 25. Rates: 6.52% undergraduate, 9.07% Parent PLUS (2026–27, checked on studentaid.gov).
- Standard amortization: `payment = P·r / (1 − (1 + r)^−n)`, with `r = APR / 12` and `n = years × 12`.

## 9. Comparison
The cheapest offer has the lowest four-year total; every other offer shows how much more it costs. Offers are keyed by id, not school name, so two letters from one school still work.

## 10. How much to ask for
`ask = ceil(extra four-year cost / years)`: the extra renewable grant per year that would make a college cost no more than the cheapest one. The what-if slider adds a renewable grant line to the letter and reruns the same engine. In the appeal letter the amount is a fact the server fills in; the model only sees a placeholder.
