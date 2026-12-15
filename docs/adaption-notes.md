# Adaption и данные: заметки потока B

**Статус на 20:30.**
- S1b пройден. Модель — `gemma-4-31b-it`, PDF идёт текстовым слоем.
- `extract:check`: 9 из 9 файлов совпали с эталоном, средняя задержка 20,6 с.
- Invent запущен: 1000 строк, 100 из 1500 кредитов.

**Нужно сделать вне кода:** в `.env.local` и в Vercel поставить `ADAPTION_MODEL=gemma-4-31b-it` или удалить переменную, тогда сработает новый дефолт в коде. С `qwen3.5-397b` извлечение падает: модель тратит весь `max_tokens` на рассуждения и возвращает пустой ответ (502).

## Как прогнать S1b
```bash
node --env-file-if-exists=.env.local --disable-warning=MODULE_TYPELESS_PACKAGE_JSON scripts/probe-adaption.mjs
```
- Делает 4 вызова на каждую модель из `PROBE_MODELS` (по умолчанию `qwen3.5-397b,gemma-4-31b-it`):
  1. `GET /api/v1/models?type=hosted`;
  2. текст `whitmore.txt` + `json_schema` strict;
  3. фото через `image_url` (data URL);
  4. `whitmore.pdf` через часть `file`.
- Если `/chat/completions` отвечает 404/405, пробует `/api/v1/responses` (`input_text`, `input_image`, `input_file`).
- Печатает Markdown-таблицу: HTTP, мс, прошёл ли zod, совпали ли суммы с эталоном, есть ли reasoning (`reasoning_content`, `reasoning_tokens`, `<think>`).
- `PROBE_EFFORT=none` добавляет `reasoning_effort` — сравнить задержку без «думания».
- `PROBE_IMAGE=путь.jpg` — своё фото; по умолчанию `fixtures/letters/whitmore.png`.

## Что говорит документация (docs.adaptionlabs.ai, прочитано 15.12)
- `POST /api/v1/chat/completions`, `Authorization: Bearer`.
  - Части user-сообщения: `text`, `image_url` (https или `data:image/...`, `detail`), `file` (`file_data` — data URL, `filename`). `file_id` не поддерживается.
  - `response_format: json_schema` со `strict` принимается. Насколько строго соблюдается — не сказано, это и проверяет S1b.
  - `reasoning_effort`: `none` … `max`, набор зависит от модели. `max_tokens` и `max_completion_tokens` взаимоисключающие.
  - Ответ: `choices[0].message.content`, `reasoning_content`, `usage.completion_tokens_details.reasoning_tokens`.
- `POST /api/v1/responses`: `input_text`, `input_image`, `input_file`; `json_schema` в документации не описан. Модель, которая не читает часть, отвечает 400.
- `GET /api/v1/models?type=hosted` — модели, доступные ключу.
- Invent:
  - `client.datasets.invent(dataset_prompt, rows, name, estimate)`; `estimate=True` ничего не создаёт и возвращает `estimated_credits` / `available_credits`;
  - статус — `client.datasets.get(id)` до `succeeded` / `failed`;
  - выгрузка — `client.datasets.download(id, file_format="jsonl")`, колонки `enhanced_prompt`, `enhanced_completion`.
- Лимиты запросов и размер тела не документированы.

## Результаты S1b
Прогон 15.12, около 20:05. По одному вызову на модель, письмо `whitmore`; задержки шумные.

| Модель | Текст + `json_schema` | Фото (`image_url`, PNG) | PDF (`file`) | Рассуждения |
|---|---|---|---|---|
| qwen3.5-397b | 69,4 с, zod ok, суммы верны | 71,2 с, ok, верны | 400 | `reasoning_content`, 1,3–2,1k reasoning-токенов |
| qwen3.5-397b, `reasoning_effort=none` | 13,2 с, ok, верны | 25,4 с, ok, верны | 400 | нет |
| **gemma-4-31b-it** | **9,7 с**, ok, верны | **5,8 с**, ok, верны | 400 | нет |
| gemma-4-26b-a4b-it | 5,3 с, ok, верны | 17,4 с, ok, верны | 400 | нет |
| qwen3.8-27b | 23,0 с, ok, верны | 23,1 с, ok, верны | 400 | 0,4–3k reasoning-токенов |

- `GET /api/v1/models?type=hosted` отвечает 200 и отдаёт 9 моделей.
- На часть `file` с PDF все модели отвечают 400 «The model provider rejected the request».
- Картинки по `image_url` (data URL) читают все пять моделей.
- `/api/v1/responses` не понадобился.

### Живой `extract:check`
Прогонялся `npm run extract:check` с `ADAPTION_MODEL=gemma-4-31b-it`.

| Файл | txt | pdf (текстовый слой на сервере) | png (только фото) |
|---|---|---|---|
| whitmore | 9,9 с | 4,2 с | 28,0 с |
| lakeview | 4,5 с | 46,8 с | 25,5 с |
| lakeside | 21,1 с | 22,9 с | 22,4 с |

- Совпали все 9 файлов. Сверялись все суммы с точностью до $1, «you pay» из письма, типы займов и work-study, а у txt и pdf ещё все evidence (`unverified []`).
- Средняя задержка 20,6 с, медиана 22,4 с.

### Что нашли по дороге
- **qwen3.5-397b с рассуждениями.** На промпте извлечения он вернул пустой `content` (502 «empty completion») на 2 файлах из 2. Причина: при `max_tokens` 4000 весь бюджет уходит на рассуждения. Теперь ошибка пишет `finish_reason` и подсказку, что делать.
- **gemma-4-31b-it под strict `json_schema`.** Иногда она не пишет последний ключ `stated.netCostLabel`, а печатает пробелы, пока не кончится `max_tokens`. Так было с 5 из 6 pdf и png, по 60–100 с, и все 5 попыток не прошли.
  - Исправлено так. `closeTruncatedJson` закрывает обрезанный JSON, а `normalizeMoney` ставит `netCostLabel: null`. У извлечения `max_tokens` снижен до 2000, поэтому холостой хвост занимает около 20 с, а не 60+. Тест есть в `lib/ai/ai.test.ts`.
  - Отсюда разброс задержек: 4–47 с.
  - Что ещё ускорит: стриминг с обрывом на длинной серии пробелов. Не сделано, поддержку `stream` у Adaption не проверяли.
- **`response_format: json_object` вместо схемы.** Проверили на 6 pdf и png: все 6 не прошли (дважды невалидный объект). Оставлена strict-схема.

## Решение по гейту
- **Модель: `gemma-4-31b-it`.** Это дефолт в `lib/ai/adaption.ts`. Она в 7 раз быстрее qwen3.5-397b на одном и том же письме, без рассуждений и примерно в 7 раз дешевле, а суммы такие же. Запасной вариант: `ADAPTION_MODEL=qwen3.5-397b` вместе с `ADAPTION_REASONING_EFFORT=none`, это 13–25 с.
- **PDF.** `ADAPTION_PDF_FILE` не включать: часть `file` отклоняется всеми моделями. Браузер шлёт JPEG-страницы и текстовый слой. Сырой PDF сервер сам читает через `pdfjs-dist`. На скан без текста приходит 422 с просьбой прислать фото.
- **JSON.** Strict `json_schema`. Сверху `parseJsonContent` (```json, `<think>`, обрезанный хвост), `normalizeMoney` и zod. Один ретрай с ошибкой zod, после второй неудачи 422.
- **Апелляция (`/api/negotiate`)** идёт той же моделью через `chatText`. Пустой ответ или любая ошибка дают шаблон.
- **Новая необязательная переменная:** `ADAPTION_REASONING_EFFORT` (`none` … `max`). Её получают и `chatJson`, и `chatText`.

## S3 (Invent)
- Оценка `--estimate`: 100 кредитов из 1500 доступных (6,7%). Запущено, `--launch --rows 1000`.
- Dataset id: `2416f2a2-60fb-41c4-9fce-5ad253f99957`, он сохранён в `pipeline/state.json`. На 20:25 статус `running`.
- Вывод доменов по промпту временно недоступен (400). Поэтому `invent.py` передаёт явные `subdomains`:
  - `academic_education.higher_education`;
  - `academic_education.college_admissions`;
  - `personal_finance.banking_lending`;
  - `parenting_family.family_finances`.

  Коды брались из `GET /datasets/invent/domains`.
- В ответе на запуск `constraints_status='failed'`: сервис не вынес ограничения из промпта. На генерацию это не влияет, а тип в каждой строке проверит `validate.py` в S9.
- Дальше: `python pipeline/invent.py --status`, после `succeeded` — `--download` в `pipeline/data/invent_labels.jsonl`. Это уже S9, после 20:30.

## S9: бенчмарк (15.12, 21:30)
Подробности, метод и таблица для README лежат в `eval/README.md`, сырые данные — в `eval/results.json`.

| Метрика | Наш пайплайн | Наивный вариант |
|---|---|---|
| Точная цена с точностью до $1 | 59 из 60 | 13 из 60 |
| Средняя ошибка цены | $53 | $11 577 |
| Скрытые кредиты пойманы | 25 из 26 | 0 из 26 |
| Parent PLUS найден | 20 из 21 | 21 из 21 |

- **Rate limit Adaption.** При 4 одновременных запросах приходит 429 «Inference rate limit reached for this user; retry after 60 seconds». С 2 одновременными ни одного 429. В демо 3 письма, это далеко от лимита. Но если клиент шлёт письма параллельно, а кто-то загрузит много писем, часть получит 502. Повтор при 429 есть только в eval, в `/api/extract` его нет.
- **Правка для C в `lib/engine/aidTypes.ts`.** Это отобранные ключевые слова из меток Invent. На строках писем точность растёт с 89,2% до 97,3%, на отложенных метках Invent — с 83,9% до 86,7%. Заодно это чинит промах L28 (Parent PLUS).
  - `direct_unsubsidized`: `"unsub"`;
  - `fseog`: `"seog"`;
  - `merit_scholarship`: `"trustee"`;
  - `work_study`: `"student employment"`, `"campus employment"`, `"campus job"`;
  - `parent_plus`: `"direct plus"`, `"plus (parent)"`.

  Полный выученный список (`eval/classification.json`) даёт 97,9% и 88,1%, но в нём есть одиночные слова вроде «study», «private», «plus». Без ручной проверки их брать опасно.
- **Токены.** На письмо у нас уходит в среднем около 1400 выходных токенов, хотя сам JSON занимает примерно 800. Остальное — холостой хвост из пробелов у gemma. Стриминг с обрывом этого хвоста сократит и задержку, и стоимость.

## Для C (вне зоны B)
1. ~~`programDebt`~~ и ~~переменные лимитов в `.env.example`~~ сделаны в 99d2212.
2. **`.env.example`:**
   - заменить `ADAPTION_MODEL=qwen3.5-397b` на `ADAPTION_MODEL=gemma-4-31b-it`;
   - добавить `# ADAPTION_REASONING_EFFORT=none` с комментарием «только для qwen-моделей».
3. **`README.md:23` и `docs/SPEC.md`:** там модель извлечения — `qwen3.5-397b`. Теперь это `gemma-4-31b-it`, выбранная по замеру S1b (таблица выше подходит для README).
4. **`.env.local` и Vercel:** `ADAPTION_MODEL=gemma-4-31b-it` (см. статус вверху).

## Для потока A (UI)
- **Текстовый слой PDF** собирать так: `items.map(it => it.str + (it.hasEOL ? "\n" : "")).join("")`. С этим все evidence находятся (`scripts/letter-files.test.ts`).
- **`GET /api/scorecard?q=`.**
  - Без `SCORECARD_API_KEY` живой поиск идёт с `DEMO_KEY`: около 10 запросов в час на IP, ответ 2–4 с. Нужен debounce от 400 мс и минимум 3 символа.
  - Вымышленные демо-школы находятся по своему имени: «Whitmore» → Villanova, с подписью «demo stand-in for …». Карта — `fixtures/scorecard/demo-map.json`.
- **`GET /api/scorecard?unitid=&cip4=5138`.**
  - `programEarnings` — медианная зарплата через год после бакалавриата по этой программе, то есть «первая зарплата».
  - `roomBoard` — жильё и питание on-campus, если нет — off-campus.
  - `null` означает, что данные скрыты (privacy suppression) или такой программы нет. 404 — школы нет ни в API, ни в кэше.
- **`/api/extract`** отвечает 429 с `Retry-After` при превышении лимита и 422 с сообщением для пользователя: скан без текста или модель дважды не дала валидный JSON.
- **`/api/negotiate`** при превышении лимита отдаёт бесплатный шаблон (`mock: true`).

## Для всех
- `pipeline/render_letters.py` работает без пакета playwright: он сам вызывает установленный Chrome или Edge в headless-режиме.
