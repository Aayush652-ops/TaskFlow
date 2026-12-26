// Registration, login, token checks and access between users
const { describe, it } = require('node:test');
const assert = require('node:assert');
const jwt = require('jsonwebtoken');
const h = require('./helpers');

h.useTestApp();

const account = { name: 'Sam', email: 'sam@example.com', password: h.PASSWORD };
const register = (fields) =>
  h.request('POST', '/api/auth/register', { body: { ...account, ...fields } });
const login = (email, password) =>
  h.request('POST', '/api/auth/login', { body: { email, password } });

describe('registration', () => {
  it('normalizes the details and stores only a bcrypt hash', async () => {
    const res = await register({ name: ' Sam ', email: '  SAM@Example.com ' });

    assert.strictEqual(res.status, 201);
    assert.deepStrictEqual(Object.keys(res.body.user), ['id', 'name', 'email', 'created_at']);
    assert.strictEqual(res.body.user.name, 'Sam');
    assert.strictEqual(res.body.user.email, account.email);
    const { rows } = await h.pool.query('SELECT password_hash FROM users');
    assert.match(rows[0].password_hash, /^\$2b\$12\$/);
  });

  it('refuses a duplicate email, even in another case or at the same moment', async () => {
    const both = await Promise.all([register(), register({ email: 'SAM@EXAMPLE.COM' })]);
    assert.deepStrictEqual(both.map((res) => res.status).sort(), [201, 409]);
    h.assertError(await register(), 409);
  });

  it('rejects invalid input', async () => {
    const invalid = [
      { name: '' }, { name: 5 }, { name: 'x'.repeat(101) }, { email: 'nope' },
      { email: 'a b@x.io' }, { email: 5 }, { password: 'short' }, { password: 'x'.repeat(73) },
      { password: 12345678 }, { password: 'abcdefgh\u0000' }, { password_hash: 'x' },
    ];
    for (const fields of invalid) {
      h.assertError(await register(fields), 400);
    }
  });
});

describe('login', () => {
  it('returns a working token and no password hash', async () => {
    await register();
    const res = await login(' SAM@example.com', account.password);

    assert.strictEqual(res.status, 200);
    assert.deepStrictEqual(Object.keys(res.body), ['success', 'token', 'user']);
    assert.deepStrictEqual(Object.keys(res.body.user), ['id', 'name', 'email']);
    const list = await h.request('GET', '/api/tasks', { token: res.body.token });
    assert.strictEqual(list.status, 200);
  });

  it('gives the same answer for a wrong password and an unknown email', async () => {
    await register();
    const wrong = await login(account.email, 'wrong password');
    const unknown = await login('who@example.com', account.password);

    h.assertError(wrong, 401, 'Invalid email or password');
    assert.deepStrictEqual(unknown.body, wrong.body);
    assert.strictEqual(unknown.status, wrong.status);
  });

  it('requires both credentials', async () => {
    h.assertError(await login(account.email, undefined), 400);
    h.assertError(await login(['a'], account.password), 400);
  });
});

describe('token checks', () => {
  const routes = [
    ['GET', '/api/tasks'],
    ['POST', '/api/tasks'],
    ['PATCH', '/api/tasks/1'],
    ['DELETE', '/api/tasks/1'],
    ['GET', '/api/dashboard/statistics'],
  ];

  it('rejects missing, forged and expired tokens on every protected route', async () => {
    const user = await h.createUser();
    await h.insertTask(user.id);
    const before = await h.allTasks();

    const secret = process.env.JWT_SECRET;
    const options = { subject: String(user.id), expiresIn: '1h' };
    const [header, , signature] = user.token.split('.');
    const tampered = Buffer.from('{"sub":"2","exp":9999999999}').toString('base64url');
    const badTokens = {
      missing: undefined,
      garbage: 'garbage',
      tampered: `${header}.${tampered}.${signature}`,
      wrongSecret: jwt.sign({}, 'y'.repeat(64), options),
      expired: jwt.sign({ exp: Math.floor(Date.now() / 1000) - 10 }, secret, {
        subject: options.subject,
      }),
      unsigned: jwt.sign({}, null, { ...options, algorithm: 'none' }),
      otherAlgorithm: jwt.sign({}, secret, { ...options, algorithm: 'HS512' }),
      noSuchUser: jwt.sign({}, secret, { ...options, subject: '999999' }),
    };

    for (const [method, url] of routes) {
      for (const [kind, token] of Object.entries(badTokens)) {
        const body = method === 'GET' ? undefined : { title: 'x' };
        const res = await h.request(method, url, { token, body });
        assert.strictEqual(res.status, 401, `${method} ${url} with ${kind} token`);
      }
    }
    assert.deepStrictEqual(await h.allTasks(), before);
  });
});

describe('access between users', () => {
  async function twoUsers() {
    const alice = await h.createUser('alice');
    const bob = await h.createUser('bob');
    await h.insertTask(alice.id, { title: 'Alice task' });
    const theirs = await h.insertTask(bob.id, { title: 'Bob task', priority: 'High' });
    return { alice, bob, theirs };
  }

  it('lists, searches and counts only your own tasks', async () => {
    const { alice } = await twoUsers();
    for (const query of ['', '?search=task', '?user_id=2']) {
      const res = await h.request('GET', `/api/tasks${query}`, { token: alice.token });
      assert.deepStrictEqual(res.body.tasks.map((task) => task.title), ['Alice task'], query);
      assert.strictEqual(res.body.pagination.totalTasks, 1, query);
    }
    const res = await h.request('GET', '/api/dashboard/statistics', { token: alice.token });
    assert.strictEqual(res.body.stats.totalTasks, 1);
    assert.strictEqual(res.body.stats.highPriorityTasks, 0);
  });

  it("cannot update or delete another user's task", async () => {
    const { alice, theirs } = await twoUsers();
    const before = await h.allTasks();
    const url = `/api/tasks/${theirs.id}`;
    const { token } = alice;

    h.assertError(await h.request('PATCH', url, { token, body: { title: 'mine' } }), 404);
    h.assertError(await h.request('DELETE', url, { token }), 404);
    assert.deepStrictEqual(await h.allTasks(), before);
  });

  it('ignores a user_id in the query and rejects one in the body', async () => {
    const { alice, bob } = await twoUsers();
    const url = `/api/tasks?user_id=${bob.id}`;
    const { token } = alice;

    const made = await h.request('POST', url, { token, body: { title: 'x' } });
    assert.strictEqual(made.body.task.user_id, alice.id);
    h.assertError(
      await h.request('POST', url, { token, body: { title: 'x', user_id: bob.id } }),
      400
    );
    h.assertError(
      await h.request('PATCH', '/api/tasks/1', { token, body: { user_id: bob.id } }),
      400
    );
  });

  it('removes tasks and access when a user is deleted', async () => {
    const { bob } = await twoUsers();
    await h.pool.query('DELETE FROM users WHERE id = $1', [bob.id]);

    assert.deepStrictEqual((await h.allTasks()).map((task) => task.title), ['Alice task']);
    h.assertError(await h.request('GET', '/api/tasks', { token: bob.token }), 401);
  });
});
