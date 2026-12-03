import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import test from 'node:test';
import { createServer } from 'node:http';
import { createApp } from '../src/app.js';
import { closePool } from '../src/lib/db.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

const pages = {
  'login.html': ['login-form', 'login-email', 'login-password', 'login-submit', 'login-alert'],
  'bookings.html': ['bookings-table', 'bookings-search', 'bookings-create-link', 'bookings-body'],
  'booking-form.html': [
    'booking-form',
    'form-guest-name',
    'form-guest-email',
    'form-room-type',
    'form-check-in',
    'form-check-out',
    'form-submit',
    'form-alert',
  ],
  'booking-detail.html': ['detail-title', 'detail-cancel', 'detail-edit', 'detail-alert'],
  'admin.html': ['admin-title', 'admin-forbidden', 'admin-content', 'admin-alert'],
};

test('UI pages expose stable data-testid selectors', () => {
  for (const [page, ids] of Object.entries(pages)) {
    const html = readFileSync(join(ROOT, 'public', page), 'utf8');
    for (const id of ids) {
      assert.ok(html.includes(`data-testid="${id}"`), `${page} missing ${id}`);
    }
  }
});

test('UI is served and login page posts to real API path', async () => {
  const app = createApp();
  const server = createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;

  const loginPage = await fetch(`${base}/login.html`);
  assert.equal(loginPage.status, 200);
  const html = await loginPage.text();
  assert.ok(html.includes('/api/auth/login'));

  const bookingsPage = await fetch(`${base}/bookings.html`);
  assert.equal(bookingsPage.status, 200);
  assert.ok((await bookingsPage.text()).includes('/api/bookings'));

  await new Promise((resolve) => server.close(resolve));
  await closePool();
});
