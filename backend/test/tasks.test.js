const { describe, it } = require('node:test');
const assert = require('node:assert');
const h = require('./helpers');

h.useTestApp();

describe('health', () => {
  it('reports that the API is running, without a token', async () => {
    const res = await h.request('GET', '/api/health');
    assert.strictEqual(res.status, 200);
    assert.deepStrictEqual(res.body, { success: true, message: 'TaskFlow API is running' });
  });
});

describe('POST /api/tasks', () => {
  it('creates a task with every field and stores it', async () => {
    const user = await h.createUser();
    const fields = {
      title: 'Plan project',
      description: 'Outline',
      priority: 'High',
      status: 'In Progress',
      due_date: '2027-01-15',
    };

    const res = await h.request('POST', '/api/tasks', { token: user.token, body: fields });

    assert.strictEqual(res.status, 201);
    assert.strictEqual(res.body.success, true);
    const [stored] = await h.allTasks();
    for (const [field, value] of Object.entries({ ...fields, user_id: user.id })) {
      assert.strictEqual(res.body.task[field], value, field);
      assert.strictEqual(stored[field], value, field);
    }
  });

  it('trims the title and applies defaults', async () => {
    const user = await h.createUser();
    const res = await h.request('POST', '/api/tasks', {
      token: user.token,
      body: { title: '  Read  ' },
    });

    assert.strictEqual(res.status, 201);
    const { title, description, priority, status, due_date } = res.body.task;
    assert.deepStrictEqual(
      { title, description, priority, status, due_date },
      { title: 'Read', description: null, priority: 'Medium', status: 'Todo', due_date: null }
    );
  });

  it('counts an emoji as one character toward the 255 limit', async () => {
    const user = await h.createUser();
    const res = await h.request('POST', '/api/tasks', {
      token: user.token,
      body: { title: '😀'.repeat(255) },
    });
    assert.strictEqual(res.status, 201);
  });
});

describe('GET /api/tasks', () => {
  it('returns the stored tasks and pagination details', async () => {
    const user = await h.createUser();
    await h.insertTask(user.id, { title: 'Only one', due_date: '2027-03-01' });

    const res = await h.request('GET', '/api/tasks', { token: user.token });

    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.success, true);
    assert.strictEqual(res.body.tasks.length, 1);
    assert.strictEqual(res.body.tasks[0].title, 'Only one');
    assert.strictEqual(res.body.tasks[0].due_date, '2027-03-01');
    assert.deepStrictEqual(res.body.pagination, {
      currentPage: 1,
      limit: 10,
      totalTasks: 1,
      totalPages: 1,
    });
  });

  it('returns an empty list when there are no tasks', async () => {
    const user = await h.createUser();
    const res = await h.request('GET', '/api/tasks', { token: user.token });
    assert.deepStrictEqual(res.body.tasks, []);
    assert.strictEqual(res.body.pagination.totalPages, 0);
  });
});

describe('PATCH /api/tasks/:id', () => {
  it('changes only the fields sent', async () => {
    const user = await h.createUser();
    const task = await h.insertTask(user.id, {
      title: 'Before',
      description: 'Keep me',
      updated_at: '2020-01-01',
    });

    const res = await h.request('PATCH', `/api/tasks/${task.id}`, {
      token: user.token,
      body: { title: '  After ', status: 'Completed' },
    });

    assert.strictEqual(res.status, 200);
    const [stored] = await h.allTasks();
    assert.strictEqual(stored.title, 'After');
    assert.strictEqual(stored.status, 'Completed');
    assert.strictEqual(stored.description, 'Keep me');
    assert.ok(stored.updated_at > task.updated_at, 'updated_at should move forward');
  });

  it('clears description and due_date with null', async () => {
    const user = await h.createUser();
    const task = await h.insertTask(user.id, { description: 'x', due_date: '2027-01-01' });

    const res = await h.request('PATCH', `/api/tasks/${task.id}`, {
      token: user.token,
      body: { description: null, due_date: null },
    });

    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.task.description, null);
    assert.strictEqual(res.body.task.due_date, null);
  });
});

describe('DELETE /api/tasks/:id', () => {
  it('deletes only the requested task', async () => {
    const user = await h.createUser();
    const doomed = await h.insertTask(user.id, { title: 'Delete me' });
    const kept = await h.insertTask(user.id, { title: 'Keep me' });

    const res = await h.request('DELETE', `/api/tasks/${doomed.id}`, { token: user.token });

    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.message, 'Task deleted successfully');
    assert.strictEqual(res.body.task.id, doomed.id);
    assert.deepStrictEqual((await h.allTasks()).map((task) => task.id), [kept.id]);
  });
});

describe('GET /api/dashboard/statistics', () => {
  const statistics = async (user) =>
    (await h.request('GET', '/api/dashboard/statistics', { token: user.token })).body;

  it('counts tasks by status, priority and lateness', async () => {
    const user = await h.createUser();
    const past = '2000-01-01';
    const future = '2999-01-01';
    await h.insertTask(user.id, { status: 'Todo', priority: 'High', due_date: past });
    await h.insertTask(user.id, { status: 'Todo', priority: 'Low', due_date: future });
    await h.insertTask(user.id, { status: 'In Progress', due_date: past });
    await h.insertTask(user.id, { status: 'Completed', priority: 'High', due_date: past });
    await h.insertTask(user.id, { status: 'Completed' });
    await h.insertTask(user.id, { status: 'Completed' });

    assert.deepStrictEqual(await statistics(user), {
      success: true,
      stats: {
        totalTasks: 6,
        completedTasks: 3,
        pendingTasks: 2,
        inProgressTasks: 1,
        highPriorityTasks: 2,
        overdueTasks: 2,
      },
    });
  });

  it('returns zeros when there are no tasks', async () => {
    const user = await h.createUser();
    const { stats } = await statistics(user);
    assert.deepStrictEqual(Object.values(stats), [0, 0, 0, 0, 0, 0]);
  });
});
