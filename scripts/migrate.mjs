#!/usr/bin/env node
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT_DIR, config } from '../src/lib/config.js';
import { query, closePool } from '../src/lib/db.js';

async function migrate() {
  const cfg = config();
  console.log(`[migrate] ${cfg.db.host}:${cfg.db.port}/${cfg.db.database}`);

  await query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      id TEXT PRIMARY KEY,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )`);

  const dir = join(ROOT_DIR, 'sql/migrations');
  const files = readdirSync(dir)
    .filter((f) => f.endsWith('.sql'))
    .sort();

  for (const file of files) {
    const { rows } = await query(`SELECT 1 FROM schema_migrations WHERE id = $1`, [file]);
    if (rows.length) {
      console.log(`[migrate] skip ${file}`);
      continue;
    }
    const sql = readFileSync(join(dir, file), 'utf8');
    await query(sql);
    await query(`INSERT INTO schema_migrations (id) VALUES ($1)`, [file]);
    console.log(`[migrate] applied ${file}`);
  }
}

migrate()
  .then(async () => {
    await closePool();
    console.log('[migrate] done');
  })
  .catch(async (err) => {
    console.error(err);
    await closePool().catch(() => undefined);
    process.exit(1);
  });
