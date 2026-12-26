const express = require('express');
const { pool, testConnection } = require('./db');
const {
  TASK_FIELDS,
  parsePositiveInt,
  hasNullChar,
  validateStatus,
  validatePriority,
  validateTaskBody,
} = require('./validation');
const { sendError, sendServerError, notFoundHandler, errorHandler } = require('./errors');
const { authRouter, requireAuth, assertAuthConfig } = require('./auth');
const { config, assertConfig } = require('./config');
const { securityHeaders, corsPolicy, apiLimiter, authLimiter } = require('./security');

const app = express();
const SHUTDOWN_TIMEOUT_MS = 10000;

app.set('trust proxy', config.trustProxy);
app.use(securityHeaders);
app.use(corsPolicy);

// Health check: the API is healthy only if it can also reach the database. Registered
// before the rate limiter, so frequent monitoring is never turned away.
app.get('/api/health', async (req, res) => {
  try {
    await testConnection();
    res.status(200).json({
      success: true,
      message: 'TaskFlow API is running',
    });
  } catch (error) {
    console.error('Health check failed:', error.message);
    sendError(res, 503, 'Database is unavailable');
  }
});

// Limits apply before bodies are parsed, so rejected requests cost little
app.use('/api', apiLimiter);
app.use('/api/auth', authLimiter);

// Parse JSON bodies into req.body. Credentials are tiny; tasks may have long
// descriptions. The second parser skips a body the first has already read.
app.use('/api/auth', express.json({ limit: '10kb' }));
app.use(express.json({ limit: '100kb' }));

app.use('/api/auth', authRouter);

// Everything under these paths needs a signed-in user. Registered before the routes,
// so it runs ahead of any other checks they make.
app.use(['/api/tasks', '/api/dashboard'], requireAuth);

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

// Fetch tasks, with optional search, filtering, sorting and pagination
app.get('/api/tasks', async (req, res) => {
  const badRequest = (message) => sendError(res, 400, message);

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

  if (search !== undefined && hasNullChar(search)) {
    return badRequest('search contains an invalid character');
  }
  const filterError =
    (status !== undefined && validateStatus(status)) ||
    (priority !== undefined && validatePriority(priority));
  if (filterError) {
    return badRequest(filterError);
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
  // The first condition always limits results to the signed-in user's own tasks
  const conditions = ['user_id = $1'];
  const values = [req.user.id];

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

  const where = `WHERE ${conditions.join(' AND ')}`;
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
    sendServerError(res, error, 'Failed to fetch tasks');
  }
});

// Create a task
app.post('/api/tasks', async (req, res) => {
  const error = validateTaskBody(req.body);
  if (error) {
    return sendError(res, 400, error);
  }

  const { title, description, priority, status, due_date } = req.body;

  try {
    // Values travel separately from the SQL text, so input can never alter the query.
    // The due_date string goes straight to the DATE column; no JS Date is involved.
    const result = await pool.query(
      `INSERT INTO tasks (title, description, priority, status, due_date, user_id)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING *`,
      [
        title.trim(),
        description ?? null,
        priority ?? 'Medium',
        status ?? 'Todo',
        due_date ?? null,
        // The owner comes from the verified token, never from the request body
        req.user.id,
      ]
    );

    res.status(201).json({
      success: true,
      task: result.rows[0],
    });
  } catch (dbError) {
    sendServerError(res, dbError, 'Failed to create task');
  }
});

// Runs before any route that has :id, so each one can rely on a valid id
app.param('id', (req, res, next, id) => {
  // id is an INTEGER column: accept only positive whole numbers that fit in 32 bits
  if (parsePositiveInt(id) === null) {
    return sendError(res, 400, 'id must be a positive integer');
  }
  next();
});

// Update one or more fields of a task
app.patch('/api/tasks/:id', async (req, res) => {
  const body = req.body;
  const error = validateTaskBody(body, { partial: true });
  if (error) {
    return sendError(res, 400, error);
  }

  // Build "column = $n" pieces by looping over the whitelist, never over client keys,
  // so column names come only from the constant above. Values go in a parallel array.
  const assignments = [];
  const values = [];

  for (const field of TASK_FIELDS) {
    if (field in body) {
      values.push(field === 'title' ? body.title.trim() : body[field]);
      assignments.push(`${field} = $${values.length}`);
    }
  }

  assignments.push('updated_at = CURRENT_TIMESTAMP');
  values.push(Number(req.params.id), req.user.id);

  try {
    const result = await pool.query(
      // Another user's task matches no row, so it looks the same as a missing one
      `UPDATE tasks SET ${assignments.join(', ')}
       WHERE id = $${values.length - 1} AND user_id = $${values.length}
       RETURNING *`,
      values
    );

    if (result.rowCount === 0) {
      return sendError(res, 404, 'Task not found');
    }

    res.status(200).json({
      success: true,
      task: result.rows[0],
    });
  } catch (dbError) {
    sendServerError(res, dbError, 'Failed to update task');
  }
});

// Delete a task
app.delete('/api/tasks/:id', async (req, res) => {
  try {
    const result = await pool.query(
      'DELETE FROM tasks WHERE id = $1 AND user_id = $2 RETURNING *',
      [Number(req.params.id), req.user.id]
    );

    // No row came back, so this user has no task with this id
    if (result.rowCount === 0) {
      return sendError(res, 404, 'Task not found');
    }

    res.status(200).json({
      success: true,
      message: 'Task deleted successfully',
      task: result.rows[0],
    });
  } catch (dbError) {
    sendServerError(res, dbError, 'Failed to delete task');
  }
});

// Aggregated counts across the signed-in user's tasks, computed by the database in one pass.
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
       FROM tasks
       WHERE user_id = $1`,
      [req.user.id]
    );

    // An aggregate query without GROUP BY always returns exactly one row
    res.status(200).json({
      success: true,
      stats: result.rows[0],
    });
  } catch (error) {
    sendServerError(res, error, 'Failed to fetch dashboard statistics');
  }
});

// These must come after all routes
app.use(notFoundHandler);
app.use(errorHandler);

// Stop accepting requests, let the ones in progress finish, then close the pool
function shutdownOnSignal(server) {
  let closing = false;

  const shutdown = (signal) => {
    if (closing) {
      return;
    }
    closing = true;
    console.log(`${signal} received, shutting down`);

    // Do not wait forever on a request that never finishes
    setTimeout(() => {
      console.error('Shutdown timed out');
      process.exit(1);
    }, SHUTDOWN_TIMEOUT_MS).unref();

    server.close(async () => {
      try {
        await pool.end();
        console.log('Shutdown complete');
        process.exit(0);
      } catch (error) {
        console.error('Failed to close the database pool:', error.message);
        process.exit(1);
      }
    });
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

async function startServer() {
  try {
    assertConfig();
    assertAuthConfig();
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }

  if (config.isProduction && config.corsOrigins.length === 0) {
    console.warn('CORS_ORIGIN is not set: browsers on other origins cannot use this API');
  }

  // Verify the database is reachable before accepting requests
  try {
    await testConnection();
  } catch (error) {
    console.error('Failed to connect to PostgreSQL:', error.message);
    console.error('Check DATABASE_URL or the DB_* settings and that PostgreSQL is running.');
    process.exit(1);
  }

  const server = app.listen(config.port, (error) => {
    // Express 5 passes startup errors (e.g. port already in use) to this callback
    if (error) {
      console.error('Failed to start server:', error.message);
      process.exit(1);
    }

    console.log(`TaskFlow server is listening on port ${server.address().port}`);
    shutdownOnSignal(server);
  });
}

// Start listening only when run directly (node server.js), not when a test imports the app
if (require.main === module) {
  startServer();
}

module.exports = { app };
