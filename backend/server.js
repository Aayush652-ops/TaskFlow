const express = require('express');
const { pool, testConnection } = require('./db');

const app = express();
const PORT = 5000;

// Parse incoming JSON request bodies into req.body
app.use(express.json());

// Health check: confirms the API is up and responding
app.get('/api/health', (req, res) => {
  res.status(200).json({
    success: true,
    message: 'TaskFlow API is running',
  });
});

const VALID_PRIORITIES = ['Low', 'Medium', 'High'];
const VALID_STATUSES = ['Todo', 'In Progress', 'Completed'];

// Sort options a client may request, mapped to the SQL they stand for. Only these
// constants (never client input) are placed into the ORDER BY clause.
const SORT_COLUMNS = {
  created_at: 'created_at',
  due_date: 'due_date',
  // priority is stored as text, so rank it: alphabetical order would be High, Low, Medium
  priority: "CASE priority WHEN 'Low' THEN 1 WHEN 'Medium' THEN 2 WHEN 'High' THEN 3 END",
};
const SORT_DIRECTIONS = { asc: 'ASC', desc: 'DESC' };
const LIST_PARAMS = ['search', 'status', 'priority', 'sortBy', 'order', 'page', 'limit'];
const DEFAULT_LIMIT = 10;
const MAX_LIMIT = 100;

// Returns the number if value is a whole number from 1 to max, otherwise null
function parsePositiveInt(value, max) {
  return /^[1-9]\d*$/.test(value) && Number(value) <= max ? Number(value) : null;
}

// Fetch tasks, with optional search, filtering, sorting and pagination
app.get('/api/tasks', async (req, res) => {
  const badRequest = (message) => res.status(400).json({ success: false, message });

  // A repeated parameter (?status=Todo&status=Completed) arrives as an array
  const repeated = LIST_PARAMS.find((name) => Array.isArray(req.query[name]));
  if (repeated) {
    return badRequest(`${repeated} must be provided only once`);
  }

  const {
    search,
    status,
    priority,
    sortBy = 'created_at',
    order = 'desc',
    page = '1',
    limit = String(DEFAULT_LIMIT),
  } = req.query;

  // PostgreSQL text cannot contain the NUL character
  if (search !== undefined && search.includes('\0')) {
    return badRequest('search contains an invalid character');
  }
  if (status !== undefined && !VALID_STATUSES.includes(status)) {
    return badRequest(`status must be one of: ${VALID_STATUSES.join(', ')}`);
  }
  if (priority !== undefined && !VALID_PRIORITIES.includes(priority)) {
    return badRequest(`priority must be one of: ${VALID_PRIORITIES.join(', ')}`);
  }
  // Object.hasOwn keeps inherited names such as "constructor" out
  if (!Object.hasOwn(SORT_COLUMNS, sortBy)) {
    return badRequest(`sortBy must be one of: ${Object.keys(SORT_COLUMNS).join(', ')}`);
  }
  if (!Object.hasOwn(SORT_DIRECTIONS, order)) {
    return badRequest(`order must be one of: ${Object.keys(SORT_DIRECTIONS).join(', ')}`);
  }

  const currentPage = parsePositiveInt(page, 2147483647);
  if (currentPage === null) {
    return badRequest('page must be a positive integer');
  }
  const pageSize = parsePositiveInt(limit, MAX_LIMIT);
  if (pageSize === null) {
    return badRequest(`limit must be an integer from 1 to ${MAX_LIMIT}`);
  }

  // The WHERE clause is shared by the count and the page query, so totals always match
  // the filters. It holds only fixed text and $n placeholders; values go separately.
  const conditions = [];
  const values = [];

  if (search) {
    // Escape \, % and _ so they are searched for literally rather than as wildcards
    values.push(`%${search.replace(/[\\%_]/g, '\\$&')}%`);
    conditions.push(`title ILIKE $${values.length}`);
  }
  if (status !== undefined) {
    values.push(status);
    conditions.push(`status = $${values.length}`);
  }
  if (priority !== undefined) {
    values.push(priority);
    conditions.push(`priority = $${values.length}`);
  }

  const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const direction = SORT_DIRECTIONS[order];

  try {
    const [countResult, tasksResult] = await Promise.all([
      pool.query(`SELECT COUNT(*)::int AS total FROM tasks ${where}`, values),
      // Missing dates sort last either way. The id tie-breaker gives rows a fixed order,
      // so equal values cannot repeat or vanish between pages.
      pool.query(
        `SELECT * FROM tasks ${where}
         ORDER BY ${SORT_COLUMNS[sortBy]} ${direction} NULLS LAST, id ${direction}
         LIMIT $${values.length + 1} OFFSET $${values.length + 2}`,
        [...values, pageSize, (currentPage - 1) * pageSize]
      ),
    ]);

    const totalTasks = countResult.rows[0].total;

    res.status(200).json({
      success: true,
      tasks: tasksResult.rows,
      pagination: {
        currentPage,
        limit: pageSize,
        totalTasks,
        totalPages: Math.ceil(totalTasks / pageSize),
      },
    });
  } catch (error) {
    // Log details server-side only; never send them to the client
    console.error('Failed to fetch tasks:', error.message);

    res.status(500).json({
      success: false,
      message: 'Failed to fetch tasks',
    });
  }
});

// True only for a real calendar date written as YYYY-MM-DD (rejects e.g. 2026-02-30)
function isValidDateString(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) {
    return false;
  }

  const [year, month, day] = match.slice(1).map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));

  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

// Create a task
app.post('/api/tasks', async (req, res) => {
  // req.body is undefined when no JSON body was sent
  const { title, description, priority, status, due_date } = req.body || {};

  let error = null;

  if (typeof title !== 'string' || title.trim() === '') {
    error = 'title is required and must be a non-empty string';
  } else if (title.trim().length > 255) {
    error = 'title must be 255 characters or fewer';
  } else if (description != null && typeof description !== 'string') {
    error = 'description must be a string';
  } else if (priority != null && !VALID_PRIORITIES.includes(priority)) {
    error = `priority must be one of: ${VALID_PRIORITIES.join(', ')}`;
  } else if (status != null && !VALID_STATUSES.includes(status)) {
    error = `status must be one of: ${VALID_STATUSES.join(', ')}`;
  } else if (due_date != null && (typeof due_date !== 'string' || !isValidDateString(due_date))) {
    error = 'due_date must be a valid date in YYYY-MM-DD format';
  }

  if (error) {
    return res.status(400).json({ success: false, message: error });
  }

  try {
    // Values travel separately from the SQL text, so input can never alter the query.
    // The due_date string goes straight to the DATE column; no JS Date is involved.
    const result = await pool.query(
      `INSERT INTO tasks (title, description, priority, status, due_date)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [
        title.trim(),
        description ?? null,
        priority ?? 'Medium',
        status ?? 'Todo',
        due_date ?? null,
      ]
    );

    res.status(201).json({
      success: true,
      task: result.rows[0],
    });
  } catch (dbError) {
    // Log details server-side only; never send them to the client
    console.error('Failed to create task:', dbError.message);

    res.status(500).json({
      success: false,
      message: 'Failed to create task',
    });
  }
});

// Columns a client may change. Only these names are ever placed into the SQL text.
const UPDATABLE_FIELDS = ['title', 'description', 'priority', 'status', 'due_date'];

// Update one or more fields of a task
app.patch('/api/tasks/:id', async (req, res) => {
  const badRequest = (message) => res.status(400).json({ success: false, message });

  // id is an INTEGER column: accept only positive whole numbers that fit in 32 bits
  const { id } = req.params;
  if (!/^[1-9]\d*$/.test(id) || Number(id) > 2147483647) {
    return badRequest('id must be a positive integer');
  }

  const body = req.body;
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    return badRequest('Request body must be a JSON object');
  }

  const keys = Object.keys(body);
  if (keys.length === 0) {
    return badRequest('Request body must contain at least one field to update');
  }

  const unsupported = keys.filter((key) => !UPDATABLE_FIELDS.includes(key));
  if (unsupported.length > 0) {
    return badRequest(
      `Unsupported field(s): ${unsupported.join(', ')}. Allowed: ${UPDATABLE_FIELDS.join(', ')}`
    );
  }

  const { title, description, priority, status, due_date } = body;

  // Only fields present in the body are validated; null clears description and due_date
  if ('title' in body && (typeof title !== 'string' || title.trim() === '')) {
    return badRequest('title must be a non-empty string');
  }
  if ('title' in body && title.trim().length > 255) {
    return badRequest('title must be 255 characters or fewer');
  }
  if ('description' in body && description !== null && typeof description !== 'string') {
    return badRequest('description must be a string or null');
  }
  if ('priority' in body && !VALID_PRIORITIES.includes(priority)) {
    return badRequest(`priority must be one of: ${VALID_PRIORITIES.join(', ')}`);
  }
  if ('status' in body && !VALID_STATUSES.includes(status)) {
    return badRequest(`status must be one of: ${VALID_STATUSES.join(', ')}`);
  }
  if (
    'due_date' in body &&
    due_date !== null &&
    (typeof due_date !== 'string' || !isValidDateString(due_date))
  ) {
    return badRequest('due_date must be a valid date in YYYY-MM-DD format or null');
  }

  // Build "column = $n" pieces by looping over the whitelist, never over client keys,
  // so column names come only from the constant above. Values go in a parallel array.
  const assignments = [];
  const values = [];

  for (const field of UPDATABLE_FIELDS) {
    if (field in body) {
      values.push(field === 'title' ? title.trim() : body[field]);
      assignments.push(`${field} = $${values.length}`);
    }
  }

  assignments.push('updated_at = CURRENT_TIMESTAMP');
  values.push(Number(id));

  try {
    const result = await pool.query(
      `UPDATE tasks SET ${assignments.join(', ')} WHERE id = $${values.length} RETURNING *`,
      values
    );

    if (result.rowCount === 0) {
      return res.status(404).json({ success: false, message: 'Task not found' });
    }

    res.status(200).json({
      success: true,
      task: result.rows[0],
    });
  } catch (dbError) {
    // Log details server-side only; never send them to the client
    console.error('Failed to update task:', dbError.message);

    res.status(500).json({
      success: false,
      message: 'Failed to update task',
    });
  }
});

// Delete a task
app.delete('/api/tasks/:id', async (req, res) => {
  // id is an INTEGER column: accept only positive whole numbers that fit in 32 bits
  const { id } = req.params;
  if (!/^[1-9]\d*$/.test(id) || Number(id) > 2147483647) {
    return res.status(400).json({ success: false, message: 'id must be a positive integer' });
  }

  try {
    const result = await pool.query('DELETE FROM tasks WHERE id = $1 RETURNING *', [Number(id)]);

    // No row came back, so no task had this id
    if (result.rowCount === 0) {
      return res.status(404).json({ success: false, message: 'Task not found' });
    }

    res.status(200).json({
      success: true,
      message: 'Task deleted successfully',
      task: result.rows[0],
    });
  } catch (dbError) {
    // Log details server-side only; never send them to the client
    console.error('Failed to delete task:', dbError.message);

    res.status(500).json({
      success: false,
      message: 'Failed to delete task',
    });
  }
});

// Aggregated counts across all tasks, computed by the database in one pass.
// COUNT returns bigint, which pg hands to JS as a string, so each count is cast to int.
app.get('/api/dashboard/statistics', async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT
         COUNT(*)::int AS "totalTasks",
         COUNT(*) FILTER (WHERE status = 'Completed')::int AS "completedTasks",
         COUNT(*) FILTER (WHERE status = 'Todo')::int AS "pendingTasks",
         COUNT(*) FILTER (WHERE status = 'In Progress')::int AS "inProgressTasks",
         COUNT(*) FILTER (WHERE priority = 'High')::int AS "highPriorityTasks",
         COUNT(*) FILTER (
           WHERE due_date < CURRENT_DATE AND status IS DISTINCT FROM 'Completed'
         )::int AS "overdueTasks"
       FROM tasks`
    );

    // An aggregate query without GROUP BY always returns exactly one row
    res.status(200).json({
      success: true,
      stats: result.rows[0],
    });
  } catch (error) {
    // Log details server-side only; never send them to the client
    console.error('Failed to fetch dashboard statistics:', error.message);

    res.status(500).json({
      success: false,
      message: 'Failed to fetch dashboard statistics',
    });
  }
});

async function startServer() {
  // Verify the database is reachable before accepting requests
  try {
    const time = await testConnection();
    console.log(`PostgreSQL connected (server time: ${time.toISOString()})`);
  } catch (error) {
    console.error('Failed to connect to PostgreSQL:', error.message);
    console.error('Check the DB_* values in backend/.env and that PostgreSQL is running.');
    process.exit(1);
  }

  app.listen(PORT, (error) => {
    // Express 5 passes startup errors (e.g. port already in use) to this callback
    if (error) {
      throw error;
    }

    console.log(`TaskFlow server is running on http://localhost:${PORT}`);
  });
}

startServer();
