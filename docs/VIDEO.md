# Видео для Devpost — 90 секунд

Голос на английском (около 190 слов, спокойный темп). Слева — что сказать, справа — что на экране.
Все числа взяты из [demo-numbers.md](demo-numbers.md) и [eval/README.md](../eval/README.md). Других чисел в видео нет.

## Подготовка (10 минут)
- **Где записывать.** На прод-ссылке Vercel или локально (`npm run dev`, http://localhost:3000). Ключ Adaption нужен только для сцены 3.
- **Экран.** Браузер на весь экран, масштаб 110%, закладки и расширения скрыты. Перед записью нажми «Add or replace letters», чтобы начать с чистого экрана.
- **Чем записывать.** OBS или Win+Alt+R (Xbox Game Bar). Монтаж — Clipchamp, он есть в Windows 11.
- **Как.** Каждую сцену пиши отдельным клипом, голос накладывай потом. Ожидание извлечения (около 20 секунд) вырежи.
- **Файлы для сцены 3** лежат в `fixtures/letters/`: `whitmore.pdf`, `lakeside.png` (фото с телефона), `lakeview.txt`.
- **Куда загрузить.** YouTube, доступ «по ссылке» (Unlisted).

## Сценарий

| Время | Голос (английский) | Экран |
|---|---|---|
| 0:00–0:10 | Every spring, families compare college aid letters to find the cheapest school. But the GAO found that 91 percent of colleges leave out or understate the real price in those letters. | Письмо Whitmore (`whitmore.pdf`) крупно. Подпись внизу: «GAO-23-104708 (2022)». |
| 0:10–0:18 | Here are three sample offers. By the letters, Whitmore University is the cheapest: fifteen thousand five hundred a year. | Три письма рядом. Обвести «Your Estimated Cost After Aid $15,500» у Whitmore. |
| 0:18–0:30 | TrueCost reads each letter, whether it's a PDF, a phone photo or plain text. A model hosted on Adaption pulls every line into a strict schema, with the exact quote it came from, so you can check it. | Upload: перетащить 3 файла и вырезать ожидание. Review: строки Whitmore, под строкой видна цитата «From the letter…». |
| 0:30–0:38 | Then a rules engine, not the AI, sorts each line. Green is a grant. Amber is a paycheck. Red is debt. | X-Ray Whitmore: цветные строки. |
| 0:38–0:50 | Whitmore's "aid" includes eighteen thousand five hundred in loans. Thirteen thousand of that is a Parent PLUS loan your parents owe. And the letter leaves out nineteen thousand in housing, books and living costs. | X-Ray: флаги «$18,500 of this "aid" is loans», «Parent PLUS», «Living costs are missing». Навести курсор на ссылку источника. |
| 0:50–0:57 | The real price is fifty-five thousand five hundred a year. That's forty thousand more than the letter says. | Блок разбора занижения: $40,000 = $19,000 + $18,500 + $2,500. |
| 0:57–1:10 | Over four years, Whitmore costs two hundred thirty-seven thousand dollars. That's a hundred fifty-five thousand more than Lakeview State, plus fifty-two thousand of debt for your parents: four hundred seventy dollars a month for twenty years. | Compare: таблица, строка «More than the cheapest +$155,042», график по годам. Прокрутить к Parent PLUS «$52,000, $470/mo for 20 years». |
| 1:10–1:25 | Then drag a slider to see what would change the answer. To match Lakeview, Whitmore would need almost thirty-nine thousand dollars more a year in grants. TrueCost drafts an appeal that asks for exactly that, and every number comes from the engine, not the model. | «What would change the answer?»: ползунок от $0 до точки «match» ($38,761), полосы цен за 4 года пересчитываются. Затем «Ask for more aid» → «Draft the appeal letter»: письмо просит $38,761 в год. |
| 1:25–1:35 | Does it work? On sixty test letters, TrueCost got the exact net price on fifty-nine. The same model with a single prompt got thirteen, and it missed every hidden loan. | Слайд с таблицей бенчмарка из README: 59/60 против 13/60, 25/26 против 0/26. |
| 1:35–1:45 | TrueCost. Know what college really costs, before May first. | Логотип или заголовок приложения и ссылка на сайт. |

## Если что-то пошло не так
- **Извлечение в сцене 3 долгое или упало.** Сними сцену 3 на кнопке «Try with sample letters» и скажи вместо второго предложения: *"For this demo we load three sample letters."*
- **Не влезаешь в 90 секунд.** Убери сцену 0:30–0:38: цвета видно и на следующих кадрах.
