# AGENT.md — правила проекта SFL

Один файл для всех ИИ-агентов (Claude Code, Copilot и др.). Подробности — по ссылкам, здесь только то, что нужно, чтобы начать работу.

## Проект

SFL — приложение для любительской футбольной лиги: Angular SPA + NestJS API + MongoDB. Архитектура: [Project_Architecture_Blueprint.md](docs/Project_Architecture_Blueprint.md). Стек, методологии (FSD, CQRS) и обязанности: [docs/PROJECT.md](docs/PROJECT.md). Применённые skills: [docs/skills.md](docs/skills.md). План работ: [docs/backlog/README.md](docs/backlog/README.md). Архитектурные решения и причины: [docs/adr/](docs/adr/README.md). Язык и правила лиги (матч, трансфер, система счёта, MVP): [GLOSSARY.md](GLOSSARY.md); меняешь правило расчёта — сначала обнови его там.

| Папка                          | Что это                                                                                                          |
| ------------------------------ | ---------------------------------------------------------------------------------------------------------------- |
| `client/`                      | Angular SPA (слои FSD: `app`, `pages`, `features`, `entities`, `shared`)                                         |
| `server-nest/`                 | основной API: NestJS, Mongoose                                                                                   |
| `packages/`                    | общие пакеты workspace: `@sfl/schemas` (enum и DTO API), `@sfl/domain` (чистый расчёт метаданных матча и игрока) |
| `docs/backlog/`                | истории по эпикам `E00`–`E15`, статусы в `README.md`                                                             |
| `docs/SERVER-TODO.md`          | дела владельца на проде, см. «Дела на сервере»                                                                   |
| `docs/specs/`                  | спецификации изменений: зачем, как устроено, пробелы и проблемы ([README](docs/specs/README.md))                 |
| `.devcontainer/`               | dev-container с Node 22, pnpm и MongoDB 7 ([README](README.md))                                                  |
| `_backups/`, `_dumps/`, `ssl/` | данные и сертификаты, см. «Запреты»                                                                              |

Деплой: `Dockerfile` (один образ SPA + API), `docker-compose.yml` (окружение на VPS), `infra/edge/` и `deploy/caddy/` (Caddy), `.github/workflows/deploy*.yml`; порядок — [runbook](docs/runbooks/deploy-github-mvps.md). `GET /rest/version` — health-check.

## Окружение

Работаем в dev-container; Node.js и MongoDB на хосте не нужны. Пакетный менеджер — **pnpm** (через corepack). База: `mongodb://mongodb:27017`, БД `sfl` (`server-nest/.env`, значения dev-only). Изменили настройки контейнера — см. раздел «Rebuild» в [docs/development.md](docs/development.md#rebuild).

## Команды

**Общие пакеты (`packages/*`) читаются клиентом и сервером из `dist/`: `pnpm build:packages` из корня их собирает; `pnpm check` и скрипты `dev`, `build`, `test` делают это сами.** Меняешь форму API — меняй её в `@sfl/schemas`, а не в клиенте и сервере по отдельности; меняешь расчёт статистики — в `@sfl/domain` (чистый TypeScript, без `@nestjs/*`, `mongoose`, `@angular/*`: проверяет `packages/domain/src/purity.test.ts`) ([ADR 0009](docs/adr/0009-pnpm-workspace-separate-lockfiles.md)).

**Перед коммитом запускай из корня `pnpm check`** ([scripts/check.mjs](scripts/check.mjs), ~1 минута): lint без `--fix`, типы, тесты и prod-сборка обоих пакетов, падает на первой ошибке. Флаги: `--all` (сводка по всем шагам), `--skip=<шаг,...>`, `--only=client|server|<шаг>`, `--include-known`. Первый шаг `deps:lockfile` сверяет lockfile-ы с `package.json`, как `--frozen-lockfile` в CI; тот же `pnpm check` и сборку образа CI запускает на каждый PR в `main` (`.github/workflows/ci.yml`). Зависимости меняй только `pnpm add | remove | update`, после обновления запусти `pnpm overrides:report` ([development.md](docs/development.md#pnpm-overrides)). В `pnpm check` входят также `pnpm audit --audit-level high` (нужна сеть) и gitleaks по дереву и истории (`.gitleaks.toml`, исключения только с причиной; в старом контейнере: `bash .devcontainer/install-gitleaks.sh`). Шаги, которые падают по известным причинам, пропускаются с выводом причины; список — константа `KNOWN` в скрипте (сейчас пуст, [S8.23](docs/backlog/E08-security-privacy/S8.23.md)).

Адрес API клиента задают `APP_ENV` и `API_URL` при сборке ([docs/development.md](docs/development.md), «Окружения клиента»); `client/src/environments/api-url.generated.ts` и `build-info.generated.ts` (версия из корневого `package.json`, коммит, дата; [ADR 0022](docs/adr/0022-semver-release-version-and-markdown-release-notes.md)) и `releases.generated.ts` вместе с `assets/releases.xml` (RSS; адрес сайта — `SITE_URL`) из `docs/releases` создаёт `client/scripts/set-env.mjs`, их не коммитят; клиент читает версию через `@shared/config/build-info`, не из своего `package.json`.

Из корня: `pnpm dev` запускает клиент и сервер вместе, `pnpm dev:client` и `pnpm dev:server` по отдельности, `PROD_URL=https://… pnpm dev:client:prod-data` — только клиент на прод-API, только чтение ([development.md](docs/development.md#локальный-клиент-на-прод-бэкенде-только-чтение)). `pnpm seed:dev` пересоздаёт локальную базу одинаковыми тестовыми данными лиги (3 сезона, 48 игроков; только localhost, [docs/development.md](docs/development.md#тестовые-данные-seeddev)). `pnpm db:pull-prod` кладёт в локальную базу обезличенную копию прода (запускает только владелец, [docs/development.md](docs/development.md#работа-с-копией-прод-данных-dbpull-prod)), `pnpm --filter ./server-nest run db:audit` проверяет её качество (S4.4), `pnpm forecast:calibrate` считает по ней масштаб прогноза ([spec](docs/specs/forecast.md)). Остальные команды запускай из папки пакета; в обоих пакетах запуск называется `pnpm dev` (`start:dev` в сервере остался псевдонимом).

| Действие      | `client/`                                                                                              | `server-nest/`                                              |
| ------------- | ------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------- |
| Установка     | `pnpm install` из корня ставит всё (workspace)                                                         | то же                                                       |
| Запуск        | `pnpm dev` (https, порт 4200, слушает `0.0.0.0`)                                                       | `pnpm dev` (порт 3001)                                      |
| Линт          | `pnpm lint`                                                                                            | `pnpm lint` (с `--fix`)                                     |
| Типы и сборка | `pnpm build`                                                                                           | `pnpm build`                                                |
| Тесты         | `pnpm test` (Vitest через `ng test`, браузер не нужен); один прогон: `pnpm exec ng test --watch=false` | `pnpm test` (vitest, watch); один прогон: `pnpm vitest run` |
| Prod-сборка   | `pnpm build:prod`                                                                                      | `pnpm build`                                                |

## Соглашения

- **Качество и стандарты.** Решай по лучшим практикам и стандартам высокого качества: официальные руководства фреймворков, RFC, OpenAPI, OWASP, WCAG. Не изобретай своё, когда есть принятый стандарт. Отступаешь от стандарта — запиши причину в ADR или в историю.
- **Порядок работы: тесты → домен → локальное** ([ADR 0013](docs/adr/0013-tests-first-then-domain-then-local.md)). Сначала тест на поведение, потом правило лиги в чистом TypeScript (`packages/domain`, термины из GLOSSARY.md), потом сторы, контроллеры, компоненты и стили. Код без теста на новое поведение не принимается.
- Дизайн: тема «Табло» на токенах `--sfl-*` и UI-kit `shared/ui/kit`, каждый блок, пункт меню и страница включаются флагом `FF_<ИМЯ>` в `client/src/environments/` (dev — `features.dev.ts`, prod — `environment.prod.ts`; каталог `shared/config/feature-catalog.ts`, `dummy: true` — данные выдуманы; подробности — [docs/design/theme.md](docs/design/theme.md)), размеры и шрифты только из токенов, систему счёта выбирают переключателем у таблицы (`sfl-system-switch`, выбор в `RatingSystemStore`; до S26/27 только Ancient), см. [docs/design/theme.md](docs/design/theme.md). Основная тема **тёмная**; светлую не делаем до [S10.50](docs/backlog/E10-product-features/S10.50.md) (самая последняя), новые экраны проверяем только в тёмной.
- Клиент: слои FSD, импорты только «вниз» (`pages` → `features` → `entities` → `shared`), слой `widgets` не используем, слайс импортируется только через `index.ts` (проверяет ESLint), структуру слайсов проверяет Steiger (`client:fsd` в `pnpm check`), решения — [ADR 0016](docs/adr/0016-client-fsd-layers-and-cross-imports.md). Состояние — `@ngrx/signals`.
- Права: роли и что они могут — [docs/roles.md](docs/roles.md); новый серверный маршрут по умолчанию доступен только `ADMIN`; открыть его можно `@Public()` или `@Roles(...)`, и тогда нужна строка в матрице `test/helpers/access-matrix.ts` (проверки — `test/api/access*.test.ts`) ([docs/PROJECT.md](docs/PROJECT.md), раздел 5.1).
- Контракт API: описание OpenAPI выводится из схем `@sfl/schemas` ([ADR 0018](docs/adr/0018-openapi-from-zod-schemas.md)) и закоммичено как `server-nest/openapi.json`; изменил маршрут, тело или схему: `UPDATE_OPENAPI=1 pnpm vitest run test/api/openapi.test.ts` в `server-nest/`, посмотри diff.
- Ошибки API: бросай исключения Nest **экземплярами** (`throw new NotFoundException()`), не глотай ошибки в сервисах; формат ответа задаёт глобальный фильтр ([docs/PROJECT.md](docs/PROJECT.md), раздел 5.2).
- **Свежая копия прода в начале нового чата.** Первым делом спроси владельца: «Обновить копию прод-данных в dev (`pnpm db:pull-prod`)?» Сам не запускай и ключ не проси: команду выполняет владелец (скрипт сам спрашивает у него пароль Atlas, пароль не сохраняется; нужен временный IP в Atlas). Если согласен, дай шаги из [development.md](docs/development.md#работа-с-копией-прод-данных-dbpull-prod) и разбери отчёт `db:adapt` (`invalid`, `skipped`, стабильность). Не нужно: задача не про данные или копия сделана сегодня. Копия живёт в локальной `sfl`, `pnpm seed:dev` её заменит.
- Бэкап прод-базы делает владелец сам (`pnpm db:backup-prod`, доступ скрипт спрашивает сам, пароль не сохраняется), агент прод не трогает: [runbook](docs/runbooks/mongo-backup.md); фото копируются отдельно, [media-backup](docs/runbooks/media-backup.md). `pnpm dev` лишь предупреждает, если бэкапа нет или он старше 30 дней.
- Серверные тесты: юнит-тесты рядом с кодом (`src/**/*.test.ts`), API-тесты в `server-nest/test/api/` на `mongodb-memory-server` (внешняя база не нужна; первый запуск скачивает бинарник mongod). Один mongod на весь прогон (`test/helpers/mongo.global.ts`), у каждого приложения своя база (`ownDatabase`); файлы воркера делят процесс (`isolate: false`), а `env`, шпионы и глобалы после файла возвращает `test/helpers/isolation.ts` — свой mongod в тесте не поднимай ([S2.9](docs/backlog/E02-tests-ci/S2.9.md)). Известные дефекты помечены `it.fails` со ссылкой на историю: исправил дефект — убери `.fails`. Покрытие: `pnpm test:coverage` (порог 80% на расчёте статистики), код `@sfl/domain` — `pnpm --filter ./server-nest run test:coverage:domain`. Меняешь расчёт статистики — прогони golden-master (`server-nest/test/golden`, набор из `_dumps/`, см. [docs/development.md](docs/development.md)); без набора он пропускается.
- Сервер: модуль на сущность (контроллер, сервис, схема Mongoose, DTO). Валидация на zod: формы данных API объявлены один раз в `packages/schemas` на `zod/mini`, серверные DTO без клиента — на обычном `zod` ([ADR 0010](docs/adr/0010-zod-mini-in-shared-schemas.md)).
- **Каждый коммит — релиз, версию поднимаешь сам** ([ADR 0028](docs/adr/0028-release-per-commit.md), семвер — [ADR 0022](docs/adr/0022-semver-release-version-and-markdown-release-notes.md)). Перед каждым коммитом: в `docs/releases/NEXT.md` заголовок (`title:`) и строки изменений со ссылками на истории; нет видимого людям эффекта — строка `- **Under the hood** ...`. Затем `pnpm release auto --message="<заголовок коммита>" --no-git`: вид выбирается сам (`New`/`Improved` → minor, только `Fixed`/`Under the hood` → patch, `тип!:` или `BREAKING CHANGE:` → major; major ставь только по критериям ADR 0022). Версия (`version` корневого `package.json`; в `client`, `server-nest`, `packages/*` остаётся `0.0.0`) и `docs/releases/X.Y.Z.md` входят в тот же коммит, после него `git tag -a vX.Y.Z -m "Release X.Y.Z"`, пушить с `--follow-tags`.
- **Спецификация изменения** ([docs/specs](docs/specs/README.md), [ADR 0025](docs/adr/0025-migrations-ledger-and-specs.md)). Закрываешь историю, которая меняет модель, правило или API на нескольких слоях: заведи или обнови спецификацию (шаблон `_template.md`) в том же коммите, честно заполни «Пробелы и проблемы» и число в индексе. Нашёл дефект или недоделку в старой области: допиши её в спецификацию.
- **Миграции данных** ([runbook](docs/runbooks/migrations.md)): сухой прогон по умолчанию, `apply: true`, идемпотентность; новая миграция — строка в `KNOWN_MIGRATIONS` и в таблице runbook, тест, права в матрице `test/helpers/access-matrix.ts`. Выполнение записывается в коллекцию `migrations`, состояние читай из `GET /rest/migrations/status`; на прод миграции запускает владелец.
- Коммиты: `feat:` / `fix:` / `chore:` / `docs:` с областью и ID истории, как в `git log`: `fix(server): ... (S0.4)`. Сообщения на английском, документация и бэклог на русском.
- Pre-commit хук (husky, lint-staged, gitleaks по staged) ставится сам после `pnpm install`; не обходи его через `--no-verify` без причины в описании PR ([docs/development.md](docs/development.md), «Pre-commit хуки»).
- Форматируй prettier только файлы, которые меняешь: `docs/` целиком не отформатирован, хук форматирует лишь staged-файлы, и прогон по папке даёт сотни чужих правок.
- Комментарии в коде — только когда причина неочевидна.
- **Помечай по ходу работы неоптимизированные запросы и сомнительные вычисления**, которые требуют более глубокого анализа: лишние чтения базы, перебор всех игроков на каждое изменение, повторный расчёт одного и того же, приближения вместо точной формулы. Дешёвое исправление делай сразу. Остальное запиши строкой в «Пробелы и проблемы» спецификации области (в колонке «Что не так» начни с «Производительность:» или «Расчёт:») и перечисли в отчёте владельцу.

## Запреты

- Не коммитить секреты, `.env`, бэкапы, дампы и персональные данные (хеши паролей, email). Папки `_backups/`, `_dumps/`, `ssl/` не читать содержимым и не публиковать.
- Не трогать прод-базу и прод-окружение: только локальный MongoDB. Окружений два, dev и prod, staging нет ([ADR 0023](docs/adr/0023-no-staging-dev-and-prod-only.md)); вне production сервер и скрипты `.devcontainer/` отказываются подключаться к нелокальной базе, удалённую базу читает только `db-dump.cjs`.
- Не делать force-push в `main`, не переписывать опубликованную историю.
- Не коммитить и не пушить, пока владелец не попросил.
- Не добавлять зависимости без причины в истории: версии выбираются в [S1.1](docs/backlog/E01-dependency-upgrades/S1.1.md).

## Definition of done

1. Все ACs истории отмечены `- [x]`.
2. `pnpm check` проходит (линт, типы, тесты, сборка).
3. Документация обновлена, включая этот файл, если изменились команды, структура или соглашения.
4. В индексе бэклога статус ❌ заменён на ✅ в том же коммите или PR.

## Работа с бэклогом

Единственный источник статусов — таблицы в [docs/backlog/README.md](docs/backlog/README.md).

1. **Следующая история:** первая ❌ (не ⏸ и не ⛔) с наивысшим приоритетом (P0 → P3), у которой все зависимости ✅. При равенстве — меньший номер эпика, затем истории. P4 (сборка, деплой, CI/CD) — только по прямой просьбе. Внутри эпика 10 порядок задаёт [рейтинг функций](docs/design/feature-priority.md): **главное — статистика, админка (наполнение) первой**, сообщество и украшательства после.
2. **Перед началом** спроси владельца про дела на сервере (раздел ниже), затем прочитай файл истории и файлы её зависимостей.
3. **Во время работы** отмечай ACs в файле истории.
4. **Закрытие:** все ACs отмечены → ❌ на ✅ в индексе, в том же коммите или PR.
5. **AC невыполним или устарел:** не отмечай его, добавь в конец файла истории раздел `## Заметки` с причиной, статус оставь ❌.
6. **Новая работа** — новая история `S<эпик>.<номер>.md` в папке эпика и строка в индексе. ID существующих историй не меняй, файлы не удаляй.

## Дела на сервере

Всё, что владелец должен сделать на проде руками, живёт в одном списке — [docs/SERVER-TODO.md](docs/SERVER-TODO.md).

- **Перед каждой следующей историей** открой список. Есть невыполненное — коротко перечисли и спроси: «Что из этого выполнил?» Выполненное перенеси в «Выполнено» с датой, у регулярных дел обнови дату. Не выполнено — не настаивай и начинай историю, если она от этого не зависит.
- **История требует действия на сервере** (миграция, бэкап, переменная `.env`, проверка после выката) — добавь пункт в том же изменении, с ID истории.
- **Команда уже есть в списке** — не дублируй: поставь или увеличь счётчик (`×2`, `×3`) и допиши ID истории. После выполнения счётчик начинается заново.
- Не отмечай пункт сам без ответа владельца. Подробности держи в runbook, здесь только команда и ссылка. Репозиторий публичный: без адресов, паролей и токенов.

## Поддержка файла

- Меняешь команды, структуру или соглашения — обнови этот файл в том же PR.
- Интересное необычное решение или лучшая практика (то, что можно перенести в другой проект) — опиши в [EXPERIENCE.md](docs/EXPERIENCE.md): суть, пользу, как перенести.
- В шаблоне PR есть пункт «нужно ли обновить AGENT.md».
- В конце каждой фазы дорожной карты файл перечитывается, устаревшее удаляется.
- Держи файл в пределах ~200 строк: детали — в README, blueprint и ADR по ссылкам.
