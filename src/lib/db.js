import pg from 'pg';
import { config } from './config.js';

const { Pool } = pg;

let pool;

export function getPool() {
  if (!pool) {
    const cfg = config();
    pool = new Pool({
      host: cfg.db.host,
      port: cfg.db.port,
      database: cfg.db.database,
      user: cfg.db.user,
      password: cfg.db.password,
      max: 10,
    });
  }
  return pool;
}

export async function query(text, params = []) {
  return getPool().query(text, params);
}

export async function withClient(fn) {
  const client = await getPool().connect();
  try {
    return await fn(client);
  } finally {
    client.release();
  }
}

export async function closePool() {
  if (pool) {
    await pool.end();
    pool = null;
  }
}
