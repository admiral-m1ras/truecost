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
| 0:00–0:12 | Every spring, families compare college aid letters to find the cheapest school. But the GAO found that 91 percent of colleges leave out or understate the real price in those letters. | Письмо Whitmore (`whitmore.pdf`) крупно. Подпись внизу: «GAO-23-104708 (2022)». |
| 0:12–0:20 | Here are three sample offers. By the letters, Whitmore University is the cheapest: fifteen thousand five hundred a year. | Три письма рядом. Обвести «Your Estimated Cost After Aid $15,500» у Whitmore. |
| 0:20–0:32 | TrueCost reads each letter, whether it's a PDF, a phone photo or plain text. A model hosted on Adaption pulls every line into a strict schema, with the exact quote it came from, so you can check it. | Upload: перетащить 3 файла и вырезать ожидание. Review: строки Whitmore, под строкой видна цитата «From the letter…». |
| 0:32–0:41 | Then a rules engine, not the AI, checks every line against federal definitions. And your results play like a story, one fact at a time. | Review: под строками видны метки «Counted as gift / earned / student loan». Клик «Show my results» — открывается история, карточка 1 «We read your 3 letters», тап → карточка 2 «Whitmore University looks cheapest: $15,500 a year». |
| 0:41–0:52 | The catch: eighteen thousand five hundred dollars of Whitmore's aid is loans, and thirteen thousand of that is in your parents' name. The letter also skips nineteen thousand a year of living costs. | Тап → карточка 3 «$18,500 of its "aid" is loans», тап → карточка 4 «The letter skips $19,000 a year of living costs». |
| 0:52–0:58 | So the real price is fifty-five thousand five hundred a year. That's forty thousand more than the letter says. | Тап → карточка 5 «Not ~~$15,500~~. $55,500 a year.» |
| 0:58–1:10 | Over four years, Whitmore costs a hundred fifty-five thousand more than Lakeview State. It leaves your parents fifty-two thousand dollars of debt. And the real cheapest? The school that looked more expensive. | Тап → карточка 6 «+$155,042» с полосами за 4 года, карточка 7 «Your parents would owe $52,000», карточка 8 «It's Lakeview State University: $82,107». |
| 1:10–1:25 | Then it tells you what to do: ask Whitmore for about thirty-nine thousand more a year in grants. Every table is still one tap away, and a slider shows where that number comes from. TrueCost drafts the appeal, and every number in it comes from the engine, not the model. | Карточка 9 «Ask Whitmore University for $38,761 more a year» → «See the full comparison». Ползунок «What would change the answer?» до точки «match» ($38,761). Затем «Ask for more aid» → «Draft the appeal letter»: письмо просит $38,761 в год. |
| 1:25–1:36 | Does it work? On sixty test letters, TrueCost got the exact net price on fifty-nine. The same model with a single prompt got thirteen, and it missed every hidden loan. | Слайд с таблицей бенчмарка из README: 59/60 против 13/60, 25/26 против 0/26. |
| 1:36–1:42 | TrueCost. Know what college really costs, before May first. | Логотип или заголовок приложения и ссылка на сайт. |

## Если что-то пошло не так
- **Извлечение в сцене 3 долгое или упало.** Сними сцену 3 на кнопке «Try with sample letters» и скажи вместо второго предложения: *"For this demo we load three sample letters."*
- **Не влезаешь в 90 секунд.** Сократи сцену 0:58–1:10 до карточки 6: долг родителей уже прозвучал в сцене 0:41–0:52.
