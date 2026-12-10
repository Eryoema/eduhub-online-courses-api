// /auth — тіркелу, жүйеге кіру, ағымдағы пайдаланушы
const express = require('express');
const bcrypt = require('bcryptjs');
const db = require('../db/database');
const config = require('../config');
const validate = require('../middleware/validate');
const schemas = require('../validators/schemas');
const HttpError = require('../utils/HttpError');
const { signToken, authenticate } = require('../middleware/auth');

const router = express.Router();

function publicUser(id) {
  const u = db.prepare(
    `SELECT u.id, u.email, u.role, u.student_id, u.created_at, s.full_name
     FROM users u LEFT JOIN students s ON s.id = u.student_id WHERE u.id = ?`
  ).get(id);
  return u && { ...u };
}

function tokenResponse(user) {
  return { token: signToken(user), token_type: 'Bearer', expires_in: config.jwt.expiresIn, user };
}

// POST /auth/register — жаңа пайдаланушы (рөлі әрқашан 'user') + оған байланысты студент жазбасы
router.post('/register', validate(schemas.register), async (req, res) => {
  const b = req.body;
  const email = b.email.toLowerCase();
  if (db.prepare('SELECT 1 FROM users WHERE email = ?').get(email)) {
    throw HttpError.conflict('Бұл email-мен пайдаланушы бұрыннан тіркелген', [{ field: 'email', message: 'unique' }]);
  }
  const hash = await bcrypt.hash(b.password, config.bcryptRounds);

  let userId;
  db.exec('BEGIN');
  try {
    // Студент жазбасы бұрын (admin арқылы) жасалған болса — соған байланыстырамыз
    let student = db.prepare('SELECT id FROM students WHERE email = ?').get(email);
    if (student && db.prepare('SELECT 1 FROM users WHERE student_id = ?').get(student.id)) student = null;
    const studentId = student
      ? student.id
      : db.prepare('INSERT INTO students (full_name, email, phone, birth_date) VALUES (?, ?, ?, ?)')
          .run(b.full_name, email, b.phone ?? null, b.birth_date ?? null).lastInsertRowid;
    db.prepare('INSERT OR IGNORE INTO student_profiles (student_id, city) VALUES (?, ?)').run(studentId, b.city ?? null);
    userId = db.prepare("INSERT INTO users (email, password_hash, role, student_id) VALUES (?, ?, 'user', ?)")
      .run(email, hash, studentId).lastInsertRowid;
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  res.status(201).json(tokenResponse(publicUser(userId)));
});

// POST /auth/login — email + құпиясөз → JWT
router.post('/login', validate(schemas.login), async (req, res) => {
  const row = db.prepare('SELECT id, password_hash FROM users WHERE email = ?').get(req.body.email.toLowerCase());
  // Email немесе құпиясөздің қайсысы қате екенін ашпаймыз
  const ok = row && (await bcrypt.compare(req.body.password, row.password_hash));
  if (!ok) throw HttpError.unauthorized('Email немесе құпиясөз қате');
  res.json(tokenResponse(publicUser(row.id)));
});

// GET /auth/me — токен иесі туралы ақпарат
router.get('/me', authenticate, (req, res) => {
  res.json(publicUser(req.user.id));
});

module.exports = router;
module.exports.publicUser = publicUser;
