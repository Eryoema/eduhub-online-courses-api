# EduHub — Онлайн курс платформасы (қауіпсіз REST API)

**СӨЖ №2. Қауіпсіз және интеграцияланған REST API веб-қызметін әзірлеу** · Тақырып №13
СӨЖ №1 жобасының жалғасы: JWT аутентификациясы, рөлдік қолжетімділік (RBAC), сыртқы API интеграциясы, Swagger құжаттамасы, тестілеу және Deployment.

| | |
|---|---|
| 🌐 Жарияланған сервис | <https://eduhub-api-p34n.onrender.com> |
| 💻 GitHub | <https://github.com/Eryoema/eduhub-online-courses-api> |
| 📘 Swagger UI | <https://eduhub-api-p34n.onrender.com/api-docs> |
| 🧪 Postman Collection | [docs/postman_collection.json](docs/postman_collection.json) |
| 📄 Есеп | [Есеп_СӨЖ2.pdf](Есеп_СӨЖ2.pdf) |

**Технологиялар:** Node.js ≥ 22.13 · Express 5 · EJS · SQLite (`node:sqlite`) · bcryptjs · jsonwebtoken · swagger-ui-express · node:test · Newman

## Іске қосу (жергілікті)

```bash
npm install
cp .env.example .env      # құпия параметрлерді өзгертіңіз
npm start                 # http://localhost:3000 , Swagger: /api-docs
npm test                  # 48 автотест
npm run test:postman      # Postman коллекциясын Newman арқылы іске қосу (сервер қосулы болуы керек)
```

Деректер қоры `data/courses.db` бірінші іске қосқанда құрылып, демо-деректермен толтырылады.

| Аккаунт | Email | Құпиясөз | Рөл |
|---|---|---|---|
| Әкімші | `admin@eduhub.kz` | `.env` → `ADMIN_PASSWORD` (әдепкі `Admin123!`) | admin |
| Студент | `aliya@mail.kz` | `User123!` | user |
| Студент | `timur@mail.kz` | `User123!` | user |

## Environment Variables

| Айнымалы | Мақсаты | Әдепкі |
|---|---|---|
| `PORT` | Сервер порты | `3000` |
| `NODE_ENV` | `production` режимінде `JWT_SECRET` және `ADMIN_PASSWORD` міндетті | `development` |
| `JWT_SECRET` | JWT қол қою кілті | тек dev үшін әдепкі |
| `JWT_EXPIRES_IN` | Токеннің жарамдылық мерзімі | `2h` |
| `ADMIN_EMAIL` / `ADMIN_PASSWORD` | Бастапқы әкімші | `admin@eduhub.kz` / `Admin123!` (dev) |
| `RATES_API_URL` | Сыртқы валюта API | `https://open.er-api.com/v6/latest` |
| `RATES_TIMEOUT_MS` | Сыртқы API күту уақыты | `5000` |

## 1. Аутентификация (JWT + bcrypt)

| Method | Endpoint | Сипаттама | Status |
|---|---|---|---|
| POST | `/auth/register` | Тіркелу (рөл әрқашан `user`), студент жазбасы жасалады, JWT қайтарылады | 201 / 400 / 409 / 429 |
| POST | `/auth/login` | Email + құпиясөз → JWT | 200 / 400 / 401 / 429 |
| GET | `/auth/me` | Токен иесі | 200 / 401 |

- Құпиясөз `bcrypt` арқылы хэштеледі (10 раунд), ашық түрде еш жерде сақталмайды.
- JWT (HS256) құрамы: `sub` (user id), `role`, `exp`. Кілт — `JWT_SECRET`.
- Токен `Authorization: Bearer <token>` тақырыбымен жіберіледі. Токен жоқ, жарамсыз, басқа кілтпен қол қойылған немесе мерзімі өткен болса — **401** + `WWW-Authenticate`.
- `/auth` маршруттары brute-force-тан қорғалған: бір IP-ден минутына 20-дан көп сұраныс → **429**.

## 2. Рөлдер (RBAC)

| Ресурс | 🌐 Қонақ | 🔑 user | 👑 admin |
|---|---|---|---|
| Курстар, сабақтар, оқытушылар — оқу | ✅ | ✅ | ✅ |
| Курстар, сабақтар, оқытушылар — құру/өзгерту/өшіру | 401 | 403 | ✅ |
| `GET /api/students` (барлығы) | 401 | 403 | ✅ |
| `GET/PUT /api/students/:id` | 401 | тек өзі (басқасы 403) | ✅ |
| `/api/enrollments` | 401 | тек өз тіркелулері | ✅ барлығы |
| `PATCH /api/enrollments/:id` (статус) | 401 | 403 | ✅ |
| `/api/users`, `PATCH /api/users/:id/role` | 401 | 403 | ✅ |

Рөл тағайындау: `PATCH /api/users/:id/role {"role":"admin"}` (тек admin). Жүйеде соңғы admin-ді өшіруге/төмендетуге болмайды (409). Рөл ДҚ-нан әр сұраныста оқылады, сондықтан өзгеріс бірден күшіне енеді.

## 3. Сыртқы API интеграциясы

Сыртқы сервис: **ExchangeRate-API** (`https://open.er-api.com/v6/latest/{BASE}`, кілтсіз).

| Method | Endpoint | Сипаттама |
|---|---|---|
| GET | `/api/integrations/rates?base=KZT&symbols=USD,EUR,RUB` | Валюта бағамдары |
| GET | `/api/courses/:id/price?currencies=USD,EUR` | Курс бағасы шетел валютасында |

Жауап 1 сағатқа кэштеледі. Қателер: қате валюта коды → 400, сыртқы сервис жауап бермеді (5 с) → **504**, байланыс жоқ → **503**, қате/JSON емес жауап → **502**.

## 4. API құжаттамасы

- Swagger UI: **`/api-docs`** (OpenAPI 3.0.3), JSON спецификация: `/api-docs.json`.
- Әр endpoint: сипаттама, параметрлер, request/response JSON мысалдары, status code-тар.
- **Authorize** батырмасы → `bearerAuth` (JWT) → қорғалған endpoint-терді «Try it out» арқылы тексеруге болады.

## 5. Тестілеу

- `npm test` — **48 автотест** (`tests/api.test.js`, `tests/security.test.js`): тіркелу/кіру, bcrypt хэші, жарамсыз/мерзімі өткен/жалған токен, admin/user қолжетімділігі, иелік тексеруі, рөл тағайындау, сыртқы API (200, кэш, 400, 502, 503, 504), Swagger, 404, 500.
- `npm run test:postman` — Postman коллекциясы (39 сұраныс, 48 тексеру) Newman арқылы: [docs/newman-report.txt](docs/newman-report.txt).
- Postman-да: **Import** → `docs/postman_collection.json` → `baseUrl` айнымалысын өзгерту → **Run collection**. Токендер коллекция айнымалыларына автоматты түрде сақталады.

## 6. Deployment (Render)

1. Жобаны GitHub-қа жүктеу:
   ```bash
   git init && git add . && git commit -m "СӨЖ №2: JWT, RBAC, integration, Swagger"
   git branch -M main
   git remote add origin https://github.com/<user>/<repo>.git
   git push -u origin main
   ```
2. [render.com](https://render.com) → **New → Blueprint** → репозиторийді таңдау. `render.yaml` бәрін өзі баптайды: `npm ci --omit=dev`, `npm start`, `/health` тексеруі, `NODE_VERSION=24`; `JWT_SECRET` және `ADMIN_PASSWORD` кездейсоқ жасалады.
3. Әкімші құпиясөзі: Render Dashboard → сервис → **Environment** → `ADMIN_PASSWORD` (репозиторийде жоқ).
4. Тексеру: `https://<сервис>.onrender.com/health`, `/api-docs`, Postman-да `baseUrl` = сервис адресі.

> Render-дің тегін жоспарында диск уақытша: қайта іске қосылғанда SQLite демо-деректерден қайта құрылады. Тегін сервис 15 минут белсенділік болмаса «ұйықтайды», бірінші сұраныс ~30–50 с алуы мүмкін.

Railway/Fly.io-да да жұмыс істейді: start командасы `npm start`, айнымалылар жоғарыдағы кестеде.

## Жоба құрылымы

```
src/
  server.js, app.js, config.js     — іске қосу, Express, env конфигурациясы
  middleware/auth.js               — authenticate (JWT), authorize (рөл), иелік тексеруі
  middleware/rateLimit.js          — /auth үшін сұраныс шектеуі (429)
  middleware/validate.js, respond.js, errorHandler.js
  routes/auth.js                   — /auth/register, /auth/login, /auth/me
  routes/users.js                  — /api/users (рөлдер)
  routes/integrations.js           — /api/integrations/rates
  routes/courses.js, lessons.js, teachers.js, students.js, enrollments.js, pages.js
  services/currency.js             — сыртқы API клиенті (timeout, кэш, қателер)
  docs/openapi.js                  — Swagger/OpenAPI спецификациясы
  db/schema.sql, database.js, seed.js
views/                             — EJS (+ /login беті)
tests/                             — node:test автотесттері
scripts/build-postman.js           — Postman коллекциясын жасау
docs/                              — диаграммалар, скриншоттар, Postman, Newman есебі
render.yaml, .env.example
```

## Архитектура және ДҚ

![Архитектура](docs/architecture.png)

![ER-диаграмма](docs/er-diagram.png)

СӨЖ №1-дегі CRUD, JSON/XML, валидация және EJS беттері толық сақталған (сипаттамасы — `/docs` бетінде).
