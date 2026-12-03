import { spawnSync } from 'node:child_process';
import { createServer } from 'node:http';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import test from 'node:test';
import { createApp } from '../src/app.js';
import { closePool } from '../src/lib/db.js';
import { config } from '../src/lib/config.js';
import { SEED_IDS } from '../scripts/seed.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

function resetDb() {
  const r = spawnSync(process.execPath, [join(ROOT, 'scripts/reset.mjs')], {
    cwd: ROOT,
    env: process.env,
    encoding: 'utf8',
  });
  if (r.status !== 0) {
    throw new Error(`reset failed: ${r.stderr || r.stdout}`);
  }
}

async function withServer(fn) {
  const app = createApp();
  const server = createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;
  try {
    return await fn(base);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    await closePool();
  }
}

async function login(base, email, password) {
  const res = await fetch(`${base}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  const data = await res.json();
  return { status: res.status, data };
}

function auth(token) {
  return { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
}

test('API matrix: auth, CRUD, 401/403/404/422', async () => {
  resetDb();
  const cfg = config();

  await withServer(async (base) => {
    const health = await fetch(`${base}/api/health`);
    assert.equal(health.status, 200);

    const badLogin = await login(base, cfg.seed.customerEmail, 'wrong-password');
    assert.equal(badLogin.status, 401);

    const emptyLogin = await login(base, '', '');
    assert.equal(emptyLogin.status, 422);

    const customer = await login(base, cfg.seed.customerEmail, cfg.seed.customerPassword);
    assert.equal(customer.status, 200);
    assert.ok(customer.data.token);
    const cToken = customer.data.token;

    const unauth = await fetch(`${base}/api/bookings`);
    assert.equal(unauth.status, 401);

    const list = await fetch(`${base}/api/bookings`, { headers: auth(cToken) });
    assert.equal(list.status, 200);
    const listBody = await list.json();
    assert.ok(listBody.total >= 3);

    const created = await fetch(`${base}/api/bookings`, {
      method: 'POST',
      headers: auth(cToken),
      body: JSON.stringify({
        guestName: 'Test Guest',
        guestEmail: 'test.guest@example.com',
        roomType: 'standard',
        checkIn: '2026-12-01',
        checkOut: '2026-12-03',
        notes: 'api create',
      }),
    });
    assert.equal(created.status, 201);
    const createdBody = await created.json();
    const newId = createdBody.booking.id;

    const invalid = await fetch(`${base}/api/bookings`, {
      method: 'POST',
      headers: auth(cToken),
      body: JSON.stringify({
        guestName: '',
        guestEmail: 'not-an-email',
        roomType: 'penthouse',
        checkIn: '2026-12-05',
        checkOut: '2026-12-01',
      }),
    });
    assert.equal(invalid.status, 422);

    const missing = await fetch(`${base}/api/bookings/99999999-9999-4999-8999-999999999999`, {
      headers: auth(cToken),
    });
    assert.equal(missing.status, 404);

    const forbiddenOther = await fetch(`${base}/api/bookings/${SEED_IDS.bookingAdminOwned}`, {
      headers: auth(cToken),
    });
    assert.equal(forbiddenOther.status, 403);

    const forbiddenAdmin = await fetch(`${base}/api/admin/stats`, { headers: auth(cToken) });
    assert.equal(forbiddenAdmin.status, 403);

    const patched = await fetch(`${base}/api/bookings/${newId}`, {
      method: 'PATCH',
      headers: auth(cToken),
      body: JSON.stringify({ notes: 'updated note' }),
    });
    assert.equal(patched.status, 200);
    assert.equal((await patched.json()).booking.notes, 'updated note');

    const cancelled = await fetch(`${base}/api/bookings/${newId}/cancel`, {
      method: 'POST',
      headers: auth(cToken),
    });
    assert.equal(cancelled.status, 200);
    assert.equal((await cancelled.json()).booking.status, 'cancelled');

    const admin = await login(base, cfg.seed.adminEmail, cfg.seed.adminPassword);
    assert.equal(admin.status, 200);
    const aToken = admin.data.token;

    const stats = await fetch(`${base}/api/admin/stats`, { headers: auth(aToken) });
    assert.equal(stats.status, 200);

    const delForbidden = await fetch(`${base}/api/bookings/${SEED_IDS.bookingConfirmedA}`, {
      method: 'DELETE',
      headers: auth(cToken),
    });
    assert.equal(delForbidden.status, 403);

    const delOk = await fetch(`${base}/api/bookings/${newId}`, {
      method: 'DELETE',
      headers: auth(aToken),
    });
    assert.equal(delOk.status, 204);
  });
});
