// REST API автотесттері: npm test
// Тесттер жадтағы (in-memory) ДҚ-мен жұмыс істейді — негізгі data/courses.db өзгермейді.
// СӨЖ №1 функционалы (CRUD, XML, валидация). Жазу операциялары admin токенімен орындалады.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { start, stop, api: call } = require('./helpers');

before(start);
after(stop);

// Ескі тесттердегі 4-аргумент (headers) — тақырыптар
const api = (method, url, body, headers) => call(method, url, body, headers ? { headers } : {});

const newCourse = {
  title: 'Express тереңдетілген',
  description: 'Middleware, маршруттау және қателерді өңдеу.',
  category: 'Programming',
  level: 'intermediate',
  price: 12000,
  duration_hours: 16,
  is_published: true,
  teacher_id: 1,
};

test('GET /api/courses — барлық курстар JSON-да', async () => {
  const r = await api('GET', '/api/courses');
  assert.equal(r.status, 200);
  assert.match(r.type, /json/);
  assert.ok(r.data.length >= 4);
  assert.equal(typeof r.data[0].is_published, 'boolean');
});

test('GET /api/courses?q=python — іздеу', async () => {
  const r = await api('GET', '/api/courses?q=python');
  assert.equal(r.status, 200);
  assert.ok(r.data.every((c) => /python/i.test(c.title + c.description)));
});

test('GET /api/courses/1?format=xml — XML жауап', async () => {
  const r = await api('GET', '/api/courses/1?format=xml');
  assert.equal(r.status, 200);
  assert.match(r.type, /xml/);
  assert.match(r.data, /^<\?xml/);
  assert.match(r.data, /<course>/);
  assert.match(r.data, /<lessons>\s*<lesson>/);
});

test('Accept: application/xml тақырыбымен XML', async () => {
  const r = await api('GET', '/api/teachers', undefined, { Accept: 'application/xml' });
  assert.match(r.type, /xml/);
  assert.match(r.data, /<teachers>/);
});

test('CRUD: курс құру, оқу, жаңарту, өшіру', async () => {
  const created = await api('POST', '/api/courses', newCourse);
  assert.equal(created.status, 201);
  const id = created.data.id;

  const read = await api('GET', `/api/courses/${id}`);
  assert.equal(read.status, 200);
  assert.equal(read.data.title, newCourse.title);

  const updated = await api('PUT', `/api/courses/${id}`, { price: 9900, level: 'advanced' });
  assert.equal(updated.status, 200);
  assert.equal(updated.data.price, 9900);
  assert.equal(updated.data.level, 'advanced');

  const del = await api('DELETE', `/api/courses/${id}`);
  assert.equal(del.status, 200);
  assert.equal((await api('GET', `/api/courses/${id}`)).status, 404);
});

test('Валидация 1: міндетті өріс толтырылмаған → 400', async () => {
  const r = await api('POST', '/api/courses', { description: 'Сипаттамасы бар бірақ атауы жоқ' });
  assert.equal(r.status, 400);
  const fields = r.data.error.details.map((d) => d.field);
  assert.ok(fields.includes('title'));
  assert.ok(fields.includes('teacher_id'));
});

test('Валидация 2: дұрыс емес деректер типі → 400', async () => {
  const r = await api('POST', '/api/courses', { ...newCourse, title: 'Басқа курс', price: 'қымбат', duration_hours: 2.5 });
  assert.equal(r.status, 400);
  const fields = r.data.error.details.map((d) => d.field);
  assert.deepEqual(fields.sort(), ['duration_hours', 'price']);
});

test('Валидация 3: қайталанатын мән → 409', async () => {
  const r = await api('POST', '/api/courses', { ...newCourse, title: 'Node.js негіздері' });
  assert.equal(r.status, 409);
  const s = await api('POST', '/api/students', { full_name: 'Тест Тестов', email: 'ALIYA@mail.kz' });
  assert.equal(s.status, 409);
});

test('Валидация 4: enum, email, белгісіз өріс → 400', async () => {
  const r = await api('POST', '/api/teachers', { full_name: 'Ас', email: 'not-an-email', specialization: 'X', hacker: 1 });
  assert.equal(r.status, 400);
  assert.equal(r.data.error.details.length, 4);
  const lvl = await api('PUT', '/api/courses/1', { level: 'expert' });
  assert.equal(lvl.status, 400);
});

test('Қате JSON синтаксисі → 400', async () => {
  const r = await api('POST', '/api/courses', '{"title": ');
  assert.equal(r.status, 400);
  assert.match(r.data.error.message, /JSON/);
});

test('Қате id және жоқ ресурс → 400 / 404', async () => {
  assert.equal((await api('GET', '/api/courses/abc')).status, 400);
  assert.equal((await api('GET', '/api/courses/9999')).status, 404);
  assert.equal((await api('GET', '/api/nothing')).status, 404);
  assert.equal((await api('POST', '/api/courses', { ...newCourse, title: 'Жоқ оқытушы', teacher_id: 999 })).status, 400);
});

test('Оқытушының курсы болса, оны өшіру → 409', async () => {
  const r = await api('DELETE', '/api/teachers/1');
  assert.equal(r.status, 409);
});

test('Студент тіркеу (1:1 профильмен) және курсқа жазылу (M:N), прогресс', async () => {
  const s = await api('POST', '/api/students', {
    full_name: 'Нұрсұлтан Бекұлы', email: 'nursultan@mail.kz', birth_date: '2004-01-10', city: 'Қарағанды',
  });
  assert.equal(s.status, 201);
  assert.equal(s.data.profile.city, 'Қарағанды');

  const e = await api('POST', '/api/enrollments', { student_id: s.data.id, course_id: 3 });
  assert.equal(e.status, 201);

  const dup = await api('POST', '/api/enrollments', { student_id: s.data.id, course_id: 3 });
  assert.equal(dup.status, 409);

  const draft = await api('POST', '/api/enrollments', { student_id: s.data.id, course_id: 4 });
  assert.equal(draft.status, 400);

  const lessons = (await api('GET', '/api/courses/3/lessons')).data;
  const wrong = await api('POST', `/api/enrollments/${e.data.id}/progress`, { lesson_id: 1 });
  assert.equal(wrong.status, 400);

  await api('POST', `/api/enrollments/${e.data.id}/progress`, { lesson_id: lessons[0].id, score: 80 });
  const p = await api('POST', `/api/enrollments/${e.data.id}/progress`, { lesson_id: lessons[1].id, score: 90 });
  assert.equal(p.status, 201);
  assert.equal(p.data.progress_percent, 100);
  assert.equal(p.data.average_score, 85);
  assert.equal((await api('GET', `/api/enrollments/${e.data.id}`)).data.status, 'completed');
});

test('Сабақ қосу: қайталанатын position → 409', async () => {
  const ok = await api('POST', '/api/courses/1/lessons', { title: 'Тестілеу', position: 5, duration_min: 20 });
  assert.equal(ok.status, 201);
  const dup = await api('POST', '/api/courses/1/lessons', { title: 'Тағы бір', position: 5 });
  assert.equal(dup.status, 409);
});

test('HTML беттер (View Engine)', async () => {
  for (const url of ['/', '/courses/1', '/students/1', '/docs']) {
    const r = await api('GET', url);
    assert.equal(r.status, 200, url);
    assert.match(r.type, /html/);
  }
  const nf = await api('GET', '/courses/999');
  assert.equal(nf.status, 404);
  assert.match(nf.type, /html/);
});
