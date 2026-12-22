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
