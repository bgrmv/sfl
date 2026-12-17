# Спецификация: роли и их иерархия

**Состояние:** частично · **Проверено:** 16.12.2026
**История:** [S8.24](../backlog/E08-security-privacy/S8.24.md), [S8.17](../backlog/E08-security-privacy/S8.17.md), [S8.9](../backlog/E08-security-privacy/S8.9.md) · **ADR:** [0029](../adr/0029-role-hierarchy-in-code.md), [0006](../adr/0006-server-roles-closed-by-default.md)

## Зачем

Владельцу нужно приглашать модераторов. Без иерархии `ADMIN` не проходил на маршруты модератора без явного перечисления, а роль, которой не было в базе, молча пропадала при сохранении (на проде не было `MODERATOR`).

## Как устроено

- Порядок: `ROLE_RANK` в [packages/domain/src/roles.ts](../../packages/domain/src/roles.ts): `ADMIN 3 > MODERATOR 2 > USER 1`; `rankOf`, `hasAtLeast`, `roleChangeRefusal`.
- Сервер: [roles.guard.ts](../../server-nest/src/shared/guards/roles.guard.ts) пускает роль не ниже требуемой; без `@Roles` — только `ADMIN`, `@Roles()` — любой вошедший. Выдача — `UsersService.setRoles` ([users.service.ts](../../server-nest/src/entities/users/users.service.ts)): `roleChangeRefusal` → 400, последний `ADMIN` → 400, роль без документа в `roles` → 500 с подсказкой.
- Маршрут выдачи ролей `PATCH /users/:id/roles` открыт только `ADMIN`. Приглашение `POST /users` (имя, фамилия, адрес Google, роль; учётная запись без игрока) проверяет роль тем же `roleChangeRefusal` ([S10.93](../backlog/E10-product-features/S10.93.md)); карточка — `GET`/`PATCH /users/:id`. Кнопки приглашения в админке нет ([S10.94](../backlog/E10-product-features/S10.94.md)): маршрут вызывает одобрение заявки на доступ.
- Клиент: `AuthService.isModerator`, `staffGuard` ([admin.guard.ts](../../client/src/app/admin.guard.ts)).

## Данные и миграции

`users.roles` — ссылки на документы `roles` (`name`, `description`). Повторяемая миграция `ensure-roles` создаёт недостающие `ADMIN`, `MODERATOR`, `USER`. Выполнена: dev — нет (seed создаёт все роли), prod — нет (ждёт выката S8.24), см. [runbook](../runbooks/migrations.md).

## Пробелы и проблемы

| №   | Что не так                                                      | Чем грозит                                         | Серьёзность | Что делать                                                                                  | Кто решает |
| --- | --------------------------------------------------------------- | -------------------------------------------------- | ----------- | ------------------------------------------------------------------------------------------- | ---------- |
| 1   | Нет роли, которая вносит данные лиги, не будучи Администратором | доверенному человеку дают `ADMIN` со всеми правами | средняя     | Редактор: [S8.25](../backlog/E08-security-privacy/S8.25.md), [спецификация](permissions.md) | агент      |
| 2   | `QA` и `TEST` остаются в `EnumRole` и в базе                    | путаница при выдаче, лишние строки в `roles`       | низкая      | [S6.9](../backlog/E06-data-migration/S6.9.md)                                               | агент      |

## Открытые вопросы

- Нет. Лестница решена 17.12.2026: `ADMIN > EDITOR > MODERATOR > USER`, у человека одна роль ([ADR 0030](../adr/0030-permissions-as-data-and-role-feature-flags.md)).

## Как проверить

- `pnpm --filter @sfl/domain test`, в `server-nest/`: `pnpm vitest run test/api/user-roles.test.ts test/api/access.test.ts test/api/migrations.ensure-roles.test.ts src/shared/guards`.
- Вручную: удалить `MODERATOR` из локальной `roles`, выдать роль в «Users and access» — ошибка; `POST /rest/migrations/ensure-roles` с `{"apply": true}` — выдача работает.

## История

- 16.12.2026: иерархия в коде, ошибка вместо потери роли, миграция `ensure-roles` (S8.24).
- 16.12.2026: приглашение по адресу Google и карточка учётной записи (S10.93).
- 17.12.2026: кнопка приглашения убрана, доступ — галочками и адресом в карточке (S10.94).
- 17.12.2026: лестница из четырёх ролей с Редактором вместо `MANAGER`, порог «доступно с роли», защита учётных записей от захвата (ADR 0030; S8.25, S8.28).
