/**
 * Express app factory — no listen side-effects.
 * Does not import any @rynora/* package.
 */
import express from 'express';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { parse as parseYaml } from 'yaml';
import { ROOT_DIR } from './lib/config.js';
import { authRouter } from './routes/auth.js';
import { bookingsRouter } from './routes/bookings.js';
import { adminRouter } from './routes/admin.js';

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '64kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      service: 'rynora-reference-booking',
      version: '1.0.0',
    });
  });

  app.get('/api/openapi.yaml', (_req, res) => {
    const path = join(ROOT_DIR, 'openapi.yaml');
    if (!existsSync(path)) {
      return res.status(404).json({ error: 'not_found', message: 'OpenAPI file missing.' });
    }
    res.type('text/yaml').send(readFileSync(path, 'utf8'));
  });

  app.get('/api/openapi.json', (_req, res) => {
    const path = join(ROOT_DIR, 'openapi.yaml');
    if (!existsSync(path)) {
      return res.status(404).json({ error: 'not_found', message: 'OpenAPI file missing.' });
    }
    const doc = parseYaml(readFileSync(path, 'utf8'));
    res.json(doc);
  });

  app.use('/api/auth', authRouter);
  app.use('/api/bookings', bookingsRouter);
  app.use('/api/admin', adminRouter);

  app.use(express.static(join(ROOT_DIR, 'public'), { extensions: ['html'] }));

  app.use((err, _req, res, _next) => {
    console.error('[reference-booking]', err);
    res.status(500).json({ error: 'internal_error', message: 'Unexpected server error.' });
  });

  return app;
}
