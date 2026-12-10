// /api/courses — курстар ресурсы (негізгі ресурс, толық CRUD)
const express = require('express');
const db = require('../db/database');
const validate = require('../middleware/validate');
const schemas = require('../validators/schemas');
const HttpError = require('../utils/HttpError');
const { parseId, buildUpdate } = require('../utils/helpers');
const { adminOnly } = require('../middleware/auth');
const { getRates, parseCurrencies, pickRates } = require('../services/currency');

const router = express.Router();

const COURSE_SELECT = `
  SELECT c.*, t.full_name AS teacher_name,
         (SELECT COUNT(*) FROM lessons l WHERE l.course_id = c.id)       AS lessons_count,
         (SELECT COUNT(*) FROM enrollments e WHERE e.course_id = c.id
                                             AND e.status != 'cancelled') AS students_count
  FROM courses c JOIN teachers t ON t.id = c.teacher_id`;

const mapCourse = (row) => row && { ...row, is_published: Boolean(row.is_published) };

function getCourseOr404(id) {
  const course = db.prepare(`${COURSE_SELECT} WHERE c.id = ?`).get(id);
  if (!course) throw HttpError.notFound(`id=${id} курс табылмады`);
  return mapCourse(course);
}

function assertTeacherExists(teacherId) {
  if (teacherId === undefined) return;
  const t = db.prepare('SELECT id FROM teachers WHERE id = ?').get(teacherId);
  if (!t) throw HttpError.badRequest(`teacher_id=${teacherId} оқытушы табылмады`, [{ field: 'teacher_id', message: 'жоқ оқытушы' }]);
}

// GET /api/courses?q=node&category=Programming&level=beginner&published=true
router.get('/', (req, res) => {
  const { q, category, level, teacher_id, published } = req.query;
  const where = [];
  const params = [];
  if (q) { where.push('(c.title LIKE ? OR c.description LIKE ?)'); params.push(`%${q}%`, `%${q}%`); }
  if (category) { where.push('c.category = ?'); params.push(category); }
  if (level) { where.push('c.level = ?'); params.push(level); }
  if (teacher_id) { where.push('c.teacher_id = ?'); params.push(parseId(teacher_id, 'teacher_id')); }
  if (published !== undefined) { where.push('c.is_published = ?'); params.push(published === 'true' ? 1 : 0); }

  const sql = `${COURSE_SELECT} ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY c.id`;
  const courses = db.prepare(sql).all(...params).map(mapCourse);
  res.sendData(200, 'courses', courses);
});

// GET /api/courses/:id  (сабақтарымен бірге)
router.get('/:id', (req, res) => {
  const id = parseId(req.params.id);
  const course = getCourseOr404(id);
  course.lessons = db.prepare('SELECT * FROM lessons WHERE course_id = ? ORDER BY position').all(id);
  res.sendData(200, 'course', course);
});

// POST /api/courses
router.post('/', ...adminOnly, validate(schemas.course), (req, res) => {
  const b = req.body;
  assertTeacherExists(b.teacher_id);
  const { lastInsertRowid } = db.prepare(
    `INSERT INTO courses (title, description, category, level, language, price,
                          duration_hours, is_published, teacher_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    b.title.trim(), b.description, b.category, b.level ?? 'beginner', b.language ?? 'kk',
    b.price ?? 0, b.duration_hours, b.is_published ? 1 : 0, b.teacher_id
  );
  res.location(`/api/courses/${lastInsertRowid}`);
  res.sendData(201, 'course', getCourseOr404(Number(lastInsertRowid)));
});

// PUT /api/courses/:id  (жіберілген өрістер ғана жаңартылады)
router.put('/:id', ...adminOnly, validate(schemas.course, { partial: true }), (req, res) => {
  const id = parseId(req.params.id);
  getCourseOr404(id);
  assertTeacherExists(req.body.teacher_id);
  const { sql, values } = buildUpdate('courses', id, req.body, Object.keys(schemas.course), "updated_at = datetime('now')");
  db.prepare(sql).run(...values);
  res.sendData(200, 'course', getCourseOr404(id));
});

// DELETE /api/courses/:id  (сабақтар мен тіркелулер CASCADE арқылы өшеді)
router.delete('/:id', ...adminOnly, (req, res) => {
  const id = parseId(req.params.id);
  const course = getCourseOr404(id);
  db.prepare('DELETE FROM courses WHERE id = ?').run(id);
  res.sendData(200, 'result', { message: 'Курс өшірілді', deleted: { id, title: course.title } });
});

// ---- Ішкі ресурстар (nested resources) ----

// GET /api/courses/:id/lessons
router.get('/:id/lessons', (req, res) => {
  const id = parseId(req.params.id);
  getCourseOr404(id);
  const lessons = db.prepare('SELECT * FROM lessons WHERE course_id = ? ORDER BY position').all(id);
  res.sendData(200, 'lessons', lessons);
});

// POST /api/courses/:id/lessons
router.post('/:id/lessons', ...adminOnly, validate(schemas.lesson), (req, res) => {
  const id = parseId(req.params.id);
  getCourseOr404(id);
  const b = req.body;
  const { lastInsertRowid } = db.prepare(
    `INSERT INTO lessons (course_id, title, content, video_url, position, duration_min)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(id, b.title, b.content ?? null, b.video_url ?? null, b.position, b.duration_min ?? 10);
  const lesson = db.prepare('SELECT * FROM lessons WHERE id = ?').get(lastInsertRowid);
  res.location(`/api/lessons/${lastInsertRowid}`);
  res.sendData(201, 'lesson', lesson);
});

// GET /api/courses/:id/students  (M:N байланыс)
router.get('/:id/students', ...adminOnly, (req, res) => {
  const id = parseId(req.params.id);
  getCourseOr404(id);
  const students = db.prepare(
    `SELECT s.id, s.full_name, s.email, e.id AS enrollment_id, e.status, e.enrolled_at
     FROM enrollments e JOIN students s ON s.id = e.student_id
     WHERE e.course_id = ? ORDER BY s.full_name`
  ).all(id);
  res.sendData(200, 'students', students);
});

// GET /api/courses/:id/price?currencies=USD,EUR,RUB — курс бағасы сыртқы API бағамдары бойынша
router.get('/:id/price', async (req, res) => {
  const course = getCourseOr404(parseId(req.params.id));
  const currencies = parseCurrencies(req.query.currencies, ['USD', 'EUR', 'RUB']);
  const data = await getRates('KZT');
  const rates = pickRates(data.rates, currencies);
  const prices = Object.fromEntries(
    Object.entries(rates).map(([code, rate]) => [code, Math.round(course.price * rate * 100) / 100])
  );
  res.sendData(200, 'price', {
    course_id: course.id,
    title: course.title,
    price_kzt: course.price,
    prices,
    rates,
    rates_updated_at: data.updated_at,
    source: data.source,
  });
});

module.exports = router;
module.exports.getCourseOr404 = getCourseOr404;
