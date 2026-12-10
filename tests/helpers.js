// Тест ортасы: жадтағы ДҚ + сыртқы валюта API-нің жергілікті «қолдан жасалған» (stub) нұсқасы.
// Stub режимдері: ok | bad (502) | slow (504). Жабық порт → 503.
const http = require('node:http');

process.env.DB_FILE = ':memory:';
process.env.NODE_ENV = 'test';
process.env.RATES_TIMEOUT_MS = '300';

const stub = { mode: 'ok', calls: 0 };
const ratesServer = http.createServer((req, res) => {
  stub.calls += 1;
  const base = decodeURIComponent(req.url.split('/').pop());
  if (stub.mode === 'slow') return setTimeout(() => res.end('{}'), 1000);
  if (stub.mode === 'bad') { res.writeHead(500); return res.end('<html>error</html>'); }
  if (base === 'XXX') {
    res.writeHead(404, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({ result: 'error', 'error-type': 'unsupported-code' }));
  }
  res.writeHead(200, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({
    result: 'success', base_code: base, time_last_update_unix: 1796774552,
    rates: { [base]: 1, USD: 0.002, EUR: 0.0018, RUB: 0.17 },
  }));
});

let server;
const ctx = { base: '', adminToken: '', userToken: '', stub };

async function start() {
  await new Promise((r) => ratesServer.listen(0, r));
  process.env.RATES_API_URL = `http://127.0.0.1:${ratesServer.address().port}/v6/latest`;
  const app = require('../src/app');
  await new Promise((r) => { server = app.listen(0, r); });
  ctx.base = `http://localhost:${server.address().port}`;
  ctx.adminToken = (await api('POST', '/auth/login', { email: 'admin@eduhub.kz', password: 'Admin123!' }, { auth: null })).data.token;
  ctx.userToken = (await api('POST', '/auth/login', { email: 'aliya@mail.kz', password: 'User123!' }, { auth: null })).data.token;
  return ctx;
}

async function stop() {
  server?.close();
  ratesServer.close();
}

// opts.auth: undefined → admin токені, null → токенсіз, 'user' → user токені, басқа жол → дәл сол токен
async function api(method, url, body, opts = {}) {
  const auth = opts.auth === undefined ? ctx.adminToken : opts.auth === 'user' ? ctx.userToken : opts.auth;
  const headers = { 'Content-Type': 'application/json', ...(opts.headers || {}) };
  if (auth) headers.Authorization = `Bearer ${auth}`;
  const res = await fetch(ctx.base + url, {
    method, headers,
    body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
  });
  const text = await res.text();
  let data = text;
  try { data = JSON.parse(text); } catch { /* XML немесе HTML */ }
  return { status: res.status, type: res.headers.get('content-type'), headers: res.headers, data };
}

module.exports = { start, stop, api, ctx };
