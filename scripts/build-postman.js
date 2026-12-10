// Postman коллекциясын жасау: node scripts/build-postman.js → docs/postman_collection.json
// Коллекция токендерді айнымалыларға өзі сақтайды, әр сұраныста pm.test тексерулері бар.
const fs = require('node:fs');
const path = require('node:path');

const tests = (...lines) => [{ listen: 'test', script: { type: 'text/javascript', exec: lines } }];
const status = (code) => `pm.test('Status ${code}', () => pm.response.to.have.status(${code}));`;
const auth = (token) => (token ? { type: 'bearer', bearer: [{ key: 'token', value: `{{${token}}}`, type: 'string' }] } : { type: 'noauth' });

function req(name, method, url, { token, body, expect, extra = [], headers = [] } = {}) {
  return {
    name,
    event: tests(status(expect), ...extra),
    request: {
      method,
      auth: auth(token),
      header: [{ key: 'Content-Type', value: 'application/json' }, ...headers],
      url: `{{baseUrl}}${url}`,
      ...(body ? { body: { mode: 'raw', raw: JSON.stringify(body, null, 2).replace(/"\{\{(\w+Id)\}\}"/g, '{{$1}}'), options: { raw: { language: 'json' } } } } : {}),
    },
  };
}

const course = {
  title: 'Postman курсы {{$timestamp}}', description: 'Postman арқылы құрылған тест курсы.', category: 'Testing',
  level: 'beginner', price: 9000, duration_hours: 6, is_published: true, teacher_id: 1,
};

const collection = {
  info: {
    name: 'EduHub — СӨЖ №2 (JWT, RBAC, Integration)',
    description: 'Онлайн курс платформасы REST API. baseUrl айнымалысын өзгертіп, жергілікті немесе жарияланған серверде іске қосыңыз. Collection Runner арқылы ретімен орындаңыз.',
    schema: 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json',
  },
  variable: [
    { key: 'baseUrl', value: 'http://localhost:3000' },
    { key: 'adminEmail', value: 'admin@eduhub.kz' },
    { key: 'adminPassword', value: 'Admin123!' },
    { key: 'adminToken', value: '' },
    { key: 'userToken', value: '' },
    { key: 'userStudentId', value: '' },
    { key: 'newUserId', value: '' },
    { key: 'newUserEmail', value: '' },
    { key: 'courseId', value: '' },
    { key: 'enrollmentId', value: '' },
  ],
  item: [
    {
      name: '1. Аутентификация',
      item: [
        req('Admin login → JWT', 'POST', '/auth/login', {
          body: { email: '{{adminEmail}}', password: '{{adminPassword}}' }, expect: 200,
          extra: [
            "const b = pm.response.json();",
            "pm.test('Токен бар, рөлі admin', () => { pm.expect(b.token).to.be.a('string'); pm.expect(b.user.role).to.eql('admin'); });",
            "pm.collectionVariables.set('adminToken', b.token);",
          ],
        }),
        req('User login (aliya) → JWT', 'POST', '/auth/login', {
          body: { email: 'aliya@mail.kz', password: 'User123!' }, expect: 200,
          extra: [
            "const b = pm.response.json();",
            "pm.test('Рөлі user', () => pm.expect(b.user.role).to.eql('user'));",
            "pm.collectionVariables.set('userToken', b.token);",
            "pm.collectionVariables.set('userStudentId', b.user.student_id);",
          ],
        }),
        req('Register жаңа пайдаланушы', 'POST', '/auth/register', {
          body: { email: 'student{{$timestamp}}@mail.kz', password: 'Secret123', full_name: 'Postman Студент', city: 'Алматы' }, expect: 201,
          extra: [
            "const b = pm.response.json();",
            "pm.test('Рөлі әрқашан user, құпиясөз қайтарылмайды', () => { pm.expect(b.user.role).to.eql('user'); pm.expect(b.user).to.not.have.property('password_hash'); });",
            "pm.collectionVariables.set('newUserId', b.user.id);",
            "pm.collectionVariables.set('newUserEmail', b.user.email);",
          ],
        }),
        req('Register — қайталанатын email → 409', 'POST', '/auth/register', { body: { email: 'aliya@mail.kz', password: 'Secret123', full_name: 'Қайталау' }, expect: 409 }),
        req('Register — әлсіз құпиясөз → 400', 'POST', '/auth/register', { body: { email: 'weak{{$timestamp}}@mail.kz', password: '123', full_name: 'Әлсіз' }, expect: 400 }),
        req('Login — қате құпиясөз → 401', 'POST', '/auth/login', { body: { email: 'aliya@mail.kz', password: 'Wrong999' }, expect: 401 }),
        req('GET /auth/me (user токені)', 'GET', '/auth/me', { token: 'userToken', expect: 200 }),
        req('GET /auth/me — токенсіз → 401', 'GET', '/auth/me', { expect: 401 }),
        req('GET /auth/me — жарамсыз токен → 401', 'GET', '/auth/me', { expect: 401, headers: [{ key: 'Authorization', value: 'Bearer invalid.token.here' }] }),
      ],
    },
    {
      name: '2. Авторизация (RBAC)',
      item: [
        req('Курс құру — admin → 201', 'POST', '/api/courses', {
          token: 'adminToken', body: course, expect: 201,
          extra: ["pm.collectionVariables.set('courseId', pm.response.json().id);"],
        }),
        req('Курс құру — user → 403', 'POST', '/api/courses', { token: 'userToken', body: course, expect: 403 }),
        req('Курс құру — токенсіз → 401', 'POST', '/api/courses', { body: course, expect: 401 }),
        req('Курсты жаңарту — admin → 200', 'PUT', '/api/courses/{{courseId}}', {
          token: 'adminToken', body: { price: 12000 }, expect: 200,
          extra: ["pm.test('Баға жаңартылды', () => pm.expect(pm.response.json().price).to.eql(12000));"],
        }),
        req('Курсты жаңарту — user → 403', 'PUT', '/api/courses/{{courseId}}', { token: 'userToken', body: { price: 1 }, expect: 403 }),
        req('Студенттер тізімі — user → 403', 'GET', '/api/students', { token: 'userToken', expect: 403 }),
        req('Студенттер тізімі — admin → 200', 'GET', '/api/students', { token: 'adminToken', expect: 200 }),
        req('Өз студент жазбасы — user → 200', 'GET', '/api/students/{{userStudentId}}', { token: 'userToken', expect: 200 }),
        req('Басқа студент — user → 403', 'GET', '/api/students/2', { token: 'userToken', expect: 403 }),
        req('Курсқа өзін тіркеу — user → 201', 'POST', '/api/enrollments', {
          token: 'userToken', body: { course_id: '{{courseId}}' }, expect: 201,
          extra: ["pm.collectionVariables.set('enrollmentId', pm.response.json().id);"],
        }),
        req('Басқа студентті тіркеу — user → 403', 'POST', '/api/enrollments', { token: 'userToken', body: { course_id: 1, student_id: 2 }, expect: 403 }),
        req('Менің тіркелулерім — user', 'GET', '/api/enrollments', {
          token: 'userToken', expect: 200,
          extra: ["pm.test('Тек өз жазбалары', () => pm.response.json().forEach((e) => pm.expect(String(e.student_id)).to.eql(String(pm.collectionVariables.get('userStudentId')))));"],
        }),
        req('Тіркелу статусын өзгерту — user → 403', 'PATCH', '/api/enrollments/{{enrollmentId}}', { token: 'userToken', body: { status: 'completed' }, expect: 403 }),
        req('Пайдаланушылар — user → 403', 'GET', '/api/users', { token: 'userToken', expect: 403 }),
        req('Пайдаланушылар — admin → 200', 'GET', '/api/users', { token: 'adminToken', expect: 200 }),
        req('Рөл тағайындау — admin → 200', 'PATCH', '/api/users/{{newUserId}}/role', {
          token: 'adminToken', body: { role: 'admin' }, expect: 200,
          extra: ["pm.test('Рөлі admin болды', () => pm.expect(pm.response.json().role).to.eql('admin'));"],
        }),
        req('Рөл тағайындау — user → 403', 'PATCH', '/api/users/{{newUserId}}/role', { token: 'userToken', body: { role: 'user' }, expect: 403 }),
        req('Жаңа пайдаланушыны өшіру — admin → 200', 'DELETE', '/api/users/{{newUserId}}', { token: 'adminToken', expect: 200 }),
      ],
    },
    {
      name: '3. Сыртқы API интеграциясы',
      item: [
        req('Валюта бағамдары (KZT → USD, EUR, RUB)', 'GET', '/api/integrations/rates?base=KZT&symbols=USD,EUR,RUB', {
          expect: 200,
          extra: ["pm.test('USD бағамы сан', () => pm.expect(pm.response.json().rates.USD).to.be.a('number'));"],
        }),
        req('Курс бағасы шетел валютасында', 'GET', '/api/courses/1/price?currencies=USD,EUR', {
          expect: 200,
          extra: ["pm.test('prices.USD есептелген', () => pm.expect(pm.response.json().prices.USD).to.be.above(0));"],
        }),
        req('Курс бағасы — XML', 'GET', '/api/courses/1/price?format=xml', { expect: 200, extra: ["pm.test('XML', () => pm.expect(pm.response.headers.get('Content-Type')).to.include('xml'));"] }),
        req('Қате валюта коды → 400', 'GET', '/api/integrations/rates?symbols=DOLLAR', { expect: 400 }),
      ],
    },
    {
      name: '4. Қате жағдайлар',
      item: [
        req('Жоқ курс → 404', 'GET', '/api/courses/99999', { expect: 404 }),
        req('Жоқ маршрут → 404', 'GET', '/api/unknown', { expect: 404 }),
        req('Валидация қатесі → 400', 'POST', '/api/courses', { token: 'adminToken', body: { title: 'A' }, expect: 400 }),
        req('Қате id → 400', 'GET', '/api/courses/abc', { expect: 400 }),
        req('Тіркелуді өшіру — иесі (user) → 200', 'DELETE', '/api/enrollments/{{enrollmentId}}', { token: 'userToken', expect: 200 }),
        req('Курсты өшіру — admin → 200', 'DELETE', '/api/courses/{{courseId}}', { token: 'adminToken', expect: 200 }),
        req('Өшірілген курс → 404', 'GET', '/api/courses/{{courseId}}', { expect: 404 }),
        req('Health check', 'GET', '/health', { expect: 200 }),
      ],
    },
  ],
};

const out = path.join(__dirname, '..', 'docs', 'postman_collection.json');
fs.writeFileSync(out, JSON.stringify(collection, null, 2));
console.log('Жазылды:', out, '—', collection.item.reduce((n, f) => n + f.item.length, 0), 'сұраныс');
