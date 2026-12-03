/**
 * Environment loader for Reference Booking AUT.
 * Reads .env from AUT root when present; process.env wins.
 */
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../..');

function loadDotEnv() {
  const path = join(ROOT, '.env');
  if (!existsSync(path)) return;
  const text = readFileSync(path, 'utf8');
  for (const line of text.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    let value = trimmed.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (process.env[key] === undefined) process.env[key] = value;
  }
}

loadDotEnv();

export const ROOT_DIR = ROOT;

export function env(name, fallback) {
  const v = process.env[name];
  if (v === undefined || v === '') return fallback;
  return v;
}

export function envBool(name, fallback = false) {
  const v = process.env[name];
  if (v === undefined || v === '') return fallback;
  return ['1', 'true', 'yes', 'on'].includes(String(v).toLowerCase());
}

export function envInt(name, fallback) {
  const v = process.env[name];
  if (v === undefined || v === '') return fallback;
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

export function config() {
  return {
    host: env('REF_HOST', '127.0.0.1'),
    port: envInt('REF_PORT', 4810),
    jwtSecret: env('REF_JWT_SECRET', 'reference-booking-dev-secret-change-me'),
    db: {
      host: env('REF_DB_HOST', '127.0.0.1'),
      port: envInt('REF_DB_PORT', 55433),
      database: env('REF_DB_NAME', 'ref_booking'),
      user: env('REF_DB_USER', 'refbooking'),
      password: env('REF_DB_PASSWORD', 'refbooking'),
    },
    seed: {
      customerEmail: env('REF_CUSTOMER_EMAIL', 'customer@reference.local'),
      customerPassword: env('REF_CUSTOMER_PASSWORD', 'CustomerPass123!'),
      adminEmail: env('REF_ADMIN_EMAIL', 'admin@reference.local'),
      adminPassword: env('REF_ADMIN_PASSWORD', 'AdminPass123!'),
    },
    allowSimulatedFailures: envBool('REF_ALLOW_SIMULATED_FAILURES', true),
    simulatedTimeoutMs: envInt('REF_SIMULATED_TIMEOUT_MS', 3000),
  };
}

export function databaseUrl(cfg = config()) {
  const { user, password, host, port, database } = cfg.db;
  return `postgresql://${encodeURIComponent(user)}:${encodeURIComponent(password)}@${host}:${port}/${database}`;
}
