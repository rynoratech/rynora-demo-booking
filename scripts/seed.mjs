#!/usr/bin/env node
/**
 * Deterministic seed for Reference Booking AUT.
 * Fixed UUIDs so reset+seed always yields the same logical dataset.
 */
import { pathToFileURL } from 'node:url';
import { config } from '../src/lib/config.js';
import { query, closePool } from '../src/lib/db.js';
import { hashPassword } from '../src/lib/auth.js';

/** Stable IDs — do not change without updating tests. */
export const SEED_IDS = {
  customer: '11111111-1111-4111-8111-111111111111',
  admin: '22222222-2222-4222-8222-222222222222',
  bookingConfirmedA: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  bookingConfirmedB: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
  bookingCancelled: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
  bookingAdminOwned: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
};

export async function seed() {
  const cfg = config();
  const customerHash = await hashPassword(cfg.seed.customerPassword);
  const adminHash = await hashPassword(cfg.seed.adminPassword);

  await query(`DELETE FROM bookings`);
  await query(`DELETE FROM users`);

  await query(
    `INSERT INTO users (id, email, password_hash, full_name, role) VALUES
      ($1, $2, $3, 'Reference Customer', 'customer'),
      ($4, $5, $6, 'Reference Admin', 'admin')`,
    [
      SEED_IDS.customer,
      cfg.seed.customerEmail,
      customerHash,
      SEED_IDS.admin,
      cfg.seed.adminEmail,
      adminHash,
    ],
  );

  await query(
    `INSERT INTO bookings (
       id, guest_name, guest_email, room_type, check_in, check_out, status, notes, created_by
     ) VALUES
      ($1, 'Ada Lovelace', 'ada@example.com', 'deluxe', '2026-10-01', '2026-10-03', 'confirmed',
        'Seed confirmed booking A', $5),
      ($2, 'Grace Hopper', 'grace@example.com', 'standard', '2026-10-05', '2026-10-07', 'confirmed',
        'Seed confirmed booking B', $5),
      ($3, 'Alan Turing', 'alan@example.com', 'suite', '2026-09-01', '2026-09-04', 'cancelled',
        'Seed cancelled booking', $5),
      ($4, 'Admin Guest', 'admin-guest@example.com', 'deluxe', '2026-11-01', '2026-11-02', 'confirmed',
        'Seed admin-owned booking', $6)`,
    [
      SEED_IDS.bookingConfirmedA,
      SEED_IDS.bookingConfirmedB,
      SEED_IDS.bookingCancelled,
      SEED_IDS.bookingAdminOwned,
      SEED_IDS.customer,
      SEED_IDS.admin,
    ],
  );

  console.log('[seed] users: customer + admin');
  console.log('[seed] bookings: 3 customer-owned + 1 admin-owned');
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) {
  seed()
    .then(async () => {
      await closePool();
      console.log('[seed] done');
    })
    .catch(async (err) => {
      console.error(err);
      await closePool().catch(() => undefined);
      process.exit(1);
    });
}
