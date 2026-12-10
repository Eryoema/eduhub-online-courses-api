// Аутентификация (JWT) және рөлдік авторизация (RBAC) middleware-лері
const jwt = require('jsonwebtoken');
const db = require('../db/database');
const config = require('../config');
const HttpError = require('../utils/HttpError');

const ROLES = { ADMIN: 'admin', USER: 'user' };

function signToken(user) {
  return jwt.sign({ sub: user.id, role: user.role }, config.jwt.secret, { expiresIn: config.jwt.expiresIn });
}

function readToken(req) {
  const header = req.get('Authorization') || '';
  const [scheme, token] = header.split(' ');
  return scheme === 'Bearer' && token ? token : null;
}

// Токенді тексеріп, пайдаланушыны ДҚ-нан жүктейді (рөл өзгерсе немесе аккаунт өшірілсе — бірден ескеріледі)
function loadUser(token) {
  let payload;
  try {
    payload = jwt.verify(token, config.jwt.secret);
  } catch (err) {
    throw HttpError.unauthorized(err.name === 'TokenExpiredError' ? 'Токеннің мерзімі өтті' : 'Токен жарамсыз');
  }
  const user = db.prepare('SELECT id, email, role, student_id FROM users WHERE id = ?').get(payload.sub);
  if (!user) throw HttpError.unauthorized('Пайдаланушы табылмады');
  return { ...user };
}

// Міндетті аутентификация: токен жоқ/жарамсыз → 401
function authenticate(req, res, next) {
  const token = readToken(req);
  if (!token) {
    res.set('WWW-Authenticate', 'Bearer');
    return next(HttpError.unauthorized('Токен берілмеген. Authorization: Bearer <token> тақырыбын жіберіңіз'));
  }
  try {
    req.user = loadUser(token);
    next();
  } catch (err) {
    res.set('WWW-Authenticate', 'Bearer error="invalid_token"');
    next(err);
  }
}

// Рөлді тексеру: рұқсат жоқ → 403
function authorize(...roles) {
  return (req, res, next) => {
    if (!req.user) return next(HttpError.unauthorized());
    if (!roles.includes(req.user.role)) {
      return next(HttpError.forbidden(`Бұл әрекет тек мына рөлдерге рұқсат етілген: ${roles.join(', ')}`));
    }
    next();
  };
}

const isAdmin = (user) => user?.role === ROLES.ADMIN;

// Ресурс иесін тексеру: admin — барлығына, user — тек өз студент жазбасына
function assertOwnerOrAdmin(user, studentId) {
  if (isAdmin(user)) return;
  if (!user.student_id || user.student_id !== studentId) {
    throw HttpError.forbidden('Сіз тек өз ресурстарыңызды қарай және басқара аласыз');
  }
}

const adminOnly = [authenticate, authorize(ROLES.ADMIN)];

module.exports = { ROLES, signToken, authenticate, authorize, adminOnly, isAdmin, assertOwnerOrAdmin };
