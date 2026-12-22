require('dotenv').config();
const { Pool } = require('pg');

// A pool keeps a set of reusable connections instead of opening a new one per query
const pool = new Pool({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT),
  database: process.env.DB_NAME,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
});

// Without a listener, an error on an idle connection would crash the process
pool.on('error', (error) => {
  console.error('Unexpected error on idle PostgreSQL client:', error.message);
});

// Runs a trivial query to confirm the database is reachable; throws on failure
async function testConnection() {
  const result = await pool.query('SELECT NOW()');
  return result.rows[0].now;
}

module.exports = { pool, testConnection };
