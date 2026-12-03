#!/usr/bin/env node
import { config, databaseUrl } from '../src/lib/config.js';
import { query, closePool } from '../src/lib/db.js';

const cfg = config();
console.log('[preflight] host', `${cfg.host}:${cfg.port}`);
console.log('[preflight] db  ', databaseUrl(cfg).replace(/:[^:@]+@/, ':***@'));

try {
  const { rows } = await query('SELECT 1 AS ok');
  console.log('[preflight] db ping', rows[0]?.ok === 1 ? 'ok' : rows[0]);
  await closePool();
  process.exit(0);
} catch (err) {
  console.error('[preflight] FAILED — start Postgres with: npm run db:up && npm run db:reset');
  console.error(String(err.message || err));
  await closePool().catch(() => undefined);
  process.exit(1);
}
