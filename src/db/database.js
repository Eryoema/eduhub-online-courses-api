// Деректер қорына қосылу (Node.js-тің кірістірілген node:sqlite модулі, Node >= 22.13)
const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const bcrypt = require('bcryptjs');
const config = require('../config');
const seed = require('./seed');

const DB_FILE = process.env.DB_FILE || path.join(__dirname, '..', '..', 'data', 'courses.db');

if (DB_FILE !== ':memory:') {
  fs.mkdirSync(path.dirname(DB_FILE), { recursive: true });
}

const db = new DatabaseSync(DB_FILE);
db.exec('PRAGMA foreign_keys = ON;');
db.exec(fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8'));

// ДҚ бос болса — бастапқы деректерді енгіземіз
const { n } = db.prepare('SELECT COUNT(*) AS n FROM teachers').get();
if (n === 0) seed(db);

// Әкімші (admin) аккаунты әрқашан бар болуы керек: email/құпиясөз env айнымалыларынан алынады
const admin = db.prepare('SELECT id FROM users WHERE email = ?').get(config.admin.email);
if (!admin) {
  db.prepare("INSERT INTO users (email, password_hash, role) VALUES (?, ?, 'admin')")
    .run(config.admin.email, bcrypt.hashSync(config.admin.password, config.bcryptRounds));
}

module.exports = db;
