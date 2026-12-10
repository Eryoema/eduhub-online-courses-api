// /api/integrations — сыртқы API-мен интеграция
const express = require('express');
const { getRates, parseCurrencies, pickRates } = require('../services/currency');
const HttpError = require('../utils/HttpError');

const router = express.Router();

// GET /api/integrations/rates?base=KZT&symbols=USD,EUR,RUB
router.get('/rates', async (req, res) => {
  const [base] = parseCurrencies(req.query.base, ['KZT']);
  if (!base) throw HttpError.badRequest('base параметрі бос');
  const symbols = parseCurrencies(req.query.symbols, ['USD', 'EUR', 'RUB']);
  const data = await getRates(base);
  res.sendData(200, 'rates', { ...data, rates: pickRates(data.rates, symbols) });
});

module.exports = router;
