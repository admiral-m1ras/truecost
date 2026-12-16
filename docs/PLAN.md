# TrueCost — план реализации

Входные документы: [SPEC.md](SPEC.md), [CASE.md](CASE.md), [ADAPTION.md](ADAPTION.md).
Правила движка: [rules.md](rules.md). Числа демо: [demo-numbers.md](demo-numbers.md).

**Время** (15.12, GMT+5):
- сейчас 10:30;
- заморозка фич (КТ-2) в 20:30, до неё **10 ч**;
- черновой сабмит — на КТ-2, финальный — до 05:00;
- жёсткий дедлайн — 17.12 в 07:00 GMT+5 (сначала был 16.12).

План прошёл критику независимым агентом. Что изменилось после неё, см. раздел 7.

## 1. Архитектура

```mermaid
flowchart LR
  subgraph Browser
    UP[Upload / Try samples] --> RV[Review: правка строк, выбор колледжа] --> XR[X-Ray] --> CMP[Compare + график] --> NEG[Negotiate]
    PDF[lib/client/pdf.ts: PDF → до 3 JPEG + текстовый слой]
    ENG[lib/engine — чистый TS, пишет участник]
    UP --> PDF
    RV --> ENG --> XR
  end
  UP -->|POST /api/extract, 1 файл на запрос| EX[lib/ai/extract.ts]
  EX -->|fetch /api/v1/chat/completions| AD[(Adaption: gemma-4-31b-it vision, json_schema)]
  EX -. MOCK_AI или нет ключа .-> FX[fixtures/offers/*.json]
  RV -->|GET /api/scorecard?q=| SC[lib/scorecard] --> CS[(College Scorecard)]
  SC -. нет ключа или данных .-> SCC[fixtures/scorecard/*.json по UNITID]
  NEG -->|POST /api/negotiate| NG[lib/ai/negotiate.ts: факты на сервере, плейсхолдеры] --> AD
  subgraph pipeline [pipeline/ — Python, не деплоится]
    GEN[generate.py: детерминированные письма + эталон] --> REN[render: 3 HTML-шаблона, PDF, фото через PIL] --> EVAL[eval.py → eval/results.json]
    INV[invent.py: варианты названий строк] --> VAL[validate.py] --> DICT[расширение словаря → метрика до/после]
  end
```

**Ключевые решения**
- **Движок работает в браузере.** Пользователь правит строки, пересчёт мгновенный. Сервер только извлекает данные, пишет письмо и проксирует Scorecard, поэтому ключи не попадают на клиент.
- **Adaption вызываем через `fetch`.** Эндпоинт OpenAI-совместимый, `POST /api/v1/chat/completions`, с `json_schema`. То, что он реально работает из Node, **проверяется первым шагом (S1b)**, а не в S4.
- **PDF.** Основной путь: браузер через pdfjs рендерит до 3 страниц в JPEG ≤1600 px и достаёт текстовый слой, оба уходят в одном запросе. Сырой PDF через часть `file` — только запасной путь, если S1b покажет, что он работает.
- **Один файл на запрос.** У Vercel лимит тела запроса 4,5 МБ. Клиент сжимает фото до ≤1600 px JPEG. HEIC не принимаем: просим прислать JPEG или скриншот.
- **Цитаты (evidence) проверяем только по тексту**: .txt или текстовый слой PDF. Для фото `unverifiedItems = null`, проверку делает человек на экране Review. Цифру на картинке не подсвечиваем: координат нет, показываем цитату.
- **Состояние** хранится только в React state и `sessionStorage`. Ни БД, ни логинов, файлы не сохраняются.
- **Мок-режим** (`MOCK_AI=1` или нет ключа): `/api/extract` отдаёт fixture по имени файла, `/api/negotiate` — шаблон. Кнопка «Try with sample letters» вообще не ходит в API: это путь жюри по умолчанию.
- **Next 16.** `cacheComponents` включён шаблоном. `export const runtime` не используем: по умолчанию и так Node. `maxDuration` можно.

## 2. Контракты
Источник — `lib/contracts.ts`. Он **заморожен**: меняет только C и объявляет об этом заранее. Коротко:
- `ExtractedOffer`: `school`, `academicYear`, `termsPerYear`, `coa{…, period}`, `aidItems[]`, `stated{totalAid, netCost, netCostLabel}`.
  - У каждой строки `period: year | term`.
  - Возобновляемость задаёт только поле `renewable`.
- `OfferAnalysis`:
  - `id`, `school`, `items`, `totals`;
  - `coa{total, imputed, missing}`, `netPriceGao`, `statedNetCost`;
  - `understatement{total, indirectOmitted, loansSubtracted, workStudySubtracted, unexplained} | null`;
  - `fourYear`, `monthly{student, parent, studentYears, parentYears}`, `flags`.
- `Comparison{cheapestId, deltas[id]}`.
- Флаги F1–F8: к семи прежним добавлен `PLUS_OVER_CAP`.
- `Assumptions`:
  - ставки 6.52% / 9.07%;
  - `repaymentTiers` по плану Tiered Standard;
  - `imputedIndirect` с жильём.
- API:
  - `POST /api/extract`: multipart с полями `file` | (`pages[]` ≤3 + `text` + `name`) → `{ok:true, result} | {ok:false, fileName, message}`.
  - `POST /api/negotiate` → `{letter, questions, factsUsed, mock}`.
  - `GET /api/scorecard?q=` → `ScorecardSchool[]`.
  - `GET /api/scorecard?unitid=&cip4=5138` → `ScorecardResult`.

Функции движка (`lib/engine/index.ts`):
- `monthlyPayment(principal, aprPct, years)`;
- `repaymentYears(balance, tiers)`;
- `classifyItem(item)`;
- `analyzeOffer(offer, assumptions, id)`;
- `compareOffers(list)`.

## 3. Потоки и зоны файлов
| Поток | Кто | Зона (пишет только здесь) |
|---|---|---|
| H — движок | Готов, написан с AI (организаторы разрешили) | `lib/engine/**` |
| A — UI | Сессия Claude, Sonnet | `app/page.tsx`, `app/(views)/**`, `components/**`, `lib/client/**`, `app/globals.css` |
| B — AI и данные | Сессия Claude: Opus для промптов, Sonnet для скриптов | `lib/ai/**`, `lib/scorecard/**`, `app/api/**`, `fixtures/**`, `scripts/**`, `pipeline/**`, `eval/**` |
| C — координация | Эта сессия, Opus | `docs/**`, `README.md`, ревью; общие `lib/contracts.ts` и `package.json` |

**Механика параллельной работы**
- Каждая сессия работает в своём git worktree и своей ветке (`ui`, `ai`, `engine`), C сливает их на КТ.
- Dev-порты: A — 3001, B — 3002, H — 3000.
- Все зависимости уже стоят: zod, vitest, recharts, pdfjs-dist. Новую ставит только C, чтобы lockfile не ломался.
- `npm run verify` гоняет каждый у себя в ветке.

## 4. Шаги
Оценки — в часах работы потока, уже пересчитанные после критики. «Готово» проверяется командой.

| # | Шаг | Поток | Исп. | Оценка | Готово, когда |
|---|---|---|---|---|---|
| S0 ✔ | Каркас:<br>- Next 16 + Tailwind, vitest;<br>- контракты, моки API, 3 fixture-письма;<br>- спека движка и правила;<br>- демо-данные для UI, `pipeline/`, docs | C | Opus | 1.5 | ✔ `npm run verify` и `npm run build`<br>✔ curl на моки<br>✔ кнопка «Try with sample letters» |
| S1 | Ключи и деплой:<br>- Devpost, кредиты Adaption → `pt_live_`;<br>- api.data.gov → `.env.local`;<br>- репозиторий на GitHub → импорт в Vercel, переменные окружения | H | Участник | 0.75 | `npm run check:keys` зелёный; прод-URL открывается, «Try samples» работает |
| **S1b** | **Проверка Adaption из Node**, 4 вызова:<br>- список моделей;<br>- текст + `json_schema`;<br>- JPEG + `json_schema`;<br>- PDF через `file`.<br>Если нет `/chat/completions`, пробуем `/responses`. Задержку, соблюдение схемы и «thinking» записать в `docs/adaption-notes.md` | B | Opus | 0.5 | Заметка есть; решение по PDF и модели принято. **Гейт в 11:45** (см. раздел 6) |
| S2 | 3 hero-письма: HTML → PDF и «фото» PNG (Playwright + шум PIL). Текст писем = `fixtures/letters/*.txt` | B | Sonnet | 1.0 | `fixtures/letters/*.pdf, *.png` есть; тест контрактов зелёный |
| S3 | `pipeline/invent.py`: estimate → 1000 вариантов названий строк, id в `state.json` | B | Sonnet | 0.5 (+фон) | `python pipeline/invent.py --status` → running или succeeded |
| S4 | Реальное извлечение:<br>- промпт;<br>- путь PDF по итогам S1b;<br>- ретрай с ошибкой zod;<br>- таймаут 90 с;<br>- `scripts/extract-check.ts` | B | **Opus** | 2.5 | `npm run extract:check`: 3/3 письма (txt, pdf, png), суммы совпадают с эталоном ±$1 |
| S5 | Движок по [rules.md](rules.md) | H | **Участник** | 3.0 | `npx vitest run lib/engine` — всё зелёное, `skip` снят |
| **КТ-1 14:30** | S0–S4 готовы, S5 ≥ 50% | | | | Демо-путь на fixtures |
| S6 | UI:<br>- Upload с «Try samples» и прогрессом по каждому файлу;<br>- `lib/client/pdf.ts` (pdfjs, только динамический импорт на клиенте);<br>- сжатие фото;<br>- Review: правка строк, **ручное добавление строки**, выбор колледжа;<br>- X-Ray с разбором занижения;<br>- Compare: таблица + recharts;<br>- пустые и ошибочные состояния, подписи допущений | A | Sonnet + anti-vibe-coded | 3.5 | 3 файла → Compare с 3 колонками; 0 ошибок в консоли; ширина 375px без горизонтального скролла |
| S7 | `/api/scorecard`:<br>- поиск → UNITID, кэш по UNITID;<br>- программа CIP 51.38 **и** bachelor, null при privacy suppression;<br>- `roomBoard` идёт в подстановку жилья.<br>Демо: вымышленные школы сопоставлены с реальными, с подписью | B | Sonnet | 1.25 | `curl "/api/scorecard?unitid=…&cip4=5138"` → числа; без ключа `source:"cache"` |
| S8 | `/api/negotiate`: модель пишет текст с `{{фактами}}`, при цифрах в тексте — шаблон; кнопка в UI (копировать, .txt); оговорка про госвузы | B (API) + A (кнопка) | **Opus** | 1.0 | `lib/ai/ai.test.ts` зелёный, плюс тест на ответ модели с цифрами |
| **S6.5** | Интеграция: реальное извлечение 3 писем → настоящий движок → Compare совпадает с [demo-numbers.md](demo-numbers.md). Удалить `demoAnalysis.ts` | A + H | Sonnet + участник | 1.0 | Сценарий в браузере на txt, pdf и png; числа как в таблице |
| **КТ-2 20:30** | Заморозка MUST; прод на Vercel; **черновой сабмит Devpost и грубая запись экрана на 90 с** (YouTube unlisted) | | | | Демо-путь в проде; черновик в «My projects» |
| S9 | Бенчмарк:<br>- `generate.py` — 60–90 детерминированных писем в 3 шаблонах, один из них College Financing Plan, треть с шумом «фото»;<br>- `eval.py`: наш пайплайн против наивного промпта с JSON `{netCost, totalLoans, hasParentPlus}`;<br>- метрики: ошибка net price в $ и полнота скрытых кредитов;<br>- классификация с базовым словарём и со словарём, расширенным через Invent | B | Sonnet + ревью Opus | 3.0 | `python pipeline/eval.py` печатает таблицу; `eval/results.json` закоммичен |
| S10 | Полировка, мобильная версия, прогон playtester | A | Sonnet | 1.5 | Отчёт без блокеров |
| S11 | README для жюри (/jury-readme), текст Devpost, AI disclosure со списком файлов, написанных руками | C | Opus | 1.0 | README с метриками и запуском в одну команду |
| S12 | Финальное видео 2–3 мин по [demo-numbers.md](demo-numbers.md), **23:30–01:00** | H | Участник (+/demo-capture) | 1.5 | Ссылка в Devpost |
| S13 | /submit-check, финальный сабмит | C + H | Opus | 0.5 | Чек-лист зелёный |

## 5. Сверка со временем (до КТ-2 — 10 ч)
| Поток | Шаги | Сумма | +30% | Влезает? |
|---|---|---|---|---|
| C | S0 ✔, ревью на КТ, слияния | 1.5 | 2.0 | ✔ |
| H | S1 + S5 + S6.5 + ревью кода Claude (1.0) | 5.75 | 7.5 | ✔, узкое место — человек |
| A | S6 + кнопка S8 + S6.5 | 4.75 | 6.2 | ✔ |
| B | S1b + S2 + S3 + S4 + S7 + S8 API | 6.75 | 8.8 | ✔ впритык: старт 10:45 → около 19:30 |

S9 идёт после КТ-2 (20:30–23:30), S12 — в 23:30–01:00.

**Если работаете один, без параллельных сессий,** последовательная сумма не влезает. Порядок резки:
1. S9: AutoScientist и Adaptive Data (уже убраны), «фото»-макеты, урезать до 60 писем.
2. S7: живой API → кэш по UNITID.
3. S8: модель → шаблон (он уже работает).
4. График → таблица.

**Никогда не режем:**
- путь на 3 hero-письмах;
- правку и ручное добавление строки в Review;
- движок;
- Compare;
- кнопку «Try with sample letters».

## 6. Фолбэки AI и гейт S1b (11:45)
| Что выяснилось в S1b | Решение |
|---|---|
| `/chat/completions` работает, `json_schema` соблюдается | План как есть |
| `json_schema` игнорируется | Схема в промпте + `normalizeMoney` + zod + 1 ретрай с ошибкой |
| `image_url` не принимается | Фото: просим PDF или скриншот, PDF идёт текстовым слоем; vision-модель — gemma-4-31b-it |
| Модель «думает» 30–90 с | `ADAPTION_MODEL=gemma-4-31b-it` для извлечения, qwen для апелляции |
| REST из Node нет вообще | FastAPI-прокси на Python SDK (+1,5 ч у B), решить сразу, не ждать КТ-1 |

| Где | Основной путь | Фолбэк 1 | Фолбэк 2 |
|---|---|---|---|
| Извлечение | gemma-4-31b-it + json_schema (выбрана на S1b) | qwen3.5-397b с reasoning_effort=none | Ручной ввод строк в Review |
| PDF | pdfjs: JPEG-страницы + текст | Только текстовый слой | Часть `file`, если S1b подтвердил |
| JSON невалидный | 1 ретрай с ошибкой zod | Частичный результат + `needsReview` | — |
| Апелляция | Модель с плейсхолдерами | Шаблон (`templateLetter`) | — |
| Scorecard | Живой API | Кэш по UNITID | Блок скрыт |
| Сбой или кредиты во время судейства | «Try with sample letters» без API | `MOCK_AI=1` в Vercel | — |

Защита кредитов на проде:
- ≤4 МБ и ≤3 страницы на запрос;
- грубый счётчик по IP (S4);
- выключатель `MOCK_AI`.

## 7. Что изменилось после критики
1. Проверка Adaption перенесена в начало (S1b) и получила гейт в 11:45.
2. Демо-письма перебалансированы. По письму Whitmore самый дешёвый ($15,500), а на деле самый дорогой: $55,500 в год и на $155,042 дороже за 4 года. Даты решения исправлены на 1 мая 2027.
3. Один файл на запрос, сжатие фото, без HEIC; деплой перенесён в S1.
4. PDF рендерится в браузере вместе с текстовым слоем. Цитаты проверяются только по тексту. За `lib/client/pdf.ts` отвечает A.
5. Контракты:
   - `period: year | term` + `termsPerYear`;
   - жильё в подстановке;
   - разбор занижения на части;
   - `id` вместо названия школы;
   - `deadlines` убран;
   - `normalizeMoney`.
6. Правила финпомощи собраны в [rules.md](rules.md):
   - Tiered Standard для срока выплаты;
   - ставки 2026–27;
   - лимит PLUS;
   - долг подписан как основная сумма;
   - для work-study разная важность флага;
   - у ключевого слова `loan` приоритет.
7. Scorecard: выбор колледжа → UNITID, CIP + bachelor, `roomBoard`.
8. Бенчмарк: детерминированный эталон; Invent используется для словаря; бейзлайн с JSON-ответом; AutoScientist убран.
9. Устойчивость: «Try samples» без API, лимиты, `MOCK_AI`, ручная строка в Review.
10. Worktree и порты на каждый поток. Участник коммитит движок под своим именем.
11. Добавлены шаг интеграции S6.5 и черновой сабмит с грубым видео на КТ-2.
12. Апелляция: числа считает сервер, модель пишет только текст с плейсхолдерами.

## 8. Что изменилось вечером 15.12
- **Движок.** Организаторы подтвердили участнику, что код можно писать с AI полностью. Движок `lib/engine/index.ts` написан с AI, все 25 тестов спецификации зелёные. Заглушки с сохранёнными числами (`demoAnalysis.ts`, `demoFallback.ts`, `fixtures/demo-analyses.json`) и плашка «Preview numbers» удалены, правки в Review сразу меняют расчёт.
- **Модель.** На S1b выбрана `gemma-4-31b-it`: 6–10 с на письмо, суммы верные. `qwen3.5-397b` с рассуждениями тратит весь лимит ответа и отдаёт пустой ответ. PDF целиком (`file`) не принимает ни одна модель, поэтому отправляем текстовый слой.
- **Извлечение вживую:** 9 из 9 файлов совпали с эталоном, в среднем 20,6 с.
- **Invent** запущен: 1000 строк, 100 из 1500 кредитов.
