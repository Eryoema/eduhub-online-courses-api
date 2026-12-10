// HTTP status code-ы бар қате класы
class HttpError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details;
  }

  static badRequest(msg, details) { return new HttpError(400, msg, details); }
  static unauthorized(msg = 'Аутентификация қажет') { return new HttpError(401, msg); }
  static forbidden(msg = 'Бұл әрекетке рұқсатыңыз жоқ') { return new HttpError(403, msg); }
  static notFound(msg = 'Ресурс табылмады') { return new HttpError(404, msg); }
  static conflict(msg, details) { return new HttpError(409, msg, details); }
  static badGateway(msg, details) { return new HttpError(502, msg, details); }
  static unavailable(msg, details) { return new HttpError(503, msg, details); }
  static gatewayTimeout(msg, details) { return new HttpError(504, msg, details); }
}

module.exports = HttpError;
