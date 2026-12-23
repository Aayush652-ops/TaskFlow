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

// Fetch all tasks
app.get('/api/tasks', async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM tasks');

    res.status(200).json({
      success: true,
      count: result.rows.length,
      tasks: result.rows,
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

const VALID_PRIORITIES = ['Low', 'Medium', 'High'];
const VALID_STATUSES = ['Todo', 'In Progress', 'Completed'];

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
