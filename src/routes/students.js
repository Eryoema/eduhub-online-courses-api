// /api/students — студенттер (CRUD) + 1:1 профиль
const express = require('express');
const db = require('../db/database');
const validate = require('../middleware/validate');
const schemas = require('../validators/schemas');
const HttpError = require('../utils/HttpError');
const { parseId, buildUpdate, pick } = require('../utils/helpers');
const { adminOnly, authenticate, assertOwnerOrAdmin, isAdmin } = require('../middleware/auth');

const router = express.Router();

const STUDENT_FIELDS = ['full_name', 'email', 'phone', 'birth_date'];
const PROFILE_FIELDS = ['city', 'bio', 'avatar_url'];

function getStudentOr404(id) {
  const s = db.prepare(
    `SELECT s.*, p.city, p.bio, p.avatar_url
     FROM students s LEFT JOIN student_profiles p ON p.student_id = s.id
     WHERE s.id = ?`
  ).get(id);
  if (!s) throw HttpError.notFound(`id=${id} студент табылмады`);
  const { city, bio, avatar_url, ...student } = s;
  return { ...student, profile: { city, bio, avatar_url } };
}

// Студенттің курстары және әр курс бойынша прогресс (%)
function getStudentCourses(studentId) {
  return db.prepare(
    `SELECT e.id AS enrollment_id, c.id AS course_id, c.title, e.status, e.enrolled_at,
            (SELECT COUNT(*) FROM lessons l WHERE l.course_id = c.id) AS total_lessons,
            (SELECT COUNT(*) FROM progress p WHERE p.enrollment_id = e.id) AS completed_lessons
     FROM enrollments e JOIN courses c ON c.id = e.course_id
     WHERE e.student_id = ? ORDER BY e.enrolled_at`
  ).all(studentId).map((r) => ({
    ...r,
    progress_percent: r.total_lessons ? Math.round((r.completed_lessons / r.total_lessons) * 100) : 0,
  }));
}

router.get('/', ...adminOnly, (req, res) => {
  const { q } = req.query;
  const rows = q
    ? db.prepare('SELECT * FROM students WHERE full_name LIKE ? OR email LIKE ? ORDER BY id').all(`%${q}%`, `%${q}%`)
    : db.prepare('SELECT * FROM students ORDER BY id').all();
  res.sendData(200, 'students', rows);
});

router.get('/:id', authenticate, (req, res) => {
  const id = parseId(req.params.id);
  assertOwnerOrAdmin(req.user, id);
  const student = getStudentOr404(id);
  student.courses = getStudentCourses(id);
  res.sendData(200, 'student', student);
});

router.post('/', ...adminOnly, validate(schemas.student), (req, res) => {
  const s = pick(req.body, STUDENT_FIELDS);
  const p = pick(req.body, PROFILE_FIELDS);
  let id;
  db.exec('BEGIN');
  try {
    id = db.prepare('INSERT INTO students (full_name, email, phone, birth_date) VALUES (?, ?, ?, ?)')
      .run(s.full_name, s.email.toLowerCase(), s.phone ?? null, s.birth_date ?? null).lastInsertRowid;
    db.prepare('INSERT INTO student_profiles (student_id, city, bio, avatar_url) VALUES (?, ?, ?, ?)')
      .run(id, p.city ?? null, p.bio ?? null, p.avatar_url ?? null);
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
  res.location(`/api/students/${id}`);
  res.sendData(201, 'student', getStudentOr404(id));
});

router.put('/:id', authenticate, validate(schemas.student, { partial: true }), (req, res) => {
  const id = parseId(req.params.id);
  assertOwnerOrAdmin(req.user, id);
  if (req.body.email && !isAdmin(req.user)) {
    throw HttpError.forbidden('email-ді тек admin өзгерте алады (ол жүйеге кіру логині)');
  }
  getStudentOr404(id);
  const s = pick(req.body, STUDENT_FIELDS);
  const p = pick(req.body, PROFILE_FIELDS);
  if (s.email) s.email = s.email.toLowerCase();

  if (Object.keys(s).length) {
    const { sql, values } = buildUpdate('students', id, s, STUDENT_FIELDS);
    db.prepare(sql).run(...values);
  }
  if (Object.keys(p).length) {
    db.prepare('INSERT OR IGNORE INTO student_profiles (student_id) VALUES (?)').run(id);
    const keys = Object.keys(p);
    db.prepare(`UPDATE student_profiles SET ${keys.map((k) => `${k} = ?`).join(', ')} WHERE student_id = ?`)
      .run(...keys.map((k) => p[k]), id);
  }
  res.sendData(200, 'student', getStudentOr404(id));
});

router.delete('/:id', ...adminOnly, (req, res) => {
  const id = parseId(req.params.id);
  getStudentOr404(id);
  db.prepare('DELETE FROM students WHERE id = ?').run(id);
  res.sendData(200, 'result', { message: 'Студент өшірілді', deleted: { id } });
});

module.exports = router;
module.exports.getStudentOr404 = getStudentOr404;
module.exports.getStudentCourses = getStudentCourses;
