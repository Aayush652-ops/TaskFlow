// Validation errors, missing resources and database failures
const { describe, it } = require('node:test');
const assert = require('node:assert');
const h = require('./helpers');

h.useTestApp();

const BAD_FIELDS = [
  { title: '' }, { title: '   ' }, { title: 5 }, { title: null }, { title: 'x'.repeat(256) },
  { title: 'a\u0000' }, { description: 5 }, { description: 'a\u0000' }, { priority: 'high' },
  { priority: ['High'] }, { status: 'Done' }, { due_date: '2027-02-30' },
  { due_date: '27-01-01' }, { due_date: 20270101 }, { due_date: '' }, { id: 99 },
  { user_id: 99 }, { created_at: '2027-01-01' },
];

describe('validation errors', () => {
  for (const fields of BAD_FIELDS) {
    it(`rejects ${JSON.stringify(fields).slice(0, 50)} on create and update`, async () => {
      const { id, token } = await h.createUser();
      await h.insertTask(id);
      const before = await h.allTasks();

      h.assertError(
        await h.request('POST', '/api/tasks', { token, body: { title: 'ok', ...fields } }),
        400
      );
      h.assertError(await h.request('PATCH', '/api/tasks/1', { token, body: fields }), 400);
      assert.deepStrictEqual(await h.allTasks(), before, 'nothing should have been written');
    });
  }

  it('rejects bodies that are not a JSON object', async () => {
    const { token } = await h.createUser();
    for (const [method, url] of [['POST', '/api/tasks'], ['PATCH', '/api/tasks/1']]) {
      const send = (body, headers) => h.request(method, url, { token, body, headers });
      h.assertError(await send('{bad'), 400, 'Request body must be valid JSON');
      h.assertError(await send('null'), 400);
      h.assertError(await send('[1]'), 400, 'Request body must be a JSON object');
      h.assertError(await send('title=a', { 'Content-Type': 'text/plain' }), 400);
      h.assertError(await send({ title: 'x'.repeat(200000) }), 413);
    }
  });

  it('rejects an empty create or update', async () => {
    const { token } = await h.createUser();
    h.assertError(await h.request('POST', '/api/tasks', { token, body: {} }), 400);
    h.assertError(await h.request('PATCH', '/api/tasks/1', { token, body: {} }), 400);
  });

  it('rejects malformed task ids', async () => {
    const { token } = await h.createUser();
    for (const id of ['0', '-1', '1.5', 'abc', '01', '1e3', '2147483648']) {
      const url = `/api/tasks/${id}`;
      h.assertError(await h.request('PATCH', url, { token, body: { title: 'x' } }), 400);
      h.assertError(await h.request('DELETE', url, { token }), 400);
    }
  });
});

describe('missing resources', () => {
  it('returns 404 for a task that does not exist', async () => {
    const { token } = await h.createUser();
    const body = { title: 'x' };
    h.assertError(
      await h.request('PATCH', '/api/tasks/999', { token, body }),
      404,
      'Task not found'
    );
    h.assertError(await h.request('DELETE', '/api/tasks/999', { token }), 404, 'Task not found');
  });

  it('returns a JSON 404 for an unknown route', async () => {
    h.assertError(await h.request('GET', '/api/nope'), 404, 'Route not found');
  });
});

// The failures are real: a table is renamed away, so PostgreSQL itself rejects the query
describe('database errors', () => {
  async function withoutTable(t, table, run) {
    const logged = t.mock.method(console, 'error', () => {});
    await h.pool.query(`ALTER TABLE ${table} RENAME TO ${table}_hidden`);
    try {
      await run();
    } finally {
      await h.pool.query(`ALTER TABLE ${table}_hidden RENAME TO ${table}`);
    }
    // The detail goes to the server log, not to the client
    assert.ok(logged.mock.calls.some((call) => /does not exist/.test(call.arguments[1])));
  }

  const taskRoutes = [
    ['GET', '/api/tasks', undefined, 'Failed to fetch tasks'],
    ['POST', '/api/tasks', { title: 'x' }, 'Failed to create task'],
    ['PATCH', '/api/tasks/1', { title: 'x' }, 'Failed to update task'],
    ['DELETE', '/api/tasks/1', undefined, 'Failed to delete task'],
    ['GET', '/api/dashboard/statistics', undefined, 'Failed to fetch dashboard statistics'],
  ];

  for (const [method, url, body, message] of taskRoutes) {
    it(`${method} ${url} answers 500 without database details`, async (t) => {
      const { token } = await h.createUser();
      await withoutTable(t, 'tasks', async () => {
        // assertError checks the body holds only success and this fixed message
        h.assertError(await h.request(method, url, { token, body }), 500, message);
      });
    });
  }

  it('authentication, registration and login answer 500 too', async (t) => {
    const { token, email } = await h.createUser();
    const password = h.PASSWORD;
    await withoutTable(t, 'users', async () => {
      h.assertError(
        await h.request('GET', '/api/tasks', { token }),
        500,
        'Failed to authenticate request'
      );
      h.assertError(
        await h.request('POST', '/api/auth/register', {
          body: { name: 'a', email, password },
        }),
        500,
        'Failed to register user'
      );
      h.assertError(
        await h.request('POST', '/api/auth/login', { body: { email, password } }),
        500,
        'Failed to log in'
      );
    });
  });
});
