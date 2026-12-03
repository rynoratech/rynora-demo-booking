import { config } from './lib/config.js';
import { closePool } from './lib/db.js';
import { createApp } from './app.js';

const cfg = config();
const app = createApp();
const server = app.listen(cfg.port, cfg.host, () => {
  console.log(`[reference-booking] listening on http://${cfg.host}:${cfg.port}`);
  console.log(`[reference-booking] UI  http://${cfg.host}:${cfg.port}/`);
  console.log(`[reference-booking] API http://${cfg.host}:${cfg.port}/api/health`);
});

const shutdown = async () => {
  server.close();
  await closePool();
  process.exit(0);
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
