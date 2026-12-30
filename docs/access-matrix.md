# Матрица доступа: роли × страницы и действия

Кто что видит и может **сейчас** (по коду на 17.12.2026) и что хочет владелец. Правила ролей и иерархия описаны в [roles.md](roles.md). Источники истины: клиент — [app.routes.ts](../client/src/app/app.routes.ts) (`staffGuard` пускает модератора и выше, `authGuard` — только `ADMIN`) и меню [admin-layout.ts](../client/src/pages/admin/ui/admin-layout.ts); сервер — `@Public()` и `@Roles(...)` в контроллерах (без них маршрут открыт только `ADMIN`), матрица [access-matrix.ts](../server-nest/test/helpers/access-matrix.ts).

Обозначения: ✅ можно · — нельзя · 🎯 владелец хочет открыть модератору (17.12.2026) · ❓ не решено. Колонка «prod» — был ли флаг страницы включён на проде 17.12.2026; сейчас это показывает страница «Feature flags». Выключенный флаг прячет страницу от всех ролей.

Иерархия: `ADMIN > MODERATOR > USER`, старшая роль может всё, что младшая. `GUEST` — посетитель без входа.

## Страницы админки (`/admin`)

| Страница                       | Маршрут                                                           | Флаг                       | prod |        MODERATOR        | ADMIN |  Цель для MODERATOR  |
| ------------------------------ | ----------------------------------------------------------------- | -------------------------- | :--: | :---------------------: | :---: | :------------------: |
| Вход «Admin dashboard» в шапке | —                                                                 | —                          |  ✅  |           ✅            |  ✅   |          ✅          |
| Overview                       | `/admin`                                                          | `FF_ADMIN_PAGE_DASHBOARD`  |  —   |           ✅            |  ✅   |          ✅          |
| New game / Edit game (мастер)  | `/admin/wizard`                                                   | —                          |  ✅  | 👁 просмотр и «To check» |  ✅   |          🎯          |
| Games on review                | `/admin/review`                                                   | `FF_ADMIN_PAGE_GAMES`      |  ✅  |           ✅            |  ✅   |          ✅          |
| Season games                   | `/admin/games`                                                    | `FF_ADMIN_PAGE_GAMES`      |  ✅  |           ✅            |  ✅   |          ✅          |
| Missing games                  | `/admin/missing`                                                  | `FF_ADMIN_MISSING`         |  ✅  |            —            |  ✅   |          🎯          |
| Process games                  | `/admin/process`, `/admin/process/:season/:number` (`games.edit`) | `FF_ADMIN_PAGE_PROCESS`    |  —   |            —            |  ✅   |          🎯          |
| Schedule                       | `/admin/schedule`                                                 | `FF_ADMIN_PAGE_SCHEDULE`   |  —   |            —            |  ✅   |          🎯          |
| Players                        | `/admin/players`                                                  | `FF_ADMIN_PAGE_PLAYERS`    |  —   |            —            |  ✅   |          🎯          |
| New player                     | `/admin/players/new`                                              | `FF_ADMIN_PAGE_NEW_PLAYER` |  —   |            —            |  ✅   |          🎯          |
| Connect accounts               | `/admin/connect`                                                  | `FF_ADMIN_PAGE_CONNECT`    |  —   |            —            |  ✅   |          🎯          |
| Users and access               | `/admin/users`                                                    | `FF_ADMIN_PAGE_USERS`      |  ✅  |            —            |  ✅   | 🎯 карточка; роли ❓ |
| Comments                       | `/admin/comments`                                                 | `FF_ADMIN_PAGE_COMMENTS`   |  ✅  |           ✅            |  ✅   |          ✅          |
| Photo and video                | `/admin/media`                                                    | `FF_ADMIN_PAGE_MEDIA`      |  ✅  |            —            |  ✅   |          ❓          |
| Server (S9.3)                  | `/admin/server`                                                   | `FF_ADMIN_PAGE_SERVER`     |  ✅  |            —            |  ✅   |          —           |
| Visits (S9.4)                  | `/admin/visits`                                                   | `FF_ADMIN_PAGE_VISITS`     |  ✅  |            —            |  ✅   |          —           |
| Releases (технические заметки) | `/admin/releases`                                                 | `FF_ADMIN_PAGE_RELEASES`   |  —   |            —            |  ✅   |          ❓          |

`GUEST` и `USER` в админку не попадают: гость уходит на вход, `USER` — на список матчей.

**Что модератор видит на проде сейчас:** «Games on review», «Season games» и «Comments». Overview выключен флагом для всех, остальные страницы открыты только `ADMIN`. Без Overview `/admin` открывает «Games on review».

## Публичные страницы

Публичные страницы одинаковы для всех ролей. Разница в данных: гостю публичные маршруты игроков отдают имя, фамилию и аватар; скрытую фамилию видит только персонал ([S10.168](backlog/E10-product-features/S10.168.md)), остальное — `ADMIN` ([S8.10](backlog/E08-security-privacy/S8.10.md)). Профиль (`/profile`, `GET`/`PATCH /me`) доступен любому вошедшему. На проде из публичных страниц включена только Home, остальные `FF_PUBLIC_PAGE_*` выключены. Порядок включения описан в [ff-adoption.md](design/ff-adoption.md).

| Страница                                                  | GUEST | USER | MODERATOR | ADMIN |
| --------------------------------------------------------- | :---: | :--: | :-------: | :---: |
| Home, матчи, игроки, капитаны, сезоны, правила и т.д.     |  ✅   |  ✅  |    ✅     |  ✅   |
| Профиль `/profile`                                        |   —   |  ✅  |    ✅     |  ✅   |
| Заявка на доступ (под «Continue with Google»)             |  ✅   |  —   |     —     |   —   |
| Регистрация `/register` (S8.20, если `REGISTRATION_OPEN`) |  ✅   |  —   |     —     |   —   |
| Удалить свою учётную запись (`DELETE /me`, S8.20)         |   —   |  ✅  |    ✅     |   —   |
| Комментарий к матчу (`POST /comments`, S10.92)            |   —   |  ✅  |    ✅     |  ✅   |

## Действия на сервере (API)

| Действие                                                                | Маршрут                                                                                            | MODERATOR | ADMIN |       Цель для MODERATOR        |
| ----------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- | :-------: | :---: | :-----------------------------: |
| Видеть черновики матчей                                                 | `GET /games` (со статусами)                                                                        |    ✅     |  ✅   |               ✅                |
| Учесть черновики в статистике и в списке Games (предпросмотр)           | `GET /stats/players?drafts=1`, `GET /games?drafts=1`                                               |    ✅     |  ✅   |               ✅                |
| Создать и править матч                                                  | `POST /games`, `PATCH`/`PUT /games/:id`                                                            |     —     |  ✅   |               🎯                |
| Блокировка матча на время правки                                        | `POST`/`DELETE /games/:id/lock`                                                                    |     —     |  ✅   |               🎯                |
| Дополнения опубликованного матча (S10.226)                              | `PATCH /games/:id/additions`                                                                       |     —     |  ✅   |               🎯                |
| Чек-лист матча: пункт, ответ, закрыть своё (чужое — `ADMIN` с причиной) | `POST /games/:id/todos`, `POST /games/:id/todos/:todoId/replies`, `PATCH /games/:id/todos/:todoId` |    ✅     |  ✅   |               🎯                |
| Болельщики: кандидаты и записать нового (S10.141)                       | `GET /users/fan-options`, `POST /users/fans`                                                       |     —     |  ✅   |               🎯                |
| Лучшие болельщики за карьеру или сезон (S10.141; публично, и гостю)     | `GET /users/top-fans`                                                                              |    ✅     |  ✅   |               ✅                |
| История версий матча и что изменилось (S10.158)                         | `GET /games/:id/history`                                                                           |    ✅     |  ✅   |               ✅                |
| Подтвердить матч / снять своё подтверждение                             | `POST`/`DELETE /games/:id/confirm`                                                                 |    ✅     |  ✅   |               ✅                |
| Отозвать публикацию                                                     | `POST /games/:id/revoke`                                                                           |     —     |  ✅   |               ❓                |
| Пропущенные субботы                                                     | `GET /games/missing`                                                                               |     —     |  ✅   |               🎯                |
| Очередь старых матчей: итоги и недели (S10.40)                          | `GET /games/queue`, `GET /games/queue/weeks`                                                       |     —     |  ✅   |               🎯                |
| Матчи, удалённые раньше: список, вернуть (удалить нельзя, S10.156)      | `GET /games/deleted`, `POST /games/:id/restore`                                                    |     —     |  ✅   |               ❓                |
| Создать и править игрока                                                | `POST /players`, `PATCH /players/:id`                                                              |     —     |  ✅   |               🎯                |
| Перевести в архив и обезличить игрока                                   | `DELETE /players/:id`, `POST …/anonymize`                                                          |     —     |  ✅   |               ❓                |
| Пересчёт статистики                                                     | `POST /players/recalculations[/full]`                                                              |     —     |  ✅   |               ❓                |
| Список пользователей, карточка, правка имени и адреса                   | `GET /users`, `GET`/`PATCH /users/:id`                                                             |     —     |  ✅   |               🎯                |
| Выдать и снять роли                                                     | `PATCH /users/:id/roles`                                                                           |     —     |  ✅   | ❓ (по иерархии: только `USER`) |
| Блокировать и разблокировать, отвязать Google                           | `POST /users/:id/block`, `/unblock`, `DELETE …/google`                                             |     —     |  ✅   |               ❓                |
| Состояние «в архиве» и «умер», вернуть (S8.32; порог закреплён)         | `PUT /users/:id/state`                                                                             |     —     |  ✅   |                —                |
| Заявки на доступ: список, одобрить, отклонить                           | `/access-requests/*`                                                                               |     —     |  ✅   |               ❓                |
| «Это я»: очередь, подтвердить, отклонить, связать без заявки (S10.91)   | `GET /claims`, `POST /claims/:id/approve`, `/reject`, `POST /users/:id/player`                     |     —     |  ✅   |               🎯                |
| «Это я»: своя заявка, отмена (S10.91)                                   | `POST /claims`, `GET /claims/mine`, `POST /claims/:id/cancel`                                      | ✅ (свою) |  ✅   |               ✅                |
| Ссылки-приглашения игроку                                               | `/auth/invitations*`                                                                               |     —     |  ✅   |               🎯                |
| Очередь комментариев, проверить, удалить                                | `GET /comments/queue`, `PATCH`/`DELETE /comments/:id`                                              |    ✅     |  ✅   |               ✅                |
| Фото и видео: загрузить, подписать, удалить, скачать оригинал           | `POST`/`PATCH`/`DELETE /media`, `GET /media/:id/original`                                          |     —     |  ✅   |               ❓                |
| Теги: создать, изменить, слить, удалить, поставить (S14.2)              | `POST`/`PATCH`/`DELETE /tags`, `PUT /games/:id/tags`, `PUT /players/:id/tags`                      |     —     |  ✅   |               ✅                |
| Проверка файлов фото (S15.12)                                           | `POST /media/check`                                                                                |     —     |  ✅   |                —                |
| Загрузка сервера (S9.3)                                                 | `GET /server/status`, `GET /server/history`                                                        |     —     |  ✅   |                —                |
| Статистика посещений (S9.4); само посещение отправляет и гость          | `GET /visits`; `POST /visits`                                                                      |     —     |  ✅   |                —                |
| Фото игрока (S15.4)                                                     | `POST`/`DELETE /players/:id/photo`                                                                 |     —     |  ✅   |               🎯                |
| Свой аватар (S15.4)                                                     | `POST`/`DELETE /me/avatar`, `POST /me/avatar/google`                                               | ✅ (свой) |  ✅   |               ✅                |
| Свой день рождения и кому его показать (S10.180)                        | `GET`/`PUT /me/birthday`                                                                           | ✅ (свой) |  ✅   |               ✅                |
| Скрыть или открыть свою фамилию (S10.168)                               | `PUT /me/surname`                                                                                  | ✅ (свой) |  ✅   |               ✅                |
| Скрыть или показать свой ник (S10.218)                                  | `PUT /me/nickname`                                                                                 | ✅ (свой) |  ✅   |               ✅                |
| Команды                                                                 | `POST /teams`                                                                                      |     —     |  ✅   |               ❓                |
| Журнал действий                                                         | `GET /audit`                                                                                       |     —     |  ✅   |               ❓                |
| Роли в базе, миграции                                                   | `POST /roles`, `/migrations/*`                                                                     |     —     |  ✅   |      — (остаётся `ADMIN`)       |

## Решение

Опрос владельца 17.12.2026 ([ADR 0030](adr/0030-permissions-as-data-and-role-feature-flags.md)): четыре роли лестницей — `ADMIN` (Администратор) > `EDITOR` (Редактор, вносит данные лиги) > `MODERATOR` (Модератор, проверяет) > `USER` (Участник). У человека одна роль, у каждого действия порог «доступно с роли». Нынешние модераторы становятся Редакторами (миграция `promote-moderators-to-editor`). Порядок: Редактор и пороги в коде — [S8.25](backlog/E08-security-privacy/S8.25.md), редактор профиля — [S10.96](backlog/E10-product-features/S10.96.md), пороги в базе и страница прав — [S8.28](backlog/E08-security-privacy/S8.28.md), флаги по ролям — [S8.29](backlog/E08-security-privacy/S8.29.md). Колонки 🎯 и ❓ выше показывают, как это решалось; итог — таблица ниже.

## Умолчания: с какой роли доступно действие

| Действие                                                                                     | С роли                     |
| -------------------------------------------------------------------------------------------- | -------------------------- |
| Overview админки, Games on review, Season games                                              | `MODERATOR`                |
| Подтвердить и снять своё подтверждение, отозвать публикацию                                  | `MODERATOR`                |
| Комментарии: очередь, проверка, удаление                                                     | `MODERATOR`                |
| Фото и видео                                                                                 | `MODERATOR`                |
| Выдать роль и блокировать (только тех, кто ниже, и только роль ниже своей)                   | `MODERATOR`                |
| Участники турнира капитанов сезона (`PUT`/`DELETE /players/:id/tournament/:season`, S10.138) | `MODERATOR`                |
| Закрыть сезон и открыть снова, дела закрытия (`/seasons/:season/closing…`, S10.140)          | `ADMIN`                    |
| Какой сезон ждёт закрытия (`GET /seasons/closing`, S10.140)                                  | `MODERATOR`                |
| Мастер: создать и править матч, аренда правки                                                | `EDITOR`                   |
| Вернуть матч, удалённый раньше; корзина                                                      | `EDITOR`                   |
| Missing games, Process games, расписание                                                     | `EDITOR`                   |
| Игроки: создать и править, ссылки-приглашения                                                | `EDITOR`                   |
| Учётные записи: список, карточка, адрес Google                                               | `EDITOR`                   |
| Заявки на доступ: одобрить и отклонить                                                       | `EDITOR`                   |
| «Это я»: подтвердить, отклонить, связать без заявки (`claims.answer`)                        | `EDITOR`                   |
| Команды                                                                                      | `EDITOR`                   |
| Удалить и обезличить игрока, пересчёт статистики, отвязать Google                            | `ADMIN`                    |
| Журнал действий                                                                              | `ADMIN`                    |
| Страница прав и флаги, роли в базе, миграции                                                 | `ADMIN`, порог не меняется |

Это умолчания каталога `PERMISSIONS` ([S8.28](backlog/E08-security-privacy/S8.28.md)): у каждой строки свой ключ действия, сдвинуть порог можно на странице «Roles and permissions» без релиза; сервер проверяет `@Can(key)`, клиент прячет по `can(key)`. Читать список и карточку учётных записей Модератор может (иначе не выдать роль и не заблокировать), править карточку — с Редактора.

Действия с чужой учётной записью разрешены только над тем, кто ниже по рангу; свой адрес, свою блокировку и отвязку своего Google не делает никто (сделано 17.12.2026). Правила матча одни для всех: один человек правит матч одновременно, публикуют двое разных людей.
