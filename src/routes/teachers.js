// /api/teachers — оқытушылар (CRUD)
const express = require('express');
const db = require('../db/database');
const validate = require('../middleware/validate');
const schemas = require('../validators/schemas');
const HttpError = require('../utils/HttpError');
const { parseId, buildUpdate } = require('../utils/helpers');
const { adminOnly } = require('../middleware/auth');

const router = express.Router();

function getTeacherOr404(id) {
  const t = db.prepare('SELECT * FROM teachers WHERE id = ?').get(id);
  if (!t) throw HttpError.notFound(`id=${id} оқытушы табылмады`);
  return t;
}

router.get('/', (req, res) => {
  const teachers = db.prepare(
    `SELECT t.*, (SELECT COUNT(*) FROM courses c WHERE c.teacher_id = t.id) AS courses_count
     FROM teachers t ORDER BY t.id`
  ).all();
  res.sendData(200, 'teachers', teachers);
});

router.get('/:id', (req, res) => {
  const id = parseId(req.params.id);
  const teacher = getTeacherOr404(id);
  // 1:M — оқытушының курстары
  teacher.courses = db.prepare('SELECT id, title, level, is_published FROM courses WHERE teacher_id = ?').all(id);
  res.sendData(200, 'teacher', teacher);
});

router.post('/', ...adminOnly, validate(schemas.teacher), (req, res) => {
  const b = req.body;
  const { lastInsertRowid } = db.prepare(
    `INSERT INTO teachers (full_name, email, specialization, experience_years, bio) VALUES (?, ?, ?, ?, ?)`
  ).run(b.full_name, b.email.toLowerCase(), b.specialization, b.experience_years ?? 0, b.bio ?? null);
  res.location(`/api/teachers/${lastInsertRowid}`);
  res.sendData(201, 'teacher', getTeacherOr404(lastInsertRowid));
});

router.put('/:id', ...adminOnly, validate(schemas.teacher, { partial: true }), (req, res) => {
  const id = parseId(req.params.id);
  getTeacherOr404(id);
  if (req.body.email) req.body.email = req.body.email.toLowerCase();
  const { sql, values } = buildUpdate('teachers', id, req.body, Object.keys(schemas.teacher));
  db.prepare(sql).run(...values);
  res.sendData(200, 'teacher', getTeacherOr404(id));
});

router.delete('/:id', ...adminOnly, (req, res) => {
  const id = parseId(req.params.id);
  getTeacherOr404(id);
  const { n } = db.prepare('SELECT COUNT(*) AS n FROM courses WHERE teacher_id = ?').get(id);
  if (n > 0) {
    throw HttpError.conflict(`Оқытушының ${n} курсы бар. Алдымен курстарды өшіріңіз немесе басқа оқытушыға беріңіз.`);
  }
  db.prepare('DELETE FROM teachers WHERE id = ?').run(id);
  res.sendData(200, 'result', { message: 'Оқытушы өшірілді', deleted: { id } });
});

module.exports = router;
