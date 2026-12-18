import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mysql from 'mysql2/promise';
import { env } from '../config/env.js';
import { sslOptions } from '../config/db.js';
import { logger } from '../config/logger.js';

const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), 'migrations');

/** Version-controlled SQL migrations. Each file in ./migrations runs once, in name order, inside a lock. */
async function run() {
  const conn = await mysql.createConnection({
    host: env.DB_HOST, port: env.DB_PORT, user: env.DB_USER, password: env.DB_PASSWORD,
    database: env.DB_NAME, ssl: sslOptions(), multipleStatements: true, timezone: 'Z',
  });
  try {
    await conn.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
      name VARCHAR(190) PRIMARY KEY,
      applied_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
    ) ENGINE=InnoDB`);
    const [[lock]] = await conn.query("SELECT GET_LOCK('postpilot_migrate', 30) AS got");
    if (!lock.got) throw new Error('Could not acquire migration lock');

    const [rows] = await conn.query('SELECT name FROM schema_migrations');
    const applied = new Set(rows.map((r) => r.name));
    // Only real migrations: "007_name.sql". Copies made by Finder ("007_name 2.sql") are skipped, or they would run twice.
    const all = fs.readdirSync(dir).filter((f) => f.endsWith('.sql'));
    const files = all.filter((f) => /^\d{3}_[A-Za-z0-9_-]+\.sql$/.test(f)).sort();
    for (const f of all) if (!files.includes(f)) logger.warn(`Skipping ${f}: not a migration file name (a duplicate copy?). Delete it.`);
    let count = 0;
    for (const file of files) {
      if (applied.has(file)) continue;
      logger.info(`Applying migration ${file}`);
      await conn.query(fs.readFileSync(path.join(dir, file), 'utf8'));
      await conn.query('INSERT INTO schema_migrations (name) VALUES (?)', [file]);
      count += 1;
    }
    await conn.query("SELECT RELEASE_LOCK('postpilot_migrate')");
    logger.info(count ? `Applied ${count} migration(s)` : 'Database is up to date');
  } finally {
    await conn.end();
  }
}

run().then(() => process.exit(0)).catch((err) => {
  logger.error({ err: err.message }, 'Migration failed');
  process.exit(1);
});
