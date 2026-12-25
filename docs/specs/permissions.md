# Спецификация: лестница ролей, права ролей и флаги функций по ролям

**Состояние:** в коде, не на проде (S8.29) · **Проверено:** 25.12.2026
**История:** [S8.25](../backlog/E08-security-privacy/S8.25.md), [S10.96](../backlog/E10-product-features/S10.96.md), [S8.28](../backlog/E08-security-privacy/S8.28.md), [S8.29](../backlog/E08-security-privacy/S8.29.md) · **ADR:** [0030](../adr/0030-permissions-as-data-and-role-feature-flags.md), [0037](../adr/0037-feature-audiences-over-release-defaults.md), [0029](../adr/0029-role-hierarchy-in-code.md), [0006](../adr/0006-server-roles-closed-by-default.md)

## Зачем

Владелец хочет понятную лестницу ролей и сам решать, с какой роли доступно каждое действие: мастер матча, пропущенные субботы, подтверждение, учётные записи. И видеть это на одной странице. Сейчас права зашиты в код в трёх местах, которые уже расходились, а каждое «пусть ещё…» требует релиза. Флаги одинаковы для всех ролей и меняются только деплоем.

Успех: Администратор выбирает для «Создать матч» порог «Модератор», и со следующего запроса модератор видит мастер, а сервер принимает его матч. Поднял порог — сервер отвечает 403, пункт меню исчезает. Флаг новой функции открывается на проде сначала Администратору, потом всем, без деплоя.

## Как устроено

**Сделано (17.12.2026):**

- Действия с чужой учётной записью (карточка и адрес Google, блокировка, разблокировка, отвязка Google) — только над тем, кто ниже по рангу; `ADMIN` — над любым. Свой адрес, свою блокировку и отвязку своего Google не делает никто. Правило `accountActionRefusal` в [roles.ts](../../packages/domain/src/roles.ts), проверка `UsersService.guardAccount` в [users.service.ts](../../server-nest/src/entities/users/users.service.ts), тест [users.account-guard.test.ts](../../server-nest/test/api/users.account-guard.test.ts).
- То же на путях к учётной записи через игрока (карточка игрока, ссылка, «Это я», связь без заявки, обезличивание, удаление): S13.1, [sign-in.md](sign-in.md).
- Роль назначают только тому, кто ниже, и только роль строго ниже своей (`roleChangeRefusal`, S8.24).
- Значок роли `sfl-role-badge` (старшая роль человека) и меню учётной записи под аватаром в шапке.

**Сегодня (S8.25, S10.96, S8.28 сделаны):**

- Роли `ADMIN > EDITOR > MODERATOR > USER` (`ROLE_RANK` в [`@sfl/domain`](../../packages/domain/src/roles.ts)), у человека одна роль (`PATCH /users/:id/roles` принимает `{ role }`).
- Каталог действий `PERMISSIONS` в [`@sfl/schemas`](../../packages/schemas/src/schemas.ts): ключ, название, порог по умолчанию, `fixed` для действий `ADMIN` (страница прав, роли, миграции). Пороги, которые сдвинул владелец, — коллекция `permissions`; недостающие ключи дописывает `ensure-permissions`, а до неё действуют умолчания каталога.
- Сервер: `@Can('key')` (несколько ключей — достаточно любого, S10.158) ([can.decorator.ts](../../server-nest/src/shared/decorators/can.decorator.ts)) в [roles.guard.ts](../../server-nest/src/shared/guards/roles.guard.ts); `PermissionsService` держит пороги в памяти и сбрасывает копию при сохранении. `@Roles()` без роли — любой вошедший, без декоратора — только `ADMIN`. Черновики матчей видит тот, кому открыт `games.confirm`, полную запись игрока — кому открыт `players.edit`.
- API: `GET /permissions`, `PATCH /permissions/:key` (`permissions.manage`, закреплённое отвечает 400), `GET /me/permissions` (любой вошедший). Изменение пишет журнал (`audit`).
- Клиент: `AuthService.can(key)` из `GET /me/permissions` при каждой смене пользователя; `permissionGuard(key)` на страницах ([admin.guard.ts](../../client/src/app/admin.guard.ts)), меню по `PAGE_ACCESS` ([admin-layout.ts](../../client/src/pages/admin/ui/admin-layout.ts)), кнопки мастера и отзыва, профиль учётной записи (`accountRights`). Страница «Roles and permissions» (`/admin/permissions`, флаг `FF_ADMIN_PERMISSIONS`, на проде выключен): у действия один выбор «Open from», сохранение сразу.
- Флаги `FF_*` (S8.29, S10.171, ADR 0038): каталог и стартовые значения — [features.ts](../../packages/schemas/src/features.ts), сами значения — коллекция `features`: `enabled`, `audience` (`ADMIN`…`EVERYONE`), `createdAt`, `changedAt`. Недостающие записи дописывает `FeaturesService` при старте. `GET /features` (публичный) отвечает `{ on, off }` для роли запроса, `GET /features/audiences` и `PATCH /features/:key` (`{ enabled?, audience? }`) — `permissions.manage`; `FF_ADMIN_PERMISSIONS` отвечает 400. Клиент: [feature-state.ts](../../client/src/shared/config/feature-state.ts), `AuthService.loadFeatures` спрашивает до первого экрана и при смене человека, `pageGuard` ждёт ответа. Страница «Feature flags» (`/admin/features`) — [admin-features.page.ts](../../client/src/pages/admin/ui/admin-features.page.ts); «давно активен» — `isLongActive` в `@sfl/domain`.

**Цель (ADR 0030):**

- Лестница `ADMIN > EDITOR > MODERATOR > USER`, у человека одна роль (S8.25, S10.96).
- Каталог действий `PERMISSIONS` с порогом «доступно с роли»; пороги в коллекции `permissions`, `@Can('key')` с кешем, закреплённые за `ADMIN` действия; `GET /me/permissions`, `can(key)` в клиенте; страница «Roles and permissions» (S8.28).
- Правила про конкретную запись — в `@sfl/domain`: аренда правки, публикация двумя разными людьми, «своё и чужое».
- Флаги с аудиторией в базе, публичный `GET /features`; флаг права не даёт (S8.29, сделано).
- Кто что может по умолчанию — [access-matrix.md](../access-matrix.md).

## Данные и миграции

| Что                            | dev                           | prod                              |
| ------------------------------ | ----------------------------- | --------------------------------- |
| Коллекция `permissions`        | есть (S8.28)                  | есть с 17.12.2026                 |
| Миграция `ensure-permissions`  | есть                          | 17.12.2026 и 25.12.2026, владелец |
| Коллекция `features` (S10.171) | есть, пишет сервер при старте | появится с выкатом                |

Состояние — `GET /rest/migrations/status` и [runbook](../runbooks/migrations.md).

## Пробелы и проблемы

| №   | Что не так                                                                                                               | Чем грозит                                                                           | Серьёзность | Что делать                                             | Кто решает |
| --- | ------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------ | ----------- | ------------------------------------------------------ | ---------- |
| 2   | Журнал хранит автора и шаблон маршрута, без того, над чьей записью действовали                                           | в «History» профиля видно, что делал человек, но не что делали с его учётной записью | низкая      | поле цели в `audit` (новая история)                    | агент      |
| 3   | Страницы без своего действия (Overview, «Games on review», «Season games», Releases) открываются по роли, а не по порогу | их не сдвинуть на странице прав                                                      | низкая      | завести действия, если владелец захочет их двигать     | владелец   |
| 4   | Открытая вкладка узнаёт о новой аудитории при продлении сессии или новом открытии сайта                                  | сдвинутый флаг виден другим не в ту же секунду                                       | низкая      | оставить: функции включают редко                       | агент      |
| 5   | Главная на проде пустая: все `FF_HOME_*` выключены                                                                       | гость, открыв сайт, видит только меню; сюда же уводит закрытая страница              | средняя     | включить блоки с настоящими данными                    | владелец   |
| 6   | Регистрация и политика о данных — разные флаги                                                                           | можно открыть регистрацию без страницы, с которой соглашаются                        | средняя     | до `REGISTRATION_OPEN=true` включить `FF_PAGE_PRIVACY` | владелец   |

## Открытые вопросы

- Нет: пороги по умолчанию решены в опросе владельца 17.12.2026 ([access-matrix.md](../access-matrix.md), «Умолчания»).

## Как проверить

- В `server-nest/`: `pnpm vitest run test/api/access. test/api/permissions.test.ts src/shared/guards`. В клиенте тесты меню и маршрутов: `pnpm exec ng test --watch=false`.
- Защита учётных записей: `pnpm vitest run test/api/users.account-guard.test.ts` в `server-nest/`, `pnpm --filter @sfl/domain test`.
- Вручную: поднять в «Roles and permissions» порог `games.create` до `ADMIN`. Под Редактором пункт «New game» исчезает, а `POST /rest/games` отвечает 403. Вернуть порог — снова работает без перезахода.
- Порог закреплённого действия (страница прав, роли, миграции) не меняется: выбор неактивен, `PATCH` отвечает 400.

- Флаги: `pnpm vitest run test/api/features.test.ts` в `server-nest/`. Вручную, на «Feature flags»: `FF_PAGE_TAGS` включён, «Admin only»: у Администратора в меню есть Tags, гостя `/tags` уводит на главную.

## История

- 25.12.2026: S10.171 — все флаги в базе, страница «Feature flags»: тогл, роли, время, метка «давно активен», подсказка и ссылка (ADR 0038).
- 25.12.2026: S10.170 — проверка всех флагов ([feature-flags.md](../design/feature-flags.md)): `PAGE_FLAGS`, `pageGuard`, `sflPage`, две проверки линтера.
- 25.12.2026: S8.29 — аудитория флагов в базе, `GET /features`, раздел «Feature flags» (ADR 0037).
- 17.12.2026: S10.91 — действие `claims.answer` (с Редактора): очередь «Это я» и связь с игроком без заявки. S8.20 — `DELETE /me` и регистрация без нового действия (`@Roles()` и `@Public()`).
- 17.12.2026: S8.28 — каталог `PERMISSIONS`, коллекция `permissions` и `ensure-permissions`, `@Can` с кешем, `GET /me/permissions` и `can(key)` в клиенте, страница «Roles and permissions».
- 17.12.2026: S10.96 — «Users and access» как список и профиль `/admin/users/:id`, одна роль в `PATCH /users/:id/roles`, миграция `keep-highest-role`, `GET /audit?userId=`.
- 17.12.2026: S8.25 — роль `EDITOR`, пороги по умолчанию на сервере и в клиенте, миграция `promote-moderators-to-editor`, матрица доступа по четырём ролям.
- 17.12.2026: спроектировано по опросу владельца: лестница из четырёх ролей с Редактором, порог вместо галочек, одна роль у человека (ADR 0030; S8.25, S10.96, S8.28, S8.29). Сделана защита учётных записей (`accountActionRefusal`), значок роли и меню под аватаром.
