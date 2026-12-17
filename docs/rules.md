# Правила движка TrueCost

Единственный источник правил для `lib/engine`. Если правило здесь и в SPEC расходятся, верно то, что здесь. Каждое правило проверяет `lib/engine/engine.spec.test.ts`. Эталонные числа демо собраны в [demo-numbers.md](demo-numbers.md).

## 1. Годовая сумма строки
- `annualAmount = amount × termsPerYear`, если `period = "term"`, иначе `amount`.
- Возобновляемость выражает только поле `renewable`, а не `period`.
- Если в письме есть колонки Fall, Spring и Total, модель отдаёт одну строку с годовой суммой (это правило промпта, см. `lib/ai/extract.ts`).

## 2. Категория строки (`classifyItem`)
Порядок проверки важен.
1. **Если в названии есть слово `loan` или `loans` (целым словом: «Sloan Scholarship» — не кредит; «No-Loan Grant», «Loan Replacement Grant», «Loan-Free Scholarship» — гранты), строка — кредит**, даже если там же стоят слова scholarship или grant (пример: «Nursing Scholarship Loan»). Какой кредит:
   - слова Parent PLUS → `loan_parent`;
   - слова частного кредита (`private_loan` в `aidTypes.ts`) → `loan_private`;
   - иначе → `loan_student`.
   - `ruleId: "label-loan"`.
2. **Иначе — ключевые слова из `AID_TYPE_TABLE`.**
   - При нескольких совпадениях побеждает самое длинное ключевое слово: «unsubsidized» содержит «subsidized», а «state grant» длиннее «grant».
   - Категория берётся из таблицы, `ruleId: "kw:<type>"`.
   - Если категория по догадке модели (`typeGuess`) отличается, ставим `needsReview = true`.
3. **Иначе — догадка модели.**
   - Категория типа `typeGuess`, `needsReview = true`, `ruleId: "guess"`.
   - Если `typeGuess = "other"`, категория `unknown`.

Кредит никогда не становится подарком.

Строки `unknown` не входят ни в гранты, ни в кредиты. В UI их помечаем «не учтено, проверьте».

## 3. Стоимость обучения (COA)
- `letterCoa = coa.total`, если сумма напечатана, иначе сумма непустых строк.
- Если `coa.period = "term"`, умножаем на `termsPerYear`.
- **Подстановка (флаг MISSING_INDIRECT).** Касается строк `housingFood`, `books`, `transportation` и `personal`. В тексте флага пиши названия строк по-человечески (`COA_LABEL` в `lib/client/category.ts`), а не ключи.
  - Подставляем каждую пустую из них из `assumptions.imputedIndirect`, **только если строка `other` тоже пуста**: непустая `other` может их покрывать.
  - **Если письмо напечатало только итог `coa.total`, а все строки пусты, ничего не подставляем:** итог уже включает расходы на жизнь.
  - Тогда `coa.imputed = true`, а `coa.missing` перечисляет подставленные строки в этом порядке.
  - Подставляем всегда `DEFAULT_ASSUMPTIONS`; Scorecard `roomBoard` пока не используется (следующий шаг).
- `coa.total = letterCoa + сумма подставленных`.

## 4. Цена по GAO
- `netPriceGao = coa.total − гранты (gift)` за первый год.
- Кредиты и work-study не вычитаются: это лучшая практика GAO (GAO-23-104708).

## 5. Разбор занижения (`understatement`)
Если в письме нет «вы платите» (`stated.netCost = null`), `understatement = null`. Иначе:
- Если `coa.period = "term"`, напечатанные `stated.netCost` и `stated.totalAid` тоже за семестр: умножаем их на `termsPerYear`.
- `total = netPriceGao − stated.netCost`.
- `indirectOmitted = coa.total − letterCoa` — подставленные расходы.
- Сколько письмо вычло из своей стоимости: `X = letterCoa − stated.netCost`. Пусть G — гранты, E — work-study, L — все кредиты (студента, родителя, частные). Сравниваем X по порядку с G+E+L, G+L, G+E, G с допуском ±$1:
  - если L есть в первом совпадении, то `loansSubtracted = L`;
  - если E есть в первом совпадении, то `workStudySubtracted = E`;
  - если ничего не совпало, оба поля равны 0.
- `unexplained = total − indirectOmitted − loansSubtracted − workStudySubtracted`.

## 6. Флаги
| Код | Когда | Важность | Сумма | Источник |
|---|---|---|---|---|
| LOAN_IN_AWARD | Кредиты есть, и `loansSubtracted > 0`; а если «вы платите» не напечатано — `stated.totalAid > G + E + 1` или `stated.totalAid = G + L ± 1` | high | L | `SOURCES.gaoNetPrice` |
| PARENT_PLUS | Есть строка `loan_parent` | high | сумма за год | `SOURCES.parentPlus` |
| PLUS_OVER_CAP | Parent PLUS выходит за лимиты OBBBA для новых студентов с 01.07.2026: больше $20,000 в год или больше $65,000 за все годы | medium | разрыв: сколько семье искать сверх лимита за все годы | `SOURCES.parentPlus` |
| MISSING_INDIRECT | `coa.imputed` | medium | `indirectOmitted` | `SOURCES.costOfAttendance` |
| NET_UNDERSTATED | `understatement.total ≥ 100` | high | `total` | `SOURCES.gaoNetPrice` |
| ONE_TIME_GIFT | Грант с `renewable = "no"` | medium | его сумма | `SOURCES.types` |
| CONDITIONAL | Грант с непустым `condition` | info | его сумма | `SOURCES.types` |
| WORK_STUDY | Есть строка `earned` | medium, если `workStudySubtracted > 0`, иначе info | сумма | `SOURCES.workStudy` |

Флаги идут в порядке таблицы. Если флаг относится к одной строке, `itemIndex` — её индекс, иначе null.

## 7. Четыре года
- Вся COA растёт на `tuitionGrowthPct` в год: `coa_i = coa.total × (1 + g)^i`.
- Гранты номинальные, без роста.
  - Грант с `renewable = "no"` идёт только в первый год.
  - Значения `yes` и `unknown` считаем возобновляемыми: это верно для Pell и need-based грантов при ежегодной подаче FAFSA. Для FSEOG в UI пишем «может измениться».
- `netPriceByYear[i] = coa_i − гранты года i`, `totalNetPrice` — их сумма.

## 8. Долг и платёж
- `studentDebt = (loan_student + loan_private) × years`.
- `parentDebt = min(min(loan_parent, 20000) × years, 65000)`: родители не могут занять больше лимита. Разница `loan_parent × years − parentDebt` — разрыв во флаге PLUS_OVER_CAP.
- Это **основной долг**, без процентов во время учёбы и без роста федеральных лимитов на 2–4 курсах. Так и подписываем в UI.
- Срок выплаты берём по плану Tiered Standard (OBBBA) из `assumptions.repaymentTiers` по сумме долга: < $25k — 10 лет, < $50k — 15, < $100k — 20, иначе 25. Новые Parent PLUS выплачиваются только по этому плану.
- `monthly.student = monthlyPayment(studentDebt, studentLoanAprPct, studentYears)`, для родителя так же с `parentPlusAprPct`.
- Parent PLUS выдают после кредитной проверки. Это долг родителя, и платить можно начинать сразу после выдачи. «Платёж после выпуска» — допущение, так и подписываем в UI.
- `monthlyPayment(P, apr, years)` — стандартная аннуитетная формула с `r = apr / 1200` и `n = years × 12`. При нулевой ставке `P / n`.

## 9. Сравнение
`cheapestId` — предложение с наименьшим `totalNetPrice`. `deltas[id] = totalNetPrice − минимум`. Ключ — `OfferAnalysis.id`, а не название школы: название правят в Review, и бывают два письма от одной школы.

## 10. Сколько просить
- `matchAsk(target, comparison) = ceil(deltas[target.id] / years)`: сколько грантов в год колледж должен добавить, чтобы за четыре года стоить не дороже самого дешёвого. Возобновляемый грант снижает цену каждого года на свою сумму, поэтому разница делится поровну. Для самого дешёвого — 0.
- «А если дадут ещё $X»: `withExtraGrant(offer, X)` добавляет в письмо строку «Additional grant (what-if)» — возобновляемый грант $X в год, — и предложение заново считает тот же `analyzeOffer`. Отдельной формулы для сценария нет.
- В письмо с просьбой сумма идёт как факт `match_ask`; модель видит только плейсхолдер.

## Что проверить человеку (H, S1)
- Ставки 2026–27: undergraduate 6.52% (источник: CBS News, июль 2026). Parent PLUS = undergraduate + 2.55 п. = 9.07%, сверить на studentaid.gov.
- Пороги Tiered Standard и лимиты Parent PLUS ($20k в год, $65k на студента) сверить на studentaid.gov.
- Типовые расходы для подстановки: жильё $14,500, книги $1,300, транспорт $1,200, личные $2,000. Это наши допущения, в UI их можно поменять.
