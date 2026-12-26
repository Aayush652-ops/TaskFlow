// Search, filtering, sorting and pagination of GET /api/tasks
const { describe, it } = require('node:test');
const assert = require('node:assert');
const h = require('./helpers');

h.useTestApp();

// Ids are 1 to 5 in this order, and each task is newer than the one before
const FIXTURES = [
  { title: 'Project Alpha', priority: 'High', status: 'Todo', due_date: '2027-03-01' },
  { title: 'project beta', priority: 'Low', status: 'Todo', due_date: null },
  { title: 'PROJECT gamma', priority: 'Medium', status: 'In Progress', due_date: '2027-01-15' },
  { title: 'Groceries 100%', priority: 'Low', status: 'Completed', due_date: '2027-02-01' },
  { title: 'snake_case', priority: 'High', status: 'Todo', due_date: '2027-01-10' },
];

async function seededUser() {
  const user = await h.createUser();
  for (const [index, fields] of FIXTURES.entries()) {
    await h.insertTask(user.id, { ...fields, created_at: `2026-01-0${index + 1}` });
  }
  return user;
}

// Runs each [query, expected ids, total matches] case against the seeded tasks
async function assertListings(cases) {
  const user = await seededUser();
  for (const [query, ids, total = ids.length] of cases) {
    const res = await h.request('GET', `/api/tasks?${query}`, { token: user.token });
    assert.strictEqual(res.status, 200, query);
    assert.deepStrictEqual(res.body.tasks.map((task) => task.id), ids, query);
    assert.strictEqual(res.body.pagination.totalTasks, total, query);
  }
}

describe('search', () => {
  it('matches part of a title, ignoring case', () =>
    assertListings([
      ['search=project', [3, 2, 1]],
      ['search=ROJ', [3, 2, 1]],
      ['search=nothing', []],
      ['search=', [5, 4, 3, 2, 1]],
    ]));

  it('treats wildcard and SQL characters literally', () =>
    assertListings([
      ['search=%25', [4]],
      ['search=_', [5]],
      ['search=%5C', []],
      [`search=${encodeURIComponent("' OR 1=1 --")}`, []],
    ]));
});

describe('filtering', () => {
  it('filters by status, priority, and both with search', () =>
    assertListings([
      ['status=In%20Progress', [3]],
      ['priority=High', [5, 1]],
      ['status=Todo&priority=Low', [2]],
      ['search=project&status=Todo&priority=High', [1]],
    ]));
});

describe('sorting', () => {
  it('shows the newest first by default, and oldest first with order=asc', () =>
    assertListings([
      ['', [5, 4, 3, 2, 1]],
      ['order=asc', [1, 2, 3, 4, 5]],
    ]));

  it('sorts by due date, with undated tasks last either way', () =>
    assertListings([
      ['sortBy=due_date&order=asc', [5, 3, 4, 1, 2]],
      ['sortBy=due_date&order=desc', [1, 4, 3, 5, 2]],
    ]));

  it('sorts priority by rank rather than alphabetically', () =>
    assertListings([
      ['sortBy=priority&order=asc', [2, 4, 3, 1, 5]],
      ['sortBy=priority&order=desc', [5, 1, 3, 4, 2]],
    ]));
});

describe('pagination', () => {
  it('splits results into pages and reports the totals', async () => {
    const user = await seededUser();
    const page = async (number) =>
      (await h.request('GET', `/api/tasks?limit=2&page=${number}`, { token: user.token })).body;

    const expected = [[5, 4], [3, 2], [1], []];
    for (const [index, ids] of expected.entries()) {
      const body = await page(index + 1);
      assert.deepStrictEqual(body.tasks.map((task) => task.id), ids);
      assert.deepStrictEqual(body.pagination, {
        currentPage: index + 1,
        limit: 2,
        totalTasks: 5,
        totalPages: 3,
      });
    }
  });

  it('returns 10 per page by default', async () => {
    const user = await h.createUser();
    for (let i = 0; i < 11; i++) {
      await h.insertTask(user.id);
    }
    const res = await h.request('GET', '/api/tasks', { token: user.token });
    assert.strictEqual(res.body.tasks.length, 10);
    assert.strictEqual(res.body.pagination.totalPages, 2);
  });
});

describe('invalid query parameters', () => {
  const invalid = [
    'status=Done', 'status=todo', 'status=', 'priority=Urgent', 'sortBy=title',
    'sortBy=constructor', 'sortBy=id%3BDROP%20TABLE%20tasks', 'order=up', 'order=toString',
    'page=0', 'page=-1', 'page=1.5', 'page=abc', 'page=99999999999', 'limit=0',
    'limit=101', 'limit=1e2', 'status=Todo&status=Todo', 'search=%00',
  ];

  for (const query of invalid) {
    it(`rejects ${query} with 400`, async () => {
      const user = await h.createUser();
      h.assertError(await h.request('GET', `/api/tasks?${query}`, { token: user.token }), 400);
    });
  }
});
