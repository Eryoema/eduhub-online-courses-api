// /api/users — пайдаланушыларды және рөлдерді басқару (тек admin)
const express = require('express');
const db = require('../db/database');
const validate = require('../middleware/validate');
const schemas = require('../validators/schemas');
const HttpError = require('../utils/HttpError');
const { parseId } = require('../utils/helpers');
const { adminOnly } = require('../middleware/auth');
const { publicUser } = require('./auth');

const router = express.Router();
router.use(...adminOnly);

function getUserOr404(id) {
  const u = publicUser(id);
  if (!u) throw HttpError.notFound(`id=${id} пайдаланушы табылмады`);
  return u;
}

function assertNotLastAdmin(user) {
  if (user.role !== 'admin') return;
  const { n } = db.prepare("SELECT COUNT(*) AS n FROM users WHERE role = 'admin'").get();
  if (n <= 1) throw HttpError.conflict('Жүйеде кемінде бір admin қалуы керек');
}

router.get('/', (req, res) => {
  const users = db.prepare(
    `SELECT u.id, u.email, u.role, u.student_id, u.created_at, s.full_name
     FROM users u LEFT JOIN students s ON s.id = u.student_id ORDER BY u.id`
  ).all();
  res.sendData(200, 'users', users);
});

router.get('/:id', (req, res) => {
  res.sendData(200, 'user', getUserOr404(parseId(req.params.id)));
});

// PATCH /api/users/:id/role  { role } — пайдаланушыға рөл тағайындау
router.patch('/:id/role', validate(schemas.userRole), (req, res) => {
  const id = parseId(req.params.id);
  const user = getUserOr404(id);
  if (user.role !== req.body.role) {
    if (req.body.role === 'user') assertNotLastAdmin(user);
    db.prepare('UPDATE users SET role = ? WHERE id = ?').run(req.body.role, id);
  }
  res.sendData(200, 'user', getUserOr404(id));
});

router.delete('/:id', (req, res) => {
  const id = parseId(req.params.id);
  const user = getUserOr404(id);
  assertNotLastAdmin(user);
  db.prepare('DELETE FROM users WHERE id = ?').run(id);
  res.sendData(200, 'result', { message: 'Пайдаланушы өшірілді', deleted: { id } });
});

module.exports = router;
