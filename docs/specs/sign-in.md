# Спецификация: вход и учётные записи

**Состояние:** частично (код и миграция на проде; регистрация и заявки впереди) · **Проверено:** 16.12.2026
**История:** [S8.19](../backlog/E08-security-privacy/S8.19.md), [S8.13](../backlog/E08-security-privacy/S8.13.md), [S8.12](../backlog/E08-security-privacy/S8.12.md) · **ADR:** [0026](../adr/0026-google-only-sign-in-by-email-set-by-admin.md), [0021](../adr/0021-google-sign-in-by-redirect-and-invitation-link.md), [0012](../adr/0012-tokens-in-memory-and-httponly-cookie.md)

## Зачем

Лига закрытая, адресов игроков заранее нет, а адреса `@sfl.lv` в базе выдуманные. Пароли приходилось хранить, переводить на другой алгоритм и сбрасывать без почты. Цель: в базе нет паролей, кто войдёт, решает админ, игрок входит своим аккаунтом Google без писем и форм.

## Как устроено

- **Учётная запись** (`users`, [users.schema.ts](../../server-nest/src/entities/users/users.schema.ts)): имя, фамилия, аватар, роли, `email?` (адрес Google, который вписал админ, уникальный разреженный индекс, нижний регистр), `identities[]` (учётные записи сервисов входа: `provider`, `sub` и что сервис сказал о человеке при последнем входе, [identity.schema.ts](../../server-nest/src/entities/users/identity.schema.ts); уникальный индекс `provider` + `sub`), `tokenVersion`. Игрок ссылается на неё (`players.user`). Пароля нет.
- **Вход:** `GET /rest/auth/google/start[?invitation=<token>]` → Google → `GET /rest/auth/google/callback` → 302 на `/connected` с refresh-cookie ([google-auth.service.ts](../../server-nest/src/entities/auth/google-auth.service.ts), `userToSignIn`, `linkByEmail`). Поиск пользователя: по `sub`; по ссылке — игрок из ссылки; иначе по адресу без `sub`. Любой отказ ведёт на `/connect/failed`, причина пишется только в лог сервера.
- **Сессии:** access 15 минут в памяти клиента, refresh в cookie `HttpOnly` на `/rest/auth` ([auth.service.ts](../../server-nest/src/entities/auth/auth.service.ts), S8.12).
- **Админ:** вписывает и убирает адрес в форме игрока (`POST /players`, `PATCH /players/:id`, поле `user.email`, `null` убирает), видит `user.hasGoogle`, сбрасывает привязку (`DELETE /users/:id/google`, страница «Users and access»), создаёт ссылки (`POST /auth/invitations`).
- **Слияние** (S8.22, [merge-users.ts](../../server-nest/src/entities/users/merge-users.ts), `UsersService.merge`): `mergeUsers(from, into)` в одной транзакции переводит все ссылки на `from` (список `USER_REFERENCES`: игрок, журнал, авторство, редакторы и подтверждения игр, блокировка и отзыв публикации, ссылки-приглашения) на `into`, удаляет сессии `from`, объединяет `identities` и роли, заполняет пустые поля `into` из `from` и удаляет `from`. Отказ без изменений: у обоих учётная запись одного сервиса или у обоих игрок. Повтор после ухода `from` доводит оставшиеся ссылки и больше ничего не меняет. Тест [merge-users.coverage.test.ts](../../server-nest/src/entities/users/merge-users.coverage.test.ts) обходит все схемы и падает на поле со ссылкой на пользователя, которого нет в списке. Маршрута пока нет: его вызовет подтверждение заявки (S10.91).
- **Блокировка** (S8.21): `POST /users/:id/block` (`{ reason }`, 3–500 символов) и `POST /users/:id/unblock`, только `ADMIN`; в пользователе `blockedAt`, `blockedBy`, `blockReason` (наружу только в списке для админа как `blocked: { at, reason }`). Блокировка поднимает `tokenVersion` и удаляет сессии. Вход закрыт в одной точке: `AuthService.startSession` (Google, ссылка, dev-вход) отвечает 403, `refreshSession` — 401. Access-токен живёт до 15 минут без базы, поэтому `AuthGuard` на каждой записи (POST, PUT, PATCH, DELETE) с токеном проверяет блокировку и отвечает 403; чтение не проверяется, выход (`/auth/sign-out`) остаётся. Нельзя заблокировать себя и последнего незаблокированного администратора (400).
- **Профиль** (S10.90, [me.controller.ts](../../server-nest/src/entities/users/me.controller.ts)): `GET /me` — свои поля, `identities` без `sub` (`linkedAt`, `lastSignInAt`), связанный игрок (`id`, `nickname`, `number`) или `null`; `PATCH /me` (`profileInputSchema`) меняет только имя, фамилию и ник, остальные ключи тела отбрасываются. Ник `users.nickname` уникален без учёта регистра (индекс `nickname_unique`, коллация `strength: 2`), занятый — 409. Клиент: [profile.page.ts](../../client/src/pages/profile/ui/profile.page.ts), флаги `FF_PROFILE_ACCOUNT`, `FF_PROFILE_PLAYER`, `FF_PROFILE_SIGN_IN`.
- **Заявка на доступ** (S8.26, [access-requests.service.ts](../../server-nest/src/entities/users/access-requests.service.ts)): `POST /access-requests` открыт всем (лимит `sign-in-ip`), одна заявка на адрес, адрес существующей учётной записи не ставится в очередь при том же ответе; коллекция `access_requests`, TTL 30 дней, удаляется при решении. Админ: `GET /access-requests`, `POST /:id/approve` (`{ role }`, учётная запись как приглашение S10.93), `POST /:id/reject`.
- **Dev:** `POST /rest/auth/dev-sign-in` (`{}` или `{ userId }`), [dev-only.ts](../../server-nest/src/entities/auth/dev-only.ts); `DevAdminSeeder`.
- **Клиент:** [sign-in.component.ts](../../client/src/features/auth-sign-in/ui/sign-in/sign-in.component.ts) (ссылка на `google/start`, кнопка dev-входа при `environment.devSignIn`).

## Данные и миграции

- `drop-passwords-and-emails` (однократная, S8.19): разреженный индекс `email_1`; удаляет `password` и `passwordAlgorithm` у всех; удаляет `email` у всех, кроме пользователей с `googleSub` и ADMIN; приводит адреса к нижнему регистру; переносит `googleSub` (S8.13) в `identities` и удаляет индекс `googleSub_1`; поднимает `tokenVersion` у пользователей без Google, у которых был пароль. Если нет ADMIN с адресом или `sub`, отвечает 400. Выполнена: dev — в `db:adapt`, prod — 16.12.2026 (233 пароля, 231 адрес).
- Замещена `revoke-legacy-passwords` (S8.7): её маршрут и код удалены.

## Пробелы и проблемы

| №   | Что не так                                                                                                                                                  | Чем грозит                                                                                             | Серьёзность | Что делать                                                                                                                                         | Кто решает |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ | ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| 1   | Между выкатом и миграцией на проде индекс `email_1` не разреженный                                                                                          | Второй игрок без адреса не создаётся (409), а выдуманные адреса `@sfl.lv` формально участвуют во входе | закрыт      | **Закрыт 16.12.2026:** миграция выполнена на проде                                                                                                 | владелец   |
| 2   | После входа через Google клиент приходит на `/connected`, а не на страницу, с которой человека отправили на вход (`returnUrl` теряется)                     | Лишний клик после истёкшей сессии                                                                      | низкая      | Хранить `returnUrl` в `oauth_states` и возвращать на него                                                                                          | разработка |
| 3   | Опечатка админа в адресе пускает владельца чужого адреса                                                                                                    | Чужой человек войдёт под игроком                                                                       | средняя     | Сейчас защита только организационная: отметка «linked» и сброс привязки. Можно показывать игроку, под каким игроком он вошёл, с кнопкой «это не я» | владелец   |
| 4   | Нет регистрации гостей: аккаунт Google без игрока и без адреса не входит; с S8.26 человек может оставить заявку, но учётную запись создаёт админ вручную    | Болельщики и новички не могут комментировать от своего имени                                           | низкая      | [S8.20](../backlog/E08-security-privacy/S8.20.md)                                                                                                  | владелец   |
| 5   | Dev-вход как произвольный пользователь есть только через API (`userId`), в интерфейсе одна кнопка «первый админ»                                            | Проверка ролей модератора и игрока локально неудобна                                                   | низкая      | Список пользователей рядом с кнопкой в dev                                                                                                         | разработка |
| 6   | Тест полноты слияния не видит поля внутри полей типа Object (`games.lock`, `games.revoked`): их ссылки записаны в `USER_REFERENCES` вручную с `mixed: true` | Новая ссылка внутри такого поля потеряется при слиянии незаметно                                       | низкая      | Объявлять вложенные поля схемой, а не `type: Object`                                                                                               | разработка |

## Открытые вопросы

- Гости: нужны ли, и что им можно (см. пробел 4).
- Видит ли игрок в профиле адрес, который вписал админ, до первого входа.

## Как проверить

- `cd server-nest && pnpm vitest run test/api/google-signin.test.ts test/api/dev-admin.test.ts test/api/migrations.drop-passwords-and-emails.test.ts test/api/access.test.ts test/api/users.merge.test.ts test/api/users.block.test.ts test/api/me.test.ts src/entities/users/merge-users.coverage.test.ts`
- Локально: `pnpm seed:dev`, `pnpm dev`, «Dev sign-in». Живой вход через Google — только с ключами `GOOGLE_*` в `server-nest/.env`: впишите свой адрес игроку, нажмите «Continue with Google».

## История

- 14.12.2026: вход только через Google, адрес от админа, пароли удалены (S8.19).
- 14.12.2026: принята открытая регистрация, заявки «Это я», слияние учётных записей и блокировка ([ADR 0027](../adr/0027-open-registration-and-player-claims.md)); истории S8.20–S8.22, S10.90–S10.92, пока не сделаны.
- 16.12.2026: функция слияния учётных записей и тест полноты ссылок (S8.22).
- 16.12.2026: блокировка пользователя (S8.21).
- 16.12.2026: профиль пользователя `GET/PATCH /me` (S10.90).
- 16.12.2026: выкат на прод, миграция `drop-passwords-and-emails` выполнена.
- 16.12.2026: приглашение по адресу (S10.93) и заявка на доступ со страницы входа (S8.26).
