// Кіріс деректерін валидациялау middleware-і.
// Ереже мысалы: { title: { required: true, type: 'string', min: 3, max: 150 } }
// partial = true болса (PUT/PATCH кезінде), міндетті өрістер тексерілмейді.
const HttpError = require('../utils/HttpError');

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const URL_RE = /^https?:\/\/\S+$/;

function checkField(name, value, rule) {
  switch (rule.type) {
    case 'string':
      if (typeof value !== 'string') return `${name} мәтін (string) болуы керек`;
      if (rule.min && value.trim().length < rule.min) return `${name} кемінде ${rule.min} таңба болуы керек`;
      if (rule.max && value.length > rule.max) return `${name} ${rule.max} таңбадан аспауы керек`;
      break;
    case 'integer':
      if (!Number.isInteger(value)) return `${name} бүтін сан (integer) болуы керек`;
      break;
    case 'number':
      if (typeof value !== 'number' || Number.isNaN(value)) return `${name} сан (number) болуы керек`;
      break;
    case 'boolean':
      if (typeof value !== 'boolean') return `${name} true немесе false болуы керек`;
      break;
    case 'email':
      if (typeof value !== 'string' || !EMAIL_RE.test(value)) return `${name} дұрыс email емес`;
      break;
    case 'date':
      if (typeof value !== 'string' || !DATE_RE.test(value) || Number.isNaN(Date.parse(value)))
        return `${name} YYYY-MM-DD форматындағы күн болуы керек`;
      break;
    case 'password':
      if (typeof value !== 'string' || value.length < 8 || value.length > 72)
        return `${name} 8–72 таңбадан тұруы керек`;
      if (!/[A-Za-zА-Яа-яӘәІіҢңҒғҮүҰұҚқӨөҺһ]/.test(value) || !/\d/.test(value))
        return `${name} кемінде бір әріп пен бір цифрдан тұруы керек`;
      break;
    case 'url':
      if (typeof value !== 'string' || !URL_RE.test(value)) return `${name} дұрыс URL емес`;
      break;
  }
  if ((rule.type === 'integer' || rule.type === 'number')) {
    if (rule.minValue !== undefined && value < rule.minValue) return `${name} ${rule.minValue}-ден кем болмауы керек`;
    if (rule.maxValue !== undefined && value > rule.maxValue) return `${name} ${rule.maxValue}-ден аспауы керек`;
  }
  if (rule.enum && !rule.enum.includes(value)) {
    return `${name} мына мәндердің бірі болуы керек: ${rule.enum.join(', ')}`;
  }
  return null;
}

module.exports = function validate(schema, { partial = false } = {}) {
  return (req, res, next) => {
    const body = req.body;
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return next(HttpError.badRequest('Сұраныс денесі JSON объект болуы керек'));
    }

    const errors = [];
    for (const [field, rule] of Object.entries(schema)) {
      const value = body[field];
      const missing = value === undefined || value === null || value === '';
      if (missing) {
        if (rule.required && !partial) errors.push({ field, message: `${field} өрісі міндетті` });
        continue;
      }
      const msg = checkField(field, value, rule);
      if (msg) errors.push({ field, message: msg });
    }

    const unknown = Object.keys(body).filter((k) => !(k in schema));
    if (unknown.length) {
      errors.push({ field: unknown.join(', '), message: 'Белгісіз өріс(тер)' });
    }
    if (partial && Object.keys(body).length === 0) {
      errors.push({ field: null, message: 'Жаңарту үшін кемінде бір өріс жіберіңіз' });
    }

    if (errors.length) return next(HttpError.badRequest('Валидация қатесі', errors));
    next();
  };
};
