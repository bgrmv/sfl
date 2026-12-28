# Бэкап MongoDB: дамп, шифрование, проверка восстановления

Относится к [S6.1](../backlog/E06-data-migration/S6.1.md) и [S6.10](../backlog/E06-data-migration/S6.10.md). Копий две, и они не заменяют друг друга:

| Копия               | Где лежит                | Кто делает           | Что нужно                            |
| ------------------- | ------------------------ | -------------------- | ------------------------------------ |
| Автоматический дамп | том на VPS, без шифра    | сервер сам           | одна настройка один раз, без паролей |
| Ручной бэкап прода  | у тебя, зашифрован `age` | ты, `db:backup-prod` | dev-container и пароль Atlas         |

Кнопка, список и проверка дампов в админке запланированы: [S6.12](../backlog/E06-data-migration/S6.12.md).

## Автоматический дамп на сервере

Сервер делает `mongodump` при запуске и дальше по интервалу. Код: `server-nest/src/entities/backups/`. Файлы переживают выкат (внешний том), но пропадут вместе с сервером. Копию вне сервера сделает [S7.8](../backlog/E07-vps-hosting/S7.8.md).

**Включить, один раз.** На сервере добавь в `/opt/sfl/prod/.env`:

```bash
BACKUP_ENABLED=true
BACKUP_EVERY_DAYS=1
BACKUP_KEEP=50
```

Перезапусти и проверь:

```bash
cd /opt/sfl/prod
docker compose --env-file .env --env-file .deploy.env up -d --force-recreate --wait app
docker compose --env-file .env --env-file .deploy.env logs app | grep -i dump
docker compose --env-file .env --env-file .deploy.env exec app ls -lh /data/backups
```

Ожидается строка `Dump <база>-<дата>-<время>.archive.gz: ... KB in ... s` (время в UTC). `The dump failed: ...` — причина в той же строке, сайт при этом работает.

Интервал отсчитывается от запуска приложения, а не от часа на часах: после выката следующий дамп может сдвинуться, самое большее почти до двух суток. Дамп в 05:00 появится с S6.12.

| Переменная               | По умолчанию       | Что значит                                                        |
| ------------------------ | ------------------ | ----------------------------------------------------------------- |
| `BACKUP_ENABLED`         | `false`            | включить дампы                                                    |
| `BACKUP_DIR`             | `../_backups/auto` | каталог; на проде задан в `docker-compose.yml`                    |
| `BACKUP_EVERY_DAYS`      | `7`                | интервал в днях, больше 0 и не больше 24                          |
| `BACKUP_KEEP`            | `8`                | сколько последних дампов хранить                                  |
| `BACKUP_START_GAP_HOURS` | `24`               | при запуске дамп не делается, если последний свежее; `0` — всегда |

**Скачать дамп.** Dev-container не нужен, хватит PowerShell. Не перенаправляй вывод `ssh` в файл через `>`: Windows PowerShell 5 портит двоичные файлы. Сначала на сервере:

```bash
cd /opt/sfl/prod
docker compose --env-file .env --env-file .deploy.env cp app:/data/backups/<файл> ~/
```

Затем у себя, в папке вне репозитория:

```powershell
scp deploy@<сервер>:<файл> .
```

И снова на сервере: `rm ~/<файл>`. В дампе персональные данные и он не зашифрован: не публикуй и не клади в облако как есть.

**Проверить восстановление.** Только в локальную базу, в dev-container:

```bash
mongorestore --uri='mongodb://mongodb:27017/?replicaSet=rs0' --archive=<файл> --gzip --drop \
  --nsFrom='<база>.*' --nsTo='sfl_restore_check.*'
```

В конце должно быть `0 document(s) failed to restore`. После проверки удали базу `sfl_restore_check`.

## Ручной бэкап прода

Около 10 минут, в терминале dev-container, в корне проекта. Агент эти шаги не выполняет: ключи и доступ к проду есть только у владельца. Нужен всегда перед миграцией.

**Один раз.** Приватный ключ age в файле (например `~/.ssh/sfl-backup-key-<дата>.txt`) и его копия целиком в Bitwarden. Новый ключ: `age-keygen -o <файл>`. Публичная половина не секрет и записана в `PROD_DEFAULTS.ageRecipient` [prod-access.mjs](../../scripts/prod-access.mjs). Инструменты ставит `bash .devcontainer/install-backup-tools.sh`. В Atlas нужны пользователь `readonly` и временный доступ для своего IP.

1. `pnpm db:backup-prod` — спросит только пароль Atlas (он в Bitwarden). Печатает число документов по коллекциям; архив `.archive.gz.age` и манифест ложатся в `_backups/prod/`.
2. `SFL_BACKUP_AGE_IDENTITY=~/.ssh/sfl-backup-key-<дата>.txt pnpm db:backup-verify` — восстанавливает в локальную `sfl_restore_check` и сверяет числа. Ждём `OK: all ... collections match the manifest`.
3. Скопируй оба файла вне компьютера.
4. Удали временный IP в Atlas.

## Смена ключа

Нужна, если ключ потерян, файл не парный к `ageRecipient` или verify пишет `no identity matched any of the recipients`.

1. Новый ключ: `age-keygen -o ~/.ssh/sfl-backup-key-<дата>.txt`. Сохрани файл целиком в менеджере паролей.
2. Публичную половину (строка `# public key: age1...`) впиши в `PROD_DEFAULTS.ageRecipient` в [prod-access.mjs](../../scripts/prod-access.mjs) и закоммить (она не секрет).
3. В `~/.config/sfl/prod.json` удали `ageRecipient` (значение кода всё равно важнее, скрипт предупредит о старом) и поменяй `ageIdentity` на путь к новому файлу (или удали: скрипт спросит снова).
4. Сделай свежий бэкап и проверку (шаги 2–4 выше).
5. Старые архивы открываются только тем ключом, на который были зашифрованы. Старый ключ храни, пока нужны старые архивы; если его нет, эти архивы не восстановить, опорой становится свежий бэкап.

## Если что-то пошло не так

- `no identity matched any of the recipients` — приватный ключ не парный к архиву: проверь `age-keygen -y` и путь `ageIdentity` в `~/.config/sfl/prod.json`, при необходимости «Смена ключа».
- `Ignored in .../prod.json: "ageRecipient" differs from the code` — в файле старый публичный ключ: удали строку, используется ключ из кода.
- `not in a terminal: set ...` — скрипт запущен без терминала (CI, пайп): задай перечисленные переменные.
- Другой хост или база — `PROD_DEFAULTS` в `scripts/prod-access.mjs`; для них сохранённое в `~/.config/sfl/prod.json` важнее, удали файл, если там старое. Другой публичный ключ на один запуск — `SFL_BACKUP_AGE_RECIPIENT`.
- `ENOTFOUND` или таймаут — проверь пароль и Network Access в Atlas, а также выход контейнера в интернет.
- `counts differ` — база `sfl_restore_check` остаётся для разбора; сохрани вывод таблицы.

## Предупреждение при запуске сервера

`pnpm dev` перед стартом вызывает `pnpm db:backup-status`: если в `_backups/prod/` нет бэкапа или он старше 30 дней (`SFL_BACKUP_MAX_AGE_DAYS`), печатается предупреждение. Сервер запускается в любом случае.

## Восстановление после аварии

```bash
age -d -i sfl-backup-key.txt <файл.age> | mongorestore --uri='<куда>' --archive --gzip --drop
```

Для переноса в другое имя базы добавь `--nsFrom='<db>.*' --nsTo='<новая>.*'`.

## Решения

- `age` с публичным ключом, а не пароль: дамп можно делать без интерактивного ввода и без хранения секрета на машине, где запускается команда; расшифровать может только владелец приватного ключа.
- `mongodump`, а не JSON-выгрузка [.devcontainer/db-dump.cjs](../../.devcontainer/db-dump.cjs): архив сохраняет индексы и типы BSON. `db-dump.cjs` остаётся для локальных данных.
