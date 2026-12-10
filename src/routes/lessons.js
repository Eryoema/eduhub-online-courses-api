// /api/lessons — жеке сабақпен жұмыс
const express = require('express');
const db = require('../db/database');
const validate = require('../middleware/validate');
const schemas = require('../validators/schemas');
const HttpError = require('../utils/HttpError');
const { parseId, buildUpdate } = require('../utils/helpers');
const { adminOnly } = require('../middleware/auth');

const router = express.Router();

function getLessonOr404(id) {
  const lesson = db.prepare('SELECT * FROM lessons WHERE id = ?').get(id);
  if (!lesson) throw HttpError.notFound(`id=${id} сабақ табылмады`);
  return lesson;
}

router.get('/:id', (req, res) => {
  res.sendData(200, 'lesson', getLessonOr404(parseId(req.params.id)));
});

router.put('/:id', ...adminOnly, validate(schemas.lesson, { partial: true }), (req, res) => {
  const id = parseId(req.params.id);
  getLessonOr404(id);
  const { sql, values } = buildUpdate('lessons', id, req.body, Object.keys(schemas.lesson));
  db.prepare(sql).run(...values);
  res.sendData(200, 'lesson', getLessonOr404(id));
});

router.delete('/:id', ...adminOnly, (req, res) => {
  const id = parseId(req.params.id);
  getLessonOr404(id);
  db.prepare('DELETE FROM lessons WHERE id = ?').run(id);
  res.sendData(200, 'result', { message: 'Сабақ өшірілді', deleted: { id } });
});

module.exports = router;
