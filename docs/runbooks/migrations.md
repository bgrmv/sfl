# Миграции данных

Миграции данных — маршруты `POST /rest/migrations/*` (только `ADMIN`). Прод-базу трогает только владелец ([AGENT.md](../../AGENT.md), «Запреты»). Перед применением на проде сделай [бэкап](mongo-backup.md).

## Правила

- Сухой прогон по умолчанию: без `{"apply": true}` ничего не пишется, отчёт показывает, что изменилось бы.
- Идемпотентны: повторный запуск ничего не меняет.
- После **применённого** запуска сервер записывает строку в коллекцию `migrations`. Состояние окружения читается из неё: `GET /rest/migrations/status` (ADMIN).
- Таблица ниже — копия для людей и git; если она расходится с `GET /migrations/status`, прав статус.
- Добавляешь миграцию: строка в `KNOWN_MIGRATIONS` ([migration-record.schema.ts](../../server-nest/src/entities/migrations/migration-record.schema.ts)), строка в таблицу ниже, тест (сухой прогон, применение, идемпотентность, права в `test/api/access.test.ts`), спецификация области в [docs/specs](../specs/README.md).

## Порядок для выката S10.88 (позиции)

1. Бэкап прода (`pnpm backup:prod`).
2. Выкат кода (образ с S10.88).
3. Сразу: `POST /rest/migrations/migrate-positions` с `{}` (сухой прогон), сверить счётчики `players`, `games`, `statisticRows`.
4. `POST /rest/migrations/migrate-positions` с `{"apply": true}`.
5. `POST /rest/migrations/recalculate-games` с `{}`, затем с `{"apply": true}`: в метаданных матчей появится `hasPositionDetail`; в отчёте `skipped` должен быть пуст или объясним.
6. `GET /rest/migrations/status`: `migrate-positions` — `applied: true`. Обнови таблицу ниже.

Между шагами 2 и 4 старые строки с `FRWD` не проходят проверку схем: держи окно коротким ([спецификация позиций](../specs/positions.md), пробел 2).

## Состояние

Колонка «prod» заполняет владелец после запуска (дата, кто). «?» значит, что до журнала это не записывали: проверь по данным или отметь вручную.

| Миграция                       | Вид         | История                                                                           | dev (локально) | prod |
| ------------------------------ | ----------- | --------------------------------------------------------------------------------- | -------------- | ---- |
| `convert-players-user-to-uuid` | однократная | S3                                                                                | в `db:adapt`   | ?    |
| `recalculate-games`            | повторяемая | [S3.14](../backlog/E03-architecture/S3.14.md)                                     | в `db:adapt`   | ?    |
| `revoke-legacy-passwords`      | однократная | [S8.7](../backlog/E08-security-privacy/S8.7.md)                                   | не нужна       | ?    |
| `migrate-positions`            | однократная | [S10.88](../backlog/E10-product-features/S10.88.md)                               | в `db:adapt`   | нет  |
| `set-game-author`              | однократная | [S10.89](../backlog/E10-product-features/S10.89.md)                               | в `db:adapt`   | нет  |
| `rename-football-terms`        | однократная | S10.87 (`passes`, `goalsByLeg`, `goalsByAuto`, `isTransfer` → футбольные термины) | в `db:adapt`   | нет  |
