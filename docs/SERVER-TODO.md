# Что сделать на сервере

Дела владельца на проде: агент сервер и прод-базу не трогает. Порядок сверху вниз.

**Как читать.** `×3` значит, что команду попросили три истории с прошлого выката, а выполнить её нужно **один раз**. Истории указаны рядом. Правила ведения — в [AGENT.md](../AGENT.md), «Дела на сервере». Репозиторий публичный: адресов, паролей и токенов здесь быть не должно.

## 0. ⛔ Сначала безопасность

Пока здесь есть невыполненное, агент начинает с этого раздела и спорит, если просят другое ([AGENT.md](../AGENT.md), «Безопасность первой»).

**Подробно, по шагам:** [выкат исправлений безопасности](runbooks/security-release.md) — копии, пуш и подтверждение, замена секретов, неделя CSP.

- [ ] **Выкатить S13.1, S13.2 и S13.7 сразу после пуша.** Исправления действуют на проде только после выката ([S13.1](backlog/E13-security-review/S13.1.md), [S13.2](backlog/E13-security-review/S13.2.md), [S13.7](backlog/E13-security-review/S13.7.md)). После выката S13.2 все один раз входят заново, это ожидаемо.
- [ ] Выкатить [S13.17](backlog/E13-security-review/S13.17.md): действует на проде только после выката. Настраивать ничего не нужно.
- [ ] После выката: «Users and access», фильтр No Google — нет ли там людей с ролью выше USER. Есть — пусть войдут через Google или снять роль. S13.1
- [ ] Убрать временный IP в Atlas (Network Access). S13.11
- [ ] Новые `ACCESS_TOKEN_SECRET` и `REFRESH_TOKEN_SECRET` в `.env` на VPS, каждый из своего `openssl rand -base64 64 | tr -d '\n'`, затем перезапуск: [шаги](runbooks/deploy-github-mvps.md#ротация-секретов-jwt). Все выйдут из аккаунтов, это ожидаемо. В чат секреты не присылать, только «сделано». После этого агент поднимает минимум длины. [S13.3](backlog/E13-security-review/S13.3.md)
- [ ] После выката проверить заголовки (в терминале, адрес сайта вместо `<сайт>`): `curl -sI https://<сайт>/ | grep -iE "security-policy|permissions|cache-control"` — три строки, у страницы `no-cache`; `curl -sI https://<сайт>/rest/version | grep -i cache-control` — `no-store`. [S13.4](backlog/E13-security-review/S13.4.md)
- [ ] После выката открыть F12 → Console и пройти главную, админку, вход через Google, загрузку фото, видео в альбоме. Строки со словами `Content Security Policy` прислать агенту. S13.4
- [ ] Через неделю после выката без таких строк сказать агенту «CSP чистая»: он включит блокировку. S13.4
- [ ] Пройти чек-лист GitHub, VPS и Atlas из [S13.11](backlog/E13-security-review/S13.11.md).
- [ ] Остальное делает агент: S13.10, S13.12, S13.13 ([эпик 13](backlog/README.md#эпик-13--безопасность-по-итогам-owasp-ревью)).

## 1. До выката

- [ ] `git push --follow-tags origin main` — отправляет накопленные коммиты. Делать, когда готовы сразу подтвердить выкат (раздел 0).

## 2. Выкат

- [ ] GitHub → Actions → подтвердить `production`.

## 3. Сразу после выката

Миграции запускает `ADMIN` из консоли браузера. Подробности — в [инструкции](runbooks/migrations.md).

**Подготовка, один раз на вкладку.** Откройте сайт на проде, войдите админом, нажмите F12 → Console и вставьте скрипт. Chrome при первой вставке попросит набрать `allow pasting`. Токен скрипт берёт из вашей сессии сам и не печатает. После перезагрузки страницы вставьте его снова. Скрипт только для прода: на локальном сайте (адрес с портом) он откажется работать.

```js
globalThis.sfl = async (method, path, body) => {
  if (location.port) return console.error('Это локальный сайт, откройте прод');
  const auth = await fetch('/rest/auth/refresh', { method: 'POST' });
  if (!auth.ok)
    return console.error('Нет сессии: войдите на сайт', auth.status);
  const { accessToken } = await auth.json();
  const res = await fetch(`/rest/${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: body && JSON.stringify(body),
  });
  const text = await res.text();
  let out = text;
  try {
    out = JSON.stringify(JSON.parse(text), null, 2);
  } catch {}
  console[res.ok ? 'log' : 'error'](
    `${method} /rest/${path} → ${res.status}\n${out}`,
  );
};
```

Дальше по одной команде. Первая строка — пробный запуск, он ничего не пишет. Вторую запускайте, только когда отчёт первой понятен.

- [ ] Состояние: что уже `applied: true`, пропустить и отметить.

  ```js
  await sfl('GET', 'migrations/status');
  ```

- [ ] `drop-player-captain-flag`. S10.135

  ```js
  await sfl('POST', 'migrations/drop-player-captain-flag', {});
  await sfl('POST', 'migrations/drop-player-captain-flag', { apply: true });
  ```

- [ ] `game-review-status`. S10.142

  ```js
  await sfl('POST', 'migrations/game-review-status', {});
  await sfl('POST', 'migrations/game-review-status', { apply: true });
  ```

- [ ] `copy-nickname-to-user` — до `apply` разобрать `conflicts` и `taken`. S10.155

  ```js
  await sfl('POST', 'migrations/copy-nickname-to-user', {});
  await sfl('POST', 'migrations/copy-nickname-to-user', { apply: true });
  ```

- [ ] `forecast-backfill` — прогноз для уже опубликованных игр; `skipped` должен быть пуст. S10.148

  ```js
  await sfl('POST', 'migrations/forecast-backfill', {});
  await sfl('POST', 'migrations/forecast-backfill', { apply: true });
  ```

- [ ] Игры на проверке подтверждать **от старых к новым**: прогноз каждой игры считается по тем, что опубликованы раньше. S10.148

- [ ] `media-copies` — до включения флагов фото. Том и коллекция `media` пусты, поэтому в пробном запуске ожидается `photos: 0`; иначе остановиться и сказать агенту. S15.2, S15.3

  ```js
  await sfl('POST', 'migrations/media-copies', {});
  await sfl('POST', 'migrations/media-copies', { apply: true });
  ```

- [ ] `media/check` — после `media-copies`, только пробный запуск; `recordsWithoutFile` должен быть пуст. S15.12

  ```js
  await sfl('POST', 'media/check', {});
  ```

- [ ] `ensure-permissions` **×3** — новые права `claims.answer`, `tags.manage`, `server.read`. S10.91, S14.2, S9.3

  ```js
  await sfl('POST', 'migrations/ensure-permissions', {});
  await sfl('POST', 'migrations/ensure-permissions', { apply: true });
  ```

- [ ] Ещё раз состояние: скопировать ответ и прислать агенту, он заполнит колонку prod в [таблице миграций](runbooks/migrations.md#состояние).

  ```js
  await sfl('GET', 'migrations/status');
  ```

- [ ] Включить автоматический дамп базы: строка `BACKUP_ENABLED=true` в `/opt/sfl/prod/.env`, перезапуск и проверка лога ([команды](runbooks/mongo-backup.md#автоматический-дамп-на-сервере)). Том и `mongodump` появятся с выкатом сами. Удобно сделать вместе с заменой секретов из раздела 0: перезапуск один. S6.10

## 4. Проверить

- [ ] Сколько опубликованных матчей S26/27 без MVP. На сайте F12 → Console, скрипт только читает открытый список. Прислать агенту число; сами матчи не меняются. [S10.157](backlog/E10-product-features/S10.157.md)

  ```js
  await (async () => {
    const url = '/rest/games?season=2027&status=published&limit=100';
    const { data } = await (await fetch(url)).json();
    const none = data.filter(
      g => !g.statistics.some(s => s.isMVP || s.mvpPlace),
    );
    console.log(`Без MVP: ${none.length} из ${data.length}`);
    console.table(none.map(g => ({ number: g.number, date: g.playedAt })));
  })();
  ```

- [ ] `/admin/server`: через пару минут есть точки графиков; диск и память сходятся с `df -h`, `free -h` и отчётом в Summary деплоя. Скриншот — агенту. S9.3

- [ ] Скачать один автоматический дамп с сервера и проверить восстановление в локальную базу ([команды](runbooks/mongo-backup.md#автоматический-дамп-на-сервере)). Агенту написать только «восстановился» или текст ошибки. S6.10

- [ ] Проверить комментарии: войти, написать комментарий к опубликованному матчу, затем другой человек с ролью модератора или выше одобряет его в `/admin/comments`. Свой комментарий одобрить нельзя, поэтому нужен второй проверяющий. S10.22, S10.92

- [ ] Локальный клиент на прод-данных: `pnpm dev:client:prod-data https://<адрес прода>`, затем https://localhost:4200 ([подготовка и перенос входа](development.md#локальный-клиент-на-прод-бэкенде-только-чтение)). Данные видны, в Console нет ошибок CORS, сохранение (например, игры) отклоняется с кодом 405. На сервере ничего не меняется. Агенту написать «работает» или текст ошибки. S11.14

- [ ] Сверить старые матчи с календарём лиги: на сайте F12 → Console, скрипт только читает открытый список матчей. Прислать агенту строку «Матчей: …, не сходится: …» и таблицу, если она не пустая. Можно сделать и до выката. [S10.82](backlog/E10-product-features/S10.82.md)

  ```js
  await (async () => {
    const DAY = 864e5;
    const start = s => {
      const d = Date.UTC(s - 1, 11, 1);
      return d + ((6 - new Date(d).getUTCDay() + 7) % 7) * DAY;
    };
    const bad = [];
    let all = 0;
    for (let s = 2010; s <= new Date().getUTCFullYear() + 1; s++) {
      const res = await fetch(`/rest/games?season=${s}`);
      if (!res.ok) return console.error('Сезон', s, 'ошибка', res.status);
      for (const g of (await res.json()).data) {
        const at = new Date(g.playedAt);
        const day = Math.floor(at / DAY) * DAY;
        const y = at.getUTCFullYear();
        const season = day >= start(y + 1) ? y + 1 : y;
        const number = Math.floor((day - start(season)) / (7 * DAY)) + 1;
        const saturday = at.getUTCDay() === 6;
        all++;
        if (!saturday || season !== g.season || number !== g.number)
          bad.push({
            дата: g.playedAt,
            суббота: saturday,
            'в базе': `${g.season} № ${g.number}`,
            'по правилу': `${season} № ${number}`,
          });
      }
    }
    console.log(`Матчей: ${all}, не сходится: ${bad.length}`);
    console.table(bad.slice(0, 30));
  })();
  ```

## 5. Включить флаги

Здесь только флаги, которые **включены в dev и выключены в prod**: функция сделана и ждёт прода. Остальные выключенные флаги — в [ff-adoption.md](design/ff-adoption.md). Флаг меняет агент в `environment.prod.ts`: посмотрите функцию в dev и скажите, какую группу включать. На проде она появится со следующим выкатом.

- [ ] **Теги, сайт:** `FF_PAGE_TAGS` — когда у матчей появятся теги, иначе страница пустая. S14.5
- [ ] **Фото и видео, сайт:** `FF_PAGE_MEDIA` и `FF_MEDIA_PAGE` (только вместе), `FF_GAME_MEDIA`, `FF_PLAYER_MEDIA`, `FF_HOME_PHOTOS` — когда загружены первые фото. S15.9, S15.11
- [ ] **История матча, админка:** `FF_ADMIN_HISTORY` — после выката S10.158 посмотрите в dev: чужой матч на проверке, правка, «To check» → «Reviewer edits». Миграция не нужна. S10.158
- [ ] **Уведомления:** `FF_NOTIFICATIONS` — утвердите макет (`docs/design/canvas/Notifications.dc.html`) и посмотрите в dev колокольчик и `/notifications`. Лучше включить вместе с `FF_ADMIN_HISTORY`: часть уведомлений ведёт в «Reviewer edits». Миграция не нужна. S10.159

## 6. Решить

- [ ] Оставить ли загрузку фото с компьютера запасным путём, когда заработает импорт из Google Photos. S15.5, S15.8
- [ ] Делать ли фото на главной и в карточках (S15.11) только после критики экранов (S15.16).

## Регулярно

Эти пункты не удаляются: после выполнения меняется дата.

| Что                                                 | Как часто                            | Последний раз        |
| --------------------------------------------------- | ------------------------------------ | -------------------- |
| `pnpm db:backup-prod` и копия архива вне компьютера | раз в месяц и перед каждой миграцией | 24.12.2026, проверен |
| Копия папки с фото вне mvps.net                     | раз в месяц, когда фото включены     | ни разу              |
| Оплата VPS                                          | раз в месяц, проверить дату в панели | —                    |
| Автокопии mvps.net включены (не отключать)          | раз в месяц взглянуть в панель       | 24.12.2026           |

## Выполнено

Дата, что сделано, история. Новое сверху.

- 25.12.2026 — после миграций `copy-nickname-to-user`, `ensure-permissions` и `media-copies` включены в prod профиль, теги, фото и видео в админке, аватары; на сайте появятся со следующим выкатом. S10.90, S10.91, S14.3, S14.6, S15.4, S15.8, S15.10
- 25.12.2026 — владелец попросил включить все готовые флаги. В prod включены release notes, сравнение систем счёта, ход матча (лента голов, ход счёта, голы по видам), комментарии к матчам с модерацией; на сайте появятся со следующим выкатом. S10.51, S10.70, S10.150, S10.22, S10.92
- 25.12.2026 — фото игроков на проде проверены после выката 1.88.0: 244 игрока, чужих и повторных фото нет. S13.14
- 25.12.2026 — папка `~/sfl-private/` скопирована вне компьютера, не в GitHub.
- 25.12.2026 — оба файла бэкапа `prod-2026-12-24-2117` скопированы вне компьютера.
- 25.12.2026 — `SITE_URL` в GitHub исправлен на адрес с `https://`, действует со следующей сборки образа. S7.14
- 25.12.2026 — решено: оригиналы фото в Google Photos, видео на YouTube, на сервере только копии. S9.3, S15.18
- 24.12.2026 — второй аудит проведён: обхода S13.1 не найдено, новые находки в S13.6 и S13.14–S13.16 ([отчёт](audits/security-2026-12-24-2.md)).
- 24.12.2026 — S13.1 закрыта в коде: ранг проверяется на всех путях к учётной записи через игрока. S13.1
- 24.12.2026 — бэкап базы `prod-2026-12-24-2117` сделан и проверен: 16 коллекций совпали. S10.135, S10.142, S10.155, S15.2
- 24.12.2026 — копия фото перед выкатом не нужна: том пуст, 0 файлов. S15.2, S15.12
- 24.12.2026 — имя тома с фото проверено: `sfl-prod_media`. S9.3
