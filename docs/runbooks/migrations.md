# Миграции данных

Миграции данных — маршруты `POST /rest/migrations/*` (только `ADMIN`). Прод-базу трогает только владелец ([AGENT.md](../../AGENT.md), «Запреты»). Перед применением на проде сделай [бэкап](mongo-backup.md).

## Правила

- Сухой прогон по умолчанию: без `{"apply": true}` ничего не пишется, отчёт показывает, что изменилось бы.
- Идемпотентны: повторный запуск ничего не меняет.
- После **применённого** запуска сервер записывает строку в коллекцию `migrations`. Состояние окружения читается из неё: `GET /rest/migrations/status` (ADMIN).
- Таблица ниже — копия для людей и git; если она расходится с `GET /migrations/status`, прав статус.
- Добавляешь миграцию: строка в `KNOWN_MIGRATIONS` ([migration-record.schema.ts](../../server-nest/src/entities/migrations/migration-record.schema.ts)), строка в таблицу ниже, тест (сухой прогон, применение, идемпотентность, права в `test/api/access.test.ts`), спецификация области в [docs/specs](../specs/README.md).

## Порядок выката

Ближайший выкат несёт четыре однократные миграции: S8.19 (вход только через Google), S10.87 (футбольные термины), S10.88 (позиции), S10.89 (автор игры). Маршруты миграций есть только в новом коде, поэтому все они запускаются **после** выката, подряд, одним окном: до шагов 5–9 старые строки (`FRWD`, `passes` и др.) не проходят проверку схем и не видны в статистике, а индекс `email_1` не разреженный.

1. Бэкап прода (`pnpm backup:prod`, [runbook](mongo-backup.md)).
2. У администратора должен быть настоящий адрес Google. Если в прод-базе выдуманный, впишите свой: `node .devcontainer/set-admin-email.cjs` ([deploy runbook](deploy-github-mvps.md), «Первый администратор»).
3. Выкат кода. Вход по паролю пропадает сразу.
4. Войдите «Continue with Google» под адресом администратора: миграциям нужен токен ADMIN. Откройте `GET /rest/migrations/status`. Если `convert-players-user-to-uuid` не отмечена и в `players.user` есть строки, сначала она: сухой прогон, затем `{"apply": true}` (привязка по адресу и слияние учётных записей ищут игрока по UUID).
5. `POST /rest/migrations/drop-passwords-and-emails`: `{}` (сухой прогон; `adminsWithAccess` не меньше 1, сверьте `passwords` и `emails`), затем `{"apply": true}`. Без админа с адресом или `sub` сервер ответит 400 и ничего не изменит. Трогает только `users`.
6. `POST /rest/migrations/rename-football-terms`: `{}`, затем `{"apply": true}`.
7. `POST /rest/migrations/migrate-positions`: `{}` (сверьте `players`, `games`, `statisticRows`), затем `{"apply": true}`.
8. `POST /rest/migrations/set-game-author`: `{}`, затем `{"apply": true}`.
9. `POST /rest/migrations/recalculate-games`: `{}`, затем `{"apply": true}`. **Один раз и последней**: пересчёт читает данные, которые меняют шаги 6 и 7. В отчёте `skipped` должен быть пуст или объясним; в метаданных матчей появится `hasPositionDetail`.
10. `GET /rest/migrations/status`: все пять `applied: true`. Заполните колонку prod в таблице ниже. Впишите игрокам их адреса Google в админке.

Шаги 5, 6–7 и 8 трогают разные данные, их взаимный порядок не важен; важно, что шаг 9 идёт после 6 и 7. Отказ на любом шаге: остановитесь, данные следующих шагов не тронуты; при порче — восстановление из бэкапа шага 1.

## Роли иерархии (S8.24)

После выката S8.24: войдите админом, `POST /rest/migrations/ensure-roles` с `{}` (в `missing` на проде ожидается `MODERATOR`), затем `{"apply": true}`. До неё выдача роли `MODERATOR` отвечает 500 с текстом «run the migration ensure-roles» и ничего не меняет. Повторяемая: запускать можно в любой момент, существующие роли и их `_id` не трогаются.

## Редактор (S8.25)

После выката S8.25, войдя админом:

1. `POST /rest/migrations/ensure-roles` с `{"apply": true}`: в `created` ожидается `EDITOR`.
2. `POST /rest/migrations/promote-moderators-to-editor` с `{}`: в `people` — те, чья старшая роль `MODERATOR`. Сверьте список.
3. То же с `{"apply": true}`: они становятся `EDITOR`, их сессии завершаются, после входа заново им открыто всё, что раньше давал `ADMIN` для данных лиги.

Однократная: второй прогон находит пустой список. Если кого-то нужно оставить Модератором, после неё понизьте его в «Users and access».

## Выкат 16.12.2026 (S8.19, S10.87–S10.89)

Пройден по разделу «Порядок выката». Бэкап `prod-2026-12-16-1106` проверен (`backup:verify`, 12 коллекций), репетиция на копии (`db:pull-prod`) дала те же числа, что прод:

- `drop-passwords-and-emails`: 233 хеша пароля и 231 адрес удалены, у двух админов адрес остался, индекс `email_1` разреженный;
- `rename-football-terms`: 16 матчей, 352 строки статистики;
- `migrate-positions`: 9 матчей, 46 строк;
- `set-game-author`: 1 матч;
- `recalculate-games`: 16 матчей, 58 игроков, `skipped` и `failedBatches` пусты;
- `convert-players-user-to-uuid` не запускалась: строк `players.user` старого вида на проде нет.

## Состояние

Колонка «prod» заполняет владелец после запуска (дата, кто). «?» значит, что до журнала это не записывали: проверь по данным или отметь вручную.

| Миграция                       | Вид         | История                                                                                                                             | dev (локально) | prod                                |
| ------------------------------ | ----------- | ----------------------------------------------------------------------------------------------------------------------------------- | -------------- | ----------------------------------- |
| `convert-players-user-to-uuid` | однократная | S3                                                                                                                                  | в `db:adapt`   | не нужна: 0 строк (16.12.2026)      |
| `recalculate-games`            | повторяемая | [S3.14](../backlog/E03-architecture/S3.14.md)                                                                                       | в `db:adapt`   | 16.12.2026, владелец                |
| `drop-passwords-and-emails`    | однократная | [S8.19](../backlog/E08-security-privacy/S8.19.md) (заменила `revoke-legacy-passwords`, S8.7)                                        | в `db:adapt`   | 16.12.2026, владелец                |
| `migrate-positions`            | однократная | [S10.88](../backlog/E10-product-features/S10.88.md)                                                                                 | в `db:adapt`   | 16.12.2026, владелец                |
| `set-game-author`              | однократная | [S10.89](../backlog/E10-product-features/S10.89.md)                                                                                 | в `db:adapt`   | 16.12.2026, владелец                |
| `rename-football-terms`        | однократная | [S10.87](../backlog/E10-product-features/S10.87.md) (`passes`, `goalsByLeg`, `goalsByAuto`, `isTransfer` → футбольные термины)      | в `db:adapt`   | 16.12.2026, владелец                |
| `ensure-roles`                 | повторяемая | [S8.24](../backlog/E08-security-privacy/S8.24.md) (роли иерархии в коллекции `roles`; на проде нет `MODERATOR`; с S8.25 и `EDITOR`) | нет            | 17.12.2026, владелец (без `EDITOR`) |
| `promote-moderators-to-editor` | однократная | [S8.25](../backlog/E08-security-privacy/S8.25.md) (Модераторы становятся Редакторами, их сессии завершаются)                        | нет            | —                                   |
