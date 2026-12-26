// Security headers, CORS and rate limiting
const cors = require('cors');
const helmet = require('helmet');
const { rateLimit } = require('express-rate-limit');
const { config } = require('./config');
const { sendError } = require('./errors');

const WINDOW_MS = 15 * 60 * 1000;

// Counts are held in memory, so each running instance keeps its own
function limiter(limit) {
  return rateLimit({
    windowMs: WINDOW_MS,
    limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: (req, res) => sendError(res, 429, 'Too many requests, please try again later'),
  });
}

const securityHeaders = helmet();

// Only the listed origins may read responses from a browser. With none listed, no CORS
// headers are sent, so browsers allow same-origin pages only.
const corsPolicy =
  config.corsOrigins.length > 0
    ? cors({
        origin: config.corsOrigins,
        methods: ['GET', 'POST', 'PATCH', 'DELETE'],
        allowedHeaders: ['Content-Type', 'Authorization'],
      })
    : (req, res, next) => next();

const apiLimiter = limiter(config.rateLimit);
// Much stricter, to slow down password guessing and bulk sign-ups
const authLimiter = limiter(config.authRateLimit);

module.exports = { securityHeaders, corsPolicy, apiLimiter, authLimiter };
