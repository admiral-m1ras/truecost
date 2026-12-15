# TrueCost — раздача задач

Общие правила для всех потоков:
- **Зоны файлов.** Пишешь только в своей зоне (PLAN.md, раздел 3). `lib/contracts.ts` и `package.json` меняет только C. Нужна правка — попроси.
- **Изоляция.** Свой git worktree и своя ветка: A → `ui`, B → `ai`, H → `engine`. Свой dev-порт: A — 3001, B — 3002, H — 3000. Новые npm-зависимости не ставим: все нужные уже стоят.
- **После каждого шага** запускай `npm run verify` (типы, линтер, тесты), потом коммит с понятным сообщением. История коммитов — требование хакатона.
- **Ключи** только в `.env.local`, никогда в git. Нет ключа — работает мок-режим.
- **Числа** в UI, видео и README берутся только из [demo-numbers.md](demo-numbers.md).

---

## H — участник (руками, без генерации кода AI)
**S1 · Ключи и деплой (45 мин)**
1. Devpost: Join hackathon → создать проект-черновик.
2. Adaption: ссылка на $500 кредитов есть в письме LaunchHacks (раздел Updates на Devpost) → Settings → API keys → ключ `pt_live_…`.
3. https://api.data.gov/signup → ключ для College Scorecard.
4. Скопировать `.env.example` в `.env.local`, вписать ключи, затем `npm run check:keys`.
5. Создать репозиторий на GitHub и запушить. Дальше vercel.com → Add New Project → импорт репозитория → Environment Variables (`ADAPTION_API_KEY`, `ADAPTION_MODEL`, `SCORECARD_API_KEY`) → Deploy. Проверить на прод-URL кнопку «Try with sample letters».
6. Сверить на studentaid.gov:
   - ставку Parent PLUS на 2026–27;
   - пороги Tiered Standard;
   - лимиты Parent PLUS.

   Если что-то отличается, сказать C: он поправит `DEFAULT_ASSUMPTIONS` и числа.
7. Задать вопрос в Discord хакатона (текст ниже).

**S5 · Движок (3 ч)** — `lib/engine/index.ts`.
- Правила — [rules.md](rules.md), спецификация — `lib/engine/engine.spec.test.ts` (сейчас `describe.skip`).
- Порядок:
  1. `monthlyPayment`, `repaymentYears` → снять skip с первого блока.
  2. `classifyItem` по разделу 2 правил. Данные — `AID_TYPE_TABLE` в `aidTypes.ts`.
  3. `analyzeOffer` по разделам 1 и 3–8: годовые суммы, totals, COA и подстановка, цена по GAO, разбор занижения, 4 года, долг, флаги.
  4. Блоки edge cases.
  5. `compareOffers`.
- Готово, когда `npx vitest run lib/engine` полностью зелёный.
- Коммить после каждой функции под своим именем в git. AI для движка — только вопросы и ревью, не генерация кода.

**S6.5 · Интеграция (1 ч, около 18:30, вместе с A)** — реальные письма → движок → Compare совпадает с [demo-numbers.md](demo-numbers.md).

**КТ-2 (20:30)** — черновой сабмит на Devpost и грубая запись экрана на 90 секунд (YouTube unlisted). Это страховка.

**S12 · Финальное видео (23:30–01:00)** — по [demo-numbers.md](demo-numbers.md) и сценарию из SPEC.md.

Вопрос в Discord (отправляешь сам):
```
Hi! For "Best Use of Adaption": is it judged on how central Adaption is to the product (we use its hosted vision model for extraction and Invent for training data), or on measurable improvement from Adaptive Data / AutoScientist? Thanks!
```

---

## Поток A — UI (новая сессия Claude Code, модель Sonnet)
Промпт для сессии:
```
Проект TrueCost (папка truecost/). Прочитай docs/SPEC.md, docs/PLAN.md (разделы 1–3), docs/rules.md, docs/demo-numbers.md и lib/contracts.ts.
Работай в отдельном git worktree на ветке ui, dev-сервер на порту 3001 (npx next dev -p 3001). Новые npm-зависимости не ставь (recharts и pdfjs-dist уже стоят).
Твоя зона: app/page.tsx, app/(views)/**, components/**, lib/client/**, app/globals.css. Другие файлы не трогай.
Перед UI-работой загрузи скилл anti-vibe-coded. Next.js 16: перед кодом читай node_modules/next/dist/docs/ (см. AGENTS.md).
Задача S6: одна страница, поток из 4 шагов.
  1) Upload:
     - drag & drop до 4 файлов (pdf, png, jpg, webp, txt; HEIC не принимаем — подскажи прислать JPEG или скриншот);
     - кнопка «Try with sample letters» грузит DEMO_ANALYSES и fixtures без API;
     - на каждый файл отдельный POST /api/extract (контракт описан в шапке app/api/extract/route.ts) и свой прогресс;
     - фото сжимай в canvas до ≤1600 px JPEG;
     - PDF: lib/client/pdf.ts через pdfjs-dist, только динамический import() на клиенте (иначе SSR падает на DOMMatrix). До 3 страниц → JPEG в поле pages, текстовый слой → поле text, имя файла → поле name.
  2) Review:
     - редактируемая таблица aidItems и coa по каждому колледжу, кнопка «добавить строку», подсветка needsReview;
     - строки из unverifiedItems с пометкой «не нашли эту строку в тексте»;
     - поле «подтвердите колледж» (автодополнение через GET /api/scorecard?q=, пока API нет — просто текстовое поле).
  3) X-Ray — карточка колледжа:
     - строки окрашены по Category (gift, earned, loan_*, unknown — «не учтено, проверьте»);
     - список Flag с title, detail и ссылкой source;
     - разбор understatement: расходы, кредиты, work-study.
  4) Compare:
     - таблица: «по письму» (statedNetCost) против netPriceGao, итог за 4 года, долг, платёж в месяц со сроком;
     - график netPriceByYear (recharts);
     - подписи допущений: «долг — основная сумма без процентов за время учёбы», «Parent PLUS выдают после кредитной проверки».
Движок вызывай только через lib/engine (analyzeOffer(offer, DEFAULT_ASSUMPTIONS, id), compareOffers). Пока он бросает NotImplementedError, лови ошибку и бери lib/engine/demoAnalysis.ts.
Состояние — React state и sessionStorage. Без БД.
Пустые, ошибочные и загрузочные состояния обязательны. На ширине 375px не должно быть горизонтального скролла.
Готово, когда:
  - npm run verify зелёный;
  - в браузере «Try with sample letters» → Compare с 3 колонками и числами как в docs/demo-numbers.md;
  - 3 файла из fixtures/letters/*.txt через API → то же самое;
  - в консоли 0 ошибок.
Коммить по шагам.
```
Потом:
- кнопка Negotiate для S8: копировать и скачать .txt, вызывает POST /api/negotiate; рядом оговорка «госвузы редко пересматривают помощь из-за конкурирующих предложений»;
- S6.5 с участником;
- S10.

---

## Поток B — AI и данные (новая сессия Claude Code; Opus для S1b/S4/S8, Sonnet для остального)
Промпт для сессии (S1b → S2 → S3 → S4 → S7 → S8 API → после КТ-2 S9):
```
Проект TrueCost (папка truecost/). Прочитай docs/SPEC.md, docs/PLAN.md (особенно разделы 1, 4, 6), docs/rules.md, docs/ADAPTION.md и lib/contracts.ts.
Работай в отдельном git worktree на ветке ai, dev-сервер на порту 3002. Новые npm-зависимости не ставь (для Python есть pipeline/requirements.txt).
Твоя зона: lib/ai/**, lib/scorecard/**, app/api/**, fixtures/**, scripts/**, pipeline/**, eval/**. Контракты не меняй: нужна правка — напиши в docs/adaption-notes.md и скажи пользователю.

S1b (сразу, до 11:45) — проверь Adaption из Node скриптом scripts/probe-adaption.mjs (ключ из .env.local):
  (1) GET /api/v1/models;
  (2) текст + response_format json_schema strict (ExtractedOfferJsonSchema на fixtures/letters/whitmore.txt);
  (3) JPEG через image_url (data URL);
  (4) PDF через часть file.
  Для каждого вызова: статус, задержка, соблюдена ли схема, есть ли «thinking»/reasoning в ответе. Если /chat/completions нет — пробуй /api/v1/responses.
  Итог запиши в docs/adaption-notes.md и выбери ветку по таблице «Гейт S1b» в PLAN.md, раздел 6. Если REST из Node нет вообще — сразу скажи пользователю.
S2: 3 hero-письма из fixtures/letters/*.txt → HTML → PDF и «фото» PNG (Playwright; шум и поворот через PIL). Тексты писем не меняй: на них завязаны эталон и тесты.
S3: python pipeline/invent.py --estimate, затем --launch (варианты названий строк, промпт уже в файле). Сохрани id.
S4: доведи lib/ai/extract.ts:
  - путь PDF по итогам S1b;
  - 1 ретрай с текстом ошибки zod;
  - таймаут уже стоит;
  - грубый счётчик запросов по IP в route.
  Скрипт scripts/extract-check.ts (npm run extract:check) сравнивает txt, pdf и png трёх писем с fixtures/offers (суммы ±$1, типы строк).
S7: lib/scorecard + /api/scorecard:
  - ?q= → список {unitid, name, city, state}; ?unitid=&cip4=5138 → ScorecardResult;
  - программа: CIP 51.38 и уровень bachelor; null, если данные скрыты (privacy suppression); roomBoard из cost.roomboard;
  - поля сверь по Data Dictionary College Scorecard; кэш в fixtures/scorecard/<unitid>.json;
  - для вымышленных демо-школ подбери сопоставимые реальные и запиши соответствие в fixtures/scorecard/demo-map.json.
S8 (API): lib/ai/negotiate.ts:
  - модель пишет текст только с {{плейсхолдерами}} из buildFacts();
  - если hasRawNumbers() или есть missing — отдаём шаблон;
  - тон: просьба о professional judgment review, без ультиматумов;
  - добавь тест на ответ модели с цифрами.
S9 (после 20:30):
  - pipeline/generate.py — 60–90 детерминированных писем: суммы в федеральных лимитах, пропуски строк COA, гранты только на первый год;
  - рендер в 3 HTML-шаблонах, один из них — College Financing Plan; треть писем с шумом «фото»;
  - pipeline/validate.py для Invent-строк;
  - pipeline/eval.py → eval/results.json. Сравниваем наш пайплайн с наивным промптом, который отвечает JSON {netCost, totalLoans, hasParentPlus}. Метрики: ошибка net price в $, полнота скрытых кредитов, точность классификации с базовым словарём и со словарём, расширенным через Invent.
После каждого шага npm run verify и коммит.
```

---

## Поток C — эта сессия (координация)
- S0 ✔: каркас, контракты, правила, числа демо.
- Слияние веток `ui`, `ai` и `engine` на КТ.
- КТ-1 (14:30) и КТ-2 (20:30): `/checkpoint`.
- После S4 и S8: `/hard-review` промптов и извлечения.
- S11: `/jury-readme`, текст Devpost, AI disclosure.
- S13: `/submit-check`.
