// All settings come from environment variables. In development they can be kept in
// backend/.env; variables already set in the environment take priority over that file.
const path = require('node:path');
require('dotenv').config({ path: path.join(__dirname, '.env'), quiet: true });

const env = process.env;
const problems = [];

// Reads a whole number, recording a problem (never the value) if it is not one
function integer(name, fallback, { min = 0, max = Number.MAX_SAFE_INTEGER } = {}) {
  const raw = env[name];
  if (raw === undefined || raw === '') {
    return fallback;
  }
  const value = Number(raw);
  if (!/^\d+$/.test(raw) || value < min || value > max) {
    problems.push(`${name} must be a whole number from ${min} to ${max}`);
    return fallback;
  }
  return value;
}

// Browsers send an origin as scheme://host[:port], so anything else would never match
function origins(raw = '') {
  const list = raw.split(',').map((item) => item.trim()).filter(Boolean);
  for (const item of list) {
    let valid = false;
    try {
      valid = /^https?:/.test(item) && new URL(item).origin === item;
    } catch {
      // not a URL at all
    }
    if (!valid) {
      problems.push('CORS_ORIGIN entries must look like https://app.example.com (no path)');
    }
  }
  return list;
}

if (!['', undefined, 'true', 'false'].includes(env.DB_SSL)) {
  problems.push('DB_SSL must be true or false');
}

const ssl = env.DB_SSL === 'true' ? true : undefined;

const config = {
  isProduction: env.NODE_ENV === 'production',
  port: integer('PORT', 5000, { max: 65535 }),
  // A single connection string (common with hosting providers) wins over the DB_* values
  database: env.DATABASE_URL
    ? { connectionString: env.DATABASE_URL, ssl }
    : {
        host: env.DB_HOST,
        port: integer('DB_PORT', 5432, { min: 1, max: 65535 }),
        database: env.DB_NAME,
        user: env.DB_USER,
        password: env.DB_PASSWORD,
        ssl,
      },
  corsOrigins: origins(env.CORS_ORIGIN),
  // Number of reverse proxies in front of the app, so client IPs are read correctly
  trustProxy: integer('TRUST_PROXY', 0, { max: 10 }),
  // Requests allowed per client IP in each 15 minute window
  rateLimit: integer('RATE_LIMIT_MAX', 300, { min: 1 }),
  authRateLimit: integer('AUTH_RATE_LIMIT_MAX', 20, { min: 1 }),
};

// Throws before the server starts if a setting is missing or malformed
function assertConfig() {
  const required = env.DATABASE_URL ? [] : ['DB_HOST', 'DB_NAME', 'DB_USER', 'DB_PASSWORD'];
  const missing = required.filter((name) => !env[name]);
  if (missing.length > 0) {
    problems.push(`Missing: ${missing.join(', ')} (or set DATABASE_URL)`);
  }
  if (problems.length > 0) {
    throw new Error(`Invalid configuration. ${[...new Set(problems)].join('; ')}`);
  }
}

module.exports = { config, assertConfig };
