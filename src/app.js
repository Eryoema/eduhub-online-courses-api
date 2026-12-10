// Express қосымшасын баптау
const path = require('node:path');
const express = require('express');
const swaggerUi = require('swagger-ui-express');
const respond = require('./middleware/respond');
const rateLimit = require('./middleware/rateLimit');
const { notFound, errorHandler } = require('./middleware/errorHandler');
const openapi = require('./docs/openapi');

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1); // Render/Railway прокси артында нақты IP алу үшін

// View Engine
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, '..', 'views'));
app.locals.levelNames = { beginner: 'Бастауыш', intermediate: 'Орта', advanced: 'Жоғары' };
app.locals.statusNames = { active: 'Белсенді', completed: 'Аяқталған', cancelled: 'Тоқтатылған' };

// Middleware
app.use((req, res, next) => {
  // Қауіпсіздік тақырыптары
  res.set({
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'no-referrer',
  });
  next();
});
app.use(express.json({ limit: '100kb' }));
app.use(express.static(path.join(__dirname, '..', 'public')));
app.use((req, res, next) => {
  // Қарапайым логгер: әдіс, URI, статус, уақыт
  const start = Date.now();
  res.on('finish', () => {
    if (process.env.NODE_ENV !== 'test') {
      console.log(`${req.method} ${req.originalUrl} → ${res.statusCode} (${Date.now() - start} ms)`);
    }
  });
  next();
});
app.use(respond);

// Сервистің жағдайы (Deployment тексеруі үшін)
app.get('/health', (req, res) => res.json({ status: 'ok', uptime_s: Math.round(process.uptime()) }));

// API құжаттамасы (Swagger UI / OpenAPI 3)
app.get('/api-docs.json', (req, res) => res.json(openapi));
app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(openapi, {
  customSiteTitle: 'EduHub API — Swagger',
  swaggerOptions: { persistAuthorization: true, deepLinking: true, displayRequestDuration: true },
}));

// Аутентификация (brute-force-тан қорғау: 1 минутта 20 сұраныс)
app.use('/auth', rateLimit({ windowMs: 60_000, max: 20 }), require('./routes/auth'));

// REST API
app.use('/api/courses', require('./routes/courses'));
app.use('/api/lessons', require('./routes/lessons'));
app.use('/api/teachers', require('./routes/teachers'));
app.use('/api/students', require('./routes/students'));
app.use('/api/enrollments', require('./routes/enrollments'));
app.use('/api/users', require('./routes/users'));
app.use('/api/integrations', require('./routes/integrations'));

// HTML беттер
app.use('/', require('./routes/pages'));

// Қателерді өңдеу
app.use(notFound);
app.use(errorHandler);

module.exports = app;
