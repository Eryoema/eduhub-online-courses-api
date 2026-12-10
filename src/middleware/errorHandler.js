// Қателерді орталықтандырылған өңдеу
const HttpError = require('../utils/HttpError');

// SQLite шектеу (constraint) қателерін HTTP қателеріне түрлендіру
function fromSqlite(err) {
  const msg = err.message || '';
  if (msg.includes('UNIQUE constraint failed')) {
    const field = msg.split('UNIQUE constraint failed:')[1]?.trim();
    return HttpError.conflict('Мұндай мән бұрыннан бар (қайталанатын мән)', [{ field, message: 'unique' }]);
  }
  if (msg.includes('FOREIGN KEY constraint failed')) {
    return HttpError.conflict('Байланысты ресурс жоқ немесе бұл ресурсқа басқа жазбалар сілтейді');
  }
  if (msg.includes('CHECK constraint failed') || msg.includes('NOT NULL constraint failed')) {
    return HttpError.badRequest('Деректер ДҚ шектеулеріне сәйкес келмейді', [{ message: msg }]);
  }
  return null;
}

function notFound(req, res, next) {
  next(HttpError.notFound(`Маршрут табылмады: ${req.method} ${req.originalUrl}`));
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  // Бұзылған JSON (express.json() парсері)
  if (err.type === 'entity.parse.failed') {
    err = HttpError.badRequest('JSON синтаксисі қате');
  } else if (!(err instanceof HttpError)) {
    err = fromSqlite(err) || Object.assign(err, { status: 500 });
  }

  const status = err.status || 500;
  const internal = status === 500; // 502/503/504 — сыртқы сервис қателері, хабарламасы ашық
  if (internal && process.env.NODE_ENV !== 'test') console.error(err);
  else if (status >= 500 && process.env.NODE_ENV !== 'test') console.warn(`${status} ${err.message}`);

  const body = {
    error: {
      status,
      message: internal ? 'Сервердің ішкі қатесі' : err.message,
      ...(!internal && err.details ? { details: err.details } : {}),
    },
  };

  // API сұраныстарына — JSON/XML, беттерге — HTML қате беті
  if (/^\/(api|auth|health)/.test(req.originalUrl)) {
    return res.sendData ? res.sendData(status, 'response', body) : res.status(status).json(body);
  }
  res.status(status).render('error', { title: `Қате ${status}`, error: body.error });
}

module.exports = { notFound, errorHandler };
