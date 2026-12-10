// Конфигурация: барлық құпия және ортаға тәуелді параметрлер Environment Variables арқылы беріледі.
// Жергілікті әзірлеуде .env файлы қолданылады (үлгісі: .env.example).
try { process.loadEnvFile(); } catch { /* .env жоқ — тек жүйелік айнымалылар */ }

const isProd = process.env.NODE_ENV === 'production';
const isTest = process.env.NODE_ENV === 'test';

function required(name, devDefault) {
  const value = process.env[name];
  if (value) return value;
  if (isProd) throw new Error(`Environment variable ${name} орнатылмаған (production режимінде міндетті)`);
  return devDefault;
}

module.exports = {
  isProd,
  isTest,
  port: Number(process.env.PORT) || 3000,
  jwt: {
    secret: required('JWT_SECRET', 'dev-only-secret-change-me'),
    expiresIn: process.env.JWT_EXPIRES_IN || '2h',
  },
  bcryptRounds: Number(process.env.BCRYPT_ROUNDS) || (isTest ? 4 : 10),
  admin: {
    email: (process.env.ADMIN_EMAIL || 'admin@eduhub.kz').toLowerCase(),
    password: required('ADMIN_PASSWORD', 'Admin123!'),
  },
  rates: {
    url: process.env.RATES_API_URL || 'https://open.er-api.com/v6/latest',
    timeoutMs: Number(process.env.RATES_TIMEOUT_MS) || 5000,
    cacheTtlMs: Number(process.env.RATES_CACHE_TTL_MS) || 60 * 60 * 1000,
  },
};
