// СӨЖ №2: аутентификация, RBAC, сыртқы API интеграциясы, Swagger, 401/403/404/500
const { test, before, after, describe } = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
const { start, stop, api, ctx } = require('./helpers');

before(start);
after(stop);

describe('Аутентификация (JWT + bcrypt)', () => {
  let token;

  test('POST /auth/register → 201, токен, рөлі user', async () => {
    const r = await api('POST', '/auth/register', { email: 'Aibek@Mail.kz', password: 'Secret123', full_name: 'Айбек Сәрсенов', city: 'Алматы' }, { auth: null });
    assert.equal(r.status, 201);
    assert.equal(r.data.token_type, 'Bearer');
    assert.equal(r.data.user.role, 'user');
    assert.equal(r.data.user.email, 'aibek@mail.kz');
    assert.ok(r.data.user.student_id);
    assert.equal(r.data.password_hash, undefined);
    token = r.data.token;
  });

  test('Құпиясөз bcrypt хэші ретінде сақталады', () => {
    const db = require('../src/db/database');
    const { password_hash } = db.prepare("SELECT password_hash FROM users WHERE email = 'aibek@mail.kz'").get();
    assert.match(password_hash, /^\$2[aby]\$\d{2}\$.{53}$/);
    assert.ok(!password_hash.includes('Secret123'));
  });

  test('Тіркелу: қайталанатын email → 409, әлсіз құпиясөз → 400', async () => {
    assert.equal((await api('POST', '/auth/register', { email: 'aibek@mail.kz', password: 'Secret123', full_name: 'Тағы біреу' }, { auth: null })).status, 409);
    const weak = await api('POST', '/auth/register', { email: 'x@mail.kz', password: 'short', full_name: 'Әлсіз Құпия' }, { auth: null });
    assert.equal(weak.status, 400);
    assert.equal(weak.data.error.details[0].field, 'password');
  });

  test('Тіркелу кезінде role жіберіп admin болу мүмкін емес → 400', async () => {
    const r = await api('POST', '/auth/register', { email: 'hack@mail.kz', password: 'Secret123', full_name: 'Хакер', role: 'admin' }, { auth: null });
    assert.equal(r.status, 400);
  });

  test('POST /auth/login → 200 + JWT (sub, role, exp)', async () => {
    const r = await api('POST', '/auth/login', { email: 'aibek@mail.kz', password: 'Secret123' }, { auth: null });
    assert.equal(r.status, 200);
    const payload = jwt.decode(r.data.token);
    assert.equal(payload.role, 'user');
    assert.ok(payload.exp > payload.iat);
  });

  test('Қате құпиясөз / белгісіз email → 401 (бірдей хабарлама)', async () => {
    const a = await api('POST', '/auth/login', { email: 'aibek@mail.kz', password: 'Wrong1234' }, { auth: null });
    const b = await api('POST', '/auth/login', { email: 'nobody@mail.kz', password: 'Wrong1234' }, { auth: null });
    assert.equal(a.status, 401);
    assert.equal(b.status, 401);
    assert.equal(a.data.error.message, b.data.error.message);
  });

  test('GET /auth/me токенмен → 200', async () => {
    const r = await api('GET', '/auth/me', undefined, { auth: token });
    assert.equal(r.status, 200);
    assert.equal(r.data.email, 'aibek@mail.kz');
  });

  test('Токенсіз → 401 + WWW-Authenticate', async () => {
    const r = await api('GET', '/auth/me', undefined, { auth: null });
    assert.equal(r.status, 401);
    assert.match(r.headers.get('www-authenticate'), /Bearer/);
  });

  test('Жарамсыз, басқа кілтпен қол қойылған және мерзімі өткен токен → 401', async () => {
    assert.equal((await api('GET', '/auth/me', undefined, { auth: 'abc.def.ghi' })).status, 401);
    const forged = jwt.sign({ sub: 1, role: 'admin' }, 'wrong-secret');
    assert.equal((await api('GET', '/api/users', undefined, { auth: forged })).status, 401);
    const expired = jwt.sign({ sub: 1, role: 'admin', exp: Math.floor(Date.now() / 1000) - 10 }, 'dev-only-secret-change-me');
    const r = await api('GET', '/api/users', undefined, { auth: expired });
    assert.equal(r.status, 401);
    assert.match(r.data.error.message, /мерзімі/);
  });
});

describe('RBAC: admin және user рөлдері', () => {
  const course = { title: 'RBAC тест курсы', description: 'Рөлдерді тексеруге арналған курс.', category: 'Test', duration_hours: 5, teacher_id: 1, is_published: true };

  test('Ашық endpoint-тер токенсіз қолжетімді', async () => {
    assert.equal((await api('GET', '/api/courses', undefined, { auth: null })).status, 200);
    assert.equal((await api('GET', '/api/teachers', undefined, { auth: null })).status, 200);
  });

  test('Курс құру: токенсіз → 401, user → 403, admin → 201', async () => {
    assert.equal((await api('POST', '/api/courses', course, { auth: null })).status, 401);
    const asUser = await api('POST', '/api/courses', course, { auth: 'user' });
    assert.equal(asUser.status, 403);
    assert.match(asUser.data.error.message, /admin/);
    assert.equal((await api('POST', '/api/courses', course)).status, 201);
  });

  test('user: PUT/DELETE курс, оқытушы, сабақ → 403', async () => {
    assert.equal((await api('PUT', '/api/courses/1', { price: 1 }, { auth: 'user' })).status, 403);
    assert.equal((await api('DELETE', '/api/courses/1', undefined, { auth: 'user' })).status, 403);
    assert.equal((await api('POST', '/api/teachers', { full_name: 'Тест', email: 't@t.kz', specialization: 'X' }, { auth: 'user' })).status, 403);
    assert.equal((await api('DELETE', '/api/lessons/1', undefined, { auth: 'user' })).status, 403);
  });

  test('Студенттер тізімі: user → 403, admin → 200', async () => {
    assert.equal((await api('GET', '/api/students', undefined, { auth: 'user' })).status, 403);
    assert.equal((await api('GET', '/api/students')).status, 200);
  });

  test('user өз студент жазбасын көреді (200), басқаныкін — жоқ (403)', async () => {
    assert.equal((await api('GET', '/api/students/1', undefined, { auth: 'user' })).status, 200); // Әлия = student 1
    assert.equal((await api('GET', '/api/students/2', undefined, { auth: 'user' })).status, 403);
    assert.equal((await api('GET', '/api/students/2')).status, 200); // admin
  });

  test('user өз профилін жаңартады, бірақ email-ді өзгерте алмайды', async () => {
    const r = await api('PUT', '/api/students/1', { city: 'Астана' }, { auth: 'user' });
    assert.equal(r.status, 200);
    assert.equal(r.data.profile.city, 'Астана');
    assert.equal((await api('PUT', '/api/students/1', { email: 'new@mail.kz' }, { auth: 'user' })).status, 403);
    assert.equal((await api('PUT', '/api/students/2', { city: 'X' }, { auth: 'user' })).status, 403);
  });

  test('user тек өз тіркелулерін көреді', async () => {
    const mine = await api('GET', '/api/enrollments', undefined, { auth: 'user' });
    assert.equal(mine.status, 200);
    assert.ok(mine.data.length > 0);
    assert.ok(mine.data.every((e) => e.student_id === 1));
    const all = await api('GET', '/api/enrollments');
    assert.ok(all.data.length > mine.data.length);
  });

  test('user өзін курсқа тіркейді (201), басқаны — жоқ (403)', async () => {
    const r = await api('POST', '/api/enrollments', { course_id: 2 }, { auth: 'user' });
    assert.equal(r.status, 201);
    assert.equal(r.data.student_id, 1);
    assert.equal((await api('POST', '/api/enrollments', { course_id: 3, student_id: 2 }, { auth: 'user' })).status, 403);
    assert.equal((await api('POST', '/api/enrollments', { course_id: 3 })).status, 400); // admin: student_id міндетті
  });

  test('Басқа студенттің тіркелуі мен прогресі → 403', async () => {
    const timurs = (await api('GET', '/api/enrollments?student_id=2')).data;
    const id = timurs[0].id;
    assert.equal((await api('GET', `/api/enrollments/${id}`, undefined, { auth: 'user' })).status, 403);
    assert.equal((await api('GET', `/api/enrollments/${id}/progress`, undefined, { auth: 'user' })).status, 403);
    assert.equal((await api('DELETE', `/api/enrollments/${id}`, undefined, { auth: 'user' })).status, 403);
    assert.equal((await api('PATCH', `/api/enrollments/${id}`, { status: 'cancelled' }, { auth: 'user' })).status, 403);
  });

  test('Рөл тағайындау: user → 403, admin → 200; жаңа рөл бірден күшіне енеді', async () => {
    const users = (await api('GET', '/api/users')).data;
    const timur = users.find((u) => u.email === 'timur@mail.kz');
    assert.equal((await api('PATCH', `/api/users/${timur.id}/role`, { role: 'admin' }, { auth: 'user' })).status, 403);
    const timurToken = (await api('POST', '/auth/login', { email: 'timur@mail.kz', password: 'User123!' }, { auth: null })).data.token;
    assert.equal((await api('GET', '/api/users', undefined, { auth: timurToken })).status, 403);
    const r = await api('PATCH', `/api/users/${timur.id}/role`, { role: 'admin' });
    assert.equal(r.status, 200);
    assert.equal(r.data.role, 'admin');
    assert.equal((await api('GET', '/api/users', undefined, { auth: timurToken })).status, 200);
    assert.equal((await api('PATCH', `/api/users/${timur.id}/role`, { role: 'superuser' })).status, 400);
  });

  test('Соңғы admin-ді өшіру / рөлін түсіру мүмкін емес → 409', async () => {
    const users = (await api('GET', '/api/users')).data;
    for (const u of users.filter((x) => x.role === 'admin' && x.email !== 'admin@eduhub.kz')) {
      await api('PATCH', `/api/users/${u.id}/role`, { role: 'user' });
    }
    const admin = users.find((u) => u.email === 'admin@eduhub.kz');
    assert.equal((await api('PATCH', `/api/users/${admin.id}/role`, { role: 'user' })).status, 409);
    assert.equal((await api('DELETE', `/api/users/${admin.id}`)).status, 409);
  });
});

describe('Сыртқы API интеграциясы (валюта бағамдары)', () => {
  test('GET /api/integrations/rates → 200, сыртқы деректер өңделген', async () => {
    ctx.stub.mode = 'ok';
    require('../src/services/currency').clearCache();
    const r = await api('GET', '/api/integrations/rates?symbols=usd,eur', undefined, { auth: null });
    assert.equal(r.status, 200);
    assert.equal(r.data.base, 'KZT');
    assert.deepEqual(Object.keys(r.data.rates), ['USD', 'EUR']);
    assert.equal(r.data.cached, false);
  });

  test('Қайталанған сұраныс кэштен алынады', async () => {
    const before = ctx.stub.calls;
    const r = await api('GET', '/api/integrations/rates', undefined, { auth: null });
    assert.equal(r.data.cached, true);
    assert.equal(ctx.stub.calls, before);
  });

  test('GET /api/courses/1/price → бағасы USD/EUR/RUB-де', async () => {
    const r = await api('GET', '/api/courses/1/price?currencies=USD,RUB', undefined, { auth: null });
    assert.equal(r.status, 200);
    assert.equal(r.data.price_kzt, 15000);
    assert.equal(r.data.prices.USD, 30); // 15000 * 0.002
    assert.equal(r.data.prices.RUB, 2550);
  });

  test('XML форматы да жұмыс істейді', async () => {
    const r = await api('GET', '/api/courses/1/price?format=xml', undefined, { auth: null });
    assert.match(r.type, /xml/);
    assert.match(r.data, /<price_kzt>15000<\/price_kzt>/);
  });

  test('Қате валюта коды → 400, жоқ курс → 404', async () => {
    assert.equal((await api('GET', '/api/courses/1/price?currencies=US', undefined, { auth: null })).status, 400);
    assert.equal((await api('GET', '/api/courses/1/price?currencies=ABC', undefined, { auth: null })).status, 400);
    assert.equal((await api('GET', '/api/integrations/rates?base=XXX', undefined, { auth: null })).status, 400);
    assert.equal((await api('GET', '/api/courses/999/price', undefined, { auth: null })).status, 404);
  });

  test('Сыртқы сервис қате жауап берсе → 502', async () => {
    require('../src/services/currency').clearCache();
    ctx.stub.mode = 'bad';
    const r = await api('GET', '/api/integrations/rates', undefined, { auth: null });
    assert.equal(r.status, 502);
  });

  test('Сыртқы сервис жауап бермесе (timeout) → 504', async () => {
    ctx.stub.mode = 'slow';
    const r = await api('GET', '/api/integrations/rates?base=USD', undefined, { auth: null });
    assert.equal(r.status, 504);
    ctx.stub.mode = 'ok';
  });

  test('Сыртқы сервис қолжетімсіз (байланыс жоқ) → 503', async () => {
    const config = require('../src/config');
    const saved = config.rates.url;
    config.rates.url = 'http://127.0.0.1:1/v6/latest';
    const r = await api('GET', '/api/integrations/rates?base=EUR', undefined, { auth: null });
    config.rates.url = saved;
    assert.equal(r.status, 503);
    assert.match(r.data.error.message, /қолжетімсіз/);
  });
});

describe('Swagger және қате жағдайлар', () => {
  test('/api-docs (Swagger UI) және /api-docs.json (OpenAPI) ашылады', async () => {
    const ui = await api('GET', '/api-docs/', undefined, { auth: null });
    assert.equal(ui.status, 200);
    assert.match(ui.data, /swagger-ui/i);
    const spec = (await api('GET', '/api-docs.json', undefined, { auth: null })).data;
    assert.equal(spec.openapi, '3.0.3');
    assert.equal(spec.components.securitySchemes.bearerAuth.scheme, 'bearer');
    assert.ok(spec.paths['/auth/login'].post);
  });

  test('Swagger-дегі әр маршрут қосымшада бар (404 емес)', async () => {
    const spec = (await api('GET', '/api-docs.json', undefined, { auth: null })).data;
    for (const [path, ops] of Object.entries(spec.paths)) {
      for (const method of Object.keys(ops).filter((m) => m !== 'parameters')) {
        if (method === 'delete') continue;
        const url = path.replace(/\{id\}/g, '1');
        const r = await api(method.toUpperCase(), url, method === 'get' ? undefined : {});
        assert.notEqual(r.status, 404, `${method.toUpperCase()} ${url} → ${JSON.stringify(r.data).slice(0, 120)}`);
      }
    }
  });

  test('404: жоқ маршрут және жоқ ресурс', async () => {
    assert.equal((await api('GET', '/api/unknown')).status, 404);
    assert.equal((await api('GET', '/api/users/999')).status, 404);
  });

  test('500: күтілмеген қате — ішкі мәліметтер жасырылады', async () => {
    const db = require('../src/db/database');
    const original = db.prepare;
    db.prepare = () => { throw new Error('disk I/O error (имитация)'); };
    const r = await api('GET', '/api/teachers', undefined, { auth: null });
    db.prepare = original;
    assert.equal(r.status, 500);
    assert.equal(r.data.error.message, 'Сервердің ішкі қатесі');
    assert.ok(!JSON.stringify(r.data).includes('disk'));
  });

  test('/health → 200 және қауіпсіздік тақырыптары', async () => {
    const r = await api('GET', '/health', undefined, { auth: null });
    assert.equal(r.status, 200);
    assert.equal(r.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(r.headers.get('x-powered-by'), null);
  });
});
