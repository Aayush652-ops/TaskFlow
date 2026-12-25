// Registration, login, and the middleware that protects other routes
const express = require('express');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const { pool } = require('./db');
const { sendError, sendServerError } = require('./errors');
const { validateRegistration, validateLogin, normalizeEmail } = require('./validation');

const BCRYPT_ROUNDS = 12;
const TOKEN_LIFETIME = '1h';
const ALGORITHM = 'HS256';
const MIN_SECRET_LENGTH = 32;

// Compared against when no account matches, so that an unknown email takes about as
// long to reject as a wrong password and response times do not reveal who is registered
const DUMMY_HASH = bcrypt.hashSync('no account has this password', BCRYPT_ROUNDS);

// Throws at startup rather than letting the server run with a weak or missing secret
function assertAuthConfig() {
  if ((process.env.JWT_SECRET ?? '').length < MIN_SECRET_LENGTH) {
    throw new Error(`JWT_SECRET must be set to at least ${MIN_SECRET_LENGTH} characters`);
  }
}

const router = express.Router();

router.post('/register', async (req, res) => {
  const error = validateRegistration(req.body);
  if (error) {
    return sendError(res, 400, error);
  }

  const { name, email, password } = req.body;

  try {
    const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
    const result = await pool.query(
      `INSERT INTO users (name, email, password_hash)
       VALUES ($1, $2, $3)
       RETURNING id, name, email, created_at`,
      [name.trim(), normalizeEmail(email), passwordHash]
    );

    res.status(201).json({ success: true, user: result.rows[0] });
  } catch (dbError) {
    // 23505 is a unique violation. Relying on the constraint, rather than looking the
    // email up first, also covers two registrations arriving at the same moment.
    if (dbError.code === '23505') {
      return sendError(res, 409, 'An account with this email already exists');
    }
    sendServerError(res, dbError, 'Failed to register user');
  }
});

router.post('/login', async (req, res) => {
  const error = validateLogin(req.body);
  if (error) {
    return sendError(res, 400, error);
  }

  const { email, password } = req.body;

  try {
    const result = await pool.query(
      'SELECT id, name, email, password_hash FROM users WHERE email = $1',
      [normalizeEmail(email)]
    );
    const user = result.rows[0];
    const matches = await bcrypt.compare(password, user?.password_hash ?? DUMMY_HASH);

    // One message for both cases, so it cannot be used to discover registered emails.
    // bcrypt ignores everything past 72 bytes, so longer input must not count as a match.
    if (!user || !matches || Buffer.byteLength(password) > 72) {
      return sendError(res, 401, 'Invalid email or password');
    }

    const token = jwt.sign({}, process.env.JWT_SECRET, {
      algorithm: ALGORITHM,
      expiresIn: TOKEN_LIFETIME,
      subject: String(user.id),
    });

    res.status(200).json({
      success: true,
      token,
      user: { id: user.id, name: user.name, email: user.email },
    });
  } catch (dbError) {
    sendServerError(res, dbError, 'Failed to log in');
  }
});

// Requires "Authorization: Bearer <token>" and sets req.user to the signed-in user
async function requireAuth(req, res, next) {
  const unauthorized = (message) => {
    res.set('WWW-Authenticate', 'Bearer');
    return sendError(res, 401, message);
  };

  const match = /^Bearer ([^\s]+)$/i.exec(req.get('Authorization') ?? '');
  if (!match) {
    return unauthorized('Authentication required');
  }

  let payload;
  try {
    // Naming the algorithm stops a token from choosing how it gets verified
    payload = jwt.verify(match[1], process.env.JWT_SECRET, { algorithms: [ALGORITHM] });
  } catch {
    return unauthorized('Invalid or expired token');
  }

  try {
    // Looked up on each request so a deleted account's token stops working at once
    const result = await pool.query('SELECT id, name, email FROM users WHERE id = $1', [
      Number(payload.sub),
    ]);
    if (result.rowCount === 0) {
      return unauthorized('Invalid or expired token');
    }

    req.user = result.rows[0];
    next();
  } catch (dbError) {
    sendServerError(res, dbError, 'Failed to authenticate request');
  }
}

module.exports = { authRouter: router, requireAuth, assertAuthConfig };
