// Applies the SQL files in migrations/ in name order, all in one transaction.
// Every file must be safe to run again.
const fs = require('fs');
const path = require('path');
const { pool } = require('./db');

async function migrate() {
  const directory = path.join(__dirname, 'migrations');
  const files = fs.readdirSync(directory).filter((file) => file.endsWith('.sql')).sort();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    for (const file of files) {
      await client.query(fs.readFileSync(path.join(directory, file), 'utf8'));
      console.log(`Applied ${file}`);
    }
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

migrate()
  .catch((error) => {
    console.error('Migration failed:', error.message);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
