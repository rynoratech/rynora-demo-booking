import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import test from 'node:test';
import { query, closePool } from '../src/lib/db.js';
import { SEED_IDS } from '../scripts/seed.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

function run(script) {
  const r = spawnSync(process.execPath, [join(ROOT, 'scripts', script)], {
    cwd: ROOT,
    env: process.env,
    encoding: 'utf8',
  });
  if (r.status !== 0) throw new Error(`${script} failed: ${r.stderr || r.stdout}`);
}

test('DB migrate + seed + reset are deterministic', async () => {
  run('reset.mjs');
  const first = await query(`SELECT id, email, role FROM users ORDER BY email`);
  const bookings1 = await query(`SELECT id, status FROM bookings ORDER BY id`);

  run('reset.mjs');
  const second = await query(`SELECT id, email, role FROM users ORDER BY email`);
  const bookings2 = await query(`SELECT id, status FROM bookings ORDER BY id`);

  assert.deepEqual(
    first.rows.map((r) => ({ id: r.id, email: r.email, role: r.role })),
    second.rows.map((r) => ({ id: r.id, email: r.email, role: r.role })),
  );
  assert.deepEqual(
    bookings1.rows.map((r) => ({ id: r.id, status: r.status })),
    bookings2.rows.map((r) => ({ id: r.id, status: r.status })),
  );

  assert.ok(first.rows.some((r) => r.id === SEED_IDS.customer && r.role === 'customer'));
  assert.ok(first.rows.some((r) => r.id === SEED_IDS.admin && r.role === 'admin'));
  assert.equal(bookings1.rows.length, 4);

  await closePool();
});
