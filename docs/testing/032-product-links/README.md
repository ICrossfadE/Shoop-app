# 032 — Посилання на товари й доступність Supabase

Дата: 26.11.2026. Зміни й перевірки локальні; hosted Supabase, GitHub secrets, активний розклад і production-деплой не змінювалися.

## Реалізація

- Переглянуті архітектура, актуальна SQL-схема/права/receipts, форми/картки/кеш і спільна Android-модель. Перед змінами прочитані локальні Next.js guides для forms/Server Actions, актуальні Supabase Project Pausing/Database Functions та GitHub Actions schedule/action docs.
- `products.product_url`: опціональний URL у створенні/редагуванні й локальних чернетках, HTTP/HTTPS до 2048 символів. Порожнє значення очищує URL. Валідація у формі, Server Action і БД; повторна перевірка кешованого URL перед рендерингом посилання.
- Картка з URL має спільну рамку `var(--accent)` і native anchor поверх усього вмісту, `target="_blank"`, `rel="noopener noreferrer"`. Кнопки завершення/меню вище посилання; checkbox пакетного вибору поза карткою. Посилання має нативний long press/контекстне меню браузера; на картках без URL збережено чинний long press для дій.
- Чинні RLS, членство, незмінність завершених товарів, авторство, SHA256 ID й ідемпотентні receipts збережені. Старі RPC/відсутній URL у payload не стирають посилання. Відновлені невизначені чернетки попередньої версії повторюються без нового ключа URL, щоб зберегти hash старого payload. Версія listKey оновлена для повторного читання snapshots.
- Зовнішній GitHub Actions workflow робить 4 read-only RPC на добу. `shopik_health` повертає тільки boolean наявності таблиці через каталог PostgreSQL, без читання бізнес-рядків, фейкових записів або service_role. TypeScript-скрипт працює на Node 24 без npm install.
- Нових залежностей застосунку немає. Для SQL-стенду відновлено потрібний PGlite 0.3.14 в окремому тимчасовому каталозі поза репозиторієм.

## Перевірки

| Перевірка | Результат |
| --- | --- |
| Веб: `npm run lint` | PASS |
| Веб: `npm test` | PASS, 49 тестів |
| Веб: `npm run build -- --webpack` | PASS, включно з TypeScript |
| Android: `npm run typecheck` і `npm test` | PASS, 44 тести |
| `node scripts/check-sql.mjs` | PASS, 18 міграцій, 16 SQL/RLS-файлів |
| TypeScript CLI перевірки БД | PASS: успіх, HTTP 503, false, мережевий збій і відсутні env, без витоку ключа |
| Production E2E: Edge → Server Actions → тимчасовий PostgreSQL | PASS: створення, валідація, SHA256 ID, редагування, reload, очищення URL |
| Native anchor та hit testing | PASS: нова вкладка, повне покриття назви/опису/автора/ціни, окремі меню й завершення |
| 6 тем × 320/390/1280 px | PASS, 18 комбінацій: суцільна accent-рамка з усіх чотирьох боків, повний overlay, доступні кнопки, без overflow |

SQL-тести також перевіряють повтор з тим самим operation ID, відмову при іншому URL з тим самим ID, збереження посилання старими клієнтами, NULL/порожній URL, спільне редагування без зміни автора, заборону небезпечних прямих UPDATE, незмінність завершеного товару та ізоляцію стороннього акаунта. Public health RPC не надає anonymous SELECT товарів.

Після випадкового скасування відновлено link-overlay в OrderCard. Рамка явно задає `border: 1px solid var(--accent)`, щоб старе правило `.product-row:last-child { border-bottom: 0 }` не прибирало її нижню частину. Браузерна перевірка вимірює товщину й суцільний стиль усіх чотирьох меж саме на картці `:last-child`.

Для E2E використано наявний ізольований Auth/PostgREST стенд; він не звертається до hosted Supabase. Сторінка призначення нової вкладки підставлена локальним браузерним route. Новий розклад на GitHub і врахування цих запитів алгоритмом Supabase ще не перевірені; це best-effort підтримка активності, не гарантія від pausing. Ліміт 2 активних Free-проєктів залишається. У публічних GitHub-репозиторіях schedule може вимкнутися після 60 днів без активності.

## Відтворення E2E

Після production build, у `shopik-app`, із наявними тестовими runtime:

```powershell
$env:SHOPIK_SQL_MODULES = 'PATH_TO_PGLITE_NODE_MODULES'
$env:SHOPIK_BROWSER_MODULES = 'PATH_TO_PLAYWRIGHT_NODE_MODULES'
$env:SHOPIK_CHECK_PRODUCT_LINKS = '1'
$env:SHOPIK_CHECK_OUTPUT = 'ABSOLUTE_PATH_TO_032_ARTIFACTS'
node scripts/check-invites.mjs
```

На Windows для локальних портів/Edge та production build може знадобитися виконання поза sandbox. Результат: [result.json](artifacts/result.json), [світла тема](artifacts/product-light-390.png), [темна тема](artifacts/product-dark-390.png). Увімкнення hosted-схеми й GitHub workflow: [SUPABASE.md](../../SUPABASE.md).
