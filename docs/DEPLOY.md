# Обновление сервера до версии с изоляцией салонов (этап 1)

Всё выполняется на сервере в папке проекта (`~/ELSA_BEAUTY/ELSA_BEAUTY_git`).
Сначала проверьте на Mac (раздел в конце), потом сервер.

## 0. Резервные копии (обязательно)

```bash
cd ~/ELSA_BEAUTY/ELSA_BEAUTY_git
mkdir -p ~/backups
# база целиком
docker compose exec -T db pg_dump -U postgres -Fc ELSA_BEAUTY > ~/backups/elsa_$(date +%F).dump
ls -lh ~/backups/
# фото мастеров и клиентов: при обновлении git удалит их из папки проекта
cp -a backend/uploads ~/backups/uploads_$(date +%F)
```

Восстановление базы при необходимости:
`docker compose exec -T db pg_restore -U postgres -d ELSA_BEAUTY --clean < ~/backups/elsa_ДАТА.dump`

## 1. Получить новую версию

```bash
git fetch origin
git checkout security/stage-1
# вернуть фото на место (теперь они не хранятся в git)
mkdir -p backend/uploads && cp -an ~/backups/uploads_$(date +%F)/. backend/uploads/
```

## 2. Файл с настройками `.env` (рядом с docker-compose.yml)

Раньше секреты были прописаны прямо в `docker-compose.yml` и попадали в образ
из `backend/.env`. Теперь они в одном файле `.env` в корне проекта:

```bash
cp .env.example .env
nano .env
```

- `DB_PASSWORD` — **текущий** пароль базы (сейчас это `postgres`; пароль из
  `.env` не меняет пароль уже созданной базы). Сменить его — шаг 6.
- `ACCESS_TOKEN_SECRET` — новый случайный ключ:
  `node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"`
  (или `openssl rand -base64 48`). Все пользователи один раз войдут заново.
- `MAIL_USER`, `MAIL_PASS`, `OPENROUTER_API_KEY` — перенесите из `backend/.env`.
- `CORS_ORIGINS` — адрес, с которого открывают приложение (`https://app.elsaerp.com`).

## 3. Миграции базы

```bash
docker compose build backend
docker compose run --rm backend npm run migrate
```

В конце должно быть `Migrations complete`. Строки `WARNING` прочитайте:
так помечаются, например, пользователи с одинаковым email в разных филиалах
(их копии переименованы в `имя+dup2@...` и отключены).

## 4. Запуск

```bash
docker compose up -d --build
docker compose ps          # все три контейнера "running"/"healthy"
curl -s localhost:3000/api/health   # {"ok":true}
```

Порты базы (5433) и API (3000) теперь доступны только с самого сервера.
Если nginx на сервере проксирует на них — всё продолжит работать. Если вы
открывали API напрямую по `http://IP:3000` — перенастройте через nginx/HTTPS.

## 5. Права владельца для вашей учётной записи

После миграции каждый существующий салон стал отдельным аккаунтом, а все
бывшие «admin» остались администраторами своего филиала. Чтобы получить
права владельца (открывать филиалы, управлять всеми пользователями):

```bash
docker compose exec db psql -U postgres -d ELSA_BEAUTY \
  -c "UPDATE public.users SET role = 'owner' WHERE lower(email) = 'ваш@email'"
```

Новых клиентов (салоны) заводите командой — она создаёт аккаунт, владельца
и первый филиал и печатает временный пароль:

```bash
docker compose run --rm backend npm run create-account -- \
  --name "Salon Lola" --email owner@salonlola.es --plan standard --branch "Lola Centro"
```

## 6. Демо-доступ

Раньше все, кто регистрировался на демо, становились админами одного общего
филиала `salon_demo` и видели данные и контакты друг друга. Теперь каждый
получает свой отдельный демо-салон — копию «замороженного» шаблона.

1. Сделайте шаблон из `salon_demo`:
   ```bash
   docker compose run --rm backend npm run demo-template -- snapshot --from salon_demo
   ```
   По умолчанию копируются только услуги, товары, расходы и ставки НДС.
   Чтобы в демо были ещё примеры клиентов, мастеров и записей, добавьте
   `--include-sample-data` — но только если в `salon_demo` нет данных живых
   людей. Повторяйте, когда захотите обновить демо.
   Пока шаблона нет, форма демо-регистрации отвечает «попробуйте позже».
2. Разведите старых демо-пользователей по отдельным демо-салонам (их логины и
   пароли не меняются; свои email укажите в `--keep`):
   ```bash
   docker compose run --rm backend npm run demo-template -- split-users \
     --tenant salon_demo --keep ваш@email
   ```

## 7. Сменить пароль базы (рекомендуется)

```bash
docker compose exec db psql -U postgres -c "ALTER USER postgres PASSWORD 'новый_длинный_пароль'"
nano .env    # DB_PASSWORD=новый_длинный_пароль
docker compose up -d backend
```

---

## Проверка на Mac перед сервером

```bash
cd ~/elsa_beauty
git fetch origin && git checkout security/stage-1
cd backend && npm install
# в backend/.env добавьте ACCESS_TOKEN_SECRET длиной от 32 символов
npm run migrate
npm start
# в другом окне
cd ../frontend && npm install && npm run dev
```

Автотесты безопасности (на отдельной тестовой базе, не на рабочей):
создайте `backend/.env.test` по образцу `.env` с `DB_NAME=elsa_test`, затем
`./test/prepare-db.sh && npm test`.

---

# Обновление: отчёты (этап 3)

Миграция `003` пересчитывает все записи и оплаты каждого салона и на это
время блокирует таблицы (секунды на салон). Поэтому приложение на время
обновления останавливается.

```bash
cd ~/ELSA_BEAUTY/ELSA_BEAUTY_git
./scripts/backup.sh                      # свежая копия перед обновлением
git fetch origin && git checkout stage-3/reports && git pull
docker compose build
docker compose stop backend
docker compose run --rm backend npm run migrate
docker compose up -d
curl -s localhost:3000/api/health        # {"ok":true}
```

Строки `WARNING ... have no VAT rate` в выводе миграции: у этих оплат не
указана ставка НДС, в отчётах они считаются без НДС. Строки
`... point to a deleted item ...`: оплаты, ссылающиеся на удалённый товар
или расход, — остаются как были.

## Ежедневные резервные копии

```bash
chmod +x scripts/backup.sh
./scripts/backup.sh                      # проверить вручную: "backup OK"
crontab -e
# добавить строку (каждый день в 03:15):
15 3 * * * /home/elsa/ELSA_BEAUTY/ELSA_BEAUTY_git/scripts/backup.sh >> /home/elsa/backups/backup.log 2>&1
```

Копии хранятся 14 дней в `~/backups`. Чтобы они не пропали вместе с
сервером, заведите Hetzner Storage Box и впишите в `.env`
`BACKUP_REMOTE=uXXXXX@uXXXXX.your-storagebox.de:elsa-backups/` (вход по
SSH-ключу).

# Обновление: возвраты и нумерация счетов (этап 4)

Миграция `004` присваивает номера всем уже записанным оплатам клиентов
(по дате, отдельно в каждом салоне) и даёт каждому салону свой префикс
номера. Миграция `005` удаляет старые отчётные представления.

```bash
cd ~/ELSA_BEAUTY/ELSA_BEAUTY_git
./scripts/backup.sh
git fetch origin && git checkout stage-4/credit-notes && git pull
docker compose build
docker compose stop backend
docker compose run --rm backend npm run migrate
docker compose up -d
curl -s localhost:3000/api/health        # {"ok":true}
```

## НДС 21 % там, где ставка не указана

Сначала посмотреть, что изменится (ничего не меняет):

```bash
docker compose run --rm backend npm run set-missing-vat -- --rate 21 --dry-run
```

Оплаты с номером счёта — это выданные счета, по умолчанию их НДС не
меняется, они только перечисляются. Сейчас все салоны на сервере
демонстрационные, поэтому меняем и их:

```bash
docker compose run --rm backend npm run set-missing-vat -- --rate 21 --include-issued
```

Для реального клиента `--include-issued` не использовать.

## Данные до конца года в salon_demo

Записи с понедельника по субботу до 31 декабря; все прошедшие записи
завершены и оплачены, плюс продажи товаров и ежемесячные расходы.
Повторный запуск ничего не дублирует.

```bash
docker compose run --rm backend npm run demo-data -- --schema salon_demo --force
```

`--force` нужен, потому что salon_demo принадлежит вашей обычной учётной
записи, а не демо-аккаунту. Для салона клиента эту команду не запускать.

Чтобы новые демо-аккаунты получали эти данные, обновите шаблон:

```bash
docker compose run --rm backend npm run demo-template -- snapshot --from salon_demo --include-sample-data
```

## После обновления

В «Settings» каждого салона проверьте префикс номера счёта (по умолчанию
первые три буквы названия, у второго салона с тем же началом — `LOL2` и
т. д.). Префикс можно менять, пока в этом году в салоне нет выданных счетов.

# Обновление: дашборд и календарь (этап 5)

Миграция `006` добавляет в настройки салона часы работы, рабочие дни и
цель по выручке на месяц. Данные не меняются.

```bash
cd ~/ELSA_BEAUTY/ELSA_BEAUTY_git
./scripts/backup.sh
git fetch origin && git checkout stage-5/dashboard && git pull
docker compose build
docker compose run --rm backend npm run migrate      # applied 006_dashboard_settings.sql
docker compose up -d
```

После обновления в «Settings» каждого салона заполните блок «Opening hours
and goal»: часы работы, рабочие дни и цель по выручке на месяц (с НДС).
Без цели шкала Revenue сравнивает с теми же датами прошлого года.

# Обновление: лендинг, форма связи, письмо с демо (этап 6)

Новое в backend: `POST /api/contact` (форма «Contact Us» на elsaerp.com).
Заявки уходят на `info@elsaerp.com` (адрес можно сменить переменной
`INFO_EMAIL` в `.env`), отправитель получает копию.

Миграции: `public/003` (AI только в Pro и Enterprise) и `tenant/007` (фото
у услуг и товаров).

```bash
cd ~/ELSA_BEAUTY/ELSA_BEAUTY_git
./scripts/backup.sh
git checkout main && git pull
docker compose build backend frontend
docker compose run --rm backend npm run migrate
docker compose up -d --force-recreate backend frontend
```

Папка с фото должна принадлежать пользователю контейнера (uid 1000), иначе
загрузка фото падает с ошибкой. Один раз:

```bash
sudo chown -R 1000:1000 backend/uploads
```

Старые фото, удалённые с диска при обновлении на этапе 1, восстанавливаются
из истории git (git при этом не меняется):

```bash
git archive 8657ca6^ backend/uploads | tar -x -C .
sudo chown -R 1000:1000 backend/uploads
```

Лендинг — это статические файлы из `frontend-landing/dist`. Узнать, откуда
nginx отдаёт elsaerp.com:

```bash
sudo nginx -T 2>/dev/null | grep -B2 -A8 "server_name elsaerp.com"
```

Если `root` указывает на `.../ELSA_BEAUTY_git/frontend-landing/dist`, достаточно
`git pull`. Если на другую папку (например `/var/www/elsaerp`), скопируйте файлы:

```bash
sudo cp -r frontend-landing/dist/* /var/www/elsaerp/      # путь из root
```

Проверка: на elsaerp.com откройте Pricing → Enterprise → Contact us и
отправьте сообщение; письмо должно прийти на info@elsaerp.com.

# Обновление: языки, демо на 14 дней, логотип и цвета (этап 7)

Миграции: `public/004` (срок демо у аккаунтов, язык у пользователей; у уже
выданных демо срок 14 дней отсчитывается от момента обновления) и
`tenant/008` (логотип и палитра в настройках салона). Данные не меняются.

```bash
cd ~/ELSA_BEAUTY/ELSA_BEAUTY_git
./scripts/backup.sh
git checkout main && git pull
docker compose build
docker compose run --rm backend npm run migrate      # 004_demo_expiry_language.sql, 008_branding.sql
docker compose up -d
curl -s localhost:3000/api/health                    # {"ok":true}
```

## Ежедневная проверка демо-аккаунтов

Команда раз в день: письмо «демо закончилось» (один раз), напоминание за
3 дня до удаления и удаление демо через 30 дней после окончания. Трогает
только демо-аккаунты.

```bash
docker compose run --rm backend npm run demo-accounts -- cleanup --dry-run   # что будет сделано
crontab -e
# добавить строку (каждый день в 04:10):
10 4 * * * cd /home/elsa/ELSA_BEAUTY/ELSA_BEAUTY_git && docker compose run --rm backend npm run demo-accounts -- cleanup >> /home/elsa/backups/demo-accounts.log 2>&1
```

Ручное управление:

```bash
docker compose run --rm backend npm run demo-accounts -- list
docker compose run --rm backend npm run demo-accounts -- extend --email a@b.com --days 7
docker compose run --rm backend npm run demo-accounts -- upgrade --email a@b.com --plan pro
```

## Больше клиентов в демо (по желанию)

```bash
docker compose run --rm backend npm run demo-data -- --schema salon_demo --force --spread-clients
docker compose run --rm backend npm run demo-template -- snapshot --from salon_demo --include-sample-data
```

Новые демо получают свои email и телефон в настройках, пустые адрес, NIF и
банк и не получают товаров.

## После обновления

- Язык: переключатель внизу меню или Settings → Language, у каждого свой.
- Settings → Logo and colours: загрузите логотип (сначала сохраните данные
  компании), выберите палитру и нажмите Save Settings. Логотип появится в
  меню, в счетах и в печатных отчётах.
