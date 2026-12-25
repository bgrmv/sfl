# Где висит каждый флаг

Проверка 25.12.2026 ([S10.170](../backlog/E10-product-features/S10.170.md)): все 130 флагов каталога, по коду и в браузере; `FF_PROFILE_PREFERENCES` появился позже. Кто какой флаг видит, показывает сайт: «Roles and permissions» → «Feature flags». Статус каждой функции — [ff-adoption.md](ff-adoption.md).

## Как это работает

- **Значение.** Умолчание приходит с релизом, поверх него действует выбор владельца из базы ([ADR 0037](../adr/0037-feature-audiences-over-release-defaults.md)).
- **Страница.** Какие флаги нужны адресу, сказано в одном месте: [page-flags.ts](../../client/src/shared/config/page-flags.ts). Отсюда берут ответ маршрут (`pageGuard`), меню, подвал, вкладки и ссылки. Страница открыта, когда включены **все** её флаги. Закрытая страница сайта уводит на главную, закрытая страница админки — на первую открытую страницу админки.
- **Ссылка.** Кнопка на закрытую страницу исчезает (`*sflPage`), имя игрока или матча остаётся текстом (`| sflPage`). Забыть об этом не даст линтер (`sfl/page-link`).
- **Блок и элемент.** `*sflFeature` в шаблоне или `isOn` в `computed`. Прочитать флаг один раз при создании нельзя: линтер не пропустит. Исключение — шаги мастера: они не меняются, пока мастер открыт.
- **`flag="…"` у `sfl-card` и `sfl-section` ничего не прячет**, это только метка «dummy» в dev. Прячет `*sflFeature`.
- **Флаг не право доступа.** Сервер проверяет право сам.

«Пара» — оба флага нужны одной странице, включайте и выключайте их вместе.

## Оболочка: шапка, подвал, общий вид

| Флаг                        | Что это            | Где                                                                          | Где посмотреть   |
| --------------------------- | ------------------ | ---------------------------------------------------------------------------- | ---------------- |
| `FF_SHELL_SEARCH`           | элемент            | шапка, поле поиска                                                           | `/home`          |
| `FF_SHELL_THEME_SWITCH`     | элемент            | шапка, кнопка темы                                                           | `/home`          |
| `FF_SHELL_FOOTER`           | блок               | подвал всех страниц                                                          | `/home`          |
| `FF_SHELL_RELEASE_LINK`     | элемент            | подвал, ссылка «What’s new»; без `FF_SHELL_FOOTER` не видна                  | `/home`          |
| `FF_DESIGN_FLIP_BOARD`      | нигде              | в коде не используется, включать бесполезно                                  | —                |
| `FF_DESIGN_SEASON_RIBBON`   | блок               | лента суббот: Games и главная                                                | `/games`         |
| `FF_DESIGN_PERSON_NAME_TIP` | элемент            | подсказка «Имя «Ник» Фамилия» у имени человека: Statistics, Players, админка | `/admin/users`   |
| `FF_MEMORIAL_RIBBON`        | элемент            | чёрная ленточка у имени умершего, на всех страницах                          | `/stats`         |
| `FF_NOTIFICATIONS`          | страница и элемент | `/notifications` и колокольчик в шапке и в меню админки                      | `/notifications` |

## Главная

| Флаг                    | Что это | Где                                                 | Где посмотреть |
| ----------------------- | ------- | --------------------------------------------------- | -------------- |
| `FF_HOME_NEXT_GAME`     | блок    | «Next game»                                         | `/home`        |
| `FF_HOME_LAST_GAME`     | блок    | последний матч                                      | `/home`        |
| `FF_HOME_KPIS`          | блок    | числа сезона                                        | `/home`        |
| `FF_HOME_TOP_SEASON`    | блок    | лучшие сезона                                       | `/home`        |
| `FF_HOME_HOT`           | блок    | «Hot right now»                                     | `/home`        |
| `FF_HOME_FORM`          | блок    | голы и победы команд                                | `/home`        |
| `FF_HOME_ON_THIS_DAY`   | блок    | «в этот день»                                       | `/home`        |
| `FF_HOME_BIRTHDAYS`     | блок    | дни рождения                                        | `/home`        |
| `FF_HOME_MINI_CALENDAR` | блок    | календарь месяца                                    | `/home`        |
| `FF_HOME_VOTE`          | блок    | голосование                                         | `/home`        |
| `FF_HOME_CAPTAINS`      | блок    | капитаны                                            | `/home`        |
| `FF_HOME_PLAYER_FOCUS`  | блок    | игрок недели                                        | `/home`        |
| `FF_HOME_PHOTOS`        | блок    | «Fresh photos»; без фотографий блока нет            | `/home`        |
| `FF_HOME_COMMENTS`      | блок    | последние комментарии                               | `/home`        |
| `FF_HOME_LATEST_GAMES`  | блок    | последние матчи                                     | `/home`        |
| `FF_HOME_EXPLORE`       | блок    | плитки «Explore»; плитка закрытой страницы не видна | `/home`        |
| `FF_HOME_JOIN`          | блок    | приглашение войти, только для гостя                 | `/home`        |

## Матчи

| Флаг                 | Что это        | Где                                                                    | Где посмотреть |
| -------------------- | -------------- | ---------------------------------------------------------------------- | -------------- |
| `FF_PAGE_GAMES`      | страница       | `/games` и пункт меню                                                  | `/games`       |
| `FF_GAMES_LIST`      | страница       | содержимое `/games`; пара к `FF_PAGE_GAMES`                            | `/games`       |
| `FF_PAGE_GAME`       | страница       | `/games/details/…`; без неё матчи в списках — просто текст             | `/games`       |
| `FF_GAME_SCOREBOARD` | блок           | счёт и счёт по таймам                                                  | `/games`       |
| `FF_GAME_MVP`        | блок           | MVP                                                                    | `/games`       |
| `FF_GAME_EVENTS`     | блок           | голы по порядку                                                        | `/games`       |
| `FF_GAME_GOAL_CHART` | элемент        | график хода счёта, внутри `FF_GAME_EVENTS`                             | `/games`       |
| `FF_GAME_GOAL_KINDS` | элемент        | голы по видам, внутри `FF_GAME_EVENTS`                                 | `/games`       |
| `FF_GAME_FORECAST`   | блок           | прогноз и реальный %                                                   | `/games`       |
| `FF_GAME_DUEL`       | блок           | дуэль капитанов; у будущей игры — весь анонс вместе с прогнозом        | `/games`       |
| `FF_GAME_MAP`        | блок           | карта позиций                                                          | `/games`       |
| `FF_GAME_SQUADS`     | блок           | составы                                                                | `/games`       |
| `FF_GAME_PICK_ORDER` | элемент        | номер выбора, колонка в составах                                       | `/games`       |
| `FF_GAME_STORY`      | блок           | история матча                                                          | `/games`       |
| `FF_GAME_FANS`       | блок и элемент | болельщики на странице матча, значок-шарф, выбор болельщиков в мастере | `/games`       |
| `FF_GAME_MEDIA`      | блок           | фото матча                                                             | `/games`       |
| `FF_GAME_COMMENTS`   | блок           | комментарии матча; очередь проверки — `FF_ADMIN_COMMENTS`              | `/games`       |

## Игроки, статистика, капитаны

| Флаг                     | Что это  | Где                                                                        | Где посмотреть |
| ------------------------ | -------- | -------------------------------------------------------------------------- | -------------- |
| `FF_PAGE_STATS`          | страница | `/stats` и пункт меню                                                      | `/stats`       |
| `FF_STATS_STRENGTH`      | элемент  | колонки «Strength» в `/stats` и абзац о них в `/scoring`                   | `/stats`       |
| `FF_PAGE_PLAYERS`        | страница | `/players` (рейтинг) и пункт меню                                          | `/players`     |
| `FF_PLAYERS_RANKING`     | страница | содержимое `/players`; пара к `FF_PAGE_PLAYERS`                            | `/players`     |
| `FF_PAGE_PLAYER`         | страница | `/players/…`; без неё имена игроков — просто текст                         | `/stats`       |
| `FF_PLAYER_HEADER`       | блок     | шапка игрока                                                               | `/stats`       |
| `FF_PLAYER_NUMBERS`      | блок     | числа игрока                                                               | `/stats`       |
| `FF_PLAYER_CHARTS`       | блок     | графики игрока                                                             | `/stats`       |
| `FF_PLAYER_RADAR`        | элемент  | радар, внутри `FF_PLAYER_CHARTS`                                           | `/stats`       |
| `FF_PLAYER_RIVALS`       | блок     | соперники и союзники                                                       | `/stats`       |
| `FF_PLAYER_SEASONS`      | блок     | таблица по сезонам                                                         | `/stats`       |
| `FF_PLAYER_MEDIA`        | блок     | фото игрока                                                                | `/stats`       |
| `FF_PLAYER_CAPTAIN_TAB`  | блок     | вкладка «Captain»: результаты капитана                                     | `/stats`       |
| `FF_PLAYER_CAPTAIN_H2_H` | блок     | вкладка «Captain»: очные встречи; вкладка есть, если включён любой из двух | `/stats`       |
| `FF_PAGE_CAPTAINS`       | страница | `/captains` и пункт меню                                                   | `/captains`    |
| `FF_CAPTAINS_RANKING`    | блок     | рейтинг капитанов                                                          | `/captains`    |
| `FF_CAPTAINS_TOURNAMENT` | блок     | весь турнир капитанов и подсказки пар в мастере                            | `/captains`    |
| `FF_CAPTAINS_NEXT_DAY`   | блок     | ближайшие пары, внутри `FF_CAPTAINS_TOURNAMENT`                            | `/captains`    |
| `FF_CAPTAINS_MATRIX`     | блок     | таблица «каждый с каждым», внутри `FF_CAPTAINS_TOURNAMENT`                 | `/captains`    |

## Страницы лиги

| Флаг                      | Что это            | Где                                                                       | Где посмотреть     |
| ------------------------- | ------------------ | ------------------------------------------------------------------------- | ------------------ |
| `FF_PAGE_SEASONS`         | страница           | `/seasons` и пункт меню                                                   | `/seasons`         |
| `FF_SEASONS_PAGE`         | блок               | тройка, награды, сравнение сезонов                                        | `/seasons`         |
| `FF_SEASONS_FAME`         | блок               | зал славы                                                                 | `/seasons`         |
| `FF_PAGE_CALENDAR`        | страница           | `/calendar` и пункт меню                                                  | `/calendar`        |
| `FF_CALENDAR_PAGE`        | страница           | содержимое `/calendar`; пара к `FF_PAGE_CALENDAR`                         | `/calendar`        |
| `FF_CALENDAR_EVENTS`      | блок               | события месяца                                                            | `/calendar`        |
| `FF_PAGE_RULES`           | страница           | `/rules`, вкладка Codex                                                   | `/rules`           |
| `FF_RULES_PAGE`           | страница           | содержимое `/rules`; пара к `FF_PAGE_RULES`                               | `/rules`           |
| `FF_PAGE_SCORING`         | страница           | `/scoring`, вкладка How points work                                       | `/scoring`         |
| `FF_SCORING_PAGE`         | страница           | содержимое `/scoring`; пара к `FF_PAGE_SCORING`                           | `/scoring`         |
| `FF_PAGE_SYMBOLS`         | страница           | `/rules/symbols`, вкладка Symbols                                         | `/rules/symbols`   |
| `FF_PAGE_COMPARE_SYSTEMS` | страница           | `/compare/systems`, ссылка из `/scoring`                                  | `/compare/systems` |
| `FF_COMPARE_SYSTEMS`      | страница           | содержимое `/compare/systems`; пара к `FF_PAGE_COMPARE_SYSTEMS`           | `/compare/systems` |
| `FF_PAGE_COMPARE`         | страница           | `/compare` и пункт меню, кнопки «Compare» на Captains, Players и у игрока | `/compare`         |
| `FF_COMPARE_PEOPLE`       | страница           | содержимое `/compare`; пара к `FF_PAGE_COMPARE`                           | `/compare`         |
| `FF_COMPARE_TOGETHER`     | блок               | игры вместе и друг против друга                                           | `/compare`         |
| `FF_PAGE_MEDIA`           | страница           | `/media`, пункт меню, ссылки «все фото»                                   | `/media`           |
| `FF_MEDIA_PAGE`           | страница           | содержимое `/media`; пара к `FF_PAGE_MEDIA`                               | `/media`           |
| `FF_PAGE_TAGS`            | страница и элемент | `/tags`, страница тега, пункт меню, теги у матча и игрока                 | `/tags`            |
| `FF_PAGE_VOTE`            | страница           | `/vote` и пункт меню                                                      | `/vote`            |
| `FF_VOTE_PAGE`            | страница           | содержимое `/vote`; пара к `FF_PAGE_VOTE`                                 | `/vote`            |
| `FF_PAGE_SUGGEST`         | страница           | `/suggest`, кнопка «Предложить изменение» в кодексе                       | `/suggest`         |
| `FF_SUGGEST_PAGE`         | страница           | содержимое `/suggest`; пара к `FF_PAGE_SUGGEST`                           | `/suggest`         |
| `FF_PAGE_HISTORY`         | страница           | `/history`, ссылка в подвале                                              | `/history`         |
| `FF_HISTORY_PAGE`         | страница           | содержимое `/history`; пара к `FF_PAGE_HISTORY`                           | `/history`         |
| `FF_PAGE_PRIVACY`         | страница           | `/privacy`, ссылка в форме регистрации и подвале                          | `/privacy`         |
| `FF_PAGE_RELEASES`        | страница           | `/releases` и пункт меню                                                  | `/releases`        |
| `FF_RELEASES_PAGE`        | страница           | содержимое `/releases`; пара к `FF_PAGE_RELEASES`                         | `/releases`        |
| `FF_RELEASES_NEXT`        | блок               | «What is next»                                                            | `/releases`        |
| `FF_PAGE_STATES`          | страница           | `/states`, для разработчика                                               | `/states`          |
| `FF_STATES_PAGE`          | страница           | содержимое `/states`; пара к `FF_PAGE_STATES`                             | `/states`          |
| `FF_PAGE_LEGACY`          | страница           | старые страницы `/legacy/…`                                               | `/legacy/games`    |

## Вход и профиль

| Флаг                     | Что это  | Где                                                                    | Где посмотреть |
| ------------------------ | -------- | ---------------------------------------------------------------------- | -------------- |
| `FF_PAGE_PROFILE`        | страница | `/profile` и пункт в меню под аватаром                                 | `/profile`     |
| `FF_PROFILE_ACCOUNT`     | блок     | мои данные                                                             | `/profile`     |
| `FF_PROFILE_PLAYER`      | блок     | мой игрок                                                              | `/profile`     |
| `FF_PROFILE_CLAIM`       | элемент  | «Это я», внутри `FF_PROFILE_PLAYER`; очередь — `FF_ADMIN_CLAIMS`       | `/profile`     |
| `FF_PROFILE_SIGN_IN`     | блок     | способы входа                                                          | `/profile`     |
| `FF_PROFILE_PREFERENCES` | блок     | «Preferences»: с чего открываются страницы                             | `/profile`     |
| `FF_PROFILE_PAGE`        | блок     | предпочтения и мои данные (выдуманные)                                 | `/profile`     |
| `FF_AVATAR_EDIT`         | элемент  | загрузка фото в профиле и в карточке игрока админки                    | `/profile`     |
| `FF_PAGE_REGISTER`       | страница | `/register`; решает ещё и сервер (`REGISTRATION_OPEN`)                 | —              |
| `FF_SIGN_IN_REQUEST`     | блок     | заявка на доступ на `/sign-in` и вкладка Requests в Users              | `/sign-in`     |
| `FF_PAGE_CONNECT`        | страница | `/connect`, ссылки-приглашения, строка на `/sign-in`                   | `/connect`     |
| `FF_CONNECT_PAGES`       | страница | содержимое `/connect`; пара к `FF_PAGE_CONNECT`; приглашениям не нужен | `/connect`     |

## Админка

| Флаг                        | Что это            | Где                                                         | Где посмотреть        |
| --------------------------- | ------------------ | ----------------------------------------------------------- | --------------------- |
| `FF_ADMIN_DASHBOARD`        | страница           | Overview; без него `/admin` открывает Games                 | `/admin`              |
| `FF_ADMIN_DASHBOARD_FEED`   | блок               | комментарии и журнал, внутри `FF_ADMIN_DASHBOARD`           | `/admin`              |
| `FF_ADMIN_SIDEBAR_COUNTS`   | нигде              | в коде не используется, включать бесполезно                 | —                     |
| `FF_ADMIN_SIDEBAR_COLLAPSE` | элемент            | кнопка узкого меню                                          | `/admin`              |
| `FF_ADMIN_CONFIRM`          | страница и элемент | Games и кнопка Confirm в мастере                            | `/admin/games`        |
| `FF_ADMIN_MISSING`          | элемент            | пропущенные субботы на Games                                | `/admin/games`        |
| `FF_ADMIN_TODO`             | элемент            | чек-лист и «To check»: мастер и Games                       | `/admin/games`        |
| `FF_ADMIN_HISTORY`          | элемент            | мастер: «Reviewer edits», вопрос перед правкой чужого матча | `/admin/games`        |
| `FF_ADMIN_PROCESS`          | страница и элемент | Process games, значок очереди и плавающая заметка           | `/admin/process`      |
| `FF_SEASON_CLOSE`           | страница и элемент | Close season и напоминание о конце сезона                   | `/admin/season-close` |
| `FF_WIZARD_MEDIA`           | элемент            | шаг Media мастера                                           | `/admin/wizard`       |
| `FF_WIZARD_TAGS`            | элемент            | теги на шаге Story                                          | `/admin/wizard`       |
| `FF_WIZARD_SCORE_CHECK`     | элемент            | сверка счёта на шаге Statistics                             | `/admin/wizard`       |
| `FF_ADMIN_PLAYERS`          | страница           | Players и карточка игрока                                   | `/admin/players`      |
| `FF_ADMIN_NEW_PLAYER`       | страница           | Add player; без неё — старое окно                           | `/admin/players/new`  |
| `FF_ADMIN_CLAIMS`           | страница           | Player claims                                               | `/admin/claims`       |
| `FF_ADMIN_CONNECT`          | страница           | Connect accounts                                            | `/admin/connect`      |
| `FF_ADMIN_USERS`            | страница           | Users and access и профиль учётной записи                   | `/admin/users`        |
| `FF_ADMIN_COMMENTS`         | страница           | Comments                                                    | `/admin/comments`     |
| `FF_ADMIN_TAGS`             | страница и элемент | Tags и теги в карточке игрока                               | `/admin/tags`         |
| `FF_ADMIN_MEDIA`            | страница           | Photo and video                                             | `/admin/media`        |
| `FF_ADMIN_RELEASES`         | страница           | Releases                                                    | `/admin/releases`     |
| `FF_ADMIN_SCHEDULE`         | страница           | Schedule; пункта меню нет, только по адресу                 | `/admin/schedule`     |
| `FF_ADMIN_PERMISSIONS`      | страница           | Roles and permissions; не выключается                       | `/admin/permissions`  |
| `FF_ADMIN_SERVER`           | страница           | Server                                                      | `/admin/server`       |
