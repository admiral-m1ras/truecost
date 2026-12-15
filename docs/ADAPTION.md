# Бриф спонсора: Adaption Labs (приз Best Use of Adaption)

## Кто это
- Стартап Сары Хукер (экс-Cohere For AI) и Судипа Роя. Seed $50M (Emergence Capital, февраль 2026). Ставка: «меньшие, умнее обученные модели» и качество данных важнее масштаба.
- Источники: Fortune 04.02.2026; TechCrunch 13.05.2026 (AutoScientist); RuntimeWire (Invent); docs.adaptionlabs.ai.

## Продукты (по документации docs.adaptionlabs.ai)
| Продукт | Что делает | Как пригодится нам |
|---|---|---|
| **Adaptive Data** | Импорт (HF/Kaggle/Google Sheets/файл), адаптация датасета, augment, translate, localize, combine; оценка качества «до/после» (score, grade, % gain) | Улучшить наш seed-набор писем о финпомощи, показать прирост качества цифрой |
| **Invent a dataset** | `client.datasets.invent(dataset_prompt=..., rows=1000)` — генерирует датасет с нуля по описанию; instruction или preference pairs; translate/localize; export в HF/Kaggle/Sheets | 1000 синтетических писем + эталонный JSON → бенчмарк извлечения |
| **AutoScientist** | Автоматический fine-tune: базовые модели, рекомендации гиперпараметров, запуск/мониторинг, скачивание лучшего чекпойнта. Нужно ≥1000 строк (рекомендуют ~20k + 40% general-строк) | Stretch: маленький экстрактор. Не ставить в критический путь |
| **Responses API (Inference Stacks)** | `client.responses.create(model=..., input=...)`; хостятся qwen3.5-397b (текст+картинка), gemma-4-31b-it (текст+картинка), glm-5.3-flash (текст+картинка), deepseek-v4-flash и др.; stacks = модель + tools + datasets (file_search) + memory; web_search, code_execution, MCP-коннекторы | Весь инференс приложения через Adaption: vision-извлечение + grounding через file_search по нашему адаптированному датасету |
| MCP / плагин | `https://api.prod.adaptionlabs.ai/api/v1/mcp` (18 tools), официальный `adaptionlabs/adaption-claude-plugin` для Claude Code | Управлять датасетами и запусками прямо из Claude Code |

- SDK: `pip install adaption` (≥0.16.0 для Responses API), ключ `pt_live_...` в `ADAPTION_API_KEY`. Ошибки 429 ретраятся автоматически.
- Цены (credits / 1M токенов, in/out): qwen3.5-397b 0.55/3.50; gemma-4-31b-it 0.09/0.34; deepseek-v4-flash 0.045/0.14. При $500 кредитов на человека инференс для демо практически бесплатен.

## Уроки чужих проектов с Adaption (из GitHub, декабрь 2026)
- **rackfix** (Rack It Up 2026): Adaptive Data расширил 60 → 997 строк, но 894 строки отброшены валидатором (выдуманные классы, «evidence» не из промпта). AutoScientist заблокирован: 997 < 1000 строк, потом rate limit. Вывод: валидировать сгенерированные строки и набрать >1000 заранее.
- **poradnyk-dataset**: платформенный score максимален у дефолтной конфигурации, но 22/160 ответов противоречили фактам. Вывод: мерить своей метрикой, а не только платформенным score.
- **javanese-village-qa**: 80 → 240 строк, +18% качества, D → C; результат пришёл письмом за ~час.

## Что ценит спонсор (гипотеза)
Проекты, где Adaption — ядро, а не галочка: свой датасет → адаптация → измеримый прирост → модель или стек в продукте. Сюжет «данные важнее размера модели», совпадающий с их тезисом. Честные метрики до/после.
