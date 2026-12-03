# Rynora Reference Booking (AUT)

Permanent **external Application Under Test** for Rynora end-to-end validation.

This package is **not** part of the Rynora product runtime. It must never import
`@rynora/*` packages.

Domain: **Booking / Reservations** (Customer + Admin).

## Ports (defaults)

| Service                 | Port      | Env           |
| ----------------------- | --------- | ------------- |
| UI + API (same process) | **4810**  | `REF_PORT`    |
| PostgreSQL              | **55433** | `REF_DB_PORT` |

Chosen to avoid Rynora API `3001`, Restful Booker `3010`, dogfood `4791`,
Rynora UI `3000`/`517x`, and Rynora test Postgres `55432`.

## Quick start

```bash
cd validation/reference-booking
cp .env.example .env
npm install
npm run db:up
npm run db:reset
npm start
```

Open http://127.0.0.1:4810/

### Seed users

| Role     | Email                      | Password (default) |
| -------- | -------------------------- | ------------------ |
| Customer | `customer@reference.local` | `CustomerPass123!` |
| Admin    | `admin@reference.local`    | `AdminPass123!`    |

Override via `.env` — do not commit secrets.

## Scripts

| Script               | Purpose                 |
| -------------------- | ----------------------- |
| `npm run db:up`      | Start isolated Postgres |
| `npm run db:migrate` | Apply SQL migrations    |
| `npm run db:seed`    | Deterministic seed      |
| `npm run db:reset`   | Migrate + seed          |
| `npm start`          | Serve UI + API          |
| `npm test`           | AUT tests               |
| `npm run preflight`  | DB connectivity check   |

## Phase 2 — bind to Rynora (config only)

See [RYNORA_INTEGRATION.md](./RYNORA_INTEGRATION.md). Scripts under `bind/` call
existing Rynora APIs (no product-code changes):

```bash
# Rynora API + this AUT must be running
RYNORA_EMAIL=… RYNORA_PASSWORD=… node bind/bind-to-rynora.mjs --author-proof
RYNORA_EMAIL=… RYNORA_PASSWORD=… node bind/certify-bind.mjs
```

## Layout

```
validation/reference-booking/
  openapi.yaml
  docker-compose.yml
  sql/migrations/
  src/                 Express API
  public/              Browser UI
  scripts/             migrate / seed / reset
  bind/                Phase 2 Rynora bind helpers (config only)
  tests/
  RYNORA_INTEGRATION.md
```

## Simulated failure (optional)

When `REF_ALLOW_SIMULATED_FAILURES=true`, send header:

`X-Ref-Simulate: timeout`

on `GET /api/bookings/:id` to force a deterministic delay
(`REF_SIMULATED_TIMEOUT_MS`).

## What this is not

- Not Restful Booker / SauceDemo / dogfood-locator
- Not scale-demo (Rynora DB seed stays separate)
- Not a Rynora package workspace member
