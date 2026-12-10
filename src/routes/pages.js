// Серверлік HTML беттер (View Engine: EJS)
const express = require('express');
const db = require('../db/database');
const HttpError = require('../utils/HttpError');
const { parseId } = require('../utils/helpers');
const { getCourseOr404 } = require('./courses');
const { getStudentOr404, getStudentCourses } = require('./students');

const router = express.Router();

// Басты бет: курстар каталогы + іздеу
router.get('/', (req, res) => {
  const { q = '', category = '', level = '' } = req.query;
  const where = [];
  const params = [];
  if (q) { where.push('(c.title LIKE ? OR c.description LIKE ?)'); params.push(`%${q}%`, `%${q}%`); }
  if (category) { where.push('c.category = ?'); params.push(category); }
  if (level) { where.push('c.level = ?'); params.push(level); }

  const courses = db.prepare(
    `SELECT c.*, t.full_name AS teacher_name,
            (SELECT COUNT(*) FROM lessons l WHERE l.course_id = c.id) AS lessons_count,
            (SELECT COUNT(*) FROM enrollments e WHERE e.course_id = c.id AND e.status != 'cancelled') AS students_count
     FROM courses c JOIN teachers t ON t.id = c.teacher_id
     ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY c.id`
  ).all(...params);

  const stats = db.prepare(
    `SELECT (SELECT COUNT(*) FROM courses)     AS courses,
            (SELECT COUNT(*) FROM students)    AS students,
            (SELECT COUNT(*) FROM teachers)    AS teachers,
            (SELECT COUNT(*) FROM enrollments) AS enrollments`
  ).get();
  const categories = db.prepare('SELECT DISTINCT category FROM courses ORDER BY category').all().map((r) => r.category);
  const teachers = db.prepare('SELECT id, full_name FROM teachers ORDER BY full_name').all();
  const students = db.prepare('SELECT id, full_name, email FROM students ORDER BY id').all();

  res.render('index', { title: 'Курстар каталогы', courses, stats, categories, teachers, students, filters: { q, category, level } });
});

// Жеке курс беті
router.get('/courses/:id', (req, res) => {
  const id = parseId(req.params.id);
  const course = getCourseOr404(id);
  const lessons = db.prepare('SELECT * FROM lessons WHERE course_id = ? ORDER BY position').all(id);
  const teacher = db.prepare('SELECT * FROM teachers WHERE id = ?').get(course.teacher_id);
  const students = db.prepare(
    `SELECT s.id, s.full_name, e.status, e.id AS enrollment_id,
            (SELECT COUNT(*) FROM progress p WHERE p.enrollment_id = e.id) AS done
     FROM enrollments e JOIN students s ON s.id = e.student_id
     WHERE e.course_id = ? ORDER BY s.full_name`
  ).all(id);
  res.render('course', { title: course.title, course, lessons, teacher, students });
});

// Студент беті (профиль + прогресс)
router.get('/students/:id', (req, res) => {
  const id = parseId(req.params.id);
  const student = getStudentOr404(id);
  const courses = getStudentCourses(id);
  res.render('student', { title: student.full_name, student, courses });
});

// Кіру / тіркелу беті (JWT алу)
router.get('/login', (req, res) => {
  res.render('login', { title: 'Кіру' });
});

// API құжаттамасы беті
router.get('/docs', (req, res) => {
  res.render('docs', { title: 'REST API құжаттамасы', endpoints: require('../docs/endpoints') });
});

module.exports = router;
