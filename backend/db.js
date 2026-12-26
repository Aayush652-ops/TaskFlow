const { Pool, types } = require('pg');
const { config } = require('./config');

// Return DATE columns (OID 1082) as plain 'YYYY-MM-DD' strings. By default pg turns them
// into JS Dates at local midnight, which serialise to UTC and can shift the calendar day.
types.setTypeParser(1082, (value) => value);

// A pool keeps a set of reusable connections instead of opening a new one per query
const pool = new Pool({
  ...config.database,
  // Fail a request rather than leave it hanging when the database cannot be reached
  connectionTimeoutMillis: 5000,
});

// Without a listener, an error on an idle connection would crash the process
pool.on('error', (error) => {
  console.error('Unexpected error on idle PostgreSQL client:', error.message);
});

// Runs a trivial query to confirm the database is reachable; throws on failure
async function testConnection() {
  await pool.query({ text: 'SELECT 1', query_timeout: 3000 });
}

module.exports = { pool, testConnection };
