## Посилання на товари та перевірка доступності — 26.11.2026

Після застосованих міграцій 001–016 виконати **лише нові**, у такому порядку:

1. `supabase/migrations/202611260017_product_links.sql` — опціональна колонка `products.product_url`, перевірка HTTP/HTTPS, збереження через чинну ідемпотентну операцію. Старі рядки отримують NULL; старі RPC/клієнти зберігають наявний URL при редагуванні інших полів.
2. `supabase/migrations/202611260018_database_health.sql` — RPC `shopik_health`, що повертає лише boolean доступності таблиці. Виконується з правами викликача, не читає рядків товарів і не змінює RLS.

Спочатку перевірити на тестовій копії: `supabase/tests/product_links.sql` і `supabase/tests/database_health.sql` (обидва з ROLLBACK). Потім застосувати міграції до цільового проєкту та розгорнути нову збірку вебу. Hosted БД у цій зміні автоматично не оновлюється. SHA256 ID та Google/Supabase Auth збережені.

### Що робити з автоматичною паузою Free

[Supabase](https://supabase.com/docs/guides/platform/free-project-pausing) оцінює активність БД за попередні 7 днів: зазвичай достатньо кількох запитів щодня. Підготовлена зовнішня перевірка `.github/workflows/supabase-health.yml` викликає реальний read-only RPC чотири рази на добу: 02:23, 08:23, 14:23, 20:23 UTC. Вона працює без відкритої вкладки Shopik, не створює фейкових товарів і не потребує service_role, PAT чи встановлення npm-пакетів у CI. Повернення Auth/статичної сторінки не використовується як доказ роботи БД.

У GitHub репозиторію → Settings → Secrets and variables → Actions створити repository secrets:

- `SUPABASE_URL` — значення `NEXT_PUBLIC_SUPABASE_URL`.
- `SUPABASE_PUBLISHABLE_KEY` — значення публічного publishable key; для старого проєкту можна використати публічний anon key. Не використовувати service_role/secret key.

Workflow має потрапити до default branch, Actions мають бути ввімкнені. Після міграції 018 запустити Actions → Supabase database health → Run workflow; очікується `PASS: Supabase database is available`. У разі помилки job завершується невдало; увімкнути GitHub Actions notifications у своєму GitHub-профілі. Локальна ручна перевірка з `.env.local`: `cd shopik-app`, потім `npm run test:database-health`.

Це best-effort підтримка активності й перевірка доступності, **не гарантія від паузи**: гарантію від автоматичного pausing Supabase дає платний план. Ліміт **2 активні Free-проєкти** не змінюється. Уже призупинений проєкт спершу відновити через Dashboard → Resume. Сам Supabase Cron не є зовнішнім контролером і не допоможе після паузи.

[GitHub schedule](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule) може затримуватися; у публічному репозиторії розклад вимикається після 60 днів без активності репозиторію. У такому разі відновити workflow або запускати цей самий TypeScript-скрипт зовнішнім планувальником з Node.js 24 і двома env-змінними. Фіктивні коміти не створюються.

## Виправлення відсутньої таблиці повторів — міграція 016

Якщо тест 019 або correct_expense_price повертає 42P01 для shopik_private.expense_price_receipts, функція з 015 уже існує, але її залежність із 013 відсутня. Для цього стану додано окремий файл supabase/migrations/202611030016_expense_price_receipts_repair.sql. Застосувати його повністю після 015, потім повторити весь supabase/tests/shopping_workflow.sql. Якщо попередній запит залишив відкриту помилкову транзакцію, спершу окремо виконати ROLLBACK.

016 створює таблицю лише за її відсутності, вмикає RLS, забороняє прямий доступ клієнтів і відновлює authenticated-only виконання RPC. Наявні receipts зберігаються; повторне виконання 016 безпечне. Не повторювати 013 поверх 015: її стара функція повернула б попереднє обмеження лише для автора.

Перевірено check-expense-receipt-recovery.mts: точне відтворення 42P01 без 013, відновлення та повтор 016, збереження наявних receipts і закритих прав доступу; після відновлення пройшли expense_price.sql і shopping_workflow.sql. Повний SQL-прогін: 16 міграцій і 14 SQL/RLS-файлів. Hosted Supabase агентом не змінювався.

## Оновлення 019 — міграція 015

Для нової збірки задачі 019 після вже застосованих 001–014 виконати supabase/migrations/202611030015_shopping_workflow.sql. Вона додає quantity, незмінний план витрати, видалення тегів зі збереженням історії, OR-фільтри, спільне керування покупками та пакетне завершення. Перед production — перевірити міграцію й supabase/tests/shopping_workflow.sql у тестовому проєкті; після міграції розгорнути код. До оновлення БД нові серверні операції недоступні.

Локальні перевірки 15 міграцій, 14 SQL/RLS-файлів та production E2E пройшли; hosted БД не змінювалася. Відтворення й межі: [звіт 019](testing/019-shopping-workflow/README.md).

# Supabase: перший запуск

## Задача 017 — фактична ціна витрат

Після перевірених міграцій 001–012 застосувати **лише нову** `supabase/migrations/202611010013_expense_price.sql`. Старі міграції не повторювати. Потім виконати весь `supabase/tests/expense_price.sql` у тестовому проєкті; він завершується rollback і перевіряє авторство, архівність, корекцію/підсумки, безпечні повтори, застарілу суму та заборону прямого UPDATE. Перезапустити застосунок або розгорнути нову збірку. Без міграції 013 форма показує повідомлення про необхідність оновити схему.

017 перевірено на локальних PGlite і PostgreSQL з усіма міграціями, окремими з'єднаннями та production-браузерним fixture. Hosted Supabase агентом не змінювався; після застосування міграції на цільовому середовищі перевірити корекцію автором, відмову іншому учаснику/власнику чужої витрати та незмінність архіву. Звіт: `docs/testing/017-mobile-ux/README.md`.

Етап 007: застосувати лише `supabase/migrations/202610290007_account_settings.sql`, потім виконати весь `supabase/tests/account_settings.sql`. Очікується `PASS: personal themes, validation, profile isolation and metadata sync`. Налаштування доступні на `/settings`, теги — `/settings#tags`, категорії — `/settings#categories`; `/tags` перенаправляє в налаштування. Початкова тема світла. Після зміни схеми перезапустіть dev-сервер.

Етап 006: застосувати тільки `supabase/migrations/202610290006_logic_ui.sql`, потім виконати весь `supabase/tests/logic_ui.sql`. Очікується `PASS: final completion, active lists, immutable tags, scoped authors and deletion`. Попередні міграції не повторювати. Завершені покупки приховані з категорій і не повертаються в активні; створення/збереження та видалення витрат залишаються атомарними.

## Локальні параметри

У `shopik-app/.env.local` додайте:

```dotenv
NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=YOUR_PUBLISHABLE_KEY
```

Для старих проєктів замість publishable key підтримується `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
`.env.local` ігнорується Git. Не додавайте сюди service_role, secret key або Google Client Secret.
Після змін перезапустіть dev-сервер; у Vercel ці значення потрібно додати до Environment Variables і виконати redeploy.

## База даних

У Supabase SQL Editor виконайте `supabase/migrations/202610290001_auth_workspaces.sql` один раз.
Міграція атомарна: створює таблиці, індекси, RPC і RLS в одній транзакції.
Для перевірки виконайте `supabase/tests/auth_workspaces.sql` у тестовому проєкті.
Тест перевіряє повторне створення Workspace, ізоляцію двох користувачів, заборону прямої зміни членства й анонімного доступу; наприкінці робить rollback.

## Google OAuth

1. Supabase → Authentication → Sign In / Providers → Google: увімкніть Google та збережіть Client ID і Client Secret із Google Cloud.
2. Google Cloud → OAuth Web Client → Authorized redirect URIs: адреса Supabase `https://YOUR_PROJECT.supabase.co/auth/v1/callback` (точне значення скопіюйте з Supabase).
3. Supabase → Authentication → URL Configuration:
   - локальний Site URL: `http://localhost:3000`;
   - Redirect URLs: `http://localhost:3000/auth/callback`;
   - для публікації: Site URL вашого production-домену та `https://YOUR_DOMAIN/auth/callback` у Redirect URLs.
4. Якщо Google OAuth працює в Testing mode, додайте потрібні облікові записи до Test users.

## Запуск і перевірка

У `shopik-app`:

```sh
npm install
npm run dev
```

Відкрийте `/`: без сесії має відбутися перехід на `/login`.
Увійдіть через Google: має відкритися «Мій простір» із роллю «Власник».
Оновіть сторінку й відкрийте другу вкладку: сесія збережена, Workspace один.
Вийдіть: `/` знову спрямовує на `/login`.
Другий Google-акаунт в окремому профілі браузера має отримати інший Workspace.
Відхилення OAuth має повертати на сторінку входу з повідомленням і можливістю повторити.

Автоматичні перевірки: `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`.
`npm run test:supabase` перевіряє справжній проєкт із `.env.local`: Google Provider, наявність таблиць і RPC, заборону анонімного читання та створення Workspace. Не створює тестових користувачів і не виводить ключі чи рядки таблиць.
Після production build: `npm run test:smoke` запускає власний сервер на порту 3187, перевіряє захист головної сторінки, сторінку входу, відмову OAuth, некоректний код, заборону зовнішнього перенаправлення, пошкоджену та підроблену cookie сесії й зупиняє сервер. Потребує коректного `.env.local` і доступу до Supabase Auth для перевірки підробленого токена.
Для `npm test` потрібен Node.js із підтримкою запуску TypeScript (у робочому середовищі Node 24).

## Стан перевірки авторизації — 29.10.2026

Пройшли `lint`, `typecheck`, 4 тести конфігурації, production build через Webpack, розширені HTTP-тести та `test:supabase`.
Підтверджено: неавторизована, пошкоджена й підроблена сесії не відкривають Workspace; некоректний OAuth callback повертає на сторінку входу; зовнішнє перенаправлення відхиляється; відповіді мають `no-store`; реальний Supabase приймає публічний ключ і відхиляє анонімний доступ до даних та bootstrap RPC.

Користувач повідомив результат запуску `supabase/tests/auth_workspaces.sql`: `set_config: "{}"`, без повідомлення про помилку. За умови виконання всього файлу це означає проходження SQL-перевірок відсутності дублікатів, ізоляції двох користувачів і заборони зміни членства та анонімного bootstrap. Тест завершується `ROLLBACK`; агент самостійно SQL не запускав.

Користувач також підтвердив успішне виконання всіх кроків браузерного сценарію нижче: оновлення сторінки, друга вкладка, logout, захист другої вкладки після оновлення та повторний вхід.

Етап 1 прийнято на основі автоматичних перевірок і результатів, повідомлених користувачем. Автоматичне оновлення токена після закінчення його строку окремо не перевірялося.

Ручний сценарій для чинної сесії:
1. Відкрити `/`, оновити сторінку та відкрити її у другій вкладці: простір залишається доступним.
2. Натиснути «Вийти»: відкривається `/login`; перехід на `/` і оновлення другої вкладки також повертають на `/login`.
3. Увійти через той самий Google-акаунт: відкривається попередній Workspace, а не новий.

Помилка `relation "profiles" already exists` не є очікуваним результатом тесту: тестовий файл не створює таблиць. Перевірте, що запускається `supabase/tests/auth_workspaces.sql`, а не міграція. Якщо файл правильний, потрібен повний SQL `CONTEXT` для перевірки тригерів.

## Межі цього етапу

Теги (задача 005): застосувати лише нову міграцію `supabase/migrations/202610290005_tags.sql`, потім виконати весь `supabase/tests/tags.sql`. Очікуваний результат: `PASS: tags, atomic save, AND filters, expense totals and RLS`. Наявні продукти й витрати зберігаються. `test:supabase` та `test:smoke` включають таблиці, RPC і сторінку тегів.

Підключені Google Login, cookie-сесії, logout та особистий Workspace.
Продукти перенесені в окремий етап: `docs/tasks/003-products.md`. Для них застосовується міграція `202610290002_products.sql`; JSON видалений без імпорту старих записів.

Категорії та витрати: `docs/tasks/004-categories.md`. Послідовно виконати лише нові міграції `202610290003_categories.sql`, потім `202610290004_expenses.sql`. Після цього запустити весь `supabase/tests/categories_expenses.sql`; очікується `PASS: categories, expense lifecycle, Kyiv months and RLS`. Старі міграції не повторювати. `test:supabase` тепер також перевіряє categories, expenses та заборону анонімного виклику місячної статистики.
Запрошення, перемикання Workspace та редагування ролей — наступні етапи.
Паролі не отримуються й не зберігаються Shopik: використовується тільки Google OAuth.

Офіційні джерела:
- [Supabase SSR](https://supabase.com/docs/guides/auth/server-side/creating-a-client?framework=nextjs)
- [Google OAuth](https://supabase.com/docs/guides/auth/social-sign-in/auth-google)

## Етапи 008–009 — нова міграція

Після 007 виконати лише supabase/migrations/202610300008_optimistic_queries.sql. Вона ще не застосована до робочої бази. Не додавати shopik_private до exposed schemas. Потім у тестовому проєкті виконати весь supabase/tests/optimistic_queries.sql (rollback), а в shopik-app — npm run test:supabase -- --optimistic. Перезапустити застосунок або розгорнути нову збірку. Без нових RPC збереження не переходить на старий неідемпотентний шлях. Звіт та обмеження перевірок: docs/testing/008-009/README.md.

## Етап 014 — розширення палітри
Після 008 виконати лише `supabase/migrations/202610310009_color_themes.sql`, потім весь `supabase/tests/color_themes.sql` у тестовому проєкті. Попередні міграції не повторювати. Очікується `PASS: personal themes, validation, profile isolation and metadata sync`. Наявні світла/темна теми й особисті права зберігаються. Далі перезапустити застосунок або розгорнути нову збірку. До застосування 009 нові значення CHECK відхилятиме; інтерфейс покаже помилку й відкотить тему. Зі справжніми двома Google-акаунтами перевірити всі шість тем після reload, навігації, logout/login, пріоритет профілю над cookie та відсутність спалаху. Статус перевірок: `docs/design/015/README.md`; зміни на hosted Supabase агентом не застосовано.

## Задача 011 — авторство та виключення учасника (31.10.2026)

Погоджені правила: завершення покупки доступне всім чинним учасникам; редагування/видалення продукту й категорії — лише автору. Створювати й використовувати категорії можуть усі учасники. При виключенні видаляються продукти учасника, його порожні категорії, а категорії з чужими продуктами передаються власнику без переміщення продуктів. Витрати залишаються незалежними знімками автора/тегів/категорії/суми/дати. Архівні витрати звичайним клієнтом не видаляються.

Застосовувати лише нову `supabase/migrations/202610310010_shared_permissions.sql` після попередніх 001–009. Не повторювати старі міграції. Потім виконати весь `supabase/tests/shared_permissions.sql` у тестовому проєкті (ROLLBACK) та перевірити запуск застосунку. `expenses.product_id` збережений як історичний SHA256 ID без FK на живий продукт; видалення звичайної покупки прибирає витрату через тригер, спеціальне виключення попередньо архівує її. Публічні запис/видалення expenses і зміна членства не надані. Міграція не створює інвайтів чи нових членств.

WorkspaceMembers у налаштуваннях показує публічні display-поля учасників без email/довільного читання профілів, дозволяє власнику виключення й надає вибір між чинними членствами через перевірену HttpOnly cookie. remove RPC перевіряє власника, очікувану дату вступу, блокує Workspace до завершення транзакції, зберігає історію та відкликає членство атомарно. QueryCache й IndexedDB очищають відкликаний scope; created_at членства є епохою відновлення кешу/чернеток після повторного вступу. Метадані перевіряються при поверненні/online та кожні 30 секунд видимого екрана; Realtime й повний офлайн залишаються наступними етапами.

Hosted Supabase не змінювався. Актуальний звіт і межі приймання: `docs/testing/011/README.md`; попередні описи широких прав, каскаду витрат і майбутнього статусу 011 вище є історичними та замінені цим розділом.

## Етап 015 — одноразові посилання
1. Після перевірених попередніх міграцій, включно з `202610310010_shared_permissions.sql`, виконати лише нову `supabase/migrations/202610310011_workspace_invites.sql`. Старі міграції не повторювати. Спочатку перевірити на копії заповненої схеми.
2. Виконати весь `supabase/tests/workspace_invites.sql` у тестовому проєкті. Очікується `PASS: invite ownership, hash-only secrets, preview, one-use, expiry, revocation, budgets and rejoin safety`; дані тесту відкочуються.
3. У Supabase Authentication → URL Configuration додати дозволений app callback `http://localhost:3000/auth/callback?flow=invite` (і відповідний фактичний dev host/port), у production — `https://ВАШ-ДОМЕН/auth/callback?flow=invite`, зберігши звичайний `/auth/callback`. Перевірити, що allowlist цільового проєкту допускає query marker і повернення йде на той самий host. Не додавати довільні зовнішні адреси чи широкі production wildcards. Див. [Supabase Redirect URLs](https://supabase.com/docs/guides/auth/redirect-urls).
4. Google Cloud redirect URI залишається Supabase Auth callback; app marker додається в redirectTo бібліотеки Supabase, не містить invite-токена. Сам секрет передається спочатку в URL fragment, далі тільки в HttpOnly cookie `/invite` на 30 хвилин. HTTPS у production обов'язковий для Secure cookie. Callback застосунку використовує відносні allowlisted Location, щоб reverse proxy не підмінив публічний домен внутрішнім localhost.
5. Розгорнути код і схему узгоджено, перевірити реальними Google-акаунтами створення/вхід/відмову/зміну акаунта/прийняття/вибір простору/відкликання/виключення/новий інвайт. Не відкривати shopik_private через exposed schemas й не використовувати service_role у браузері.
Нових env secrets для створення інвайтів не потрібно: токен криптографічно випадковий, у базі тільки SHA256. Звіт та ліміти: `docs/testing/015-invites/README.md`. Hosted Supabase і його allowlist агентом не змінювалися.

## Етап 016 — особистий простір і перемикання

Після 011 застосувати лише нову `supabase/migrations/202610310012_personal_workspace_recovery.sql`. Номер міграції 012 відповідає задачі 016. Старі міграції не повторювати. Виконати весь `supabase/tests/personal_workspace.sql` (ROLLBACK) на тестовій копії цільової схеми.

У Supabase Authentication → URL Configuration додати точний production callback `https://ВАШ-ДОМЕН/auth/callback?flow=personal` та відповідний dev callback. Зберегти звичайний `/auth/callback` і `?flow=invite`. Site URL має бути публічним production-доменом. Callback Google Cloud залишається Supabase `/auth/v1/callback`.

Поле запрошення приймає тільки посилання з поточного origin застосунку. Після зміни домену створювати посилання на новому публічному домені; старі домени автоматично не довіряються. Змін Supabase/Google/Vercel агент не застосовував. Фактичний набір hosted-міграцій й реальний OAuth після змін потребують перевірки: локальні SQL та OAuth fixture цього не підтверджують. Звіт: `docs/testing/016-workspaces/README.md`.

## Етап 018 — назви просторів

Після наявної міграції `202611010013_expense_price.sql` застосувати лише нову `supabase/migrations/202611020014_workspace_names.sql`. Вона додає право оновлювати тільки `workspaces.name`, RLS власника-члена та перевірку нових назв. Старі рядки не переписуються; NOT VALID дозволяє зберегти можливі старі некоректні назви до їх виправлення, але перевіряє кожен новий запис/оновлення. Старі міграції не повторювати. Запустити весь `supabase/tests/workspace_names.sql` на тестовій копії схеми (ROLLBACK), потім розгорнути код. Без міграції форма поверне помилку збереження. Нових залежностей чи env-змін немає. Звіт: `docs/testing/018-actions-workspace/README.md`.
