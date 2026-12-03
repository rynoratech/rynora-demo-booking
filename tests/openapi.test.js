import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import test from 'node:test';
import { parse } from 'yaml';
import { createServer } from 'node:http';
import { createApp } from '../src/app.js';
import { closePool } from '../src/lib/db.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

test('OpenAPI documents implemented paths only', async () => {
  const doc = parse(readFileSync(join(ROOT, 'openapi.yaml'), 'utf8'));
  const paths = Object.keys(doc.paths || {});
  const required = [
    '/api/health',
    '/api/auth/login',
    '/api/auth/me',
    '/api/bookings',
    '/api/bookings/{id}',
    '/api/bookings/{id}/cancel',
    '/api/admin/users',
    '/api/admin/stats',
  ];
  for (const p of required) assert.ok(paths.includes(p), `missing ${p}`);

  const app = createApp();
  const server = createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;

  const yamlRes = await fetch(`${base}/api/openapi.yaml`);
  assert.equal(yamlRes.status, 200);
  const jsonRes = await fetch(`${base}/api/openapi.json`);
  assert.equal(jsonRes.status, 200);
  const json = await jsonRes.json();
  assert.deepEqual(Object.keys(json.paths).sort(), paths.sort());

  await new Promise((resolve) => server.close(resolve));
  await closePool();
});
