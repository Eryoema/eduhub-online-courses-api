// Сыртқы веб-қызмет: валюта бағамдары (ExchangeRate-API, https://open.er-api.com — кілтсіз ашық API)
// Жауап 1 сағатқа кэштеледі. Сыртқы сервис қолжетімсіз болса — 502/503/504 қателері.
const config = require('../config');
const HttpError = require('../utils/HttpError');

const cache = new Map(); // base -> { data, expires }
const SOURCE = 'ExchangeRate-API (open.er-api.com)';

async function fetchRates(base) {
  const url = `${config.rates.url}/${encodeURIComponent(base)}`;
  let response;
  try {
    response = await fetch(url, { signal: AbortSignal.timeout(config.rates.timeoutMs) });
  } catch (err) {
    if (err.name === 'TimeoutError' || err.name === 'AbortError') {
      throw HttpError.gatewayTimeout('Сыртқы валюта сервисі уақытында жауап бермеді', [{ source: SOURCE }]);
    }
    throw HttpError.unavailable('Сыртқы валюта сервисі қолжетімсіз', [{ source: SOURCE, reason: err.cause?.code || err.message }]);
  }

  let body;
  try {
    body = await response.json();
  } catch {
    throw HttpError.badGateway('Сыртқы сервис JSON емес жауап қайтарды', [{ source: SOURCE, status: response.status }]);
  }

  if (body?.result === 'error' && body['error-type'] === 'unsupported-code') {
    throw HttpError.badRequest(`Валюта коды қолдау таппайды: ${base}`, [{ field: 'base', message: 'unsupported-code' }]);
  }
  if (!response.ok || body?.result !== 'success' || typeof body.rates !== 'object') {
    throw HttpError.badGateway('Сыртқы сервис қате жауап қайтарды', [{ source: SOURCE, status: response.status }]);
  }

  return {
    base: body.base_code,
    updated_at: new Date(body.time_last_update_unix * 1000).toISOString(),
    source: SOURCE,
    rates: body.rates,
  };
}

async function getRates(base = 'KZT') {
  base = base.toUpperCase();
  const hit = cache.get(base);
  if (hit && hit.expires > Date.now()) return { ...hit.data, cached: true };
  const data = await fetchRates(base);
  cache.set(base, { data, expires: Date.now() + config.rates.cacheTtlMs });
  return { ...data, cached: false };
}

// "usd,eur" → ['USD','EUR'], тексерумен
function parseCurrencies(value, fallback) {
  const list = (value ? String(value).split(',') : fallback).map((c) => c.trim().toUpperCase()).filter(Boolean);
  const bad = list.filter((c) => !/^[A-Z]{3}$/.test(c));
  if (bad.length) throw HttpError.badRequest('Валюта коды 3 латын әріптен тұруы керек (ISO 4217)', [{ field: 'currencies', message: bad.join(', ') }]);
  return [...new Set(list)];
}

function pickRates(rates, currencies) {
  const missing = currencies.filter((c) => rates[c] === undefined);
  if (missing.length) throw HttpError.badRequest('Белгісіз валюта коды', [{ field: 'currencies', message: missing.join(', ') }]);
  return Object.fromEntries(currencies.map((c) => [c, rates[c]]));
}

module.exports = { getRates, parseCurrencies, pickRates, clearCache: () => cache.clear() };
