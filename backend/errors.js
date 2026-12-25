// Every error response from the API has the same shape: { success: false, message }

function sendError(res, status, message) {
  return res.status(status).json({ success: false, message });
}

// Log details server-side only; never send them to the client
function sendServerError(res, error, message) {
  console.error(`${message}:`, error.message);
  return sendError(res, 500, message);
}

// Answers requests that matched no route
function notFoundHandler(req, res) {
  sendError(res, 404, 'Route not found');
}

// Messages for client errors raised by Express itself, keyed by body-parser's error.type
const REQUEST_ERRORS = {
  'entity.parse.failed': 'Request body must be valid JSON',
  'entity.too.large': 'Request body is too large',
};

// Catches anything not handled inside a route, replacing Express's HTML error page,
// which includes the stack trace. Express recognises it by its four arguments.
function errorHandler(error, req, res, next) {
  if (res.headersSent) {
    return next(error);
  }

  const status = error.status ?? error.statusCode;
  if (status >= 400 && status < 500) {
    return sendError(res, status, REQUEST_ERRORS[error.type] ?? 'Invalid request');
  }

  return sendServerError(res, error, 'Internal server error');
}

module.exports = { sendError, sendServerError, notFoundHandler, errorHandler };
