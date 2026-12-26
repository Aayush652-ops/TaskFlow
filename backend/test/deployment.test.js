// Security headers, CORS, rate and size limits, health check, startup and shutdown
const { describe, it } = require('node:test');
const assert = require('node:assert');
const { spawn } = require('node:child_process');
const os = require('node:os');
const path = require('node:path');

// Low limits, so this file can reach them. Set before the app is loaded.
process.env.RATE_LIMIT_MAX = '40';
process.env.AUTH_RATE_LIMIT_MAX = '3';
process.env.CORS_ORIGIN = 'https://app.example.com';

const h = require('./helpers');

h.useTestApp();

const allowed = 'https://app.example.com';
const preflight = (origin) =>
  h.request('OPTIONS', '/api/tasks', {
    headers: {
      Origin: origin,
      'Access-Control-Request-Method': 'PATCH',
      'Access-Control-Request-Headers': 'authorization,content-type',
    },
  });

describe('headers', () => {
  it('sends security headers and hides the framework', async () => {
    const { headers } = await h.request('GET', '/api/health');
    assert.strictEqual(headers.get('x-content-type-options'), 'nosniff');
    assert.ok(headers.get('strict-transport-security'));
    assert.ok(headers.get('content-security-policy'));
    assert.strictEqual(headers.get('x-powered-by'), null);
  });

  it('allows the configured frontend origin only', async () => {
    const ok = await preflight(allowed);
    assert.strictEqual(ok.status, 204);
    assert.strictEqual(ok.headers.get('access-control-allow-origin'), allowed);
    assert.match(ok.headers.get('access-control-allow-headers'), /Authorization/);

    const other = await preflight('https://evil.example.com');
    assert.strictEqual(other.headers.get('access-control-allow-origin'), null);
  });
});

describe('health check', () => {
  it('answers 503 without details when the database is unreachable', async (t) => {
    t.mock.method(console, 'error', () => {});
    // A real connection failure: end every connection and point new ones at a closed port
    const { host, port, connectionString } = h.pool.options;
    const held = await Promise.all(Array.from({ length: h.pool.totalCount }, () => h.pool.connect()));
    held.forEach((client) => client.release(true));
    Object.assign(h.pool.options, { host: '127.0.0.1', port: 1, connectionString: undefined });
    try {
      h.assertError(await h.request('GET', '/api/health'), 503, 'Database is unavailable');
    } finally {
      Object.assign(h.pool.options, { host, port, connectionString });
    }
    assert.strictEqual((await h.request('GET', '/api/health')).status, 200);
  });
});

describe('limits', () => {
  it('caps request bodies, more tightly for authentication', async () => {
    const { token } = await h.createUser(); // uses 1 of the 3 authentication requests
    const long = 'x'.repeat(50000);
    const task = await h.request('POST', '/api/tasks', {
      token,
      body: { title: 'ok', description: long },
    });
    assert.strictEqual(task.status, 201);

    h.assertError(await h.request('POST', '/api/auth/login', { body: { email: long } }), 413);
  });

  it('answers 429 once the authentication limit is used up, then the general one', async () => {
    const login = () => h.request('POST', '/api/auth/login', { body: {} });
    let res = await login();
    for (let i = 0; i < 3 && res.status !== 429; i++) {
      res = await login();
    }
    h.assertError(res, 429, 'Too many requests, please try again later');
    // The browser must still be able to read the refusal
    const cross = await h.request('POST', '/api/auth/login', {
      body: {},
      headers: { Origin: allowed },
    });
    assert.strictEqual(cross.headers.get('access-control-allow-origin'), allowed);

    for (let i = 0; i < 40; i++) {
      res = await h.request('GET', '/api/nope');
    }
    assert.strictEqual(res.status, 429);
    assert.strictEqual((await h.request('GET', '/api/health')).status, 200);
  });
});

// Runs the real server.js as its own process, configured only by environment variables
describe('production process', () => {
  const root = path.join(__dirname, '..');

  function start(env) {
    const child = spawn(
      process.execPath,
      ['--require', path.join(__dirname, 'signal-hook.js'), path.join(root, 'server.js')],
      {
        cwd: os.tmpdir(),
        env: { ...process.env, NODE_ENV: 'production', PORT: '0', ...env },
        stdio: ['ignore', 'pipe', 'pipe', 'ipc'],
      }
    );
    let output = '';
    child.stdout.on('data', (chunk) => (output += chunk));
    child.stderr.on('data', (chunk) => (output += chunk));
    const exited = new Promise((resolve) => child.on('close', resolve));
    return { child, exited, output: () => output };
  }

  it('starts, serves, and shuts down cleanly on SIGTERM', { timeout: 30000 }, async () => {
    const server = start({});
    try {
      const port = await new Promise((resolve, reject) => {
        server.child.stdout.on('data', () => {
          const match = /listening on port (\d+)/.exec(server.output());
          if (match) resolve(match[1]);
        });
        server.exited.then(() => reject(new Error(server.output())));
      });

      const res = await fetch(`http://localhost:${port}/api/health`);
      assert.strictEqual(res.status, 200);

      server.child.send('SIGTERM');
      assert.strictEqual(await server.exited, 0);
      assert.match(server.output(), /Shutdown complete/);
      assert.ok(!server.output().includes(process.env.JWT_SECRET), 'secret was logged');
    } finally {
      server.child.kill();
    }
  });

  it('refuses to start with missing or weak settings, without printing them', async () => {
    const server = start({ JWT_SECRET: 'short-secret', CORS_ORIGIN: 'not-an-origin' });
    assert.strictEqual(await server.exited, 1);
    assert.match(server.output(), /CORS_ORIGIN/);
    assert.ok(!server.output().includes('short-secret'));

    const noDatabase = start({ DATABASE_URL: '', DB_HOST: '', DB_PASSWORD: '' });
    assert.strictEqual(await noDatabase.exited, 1);
    assert.match(noDatabase.output(), /Missing: DB_HOST/);
  });
});
