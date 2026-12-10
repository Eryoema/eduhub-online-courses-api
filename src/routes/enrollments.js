// /api/enrollments — студентті курсқа тіркеу (M:N) және оқу прогресі
const express = require('express');
const db = require('../db/database');
const validate = require('../middleware/validate');
const schemas = require('../validators/schemas');
const HttpError = require('../utils/HttpError');
const { parseId } = require('../utils/helpers');
const { authenticate, adminOnly, isAdmin, assertOwnerOrAdmin } = require('../middleware/auth');

const router = express.Router();
// Барлық тіркелу endpoint-тері тек аутентификациядан кейін қолжетімді
router.use(authenticate);

// Тіркелуді алу + иесін тексеру (admin — кез келгені, user — тек өзінікі)
function getOwnEnrollment(req) {
  const e = getEnrollmentOr404(parseId(req.params.id));
  assertOwnerOrAdmin(req.user, e.student_id);
  return e;
}

const ENROLLMENT_SELECT = `
  SELECT e.*, s.full_name AS student_name, c.title AS course_title
  FROM enrollments e
  JOIN students s ON s.id = e.student_id
  JOIN courses  c ON c.id = e.course_id`;

function getEnrollmentOr404(id) {
  const e = db.prepare(`${ENROLLMENT_SELECT} WHERE e.id = ?`).get(id);
  if (!e) throw HttpError.notFound(`id=${id} тіркелу табылмады`);
  return e;
}

function progressSummary(enrollment) {
  const completed = db.prepare(
    `SELECT p.lesson_id, l.title, l.position, p.score, p.completed_at
     FROM progress p JOIN lessons l ON l.id = p.lesson_id
     WHERE p.enrollment_id = ? ORDER BY l.position`
  ).all(enrollment.id);
  const { total } = db.prepare('SELECT COUNT(*) AS total FROM lessons WHERE course_id = ?').get(enrollment.course_id);
  const scores = completed.filter((c) => c.score !== null).map((c) => c.score);
  return {
    enrollment_id: enrollment.id,
    student_name: enrollment.student_name,
    course_title: enrollment.course_title,
    total_lessons: total,
    completed_lessons: completed.length,
    progress_percent: total ? Math.round((completed.length / total) * 100) : 0,
    average_score: scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : null,
    completed,
  };
}

// GET /api/enrollments?student_id=1&course_id=2&status=active
router.get('/', (req, res) => {
  const where = [];
  const params = [];
  if (!isAdmin(req.user)) {
    // user тек өз тіркелулерін көреді
    where.push('e.student_id = ?'); params.push(req.user.student_id ?? -1);
  } else if (req.query.student_id) { where.push('e.student_id = ?'); params.push(parseId(req.query.student_id, 'student_id')); }
  if (req.query.course_id) { where.push('e.course_id = ?'); params.push(parseId(req.query.course_id, 'course_id')); }
  if (req.query.status) { where.push('e.status = ?'); params.push(req.query.status); }
  const rows = db.prepare(`${ENROLLMENT_SELECT} ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY e.id`).all(...params);
  res.sendData(200, 'enrollments', rows);
});

router.get('/:id', (req, res) => {
  res.sendData(200, 'enrollment', getOwnEnrollment(req));
});

// POST /api/enrollments  { student_id, course_id }
router.post('/', validate(schemas.enrollment), (req, res) => {
  const { course_id } = req.body;
  let { student_id } = req.body;
  if (!isAdmin(req.user)) {
    if (!req.user.student_id) throw HttpError.forbidden('Аккаунтыңыз студент жазбасымен байланыспаған');
    if (student_id !== undefined && student_id !== req.user.student_id) {
      throw HttpError.forbidden('Басқа студентті курсқа тіркеуге рұқсат жоқ');
    }
    student_id = req.user.student_id;
  } else if (student_id === undefined) {
    throw HttpError.badRequest('Валидация қатесі', [{ field: 'student_id', message: 'admin үшін student_id өрісі міндетті' }]);
  }
  if (!db.prepare('SELECT 1 FROM students WHERE id = ?').get(student_id)) {
    throw HttpError.notFound(`id=${student_id} студент табылмады`);
  }
  const course = db.prepare('SELECT is_published FROM courses WHERE id = ?').get(course_id);
  if (!course) throw HttpError.notFound(`id=${course_id} курс табылмады`);
  if (!course.is_published) {
    throw HttpError.badRequest('Жарияланбаған курсқа тіркелу мүмкін емес');
  }
  // UNIQUE(student_id, course_id) бұзылса — errorHandler 409 Conflict қайтарады
  const { lastInsertRowid } = db.prepare('INSERT INTO enrollments (student_id, course_id) VALUES (?, ?)')
    .run(student_id, course_id);
  res.location(`/api/enrollments/${lastInsertRowid}`);
  res.sendData(201, 'enrollment', getEnrollmentOr404(lastInsertRowid));
});

// PATCH /api/enrollments/:id  { status }
router.patch('/:id', ...adminOnly.slice(1), validate(schemas.enrollmentStatus), (req, res) => {
  const id = parseId(req.params.id);
  getEnrollmentOr404(id);
  db.prepare('UPDATE enrollments SET status = ? WHERE id = ?').run(req.body.status, id);
  res.sendData(200, 'enrollment', getEnrollmentOr404(id));
});

router.delete('/:id', (req, res) => {
  const id = parseId(req.params.id);
  getOwnEnrollment(req);
  db.prepare('DELETE FROM enrollments WHERE id = ?').run(id);
  res.sendData(200, 'result', { message: 'Тіркелу өшірілді', deleted: { id } });
});

// GET /api/enrollments/:id/progress
router.get('/:id/progress', (req, res) => {
  const e = getOwnEnrollment(req);
  res.sendData(200, 'progress', progressSummary(e));
});

// POST /api/enrollments/:id/progress  { lesson_id, score }  — сабақ аяқталды деп белгілеу
router.post('/:id/progress', validate(schemas.progress), (req, res) => {
  const e = getOwnEnrollment(req);
  if (e.status === 'cancelled') throw HttpError.badRequest('Тіркелу тоқтатылған (cancelled)');

  const lesson = db.prepare('SELECT course_id FROM lessons WHERE id = ?').get(req.body.lesson_id);
  if (!lesson) throw HttpError.notFound(`id=${req.body.lesson_id} сабақ табылмады`);
  if (lesson.course_id !== e.course_id) {
    throw HttpError.badRequest('Бұл сабақ студент тіркелген курсқа жатпайды',
      [{ field: 'lesson_id', message: 'басқа курстың сабағы' }]);
  }

  db.prepare('INSERT INTO progress (enrollment_id, lesson_id, score) VALUES (?, ?, ?)')
    .run(e.id, req.body.lesson_id, req.body.score ?? null);

  const summary = progressSummary(e);
  // Барлық сабақ аяқталса — тіркелу статусы автоматты түрде 'completed'
  if (summary.completed_lessons === summary.total_lessons) {
    db.prepare("UPDATE enrollments SET status = 'completed' WHERE id = ?").run(e.id);
  }
  res.sendData(201, 'progress', summary);
});

module.exports = router;
module.exports.progressSummary = progressSummary;
