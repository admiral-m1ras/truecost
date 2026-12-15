# Adaption и данные: заметки потока B

**Статус S1b на 13:05.** Ключа нет: `.env.local` не положен ни в `truecost`, ни в `truecost-ai`. Живые вызовы не сделаны, гейт S1b не пройден. Скрипт проверки готов. Код уже работает на безопасной ветке (см. «Решение по гейту»), так что ответ гейта меняет только две переменные окружения.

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
_Заполнить после прогона: вставить таблицу из вывода скрипта._

## Решение по гейту
Пока ключа нет, действует ветка, которая не зависит от ответа:
- **PDF.** Браузер шлёт до 3 JPEG-страниц и текстовый слой. Сырой PDF (curl, запасной путь) сервер сам читает через `pdfjs-dist` и отправляет текстом; часть `file` уходит, только если `ADAPTION_PDF_FILE=1`. Скан без текстового слоя получает понятное сообщение 422.
- **JSON.** `json_schema` strict, плюс разбор из ```json и `<think>`, плюс `normalizeMoney` и zod. Один ретрай, в котором модель видит свой ответ и ошибку zod. После второй неудачи — 422 «добавьте строки вручную».
- **Модель.** `ADAPTION_MODEL`, по умолчанию `qwen3.5-397b`.

Что поменять после прогона:
| Итог S1b | Действие |
|---|---|
| `file` с PDF читается, суммы верны | `ADAPTION_PDF_FILE=1` в Vercel (необязательно: текстовый слой уже работает) |
| qwen думает > 30 с на письмо | `ADAPTION_MODEL=gemma-4-31b-it` или `reasoning_effort` в `chatJson` |
| `json_schema` игнорируется | Ничего: ретрай с ошибкой zod уже есть; при частых ретраях — схему в промпт |
| `image_url` не принимается | Фото не поддерживаем: UI просит PDF или скриншот |
| REST из Node нет | FastAPI-прокси на Python SDK (SDK 0.21.0 ставится, проверено) |

## S3 (Invent)
SDK `adaption` 0.21.0 установлен в отдельный venv (PyPI из этой сети отвечает по ~20 с на запрос, установка заняла минуты). `pipeline/invent.py --estimate` и `--launch` ждут ключ.

## Предложения по контрактам (для C)
1. `ScorecardResult.medianDebt` сейчас — долг выпускников по колледжу в целом (`latest.aid.median_debt.completers.overall`). У Scorecard есть и долг по программе: `debt.staff_grad_plus.all.eval_inst.median` для CIP 51.38, bachelor. Для шкалы «долг / первая зарплата» он точнее. Предлагаю поле `programDebt: number | null`; пока не отдаём.
2. В `.env.example` стоит добавить необязательные переменные: `ADAPTION_PDF_FILE`, `EXTRACT_PER_IP` (24 за 10 мин), `EXTRACT_PER_DAY` (600), `NEGOTIATE_PER_IP` (12), `NEGOTIATE_PER_DAY` (300).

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
- В свежем worktree `npm run verify` падает на `LayoutProps`, пока не выполнен `npx next typegen` (или `next dev`).
- `pipeline/render_letters.py` работает без пакета playwright: он сам вызывает установленный Chrome или Edge в headless-режиме.
