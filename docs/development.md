# Разработка: окружение, данные, проверки

Подробности для тех, кто уже прошёл «Быстрый старт» в [README](../README.md). Часть разделов на английском: переписываются по мере правок.

## Dev-container

Local development without installing Node.js or MongoDB on your machine. Config: [.devcontainer/](../.devcontainer/).

**What is inside:** Node.js 22 and pnpm (via corepack), MongoDB 7 with synthetic data, a self-signed dev certificate in `ssl/`, and `server-nest/.env` with dev values.

### Requirements

- Docker Desktop or Rancher Desktop with the `dockerd (moby)` engine (on Windows with WSL2).
- VS Code with the Dev Containers extension, or Antigravity (its own dev containers extension is built in).
- The client calls the API at `https://sfl.com:3001`. Add this line to the hosts file (on Windows: `C:\Windows\System32\drivers\etc\hosts`):
  ```
  127.0.0.1 sfl.com
  ```

### Start

1. Open the repository in VS Code → **Dev Containers: Reopen in Container**. The first build installs dependencies, creates the certificate, `.env` and the seed (see `.devcontainer/post-create.sh`).
2. Server: `cd server-nest && pnpm dev`
3. Client: `cd client && pnpm dev` (`angular.json` sets `host: 0.0.0.0`: Docker publishes the port, so `ng serve` must listen on all interfaces, not only on localhost)
4. Open `https://sfl.com:3001/rest` (Swagger) and accept the self-signed certificate. Then open `https://sfl.com:4200` and accept it again.
5. Open **Sign in** and press **Dev sign-in (first admin)**. There are no passwords ([ADR 0026](adr/0026-google-only-sign-in-by-email-set-by-admin.md)): elsewhere people sign in with Google, locally the server also has `POST /rest/auth/dev-sign-in` (body `{}` for the first admin, or `{ "userId": "<uuid>" }` to sign in as anyone). The route exists only with `STAGE=development` and a `NODE_ENV` other than `production`.

The port is required: `https://sfl.com` without it goes to port 443. In Rancher Desktop that port is taken by its Traefik, which answers `404 page not found`.

Claude Code is installed in the container (the `claude` CLI and the VS Code extension). Sign in once with `claude` in the container terminal. The login lives in the `claude-config` volume and survives rebuilds.

Git needs no login: the editor assists your `.gitconfig` and the Windows credential manager into the container while its window is attached.

### Editor commands

Run them from the command palette (`Ctrl+Shift+P`), category **Dev Containers**.

| Command                         | What it does                                                                                                                                                                                                                            |
| ------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Reopen in Container**         | The main command. Reads `devcontainer.json`, builds the image with features (Claude Code), creates the containers, runs `post-create.sh` once and attaches the editor. If the container already exists, it only starts and attaches it. |
| **Reopen Folder Locally**       | Returns the window to the host. The containers keep running.                                                                                                                                                                            |
| **Rebuild Container**           | VS Code only. Recreates the container from the current config. Antigravity has no such command: see [Rebuild](#rebuild).                                                                                                                |
| **Attach to Running Container** | Attaches to any running container as it is: no config, no features, no `post-create.sh`. Use it to look into other containers (for example `sfl-dev-mongodb-1`), not for the workspace.                                                 |
| **Open Folder in Container**    | Same as Reopen in Container, but for a folder you pick.                                                                                                                                                                                 |
| **Show … Dev Containers Log**   | The build and start log. Look here first when the container does not start.                                                                                                                                                             |

### Rebuild

Needed after changes in `.devcontainer/` (compose, features, `post-create.sh`). In VS Code: **Dev Containers: Rebuild Container**. In Antigravity, by hand:

1. **Reopen Folder Locally**.
2. On the host:
   ```powershell
   docker rm -f sfl-dev-workspace-1
   # only after changing features: drop the built image too
   docker images "vsc-sfl-*" -q | % { docker rmi -f $_ }
   ```
3. **Reopen in Container**. It creates a new container and runs `post-create.sh`.

The image is built from [.devcontainer/Dockerfile](../.devcontainer/Dockerfile): the Microsoft base image ships an old Node 22, so the Dockerfile installs a pinned Node (checksum verified). Angular CLI 22 needs `engines.node` of the root `package.json`; if the container has an older Node, `post-create.sh` stops with a hint. To bump Node, change `NODE_VERSION` and both checksums in the Dockerfile, then rebuild.

MongoDB runs as a one-node replica set `rs0` ([ADR 0014](adr/0014-mongodb-replica-set.md)): the `mongodb` service starts with `--replSet rs0`, its healthcheck runs `rs.initiate()` on the first start and reports healthy only when the node is PRIMARY. After pulling this change recreate the service on the host (`docker compose -p sfl-dev up -d mongodb`); the data volume is kept. `DATABASE_URL` in the new `server-nest.env` has `?replicaSet=rs0`; an existing `server-nest/.env` without it keeps working. Server tests use `MongoMemoryReplSet`. For the VPS use the same image and the same `--replSet rs0` flags.

Volumes are kept: the database, `node_modules`, the pnpm store and the Claude login. Leave `sfl-dev-mongodb-1` as is.

Not everything needs a rebuild:

| Changed                                                                                                                                                                         | What to do                                             |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| Image, `features`, the `workspace` service in compose (env, mounts, ports; for example a volume for a new `packages/*/node_modules`), or you want `post-create.sh` to run again | Rebuild                                                |
| `extensions` list                                                                                                                                                               | Install them (see Troubleshooting), no rebuild         |
| `settings`, `portsAttributes`                                                                                                                                                   | **Developer: Reload Window**                           |
| `package.json` dependencies                                                                                                                                                     | `pnpm install` in the container                        |
| `server-nest/.env`                                                                                                                                                              | Restart the server                                     |
| The `mongodb` service in compose                                                                                                                                                | On the host: `docker compose -p sfl-dev up -d mongodb` |

### Hybrid mode: editor and agent on the host

The editor, git and Claude Code stay on Windows; only Node.js and MongoDB run in the containers. The repository is mounted, so edits on the host reach the running server at once. Run on the host:

```powershell
docker compose -f .devcontainer/docker-compose.yml up -d
docker exec -u node -w /workspaces/sfl sfl-dev-workspace-1 bash .devcontainer/post-create.sh   # first time only

docker exec -it -u node -w /workspaces/sfl/server-nest sfl-dev-workspace-1 pnpm dev
docker exec -it -u node -w /workspaces/sfl/client      sfl-dev-workspace-1 pnpm dev

docker compose -f .devcontainer/docker-compose.yml stop    # stop; start brings it back
```

- A container created by `docker compose up` has no features and was not made by the editor. Before **Reopen in Container**, remove it: `docker rm -f sfl-dev-workspace-1`. Otherwise it fails with `No such image: vsc-sfl-…`.
- `node_modules` live in volumes, so the host has none: the editor on the host shows unresolved imports until you install Node.js there and run `pnpm install`.

### Troubleshooting

- **`https://sfl.com` answers `404 page not found`**: the port is missing, see [Start](#start).
- **The page does not open at all**: the server or client is not running, or the container was created before ports were published in compose. Rebuild.
- **`git status` lists almost every file as modified**: `post-create.sh` did not run, so git in the container does not know the files have Windows line endings. Run `bash .devcontainer/post-create.sh` in the container.
- **Extensions from `devcontainer.json` are missing (Antigravity)**: Antigravity installs only some of them, or none, when it creates the container. Install the rest in the container with the editor CLI, for example `$(ls ~/.antigravity-ide-server/bin/*/bin/remote-cli/antigravity-ide) --install-extension dbaeumer.vscode-eslint`, or use **Install in Container** in the Extensions view. Then run **Developer: Reload Window**.
- **`certificate is not yet valid` (TLS to Atlas or any HTTPS host)**: the clock of the WSL2 VM drifted, for example after sleep. The container has no right to set the time; fix it on the host in PowerShell: `wsl -d rancher-desktop -u root date -u -s ((Get-Date).ToUniversalTime().ToString('yyyy-MM-dd HH:mm:ss'))`. If that fails, quit Rancher Desktop, run `wsl --shutdown` and start it again. Check with `date -u` in the container.
- **A connection to Atlas fails with a generic "IP whitelist" error**: check the clock first (the line above), then add your public IP (`curl -s https://api.ipify.org`) in Atlas → Network Access.
- **The container uses a lot of memory**: most of it is the editor servers inside the container (TypeScript, Angular Language Service, ESLint, extensions host, about 3 GB together; `docker stats` shows it). Close the window when you are done, or switch off a language service you do not need. The server tests start a `mongod` per file; `server-nest/vitest.config.mts` keeps it at three files at a time (the peak was 3.4 GB with all cores, now 1.9 GB). A killed test run can leave `/tmp/mongo-mem-*` directories (200 MB each): delete them when no `mongod` is running.
- **The editor asks to trust the repository (unsafe ownership)**: the mounted folder belongs to `root`, you work as `node`. `post-create.sh` marks `/workspaces/sfl` as safe; if it did not run, run it as above.

### Data

- Seed: roles, an admin, 12 players and teams BMW and HONDA. All data is synthetic; nobody has an email or a password.
- Games are not seeded by `seed.cjs`: the server calculates their metadata. Start server-nest, then run `node .devcontainer/seed-games.cjs`: it creates 3 synthetic games through the API as the first admin, by "Dev sign-in" (skipped if games exist; do not use on a prod copy). More games: create them in the client as admin.
- Reset the database and seed again: `node .devcontainer/seed.cjs --reset`
- Dump all collections to `_dumps/<db>-<date>-<time>/` (ignored by git): `node .devcontainer/db-dump.cjs`. Pass a directory to dump somewhere else.
- Restore a dump: `node .devcontainer/db-restore.cjs _dumps/<dir>`. It only fills empty collections; add `--drop` to replace existing ones. Compass exports (`<db>.<collection>.json`) restore the same way.
- In local development the server makes sure that an ADMIN exists: if there is none, `Admin Dev` is created at start, also on a copy of prod data (`STAGE=development`, never in production; existing users are not touched, see `DevAdminSeeder`). "Dev sign-in" signs in as the first admin; your own prod account is reachable with Google (if the dev server has the keys of Google) or by "Dev sign-in" with its id.
- MongoDB data lives in the `mongodb-data` volume and survives container rebuilds. To delete everything, run on the host: `docker compose -p sfl-dev down -v`

### Тестовые данные (seed:dev)

Команда `pnpm seed:dev` (из корня или из `server-nest/`) заполняет локальную базу одной и той же богатой лигой, чтобы руками проверять все блоки интерфейса: главную, список и страницу матча, рейтинг и профиль игрока, капитанов, сезоны, календарь, сравнение, фото, комментарии, MVP. Ничего не нужно запускать заранее, кроме MongoDB контейнера; сервер при этом может работать.

- **Что внутри.** 4 сезона (S24, S25, S26 и S26/27) по всем субботам до «сегодня» (пятница 2027-02-26): 170 матчей, из них 166 опубликованных, 2 черновика в S26/27 (в одном одно подтверждение, заметка staff и список дел с открытым пунктом; другой отозван с причиной), 1 пропущенная неделя (S25, неделя 17) и 1 новый матч на ближайшую субботу (S26/27, неделя 13). **S26/27** показывает всё, что появилось с таймами ([S10.131](backlog/E10-product-features/S10.131.md)): разделитель таймов и порядок голов в каждом матче, позиции с направлениями по таймам, смена позиции и смена вратаря в перерыве, ровно один вратарь у каждой команды в каждом тайме (P-10), травмы в 1-м и во 2-м тайме, переходящий игрок, медали MVP (золото, серебро, бронза; хотя бы одна в каждом матче, S10.157), истории матча с автором; часть случаев закреплена за номерами недель, чтобы короткий сезон показал каждый. 50 игроков с латинскими и кириллическими именами (6 капитанов, вратари, трансферы, новички S26/27, разные статусы: активные, травмированный, неактивные, завершившие), команды BMW (WHITE) и HONDA (RED), составы по 10–16 человек, голы с порядком, передачи, автоголы, MVP (в том числе вручную), 24 комментария (одобренные, на проверке, отклонённый), альбом из 40+ фото и трёх видео, 9 тегов и аватары ([S15.13](backlog/E15-media/S15.13.md)): картинки скачиваются один раз с Lorem Picsum, YouTube и DiceBear в `MEDIA_DIR/.seed-cache`, без сети рисуются цветом (`drawnPictures` в отчёте).
- **Метаданные не пишутся руками.** Матч и его события сначала собираются из порядка голов, затем `MigrationsService.recalculateGames` считает метаданные матчей и сезоны игроков теми же функциями `@sfl/domain`, что и API. В конце сид сам проверяет, что повторный пересчёт ничего не меняет.
- **Входы.** Паролей и email нет: «Dev sign-in» на странице входа входит как ADMIN (`00000000-0000-4000-8000-000000000001`); как модератор или игрок — `POST /rest/auth/dev-sign-in` с `userId` (id печатает сид).
- **Что стирается.** Только коллекции сида: роли, пользователи, игроки, команды, матчи, комментарии, фото, теги, сессии, приглашения, журнал. Всё остальное не трогается. Это перезаписывает локальную базу: свои правки и копию прод-данных сид заменит, вернуть их можно через `db-restore.cjs`.
- **Защита.** До подключения к базе сид проверяет: `NODE_ENV` не `production`, `STAGE=development`, `DATABASE_URL` начинается с `mongodb://` и все хосты из `localhost`, `127.0.0.1`, `[::1]`, `mongodb`, база называется `sfl`. Иначе отказ с причиной (`src/seed/guard.ts`, тест `src/seed/guard.test.ts`).
- **Детерминизм.** Нет `Date.now()` и `Math.random()`: генератор `mulberry32` с фиксированным зерном на каждый матч, «сегодня» зашито в `SEED_ANCHOR`, id и даты создания считаются по номерам. Два запуска дают побайтно одинаковую базу. Тест `test/api/seed-dev.test.ts` запускает сид дважды на `mongodb-memory-server` и сравнивает состояние, а ещё проверяет число матчей и игроков, правила матча и порядок голов, счёт против голов, сезонные суммы игроков и что в S26/27 есть каждый случай таймов.
- **Как устроено.** Код в `server-nest/src/seed/` (`cli.ts`, `dev-seed.ts`, данные игроков в `dev-seed.data.ts`). Скрипт собирает его `nest build --path tsconfig.seed.json` в `server-nest/dist-seed/` (отдельная папка, чтобы не мешать `pnpm dev` с `dist/`; игнорируется git) и запускает `node`. Новых зависимостей нет: TS-раннера в проекте нет, а импорты `src/...` и декораторы Nest разрешает только сборка Nest.
- **Восстановление.** Состояние испортилось или подтянули прод-копию: снова `pnpm seed:dev` (около 15 секунд). Это не входит в `post-create.sh`, контейнер создаётся с лёгким `seed.cjs`; после первого запуска сервера можно выполнить `pnpm seed:dev` вручную.

### Работа с копией прод-данных (db:pull-prod)

Единственный разрешённый способ взять прод-данные в dev ([ADR 0023](adr/0023-no-staging-dev-and-prod-only.md)). Запускает владелец, вручную; в `pnpm dev` команда не встроена. Сервер и скрипты `.devcontainer/` не подключаются к удалённой базе вне production, а `pnpm dev` с Atlas в `DATABASE_URL` отказывается стартовать, поэтому из dev в прод ничего не записать.

1. В Atlas создайте пользователя только с ролью **Read any database** (Security → Database Access). Пароль из букв и цифр или с процентным кодированием `@ : / ? # %`.
2. В терминале dev-container просто запустите `pnpm db:pull-prod`. Скрипт спросит только пароль Atlas (без эха, никогда не сохраняется; или `SFL_ATLAS_DB_PROD_UI_PASSWORD`) и при первом запуске ваш Google-адрес (`SFL_SITE_ADMIN_EMAIL`, запоминается в `~/.config/sfl/prod.json` вне репозитория). Пользователь `readonly`, хост кластера и база `prod` заданы в [prod-access.mjs](../scripts/prod-access.mjs) (`PROD_DEFAULTS`); переопределить: `SFL_ATLAS_DB_PROD_UI_USER`, `SFL_PROD_DB` или старый `SFL_PROD_URI`.
3. Команда по шагам: дамп прода (только чтение) → обезличивание ([anonymize-dump.cjs](../.devcontainer/anonymize-dump.cjs): имена, свободный текст матчей и заметки игроков заменяются (ссылки на обзоры `https://sport.kornatovsky.lv` остаются, S10.98), email, привязки Google и хеши паролей удаляются, `_id`, связи, счёт и статистика остаются) → сырой дамп **удаляется** → восстановление в локальную `sfl` с заменой → `pnpm --filter ./server-nest run db:adapt`.
4. `SFL_SITE_ADMIN_EMAIL` оставляет ваш аккаунт и привязанного игрока как есть (email, привязка Google, роли; старый хеш пароля удаляется). Остальные аккаунты обезличены и без email. Войти: «Dev sign-in» (первый админ) или `POST /rest/auth/dev-sign-in` с id своего аккаунта; `DevAdminSeeder` создаёт админа, если в копии его нет.
5. `db:adapt` приводит данные к модели текущего кода, не переименовывая коллекции и поля: применяются миграции выката в порядке [runbook](runbooks/migrations.md#порядок-выката) (`migrate-positions`, `rename-football-terms`, `set-game-author`, `drop-passwords-and-emails` — последняя, только если у админа есть адрес или Google, иначе `signInMigrated: false`), метаданные матчей и итоги игроков пересчитываются теми же функциями `@sfl/domain`, затем каждый документ проверяется схемами Mongoose. Отчёт содержит числа и имена полей, значений нет. Расхождения со схемой не чинятся молча: они перечислены в `invalid`, а пропущенные матчи с причиной в `skipped`. Код выхода 2, если пересчёт не стабилен.

Аудит копии ([S4.4](backlog/E04-migration-design/S4.4.md)): `pnpm --filter ./server-nest run db:audit` читает локальную базу и печатает по каждой коллекции число документов, модель и поля, которых нет в схеме кода, а также битые ссылки (по `ref` схем, до 10 id примеров), значения вне enum, дубли ников и адресов (только размеры групп) и учётные записи без игрока и без входа, а также размер истории версий матча (`gameHistory`: одна версия и 50, в байтах). Значений документов в отчёте нет. `--fields` добавляет долю и типы каждого поля. Только чтение и только локальная база.

Сырой дамп существует только во время шага 3. Обезличенная копия остаётся в `_dumps/` (в .gitignore); ваш аккаунт в ней настоящий, не публикуйте её. Вернуться к синтетическим данным: `pnpm seed:dev`.

### Anonymized copy of prod data

[S11.2](backlog/E11-dx-docs/S11.2.md). From a dump made by `.devcontainer/db-dump.cjs` (`pnpm db:pull-prod` does it all in one command), a copy without personal data: names, avatars, ages, nicknames and the free text of games are replaced, emails, Google links and password hashes are dropped, ids, links, scores and statistics stay.

```bash
node .devcontainer/anonymize-dump.cjs _dumps/prod-<date>     # -> _dumps/prod-<date>-anonymized/
node .devcontainer/db-restore.cjs _dumps/prod-<date>-anonymized --drop
```

Sign in with "Dev sign-in" (the first ADMIN of the copy) or by the id of any account; nobody has an email or a password. The script prints counts, never values, and checks that no personal value of the input is left in the output (exit code 2 if one is). The result stays in `_dumps/` (ignored by git): look at it yourself before you decide to share it.

The same set feeds the golden-master test of the statistics ([S2.2](backlog/E02-tests-ci/S2.2.md)): `cd server-nest && pnpm exec vitest run test/golden`. It calculates the metadata of every game and player again with the real code, writes the differences from the stored values to `golden-report.json` and compares the result with `golden-baseline.json` (both next to the dump; the baseline is created on the first run, delete it to accept a deliberate change of the rules). It takes the newest `_dumps/prod-*-anonymized`, or the folder of `SFL_GOLDEN_DIR`. The first run on a new copy only writes the baseline. Without a copy the test is skipped and prints `the statistics are NOT checked` ([S2.11](backlog/E02-tests-ci/S2.11.md)).

### Without the dev-container

Needs Node.js `^22.22.3`, pnpm (`corepack enable`) and MongoDB 7. Then:

```
pnpm install                                   # once, from the root: installs the whole workspace
cp server-nest/.env.example server-nest/.env   # fill in the values (the dev ones are in .devcontainer/server-nest.env)
node .devcontainer/seed.cjs                    # synthetic data, optional
cd server-nest && pnpm dev               # API, port 3001
cd client && pnpm dev                          # client, https, port 4200
```

Client variables (`APP_ENV`, `API_URL`) are listed in [client/.env.example](../client/.env.example) and described in «Окружения клиента» below. Per-package notes: [server-nest/README.md](../server-nest/README.md).

## Окружения клиента

Адрес API подставляется при сборке скриптом [client/scripts/set-env.mjs](../client/scripts/set-env.mjs) (запускается из `predev`, `prebuild`, `pretest`, `prelint`) в неотслеживаемый файл `client/src/environments/api-url.generated.ts`. Задаётся переменными `APP_ENV` и `API_URL`:

| `APP_ENV`              | Где             | `API_URL` по умолчанию      |
| ---------------------- | --------------- | --------------------------- |
| `local` (по умолчанию) | dev-container   | `https://sfl.com:3001/rest` |
| `preview`              | предпросмотр PR | тот же origin: `/rest`      |
| `production`           | прод            | тот же origin: `/rest`      |

Пример: `APP_ENV=production API_URL=https://prod.example.com/rest pnpm build:prod`. Поле в коде называется `environment.apiUrl`.

### Локальный клиент на прод-бэкенде (только чтение)

Для работы над экранами (прежде всего админкой) на настоящих данных без локального сервера, MongoDB и Rancher ([S11.14](backlog/E11-dx-docs/S11.14.md)):

```bash
pnpm dev:client:prod-data https://<адрес прода>
```

- Адрес можно передать и переменной `PROD_URL`; аргумент важнее. Команда ([client/scripts/dev-prod-data.mjs](../client/scripts/dev-prod-data.mjs)) одинакова в контейнере, в Linux и в PowerShell на Windows.
- **Без контейнера** нужен Node.js `^22.22.3` на самой машине. Один раз в корне репозитория: `corepack enable` (на Windows — в PowerShell от администратора), затем `pnpm install --filter "sfl-client..."` (только клиент и общие пакеты). Если папки `ssl/` нет, dev-сервер сам сделает временный сертификат; браузер один раз предупредит о нём, это ожидаемо для `localhost`.
- Работает только `ng serve` (https://localhost:4200). Dev-сервер пересылает `/rest` на `PROD_URL` ([client/scripts/prod-proxy.mjs](../client/scripts/prod-proxy.mjs)), и браузер видит один origin. Прод при этом не меняется: CORS, кука `SameSite=Strict` и Caddy остаются как есть.
- **Только чтение.** На прод уходят `GET`/`HEAD` и два маршрута сессии: `POST /rest/auth/refresh` и `/rest/auth/sign-out`. Остальное dev-сервер отклоняет сам с кодом 405, до прода такие запросы не доходят. Сохранение в мастере игры падает — это ожидаемо.
- **Вход.** Через Google в этом режиме войти нельзя: прод возвращает Google на свой домен, поэтому прокси отвечает 403. Сессию переносят руками:
  1. Войдите на прод в обычной вкладке.
  2. DevTools → Application → Cookies → адрес прода: скопируйте значение `refreshToken`.
  3. На https://localhost:4200 в том же разделе добавьте куку `refreshToken` с этим значением, Path `/rest/auth`, отметьте HttpOnly и Secure. Перезагрузите страницу.

  Кука живёт сутки и меняется при каждом обновлении. Вкладка прода после переноса, скорее всего, выйдет из сессии. Значение куки — это ваш вход: никому его не передавайте.

- **Почему не CORS и не IP.** Чтобы открыть прод для localhost, пришлось бы ослабить refresh-куку до `SameSite=None` для всех пользователей. Это слабее защищает от CSRF (OWASP) и ничего не даёт взамен. IP здесь не помогает: браузер сверяет origin страницы, а не адрес сервера.

## Тексты на трёх языках

Каждый текст, который видит посетитель, пишется сразу по-английски, по-латышски и по-русски ([S10.202](backlog/E10-product-features/S10.202.md), [ADR 0041](adr/0041-own-typed-dictionaries-over-intl.md)).

1. Термин возьмите из [GLOSSARY.md](../GLOSSARY.md), раздел «Названия на трёх языках». Нет его там — сначала добавьте туда.
2. Тексты лежат рядом с кодом, на каждую страницу или часть своя папка из `en.ts` (исходный), `lv.ts`, `ru.ts` и `index.ts` с `defineTexts`. Образец — `client/src/shared/i18n/shell`.
3. В компоненте `protected readonly t = SHELL_TEXTS;`, в шаблоне `{{ t().menu.more }}`. Не читайте `t()` в поле класса и в константе: текст застрянет на языке, который был при создании; нужен `computed`.
4. Фраза с числом или именем — функция целиком, не склейка из кусков: `unread: count => …` и `plural('ru', count, { one, few, many, other })`.
5. Даты — `sflDate` и `@shared/lib/dates`, числа — `numberText`, проценты — `percentText`, сортировка имён — `byName`.
6. В тесте страницы проверьте словари: `expect(textProblems(EN, LV)).toEqual([])`. Пропущенный и лишний ключ не даст собрать сайт.
7. Новый `title` маршрута добавьте в `titles` словаря `shell`: это проверяет `page-title.spec.ts`.
8. Перевели страницу — добавьте её файлы в `TRANSLATED` в `client/scripts/untranslated.mjs`: шаг `client:languages` найдёт оставшийся в них английский текст. Проверить любой файл: `node scripts/untranslated.mjs src/pages/games-board` в `client/`.

Не переводятся имена, ники, SFL, BMW, HONDA, MVP, теги и тексты, которые пишут люди. Админка переводится последней ([S10.207](backlog/E10-product-features/S10.207.md)).

## Pre-commit хуки

`pnpm install` в корне ставит husky (скрипт `prepare`, в dev-container это делает post-create). Хук [.husky/pre-commit](../.husky/pre-commit) запускает `lint-staged` ([lint-staged.config.mjs](../lint-staged.config.mjs)) только по staged-файлам и `gitleaks` по staged-изменениям:

- `client/**/*.ts`: `eslint --fix`, затем `prettier --write` (конфиг клиента);
- `server-nest/**/*.ts`: `eslint --fix` (форматирует eslint-plugin-prettier, конфиг сервера);
- остальные `*.{html,scss,json,md}`: `prettier --write`;
- `package.json` и `pnpm-lock.yaml` в любом пакете: `pnpm install --frozen-lockfile --lockfile-only` (lockfile должен ставиться так же, как в CI, см. [pnpm overrides](#pnpm-overrides));
- ошибка ESLint, которую нельзя исправить автоматически, или найденный секрет отклоняют коммит.

Хуки быстрые и не заменяют `pnpm check`: он проверяет весь код. Не обходите хук через `--no-verify` без причины в описании PR. На bind-mount Windows хук занимает ~12 с из-за медленного git.

## Проверка перед коммитом

Из корня репозитория:

```bash
pnpm check                      # lint, типы, тесты, prod-сборка, audit и поиск секретов; падает на первой ошибке
pnpm check --all                # прогнать всё и показать сводку
pnpm check --skip=client:build  # пропустить шаг
pnpm check --include-known      # включить шаги, которые падают по известным причинам
```

Команда не правит исходники и не ходит в базу; в сеть ходят только шаги `audit:*`. Шаги, которые падают по известным причинам, перечислены в `KNOWN` в [scripts/check.mjs](../scripts/check.mjs) и пропускаются с выводом причины. Первым идёт `deps:lockfile`: lockfile каждого пакета совпадает с его `package.json`, иначе `pnpm install --frozen-lockfile` в CI и в `Dockerfile` упадёт.

Клиентские тесты берут столько воркеров Vitest, сколько вмещает свободная память (MemAvailable): ~700 МБ на воркер и 700 МБ запаса, от 1 до 4 ([client/scripts/test-workers.mjs](../client/scripts/test-workers.mjs), [S2.10](backlog/E02-tests-ci/S2.10.md)). Сколько выбрано, печатает строка `client tests: N Vitest worker(s)`. Когда рядом работают `pnpm dev` и VS Code, это 1 воркер, и весь шаг `client:test` занимает ~30 с. Задать число вручную: `SFL_TEST_WORKERS=2 pnpm check --only=client:test`.

Тот же `pnpm check` запускает CI на каждый PR в `main` ([ci.yml](../.github/workflows/ci.yml), [S2.1](backlog/E02-tests-ci/S2.1.md)); там же собирается Docker-образ.

## Покрытие тестами

Шаги `packages:coverage`, `server:test` и `client:test` в `pnpm check` (и в CI) вместе с тестами считают покрытие и падают, если оно ниже порога ([S2.7](backlog/E02-tests-ci/S2.7.md)). Пороги по строкам и ветвлениям лежат в одном файле, [coverage-thresholds.json](../coverage-thresholds.json): это значения на 25.12.2026, округлённые вниз. У `games.service.ts` есть и свой порог, 80%.

- **Проверка упала** со строкой `Coverage for lines (…) does not meet …`: добавьте тест на новый код. Порог не опускайте; исключение — удалён хорошо покрытый код, тогда причина пишется в описании PR.
- **Покрытие выросло на целый процент**: поднимите порог, сам он не меняется.
- **Какие строки не покрыты**: откройте `coverage/<domain|server|client>/index.html` после прогона. Таблицу со всеми числами печатает `node scripts/coverage-summary.mjs`, в CI она на странице запуска (Summary).

| Часть             | Команда                                                |
| ----------------- | ------------------------------------------------------ |
| `packages/domain` | `pnpm --filter ./server-nest run test:coverage:domain` |
| `server-nest/`    | `pnpm test:coverage` из папки пакета                   |
| `client/`         | `pnpm test:coverage` из папки пакета                   |

В счёт идут и файлы, которые ни один тест не открывает. Не считаются сами тесты, данные для них (`*.fixtures.ts`) и файлы, которые создаёт `set-env.mjs`. Для `packages/schemas` покрытие не измеряется: там объявления, а не расчёты.

## pnpm overrides

У каждого пакета свой lockfile ([ADR 0009](adr/0009-pnpm-workspace-separate-lockfiles.md)), поэтому `pnpm.overrides` задаются в `package.json` пакета (`client/`, `server-nest/`) и копируются в блок `overrides:` его lockfile. Если они разошлись, `pnpm install --frozen-lockfile` отказывается (`ERR_PNPM_LOCKFILE_CONFIG_MISMATCH`). Сейчас один override: `"vite@8.3.5": "8.3.8"` в `client/` ([S8.27](backlog/E08-security-privacy/S8.27.md), убрать, когда `@angular/build` закрепит `vite` ≥ 8.3.7).

- **Меняйте зависимости только командами** `pnpm add | remove | update` из папки пакета или из корня с `--filter`; lockfile руками не правьте. Конфликт в `pnpm-lock.yaml` при merge: возьмите любую сторону, выполните `pnpm install` из корня и закоммитьте результат.
- **Override — временная мера** против уязвимой транзитивной версии, которую родитель ещё не обновил. Пишите его с диапазоном (`"pkg@<1.2.3": "^1.2.3"`), а не на все версии, и в той же истории запишите причину (advisory, родитель) и когда его можно убрать: в JSON комментариев нет.
- **После обновления зависимостей** запустите `pnpm overrides:report` (нужна сеть): он заново разрешает дерево каждого пакета без overrides во временной папке и печатает по каждому правилу «нужен» или «лишний». Лишнее уберите, выполните `pnpm install` и `pnpm check --include-known`: число находок `pnpm audit` не должно вырасти.
- **Освежить транзитивную версию без постоянного правила.** `pnpm update` не трогает транзитивный пакет, если версия в lockfile ещё подходит под диапазон родителя (например, `cross-spawn` 7.0.6 при `^7.0.6`). Добавьте временный override (`"cross-spawn@<7.1.1": "^7.1.2"`), выполните `pnpm install`, удалите override и снова `pnpm install`: lockfile сохранит новую версию, потому что она подходит под диапазон, а правила не останется ([S8.23](backlog/E08-security-privacy/S8.23.md)). Если родитель закрепил точную версию, так не выйдет: обновите родителя. Одноранговый пакет, который pnpm поставил сам (`autoInstallPeers`), override не сдвигает: добавьте его напрямую и сразу уберите, `pnpm add -D webpack@^5.105.4`, `pnpm remove webpack` ([S8.35](backlog/E08-security-privacy/S8.35.md)).
- Рассинхрон ловят `deps:lockfile` в `pnpm check` и pre-commit хук, а не только CI.
