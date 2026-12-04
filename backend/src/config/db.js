import fs from 'node:fs';
import path from 'node:path';
import mysql from 'mysql2/promise';
import { env } from './env.js';
import { logger } from './logger.js';

export function sslOptions() {
  if (!env.DB_SSL) return undefined;
  if (env.DB_SSL_CA) {
    const v = env.DB_SSL_CA.trim().replace(/^["']|["']$/g, '');
    const ca = v.includes('-----BEGIN CERTIFICATE-----')
      ? v.replace(/\\n/g, '\n')
      : fs.readFileSync(path.resolve(process.cwd(), v), 'utf8');
    return { ca, rejectUnauthorized: true };
  }
  logger.warn('DB_SSL is enabled but DB_SSL_CA is not set; TLS is used without certificate verification.');
  return { rejectUnauthorized: false };
}

export const pool = mysql.createPool({
  host: env.DB_HOST,
  port: env.DB_PORT,
  database: env.DB_NAME,
  user: env.DB_USER,
  password: env.DB_PASSWORD,
  ssl: sslOptions(),
  waitForConnections: true,
  connectionLimit: env.DB_POOL_SIZE,
  maxIdle: env.DB_POOL_SIZE,
  idleTimeout: 30_000,
  enableKeepAlive: true,
  keepAliveInitialDelay: 10_000,
  timezone: 'Z',
  supportBigNumbers: true,
  charset: 'utf8mb4',
});

pool.on('connection', (conn) => conn.query("SET time_zone = '+00:00'"));

const RETRYABLE = new Set(['ECONNRESET', 'PROTOCOL_CONNECTION_LOST', 'EPIPE', 'ETIMEDOUT']);

/** Run a query on the pool (or on a transaction connection when provided). */
export async function query(sql, params = [], conn = null) {
  const attempts = conn ? 1 : 4;
  for (let i = 1; ; i += 1) {
    try {
      const [rows] = await (conn || pool).query(sql, params);
      return rows;
    } catch (err) {
      if (i >= attempts || !RETRYABLE.has(err.code)) throw err;
      await new Promise((r) => setTimeout(r, 150 * i));
    }
  }
}

export async function one(sql, params = [], conn = null) {
  const rows = await query(sql, params, conn);
  return rows[0] || null;
}

/** Execute fn inside a transaction; commits on success, rolls back on error. */
export async function transaction(fn) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const result = await fn(conn);
    await conn.commit();
    return result;
  } catch (err) {
    try { await conn.rollback(); } catch { /* ignore */ }
    throw err;
  } finally {
    conn.release();
  }
}

export async function pingDb() {
  const started = Date.now();
  await pool.query('SELECT 1');
  return Date.now() - started;
}
