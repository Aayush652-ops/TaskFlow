// Shared setup for the HTTP tests. Each test file gets the real app on a random port,
// backed by its own throwaway PostgreSQL schema that is dropped when the file finishes.
const assert = require('node:assert');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { before, beforeEach, after } = require('node:test');
const bcrypt = require('bcrypt');

// Settings of the tests' own. Set first: dotenv never overrides an existing variable.
process.env.JWT_SECRET = 'test-only-secret-'.padEnd(64, 'x');
// Limits high enough not to interfere; a test file may set its own before loading this
process.env.RATE_LIMIT_MAX ??= '100000';
process.env.AUTH_RATE_LIMIT_MAX ??= '100000';
process.env.CORS_ORIGIN ??= 'https://app.example.com';

// Point at another database with TEST_DB_NAME; otherwise the configured one is used,
// and isolation comes from the schema
require('dotenv').config({ path: path.join(__dirname, '..', '.env'), quiet: true });
if (process.env.TEST_DB_NAME) {
  process.env.DB_NAME = process.env.TEST_DB_NAME;
  if (process.env.DATABASE_URL) {
    const url = new URL(process.env.DATABASE_URL);
    url.pathname = `/${process.env.TEST_DB_NAME}`;
    process.env.DATABASE_URL = url.href;
  }
}

const { pool } = require('../db');
const { app } = require('../server');

// The search path holds only the test schema, so unqualified table names in the app
// can never reach the real tables in "public"
const schema = `taskflow_test_${crypto.randomBytes(6).toString('hex')}`;
pool.options.options = `-c search_path=${schema}`;

const PASSWORD = 'correct horse';
let server;
let baseUrl;

function useTestApp() {
  before(async () => {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('Refusing to run tests with NODE_ENV=production');
    }

    await pool.query(`CREATE SCHEMA ${schema}`);
    const { rows } = await pool.query('SELECT current_schema() AS name');
    assert.strictEqual(rows[0].name, schema, 'tests are not isolated; stopping');

    const migration = path.join(__dirname, '..', 'migrations', '001_auth.sql');
    await pool.query(fs.readFileSync(migration, 'utf8'));

    await new Promise((resolve, reject) => {
      server = app.listen(0, (error) => (error ? reject(error) : resolve()));
    });
    baseUrl = `http://localhost:${server.address().port}`;
  });

  // Every test starts with empty tables and ids counting from 1
  beforeEach(async () => {
    await pool.query(`TRUNCATE ${schema}.tasks, ${schema}.users RESTART IDENTITY CASCADE`);
  });

  after(async () => {
    server?.close();
    await pool.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
    await pool.end();
  });
}

// body may be an object (sent as JSON) or a string (sent exactly as written)
async function request(method, url, { token, body, headers } = {}) {
  const response = await fetch(baseUrl + url, {
    method,
    headers: {
      ...(body !== undefined && { 'Content-Type': 'application/json' }),
      ...(token && { Authorization: `Bearer ${token}` }),
      ...headers,
    },
    body: typeof body === 'object' ? JSON.stringify(body) : body,
  });
  const text = await response.text();
  return {
    status: response.status,
    headers: response.headers,
    body: text ? JSON.parse(text) : null,
  };
}

// Inserts an account directly, then logs in through the API for a real token. The low
// bcrypt cost only keeps tests fast; registration itself is tested in auth.test.js.
async function createUser(name = 'alice') {
  const email = `${name}@example.com`;
  await pool.query('INSERT INTO users (name, email, password_hash) VALUES ($1, $2, $3)', [
    name,
    email,
    await bcrypt.hash(PASSWORD, 4),
  ]);

  const { status, body } = await request('POST', '/api/auth/login', {
    body: { email, password: PASSWORD },
  });
  assert.strictEqual(status, 200);
  return { id: body.user.id, email, token: body.token };
}

// Inserts a task directly, so a test controls fields such as created_at
async function insertTask(userId, fields = {}) {
  const task = { title: 'Task', priority: 'Medium', status: 'Todo', ...fields };
  const columns = [...Object.keys(task), 'user_id'];
  const result = await pool.query(
    `INSERT INTO tasks (${columns.join(', ')})
     VALUES (${columns.map((_, index) => `$${index + 1}`).join(', ')})
     RETURNING *`,
    [...Object.values(task), userId]
  );
  return result.rows[0];
}

async function allTasks() {
  return (await pool.query('SELECT * FROM tasks ORDER BY id')).rows;
}

// Every error has exactly this shape
function assertError(response, status, message) {
  assert.strictEqual(response.status, status, JSON.stringify(response.body));
  assert.deepStrictEqual(Object.keys(response.body), ['success', 'message']);
  assert.strictEqual(response.body.success, false);
  if (message) {
    assert.strictEqual(response.body.message, message);
  }
}

module.exports = {
  PASSWORD,
  pool,
  useTestApp,
  request,
  createUser,
  insertTask,
  allTasks,
  assertError,
};
