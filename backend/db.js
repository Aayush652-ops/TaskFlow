require('dotenv').config();
const { Pool, types } = require('pg');

// Return DATE columns (OID 1082) as plain 'YYYY-MM-DD' strings. By default pg turns them
// into JS Dates at local midnight, which serialise to UTC and can shift the calendar day.
types.setTypeParser(1082, (value) => value);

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
