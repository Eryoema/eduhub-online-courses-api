const HttpError = require('./HttpError');

// URI-дағы :id параметрін тексеру
function parseId(value, name = 'id') {
  const id = Number(value);
  if (!Number.isInteger(id) || id < 1) {
    throw HttpError.badRequest(`${name} оң бүтін сан болуы керек`, [{ field: name, message: `алынған мән: ${value}` }]);
  }
  return id;
}

// Тек рұқсат етілген өрістерден UPDATE сұранысын құру
function buildUpdate(table, id, body, allowed, extraSet = '') {
  const fields = Object.keys(body).filter((k) => allowed.includes(k));
  const values = fields.map((k) => (typeof body[k] === 'boolean' ? Number(body[k]) : body[k]));
  const set = fields.map((k) => `${k} = ?`);
  if (extraSet) set.push(extraSet);
  return { sql: `UPDATE ${table} SET ${set.join(', ')} WHERE id = ?`, values: [...values, id], count: fields.length };
}

function pick(obj, keys) {
  return Object.fromEntries(keys.filter((k) => obj[k] !== undefined).map((k) => [k, obj[k]]));
}

module.exports = { parseId, buildUpdate, pick };
