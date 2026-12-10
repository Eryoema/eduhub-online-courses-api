// Жауапты JSON немесе XML форматында қайтару.
// XML екі жолмен сұралады: ?format=xml  немесе  Accept: application/xml
const toXml = require('../utils/xml');

module.exports = function respond(req, res, next) {
  res.sendData = (status, rootName, data) => {
    const accept = req.get('Accept') || '';
    const wantsXml =
      req.query.format === 'xml' || (accept.includes('xml') && !accept.includes('json'));

    res.status(status);
    if (wantsXml) {
      return res.type('application/xml').send(toXml(rootName, data));
    }
    return res.json(data);
  };
  next();
};
