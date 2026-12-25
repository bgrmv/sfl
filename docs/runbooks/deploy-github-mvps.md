# Деплой SFL на MVPS через GitHub

Целевая схема из [ADR 0001](../adr/0001-monolith-nest-angular-ssr-on-vps.md), [S7.1](../backlog/E07-vps-hosting/S7.1.md), [S7.2](../backlog/E07-vps-hosting/S7.2.md), [S7.6](../backlog/E07-vps-hosting/S7.6.md), [S7.9](../backlog/E07-vps-hosting/S7.9.md):

```
push в main → GitHub Actions (check + сборка образа) → GHCR → ssh на VPS → docker compose pull && up -d
```

**Статус (2026-11-18):** файлы готовы: [Dockerfile](../../Dockerfile), [docker-compose.yml](../../docker-compose.yml), [deploy/caddy/sfl.caddy](../../deploy/caddy/sfl.caddy), [infra/edge/](../../infra/edge/), [.github/workflows/deploy.yml](../../.github/workflows/deploy.yml). Сборка образа в Docker и сам workflow ещё не запускались (в dev-container нет Docker): проверены сборка клиента и сервера и запуск прод-сборки с раздачей SPA, `GET /rest/version` (он же health-check) и JSON-404 на неизвестный `/rest/*`. Окружений два: dev (локально) и prod на VPS, staging убран ([ADR 0023](../adr/0023-no-staging-dev-and-prod-only.md)). Первый деплой в `production` — проверка всей цепочки.

## Что делаю я (агент), что вы

| Кто      | Что                                                                                                                                                                         |
| -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Агент    | `Dockerfile`, `.dockerignore`, `docker-compose.yml`, `deploy/caddy/sfl.caddy`, `infra/edge/`, workflow Actions, правка `main.ts` под HTTP за прокси, health-check, runbook. |
| Владелец | Домен и DNS, ssh на сервер, установка Docker, ключи и секреты в GitHub, прод-значения `.env`, нажатие «Approve» на прод-деплой. Прод-базу и секреты агент не трогает.       |

## Шаг 1. Домен (нужен до выпуска HTTPS)

1. Купите домен (открытый вопрос 5 в [README бэклога](../backlog/README.md)).
2. В DNS создайте A-записи на IP VPS: `prod.example.com` (замените на свой; когда купите боевой домен, добавьте его и поменяйте `SFL_DOMAIN`). TTL поставьте 300 секунд.

## Шаг 2. Подготовка сервера (один раз, ~30–60 минут)

Под root по ssh:

```bash
# 1. Обновить систему и поставить Docker из официального репозитория
apt update && apt upgrade -y
curl -fsSL https://get.docker.com | sh          # Docker Engine + compose plugin

# 2. Пользователь для деплоя без sudo, в группе docker
adduser --disabled-password --gecos "" deploy
usermod -aG docker deploy

# 3. Папки
mkdir -p /opt/edge /opt/sfl/prod
chown -R deploy:deploy /opt/edge /opt/sfl

# 4. Общая сеть для прокси и проектов
docker network create edge

# 5. Firewall: только ssh, http, https
ufw allow 22 && ufw allow 80 && ufw allow 443 && ufw --force enable

# 6. Ротация логов Docker (чтобы не забить диск)
cat >/etc/docker/daemon.json <<'EOF'
{ "log-driver": "json-file", "log-opts": { "max-size": "10m", "max-file": "3" } }
EOF
systemctl restart docker
```

Затем отключите вход по паролю и под root (`/etc/ssh/sshd_config`: `PasswordAuthentication no`, `PermitRootLogin no`), **только после** проверки входа под `deploy` по ключу.

Примечание: группа `docker` фактически даёт root-права на машине. Это принятый компромисс для одного владельца; ключ деплоя храним только в GitHub Secrets.

## Шаг 3. Ключ деплоя

На своей машине (не на сервере):

```bash
ssh-keygen -t ed25519 -f sfl-deploy -C "sfl-github-deploy" -N ""
ssh-copy-id -i sfl-deploy.pub deploy@<IP-сервера>     # или добавить .pub в ~deploy/.ssh/authorized_keys
```

Приватный ключ `sfl-deploy` пойдёт в GitHub Secrets (шаг 4), потом удалите локальную копию.

## Шаг 4. GitHub

В репозитории `bgrmv/sfl`, Settings:

1. **Environments**: создайте `production`. У него включите **Required reviewers** (вы сами), это и есть кнопка подтверждения прода.
2. **Secrets** окружения `production`:
   - `DEPLOY_HOST` — IP или домен сервера;
   - `DEPLOY_USER` — `deploy`;
   - `DEPLOY_SSH_KEY` — содержимое приватного ключа;
   - `DEPLOY_KNOWN_HOSTS` — вывод `ssh-keyscan <IP>` (защита от подмены сервера).
3. **Packages**: образ уходит в GHCR (`ghcr.io/bgrmv/sfl`) под `GITHUB_TOKEN`, отдельный токен для публикации не нужен. Для `docker pull` на сервере либо сделайте пакет публичным (в образе нет секретов), либо выпустите PAT с правом `read:packages` и выполните на сервере `docker login ghcr.io`.

## Шаг 5. Окружение приложения на сервере

В `/opt/sfl/prod/.env` (права `chmod 600`, в git не попадают). Переменные — как в `server-nest/.env.example`:

- `STAGE=production`, `PORT=3001`;
- `DATABASE_URL`, `DATABASE_DB` — база окружения. Пока данные прода не обработаны, здесь остаётся прежняя база стека (`sfl_staging`); боевую базу `prod` не подключайте до решения владельца;
- `ACCESS_TOKEN_SECRET`, `REFRESH_TOKEN_SECRET` — разные, каждый из своего `openssl rand -base64 64 | tr -d '\n'` (не короче 64 символов, [RFC 7518 §3.2](https://www.rfc-editor.org/rfc/rfc7518#section-3.2)); замена — «[Ротация секретов JWT](#ротация-секретов-jwt)»;
- `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI` — в Google Cloud Console добавьте redirect URI с боевым доменом;
- `CLIENT_HOSTNAME` — боевой домен; `MEDIA_DIR` не задавайте: путь `/data/media` прописан в `docker-compose.yml` и важнее `.env`.

База: сначала MongoDB Atlas (`DATABASE_URL`), контейнер `mongodb` добавляется позже ([S6.9](../backlog/E06-data-migration/S6.9.md)). Перед первым переездом данных сделайте бэкап ([mongo-backup.md](mongo-backup.md)).

### Ротация секретов JWT

Когда: секреты короче 64 символов, утекли или их видел посторонний ([S13.3](../backlog/E13-security-review/S13.3.md)). Все выйдут из аккаунтов и войдут снова через Google; данные не меняются.

1. На сервере дважды выполните `openssl rand -base64 64 | tr -d '\n'; echo` — по одному значению на секрет. Значения никуда не пересылайте.
2. Впишите их в `/opt/sfl/prod/.env` вместо старых `ACCESS_TOKEN_SECRET` и `REFRESH_TOKEN_SECRET`, одной строкой каждое, без кавычек и пробелов.
3. `cd /opt/sfl/prod && docker compose --env-file .env --env-file .deploy.env up -d --force-recreate --wait app` — `restart` не перечитывает `.env`.
4. `docker compose --env-file .env --env-file .deploy.env logs --tail=50 app`: нет строк `is shorter than 64 characters`, `/rest/version` отвечает. Войдите на сайт.

Ошибка старта `must be at least` или `must be different`: проверьте, что значение вставлено целиком и секреты разные.

## Шаг 6. Edge-прокси (один раз)

Workflow сам копирует `infra/edge/` и `deploy/caddy/sfl.caddy` на сервер и перезагружает Caddy. Один раз вручную создайте `/opt/edge/.env`:

```
SFL_DOMAIN=prod.example.com
ACME_EMAIL=you@example.com
```

Basic Auth нет: сайт открыт, API и админка защищены собственным входом и ролями ([ADR 0023](../adr/0023-no-staging-dev-and-prod-only.md)). `/rest/version` проверяет деплой.

Порядок: сначала поменяйте `/opt/edge/.env` (уберите `SFL_STAGING_*`, `SFL_DOMAIN` поставьте на бывший адрес staging), потом выкатывайте этот коммит. Иначе шаг «Reload edge proxy» упадёт, а старые маршруты продолжат работать.

Caddy слушает 80/443 и сам выпускает сертификаты Let's Encrypt, DNS из шага 1 должен уже указывать на сервер.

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

### Переход со staging на prod (один раз, делает владелец)

Работающий стек `/opt/sfl/staging` становится prod. Данные базы `sfl_staging` не копируются и не теряются: стек продолжает использовать ту же базу, пока вы сами не решите иначе.

1. В GitHub создайте окружение `production` (с reviewer) и перенесите в него `DEPLOY_*` из окружения `staging`.
2. На сервере: `cp /opt/sfl/staging/.env /opt/sfl/prod/.env`, в нём `DATABASE_DB` остаётся прежней (`sfl_staging`), `CLIENT_HOSTNAME` — новый адрес. Старый стек остановите (`cd /opt/sfl/staging && docker compose down`) и удалите каталог после проверки. Том с фото называется по имени проекта (`sfl-staging_media` → `sfl-prod_media`): скопируйте файлы в новый том, если фото нужны.
3. В `/opt/edge/.env` уберите `SFL_STAGING_*`, `SFL_DOMAIN` поставьте на бывший адрес staging (`prod.<домен>`).
4. Слейте изменение в `main`: workflow соберёт образ и ждёт подтверждения в окружении `production`.
5. После успешного деплоя удалите окружение `staging` в GitHub и `staging.*` в DNS.
6. Базу прода (`prod` в Atlas) подключайте к стеку только после обработки данных: для разработки её копия берётся командой `pnpm db:pull-prod` ([development.md](../development.md)).

## Шаг 7. Обычный деплой

- **Каждый push в `main`:** CI → сборка образа `ghcr.io/bgrmv/sfl:sha-<коммит>` → ожидание подтверждения в окружении `production` → ssh на сервер → `cd /opt/sfl/prod && docker compose pull && docker compose up -d --wait`. Незавершённое прячется флагами `FF_*`.
- **Откат или ручной выкат:** в Actions запускаете workflow «Deploy to production» с нужным `sha-<коммит>`, подтверждаете в `production`.
- **Старые образы удаляются сами:** после деплоя `docker image prune -af --filter "until=168h"` убирает неиспользуемые образы старше недели (запущенные остаются). Образ для отката старше недели сервер заново скачает из GHCR. Проверка места: `docker system df -v | head -20` ([S7.17](../backlog/E07-vps-hosting/S7.17.md)).
- **Состояние сервера:** последний шаг деплоя пишет в Summary запуска диск, память, место Docker, контейнеры и их перезапуски ([scripts/server-report.sh](../../scripts/server-report.sh), S9.3). Сбой шага деплой не ломает. Графики — в админке, «Server».
- **Реестр:** workflow «GHCR cleanup» по понедельникам оставляет 60 последних версий пакета (~20 образов), откат возможен на них. Запустить вручную: Actions → «GHCR cleanup» → Run workflow.
- **Названия запусков:** после push запуск называется первой строкой коммита (GitHub обрезает её примерно на 70 символах), ручной — `Manual deploy of sha-<коммит>`; версия видна в имени задания: `Deploy v1.88.0 to production`. PR сливайте через «Squash and merge»: после обычного слияния первая строка — `Merge pull request #…`.
- **Образ и проверка идут параллельно:** в `deploy.yml` задания `check` и `image` стартуют вместе, деплой ждёт обоих.
- **Порядок слоёв в `Dockerfile`:** то, что меняется в каждом коммите (`dist`, `public`), копируется после `pnpm install`. Тогда сервер на деплое скачивает ~10–20 МБ, а слой `node_modules` (~165 МБ) — только при изменении lockfile или базового образа.
- **Образы сборки берутся из `mirror.gcr.io`**, зеркала Docker Hub от Google: BuildKit (`driver-opts` у `setup-buildx-action`) и базовый `node:22-bookworm-slim` (`--build-arg NODE_IMAGE=...`). 16.12.2026 Docker Hub четыре раза подряд отказал раннерам («authentication required — incorrect username or password») ещё до сборки. Локально `docker build .` по-прежнему берёт образ с Docker Hub (значение `ARG NODE_IMAGE` по умолчанию).
- Версия поднимается в каждом коммите вместе с `docs/releases/X.Y.Z.md` и тегом `vX.Y.Z` ([ADR 0028](../adr/0028-release-per-commit.md)); теги пушатся с `git push --follow-tags`.

## CI на PR

Каждый PR в `main` запускает [.github/workflows/ci.yml](../../.github/workflows/ci.yml) ([S2.1](../backlog/E02-tests-ci/S2.1.md)): задание `check` (`pnpm install --frozen-lockfile`, затем `pnpm check` без шагов gitleaks) и задание `image` (сборка образа из `Dockerfile` без публикации). Деплой из `main` вызывает тот же `ci.yml` перед сборкой и публикацией образа.

Чтобы слить PR можно было только с зелёным CI, владелец один раз настраивает GitHub (у агента нет доступа к настройкам):

1. Откройте любой PR в `main` и дождитесь первого прогона CI: без него проверки не появятся в списке.
2. Settings → Rules → Rulesets → New branch ruleset (или Settings → Branches → Add rule), цель — ветка `main`.
3. Включите «Require a pull request before merging» и «Require status checks to pass», добавьте проверки `check` и `image` из workflow CI. По желанию «Block force pushes» (force-push в `main` и так запрещён, см. AGENT.md).
4. Сохраните. Если правило «Require a pull request» включено, push прямо в `main` больше не пройдёт: изменения идут только через PR.

### Откат

```bash
ssh deploy@<сервер>
cd /opt/sfl/prod
# в .env или compose заменить тег на предыдущий sha-<коммит>
docker compose pull && docker compose up -d
```

Или перезапустить workflow деплоя на предыдущий коммит.

### Диагностика

```bash
docker compose -f /opt/sfl/prod/docker-compose.yml ps
docker compose -f /opt/sfl/prod/docker-compose.yml logs --tail=100 app
curl -fsS https://<домен>/rest/health
```

## Чек-лист перед первым выкатом

- [ ] Домен куплен, DNS указывает на VPS.
- [ ] Docker, `deploy`, firewall, ssh только по ключу.
- [ ] Секреты и окружения в GitHub настроены, у `production` включено подтверждение.
- [ ] `.env` на сервере заполнен, `DATABASE_DB` указывает на ожидаемую базу.
- [ ] Сделан бэкап прод-базы, настроены регулярные ([S7.8](../backlog/E07-vps-hosting/S7.8.md)).
- [ ] Redirect URI Google OAuth содержит боевой домен.
