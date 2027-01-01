# Деплой SFL на MVPS через GitHub

Целевая схема из [ADR 0001](../adr/0001-monolith-nest-angular-ssr-on-vps.md), [S7.1](../backlog/E07-vps-hosting/S7.1.md), [S7.2](../backlog/E07-vps-hosting/S7.2.md), [S7.6](../backlog/E07-vps-hosting/S7.6.md), [S7.9](../backlog/E07-vps-hosting/S7.9.md):

```
push в main → GitHub Actions (check + сборка образа) → GHCR → ssh на VPS → docker compose pull && up -d
```

**Статус (2026-12-25):** схема работает. Первый деплой на сервер прошёл 2026-11-18, первый деплой в `production` — 2026-12-06, с тех пор каждый push в `main` собирает образ и ждёт подтверждения владельца. Окружений два: dev (локально) и prod на VPS, staging убран ([ADR 0023](../adr/0023-no-staging-dev-and-prod-only.md)). Ручной запуск workflow с прежним тегом (откат) описан, но ни разу не выполнялся ([S7.16](../backlog/E07-vps-hosting/S7.16.md)).

Шаги 1–6 делаются один раз на новом сервере, шаг 7 — каждый деплой.

## Что делаю я (агент), что вы

| Кто      | Что                                                                                                                                                                                           |
| -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Агент    | `Dockerfile`, `.dockerignore`, `docker-compose.yml`, `deploy/caddy/sfl.caddy`, `infra/edge/`, workflow Actions, правка `main.ts` под HTTP за прокси, health-check, runbook.                   |
| Владелец | Домен и DNS, firewall в панели MVPS, ssh на сервер, установка Docker, ключи и секреты в GitHub, прод-значения `.env`, нажатие «Approve» на прод-деплой. Прод-базу и секреты агент не трогает. |

## Шаг 1. Адрес сайта

Caddy выпускает HTTPS-сертификат на имя, поэтому нужен адрес, который указывает на сервер. Голый IP не подходит.

**Без своего домена** подходит `sslip.io`: бесплатный DNS, в котором имя само содержит IP. Регистрация и записи DNS не нужны. IP пишется через дефисы:

```
prod.203-0-113-10.sslip.io   →   203.0.113.10
```

Так сайт работает и сейчас (2026-12-25), сертификат Let's Encrypt Caddy выпустил сам ([S7.3](../backlog/E07-vps-hosting/S7.3.md)). Ограничение: при публикации приложения в Google Cloud адрес на `sslip.io` могут не принять, и для этого понадобится свой домен.

**Со своим доменом** создайте в DNS A-запись на IP VPS, например `prod.example.com`, с TTL 300 секунд. Сайт уже работает на другом адресе — см. «[Переход на свой домен](#переход-на-свой-домен)».

## Шаг 2. Подготовка сервера (один раз, ~30–60 минут)

Сервер — VPS у MVPS с Ubuntu 26.04 ([S4.1](../backlog/E04-migration-design/S4.1.md)).

**Firewall в панели MVPS.** Создайте три разрешающих правила для входящих соединений: TCP 22 (ssh), TCP 80 и TCP 443 (сайт). Порт 80 нужен и при HTTPS: через него Caddy перенаправляет на `https://` и может подтверждать сертификат. Firewall нужен именно в панели: порты, которые публикует Docker, обходят правила `ufw` на самом сервере.

Дальше под root по ssh:

```bash
# 1. Обновить систему и поставить Docker из официального репозитория
apt update && apt upgrade -y
curl -fsSL https://get.docker.com | sh          # Docker Engine + compose plugin
docker compose version                          # проверка: плагин compose на месте

# 2. Пользователь для деплоя без sudo, в группе docker. Если он уже есть, остаётся прежним
id deploy || adduser --disabled-password --gecos "" deploy
usermod -aG docker deploy

# 3. Папки. sites нужна до первого деплоя: workflow копирует в неё маршруты и сам её не создаёт
mkdir -p /opt/edge/sites /opt/sfl/prod
chown -R deploy:deploy /opt/edge /opt/sfl

# 4. Общая сеть для прокси и других проектов. Сеть SFL (sfl-prod-proxy) создаёт деплой
docker network inspect edge >/dev/null 2>&1 || docker network create edge

# 5. Ротация логов Docker (чтобы не забить диск). Файл уже есть — допишите ключи в него
cat >/etc/docker/daemon.json <<'EOF'
{ "log-driver": "json-file", "log-opts": { "max-size": "10m", "max-file": "3" } }
EOF
systemctl restart docker
```

Скрипт `get.docker.com` подключает официальный репозиторий Docker и ставит пакеты через `apt`. На нынешнем сервере, по памяти владельца, Docker ставили через `apt`; точные команды не сохранились.

После обновления ядра перезагрузите сервер (`reboot`): контейнеры поднимутся сами (`restart: unless-stopped`).

Затем отключите вход по паролю и под root (`/etc/ssh/sshd_config`: `PasswordAuthentication no`, `PermitRootLogin no`), **только после** проверки входа под `deploy` по ключу (шаг 3).

Примечание: группа `docker` фактически даёт root-права на машине. Это принятый компромисс для одного владельца; ключ деплоя храним только в GitHub Secrets.

## Шаг 3. Ключ деплоя

На своей машине или в dev-container (не на сервере):

```bash
ssh-keygen -t ed25519 -f ~/.ssh/sfl-deploy -C "sfl-github-deploy" -N ""
cat ~/.ssh/sfl-deploy.pub
```

У `deploy` нет пароля, поэтому `ssh-copy-id` под ним не сработает. Публичный ключ добавьте на сервере под root:

```bash
install -d -m 700 -o deploy -g deploy /home/deploy/.ssh
echo '<строка из sfl-deploy.pub>' >> /home/deploy/.ssh/authorized_keys
chown deploy:deploy /home/deploy/.ssh/authorized_keys && chmod 600 /home/deploy/.ssh/authorized_keys
```

Проверка со своей машины, без `sudo` и без пароля:

```bash
ssh -i ~/.ssh/sfl-deploy deploy@<IP-сервера> 'docker ps && ls -ld /opt/edge/sites /opt/sfl/prod'
```

Приватный ключ `sfl-deploy` пойдёт в GitHub Secrets (шаг 4). После первого успешного деплоя удалите локальную копию ([S7.15](../backlog/E07-vps-hosting/S7.15.md)).

## Шаг 4. GitHub

В репозитории `bgrmv/sfl`, Settings:

1. **Environments**: создайте `production`. У него включите **Required reviewers** (вы сами), это и есть кнопка подтверждения прода.
2. **Secrets** окружения `production`:
   - `DEPLOY_HOST` — IP или домен сервера;
   - `DEPLOY_USER` — `deploy`;
   - `DEPLOY_SSH_KEY` — содержимое приватного ключа;
   - `DEPLOY_KNOWN_HOSTS` — вывод `ssh-keyscan <адрес>` (защита от подмены сервера). Адрес тот же, что в `DEPLOY_HOST`: записали там домен — сканируйте домен.
3. **Переменная `SITE_URL`** (Settings → Secrets and variables → Actions → вкладка **Variables** → **Repository** variables): полный адрес сайта `https://…` без `/` в конце. Он попадает в ссылки RSS при сборке образа. Именно переменная репозитория: сборка идёт вне окружения `production` и его переменных не видит. Новое значение действует со следующей сборки.
4. **Права Actions.** Нужные права перечислены в самих workflow (`permissions:` в [deploy.yml](../../.github/workflows/deploy.yml): чтение кода, запись пакетов), поэтому в Settings → Actions → General → Workflow permissions достаточно «Read repository contents and packages permissions». Выкат на прод подтверждает только владелец: это задаёт окружение `production`, а не эти права.
5. **Packages**: образ уходит в GHCR (`ghcr.io/bgrmv/sfl`) под `GITHUB_TOKEN`, отдельный токен не нужен. Пакет публичный (проверено 2026-12-25), секретов в образе нет, и сервер скачивает его без `docker login`. Если сделать пакет приватным, на сервере понадобится `docker login ghcr.io` с PAT, у которого есть право `read:packages`.

## Шаг 5. Окружение приложения на сервере

В `/opt/sfl/prod/.env` (права `chmod 600`, в git не попадают). Переменные — как в `server-nest/.env.example`:

- `STAGE=production`, `PORT=3001`, `CLIENT_PORT=443` (без `CLIENT_PORT` сервер не стартует);
- `DATABASE_URL`, `DATABASE_DB` — строка подключения Atlas и имя базы, см. «[База в Atlas](#база-в-atlas)»;
- `ACCESS_TOKEN_SECRET`, `REFRESH_TOKEN_SECRET` — разные, каждый из своего `openssl rand -base64 64 | tr -d '\n'` (не короче 64 символов, [RFC 7518 §3.2](https://www.rfc-editor.org/rfc/rfc7518#section-3.2)); замена — «[Ротация секретов JWT](#ротация-секретов-jwt)»;
- `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI` — см. «[Вход через Google](#вход-через-google)»; без них вход отвечает `503`;
- `CLIENT_HOSTNAME` — полный адрес сайта со схемой, `https://prod.example.com`, без `/` в конце, из него же берутся адреса в превью ссылок и `sitemap.xml` (`PUBLIC_URL` нужен, только если они должны быть другими); `MEDIA_DIR` не задавайте: путь `/data/media` прописан в `docker-compose.yml` и важнее `.env`. То же с `BACKUP_DIR`;
- `BACKUP_ENABLED` не нужен: дампы базы включает `docker-compose.yml` ([mongo-backup.md](mongo-backup.md#дампы-на-сервере)). Перед новой версией деплой делает проверенный дамп; не удался — выкат останавливается.

### Записать значения без nano

На сервере под `deploy`. Функция заменяет строку в `.env` или добавляет новую. Значение вводится без вывода на экран и не попадает в историю shell:

```bash
cd /opt/sfl/prod
set_env() (
  umask 077; touch .env
  IFS= read -rsp "$1: " value; echo
  [ -n "$value" ] || { echo "пусто, $1 не изменён" >&2; exit 1; }
  { grep -v "^$1=" .env; printf "%s='%s'\n" "$1" "$value"; } > .env.new && mv .env.new .env
)
set_env GOOGLE_CLIENT_ID
set_env GOOGLE_CLIENT_SECRET
set_env GOOGLE_REDIRECT_URI
```

Так же записываются `DATABASE_URL`, `DATABASE_DB` и остальные. Одинарные кавычки функция ставит сама, чтобы Compose не принял `$` в значении за переменную; самой одинарной кавычки в значении быть не должно.

Проверить, какие переменные записаны, не показывая значений: `cut -d= -f1 .env`.

Приложение перечитывает `.env` только при пересоздании контейнера, `restart` не помогает. До первого деплоя команда не нужна:

```bash
docker compose --env-file .env --env-file .deploy.env up -d --force-recreate --wait app
```

### База в Atlas

Сначала база живёт в MongoDB Atlas, контейнер `mongodb` добавляется позже ([S6.9](../backlog/E06-data-migration/S6.9.md)).

1. **Database Access** → новый пользователь только для сайта, с правом `readWrite` на одну базу окружения (Specific Privileges), а не на весь кластер. Пароль из букв и цифр, иначе символы `@ : / ? # %` в строке подключения придётся кодировать.
2. **Network Access** → добавьте IP сервера.
3. **Connect → Drivers** → скопируйте строку `mongodb+srv://…`, подставьте пользователя и пароль и запишите: `set_env DATABASE_URL`, затем `set_env DATABASE_DB`.

Прод работает на базе `prod` (`DATABASE_DB=prod`, 2026-12-25). Перед сменой базы сделайте бэкап ([mongo-backup.md](mongo-backup.md)).

### Вход через Google

1. Google Cloud Console → **APIs & Services → Credentials** → OAuth client типа «Web application».
2. В **Authorized redirect URIs** добавьте `https://<адрес сайта>/rest/auth/google/callback`.
3. Запишите `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` и `GOOGLE_REDIRECT_URI` функцией `set_env`. Последнее значение должно совпасть с адресом из пункта 2 до символа, иначе Google ответит `redirect_uri_mismatch`.

### Ротация секретов JWT

Когда: секреты короче 64 символов, утекли или их видел посторонний ([S13.3](../backlog/E13-security-review/S13.3.md)). Все выйдут из аккаунтов и войдут снова через Google; данные не меняются.

1. На сервере дважды выполните `openssl rand -base64 64 | tr -d '\n'; echo` — по одному значению на секрет. Значения никуда не пересылайте.
2. Впишите их в `/opt/sfl/prod/.env` вместо старых `ACCESS_TOKEN_SECRET` и `REFRESH_TOKEN_SECRET`, одной строкой каждое, без пробелов (или функцией `set_env` выше).
3. `cd /opt/sfl/prod && docker compose --env-file .env --env-file .deploy.env up -d --force-recreate --wait app` — `restart` не перечитывает `.env`.
4. `docker compose --env-file .env --env-file .deploy.env logs --tail=50 app`: нет ошибки `must be at least 64 characters`, `/rest/version` отвечает. Войдите на сайт.

Ошибка старта `must be at least` или `must be different`: проверьте, что значение вставлено целиком и секреты разные. При выкате короткий секрет ловит дамп перед новой версией: выкат останавливается, старая версия работает дальше.

## Шаг 6. Edge-прокси (один раз)

Workflow сам копирует `infra/edge/` и `deploy/caddy/sfl.caddy` на сервер и перезагружает Caddy. Один раз вручную создайте `/opt/edge/.env`:

```
SFL_DOMAIN=prod.example.com
ACME_EMAIL=you@example.com
```

Basic Auth нет: сайт открыт, API и админка защищены собственным входом и ролями ([ADR 0023](../adr/0023-no-staging-dev-and-prod-only.md)). `/rest/version` проверяет деплой, `/rest/health` — ещё и базу.

Caddy слушает 80/443 и сам выпускает сертификаты Let's Encrypt, адрес из шага 1 должен уже указывать на сервер. `ACME_EMAIL` можно не задавать.

### Переход на свой домен

Caddy обслуживает один адрес, поэтому после перехода старый перестанет открываться, а всем нужно войти заново. Подготовьте пункты 1–2 заранее.

1. DNS: A-запись нового домена на IP сервера, TTL 300. Проверка: `getent hosts <домен>` показывает IP сервера.
2. Google Cloud Console: **добавьте** redirect URI с новым доменом, старый пока оставьте.
3. `/opt/edge/.env`: две строки, `SFL_DOMAIN=<домен>` и `ACME_EMAIL=<почта>`. Затем `cd /opt/edge && docker compose up -d`: контейнер пересоздаётся с новым адресом (`caddy reload` переменные не перечитывает).
4. `/opt/sfl/prod/.env`: `CLIENT_HOSTNAME=https://<домен>` и `GOOGLE_REDIRECT_URI=https://<домен>/rest/auth/google/callback`, затем пересоздайте `app` (команда в шаге 5).
5. GitHub: переменная `SITE_URL=https://<домен>`, действует со следующей сборки.
6. Проверьте `https://<домен>/rest/version` и вход через Google, потом уберите старый redirect URI.

Не открывается — верните прежние значения в обоих `.env` и повторите команды из пунктов 3 и 4. Перенаправление с `www` добавляется в [sfl.caddy](../../deploy/caddy/sfl.caddy), место отмечено комментарием.

### Первый администратор

В пустой базе администратора создаёт seed с вашим адресом Google: паролей нет, вы входите кнопкой «Continue with Google», и при первом входе адрес привязывает ваш аккаунт ([ADR 0026](../adr/0026-google-only-sign-in-by-email-set-by-admin.md)). `DevAdminSeeder` и «Dev sign-in» работают только локально. Запуск из dev-container (не на сервере), потому что скрипт пишет в удалённую базу и просит явного разрешения:

1. В Atlas, Network Access, временно добавьте свой текущий IP; после seed удалите.
2. Выполните, подставив свои значения (строку подключения не оставляйте в истории shell: начните строку с пробела или задайте переменные через `read -s`):

```bash
SFL_ALLOW_REMOTE_DB=1 DATABASE_URL='<строка подключения Atlas>' DATABASE_DB=<база окружения> \
SEED_ADMIN_EMAIL='<ваш адрес Google>' \
node .devcontainer/seed.cjs
```

Seed на непустой базе ничего не делает, а `--reset` на удалённой базе отказывает. Чтобы вписать или сменить адрес Google администратора в уже заполненной базе, ничего не удаляя: те же переменные плюс `node .devcontainer/set-admin-email.cjs` (единственный ADMIN или тот, чей адрес в `OLD_ADMIN_EMAIL`). Скрипт записывает адрес, забывает прежнюю привязку Google, закрывает сессии этого пользователя и требует явные `DATABASE_URL` и `DATABASE_DB`.

### Переход со staging на prod

Сделан: деплой в `production` впервые прошёл 2026-12-06, работает стек `sfl-prod` из `/opt/sfl/prod`. Окружение `staging` в GitHub, каталог `/opt/sfl/staging` и запись в DNS удалены (владелец, 2026-12-25). На новом сервере этот раздел не нужен, прежние шаги остались в истории git.

## Шаг 7. Обычный деплой

- **Каждый push в `main`:** CI → сборка образа `ghcr.io/bgrmv/sfl:sha-<коммит>` → ожидание подтверждения в окружении `production` → ssh на сервер → `cd /opt/sfl/prod && docker compose pull && docker compose up -d --wait`. Незавершённое прячется флагами `FF_*`.
- **Откат или ручной выкат:** в Actions запускаете workflow «Deploy to production», заполняете только поле `tag` (`sha-<коммит>`), остальные оставляете пустыми, подтверждаете в `production`.
- **Старые образы удаляются сами:** после деплоя `docker image prune -af --filter "until=168h"` убирает неиспользуемые образы старше недели (запущенные остаются). Образ для отката старше недели сервер заново скачает из GHCR. Проверка места: `docker system df -v | head -20` ([S7.17](../backlog/E07-vps-hosting/S7.17.md)).
- **Состояние сервера:** последний шаг деплоя пишет в Summary запуска диск, память, место Docker, контейнеры и их перезапуски ([scripts/server-report.sh](../../scripts/server-report.sh), S9.3). Сбой шага деплой не ломает. Графики — в админке, «Server».
- **Реестр:** workflow «GHCR cleanup» по понедельникам оставляет 60 последних версий пакета (~20 образов), откат возможен на них. Запустить вручную: Actions → «GHCR cleanup» → Run workflow.
- **Названия запусков** ([S10.172](../backlog/E10-product-features/S10.172.md)): `Deploy 1.107.0: An empty block says what will be here`, то есть версия и заголовок её заметок; откат — `Rollback to sha-<коммит>`. GitHub не умеет прочитать версию из файла для запуска после push, поэтому слияние запускает короткий workflow «Start a deploy» ([deploy-start.yml](../../.github/workflows/deploy-start.yml)), а он — «Deploy to production» с готовым названием. Упал «Start a deploy» — выката не будет: перезапустите его. Список только выкатов: Actions → слева «Deploy to production».
- **Ждёт только один выкат, самый новый** ([S10.183](../backlog/E10-product-features/S10.183.md)): «Start a deploy» после запуска нового отменяет старые, которые ещё не начали выкладку. Уже идущий выкат и откат он не трогает. Отклонять старый вручную не нужно. Если старый подтвердили в ту же секунду, он сам остановится до обращения к серверу с текстом `a newer deploy is there`: подтвердите новый.
- **Заголовок слияния.** PR сливаем обычным слиянием, без squash. GitHub по умолчанию пишет в первую строку `Merge pull request #…`, поэтому при слиянии замените её на заголовок PR с номером: `fix(client): … (S8.5) (#7)`. Агент передаёт её в `commit_title` вместе с `merge_method=merge`.
- **Образ и проверка идут параллельно:** в `deploy.yml` задания `check` и `image` стартуют вместе, деплой ждёт обоих.
- **Порядок слоёв в `Dockerfile`:** то, что меняется в каждом коммите (`dist`, `public`), копируется после `pnpm install`. Тогда сервер на деплое скачивает ~10–20 МБ, а слой `node_modules` (~165 МБ) — только при изменении lockfile или базового образа.
- **Образы сборки берутся из `mirror.gcr.io`**, зеркала Docker Hub от Google: BuildKit (`driver-opts` у `setup-buildx-action`) и базовый образ Node ([.github/buildkitd.toml](../../.github/buildkitd.toml)). 16.12.2026 Docker Hub четыре раза подряд отказал раннерам («authentication required — incorrect username or password») ещё до сборки. Локально `docker build .` по-прежнему берёт образ с Docker Hub.
- **Образы закреплены по digest** ([S13.13](../backlog/E13-security-review/S13.13.md)): Node в `Dockerfile`, Caddy в `infra/edge/docker-compose.yml`. Новые версии раз в неделю предлагает Dependabot отдельным PR, он проходит те же проверки.
- **Права контейнеров** (S13.13): диск приложения только для чтения, писать можно в тома, `/tmp` и `logs` (по 64 МБ в памяти, логи пропадают при пересоздании, те же строки есть в `docker compose logs`). Новая папка для записи требует тома или `tmpfs` в `docker-compose.yml`. Проверка на компьютере с Docker: `docker build -t ghcr.io/bgrmv/sfl:smoke . && scripts/containers-smoke.sh`, в CI она идёт в задании `image`.
- **Сети:** приложение и Caddy связаны своей сетью `sfl-prod-proxy`, её создаёт деплой. Сеть `edge` остаётся для других проектов сервера.
- **Прокси сначала проверяется с новыми настройками** в отдельном контейнере. Если проверка не прошла, деплой останавливается, а сайт работает как раньше. Файлы в `/opt/edge/sites` должны быть доступны на чтение всем (`chmod 644`).
- Версию вместе с `docs/releases/X.Y.Z.md` поднимает каждый PR последним коммитом ветки, PR сливаются по одному ([ADR 0036](../adr/0036-version-per-branch.md)); тег `vX.Y.Z` ставится на этот коммит после слияния. На прод можно подтверждать самый новый запуск: в нём все слитые версии.

## CI на PR

Каждый PR в `main` запускает [.github/workflows/ci.yml](../../.github/workflows/ci.yml) ([S2.1](../backlog/E02-tests-ci/S2.1.md)): задание `check` (`pnpm install --frozen-lockfile`, затем `pnpm check` целиком, вместе с поиском секретов) и задание `image` (сборка образа из `Dockerfile` без публикации). Деплой из `main` вызывает тот же `ci.yml` перед сборкой и публикацией образа.

**CI нашёл секрет** (упал шаг `secrets:tree` или `secrets:history`, [S8.3](../backlog/E08-security-privacy/S8.3.md)). Журнал публичный, поэтому в нём только число находок. Где они, покажет та же проверка на своём компьютере: `gitleaks git . --redact --verbose -c .gitleaks.history.toml` (файл, строка и коммит без самого значения; для файлов — `gitleaks dir . --redact --verbose -c .gitleaks.toml`). Репозиторий публичный, поэтому отправленный секрет считается утёкшим: сначала замените его там, где он выдан, потом убирайте из кода. Проверяется история всех веток, и забытый в чужой ветке секрет остановит и остальные PR, пока эту ветку не исправят или не удалят. Ложное срабатывание — исключение с причиной: для файлов в `.gitleaks.toml`, для истории в `.gitleaks.history.toml`, там только пара «коммит и путь» ([S13.12](../backlog/E13-security-review/S13.12.md)).

**CI нашёл уязвимость** (упал шаг `audit:*`). Обновите пакет через `pnpm update` или задайте `overrides` ([development.md](../development.md#pnpm-overrides)). Уязвимость могли опубликовать сегодня, тогда проверка краснеет и без изменений в коде.

**Упало покрытие** (шаг `packages:coverage`, `server:test` или `client:test`, строка `Coverage for … does not meet …`, [S2.7](../backlog/E02-tests-ci/S2.7.md)). Новый код не покрыт тестами: допишите их. Таблица с покрытием и порогами — на странице запуска, раздел Summary ([development.md](../development.md#покрытие-тестами)).

**Образ запускается и на PR** ([S7.1](../backlog/E07-vps-hosting/S7.1.md)). После сборки `image` выполняет [scripts/image-smoke.sh](../../scripts/image-smoke.sh): поднимает образ с временной MongoDB, спрашивает `/rest/health`, останавливает базу и ждёт `503`. Упал — в журнале строка `FAIL:` и последние строки лога приложения. У себя, где есть Docker: `docker build -t sfl:local . && bash scripts/image-smoke.sh sfl:local`.

Чтобы слить PR можно было только с зелёным CI, владелец один раз настраивает GitHub (у агента нет доступа к настройкам):

1. Откройте любой PR в `main` и дождитесь первого прогона CI: без него проверки не появятся в списке.
2. Settings → Rules → Rulesets → New branch ruleset (или Settings → Branches → Add rule), цель — ветка `main`.
3. Включите «Require a pull request before merging» и «Require status checks to pass», добавьте проверки `check` и `image` из workflow CI. По желанию «Block force pushes» (force-push в `main` и так запрещён, см. AGENT.md).
4. Сохраните. Если правило «Require a pull request» включено, push прямо в `main` больше не пройдёт: изменения идут только через PR.

### Какой образ попадает на сервер

С [S13.12](../backlog/E13-security-review/S13.12.md) GitHub подписывает каждый собранный образ, а деплой перед подключением к серверу проверяет подпись: образ собрал `deploy.yml` из `main`. На сервер уходит не только тег, но и digest (отпечаток содержимого), поэтому подменить образ под тем же тегом нельзя. Тег `main` получает только образ с зелёным `check`.

- **`The image is not signed by deploy.yml`** — выкат остановлен до сервера, сайт работает на старой версии. Запустите упавшее задание ещё раз (подпись могла не прочитаться); повторилось — скажите агенту.
- **`The image has no signature` при откате** — предупреждение, откат продолжается: у образов до S13.12 подписи нет.
- **`The tag must be sha-…`** — в поле `tag` нужен `sha-` и все 40 знаков коммита, без пробелов.

### Откат

Обычный путь — Actions → «Deploy to production» → **Run workflow** с тегом `sha-<полный коммит>` в поле `tag` прошлого успешного запуска и подтверждение. Если GitHub недоступен, то же на сервере:

```bash
ssh deploy@<сервер>
cd /opt/sfl/prod
sed -i 's/^SFL_TAG=.*/SFL_TAG=sha-<коммит>/' .deploy.env    # тег образа лежит здесь, не в .env
docker compose --env-file .env --env-file .deploy.env pull
docker compose --env-file .env --env-file .deploy.env up -d --wait
```

### Диагностика

Пришло сообщение в Telegram — что оно значит и что делать, написано в [alerts.md](alerts.md).

```bash
docker compose -f /opt/sfl/prod/docker-compose.yml ps
docker compose -f /opt/sfl/prod/docker-compose.yml logs --tail=100 app
docker compose -f /opt/edge/docker-compose.yml logs --tail=100 caddy     # сертификаты и маршруты
curl -fsS https://<адрес>/rest/version      # сервер запущен, какая версия
curl -sS https://<адрес>/rest/health        # сервер запущен и база отвечает
```

Только за последний час: `logs --since=1h` вместо `--tail=100`. Следить на ходу: добавьте `-f`, выход — Ctrl+C.

**Что говорит `/rest/health`** ([S9.2](../backlog/E09-observability/S9.2.md)). `200` и `"status":"ok"` — всё работает. `503` — сервер жив, но база за 2 секунды не ответила: причина в логе `app`, строка `The database does not answer` (одна на весь сбой). Чаще всего это список адресов в Atlas (Network Access) или остановленный кластер. `502` отвечает сам Caddy, подождав 20 секунд (S8.37): не работает `app`. Нет ответа совсем — не работает Caddy или сервер. Адрес открыт всем, поэтому причину сбоя он не называет.

**Логи не заполняют диск.** Docker хранит у каждого контейнера не больше трёх файлов по 10 МБ (`logging` в [docker-compose.yml](../../docker-compose.yml) и [infra/edge/docker-compose.yml](../../infra/edge/docker-compose.yml)), старое стирается само. При пересоздании контейнера, то есть и при выкате, прежние логи `app` исчезают: нужны — сохраните заранее.

### Перезапуск сервисов

Команды безопасны: база в Atlas, фото, дампы и сертификаты лежат в томах. Сайт недоступен несколько секунд. Перед перезапуском посмотрите логи, иначе причина сбоя может потеряться.

```bash
# Приложение
cd /opt/sfl/prod
docker compose --env-file .env --env-file .deploy.env restart app
docker compose --env-file .env --env-file .deploy.env up -d --force-recreate --wait app   # после правки .env

# Caddy
cd /opt/edge
docker compose exec caddy caddy validate --config /etc/caddy/Caddyfile   # маршруты без ошибок
docker compose exec caddy caddy reload --config /etc/caddy/Caddyfile     # перечитать маршруты без простоя
docker compose restart caddy                                             # Caddy завис
docker compose up -d                                                     # после правки .env или docker-compose.yml
```

После перезапуска проверьте `ps` (у `app` должно быть `healthy`) и `/rest/health`. Не выполняйте `docker compose down -v` в `/opt/edge`: `-v` удалит том с сертификатами.

### Ошибки сборки образа, которые уже были

| Что в журнале                                                              | Причина                                                                                                                    | Решение                                                                              |
| -------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| `ERR_PNPM_LOCKFILE_CONFIG_MISMATCH` … `autoInstallPeers` на `pnpm install` | В `Dockerfile` не копировался `client/.npmrc` с `auto-install-peers=false`, и настройка не совпала с lockfile (18.11.2026) | `.npmrc` пакета копируется вместе с его `package.json` и lockfile, до `pnpm install` |
| `ENOENT … scandir '/repo/docs/releases'` на сборке клиента                 | `.dockerignore` исключал весь `docs`, а клиент собирает страницу релизов и RSS из `docs/releases` (18.11.2026)             | В `.dockerignore` стоит `docs/*` и исключение `!docs/releases`                       |

Общее правило: файл, который читает установка или сборка, должен быть и в контексте (`.dockerignore`), и в `COPY` до этого шага. Локально такая ошибка не видна, её ловит задание `image` на PR.

## Чек-лист перед первым выкатом на новый сервер

- [ ] Адрес (`sslip.io` или свой домен) указывает на VPS.
- [ ] Три правила в firewall панели, Docker, `deploy`, папка `/opt/edge/sites`, сеть `edge`, ssh только по ключу.
- [ ] В GitHub: окружение `production` с подтверждением, четыре секрета `DEPLOY_*`, переменная `SITE_URL`.
- [ ] `/opt/edge/.env` создан: `SFL_DOMAIN`, по желанию `ACME_EMAIL`.
- [ ] `.env` на сервере заполнен, `DATABASE_DB` указывает на ожидаемую базу.
- [ ] Сделан бэкап прод-базы, настроены регулярные ([S7.8](../backlog/E07-vps-hosting/S7.8.md)).
- [ ] Redirect URI в Google Cloud Console совпадает с `GOOGLE_REDIRECT_URI`.
