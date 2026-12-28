import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import { query } from '../lib/db.js';
import { guestsProblem, mapBooking, validateBookingPayload } from '../lib/bookings.js';
import { requireAuth, requireRole, attachUser } from '../middleware/auth.js';
import { config } from '../lib/config.js';

export const bookingsRouter = Router();

bookingsRouter.use(requireAuth, attachUser);

bookingsRouter.get('/', async (req, res) => {
  const q = String(req.query.q || '').trim().toLowerCase();
  const status = String(req.query.status || '').trim().toLowerCase();
  const params = [];
  const where = [];

  if (req.user.role !== 'admin') {
    params.push(req.user.id);
    where.push(`created_by = $${params.length}`);
  }
  if (q) {
    params.push(`%${q}%`);
    where.push(
      `(LOWER(guest_name) LIKE $${params.length} OR LOWER(guest_email) LIKE $${params.length})`,
    );
  }
  if (status === 'confirmed' || status === 'cancelled') {
    params.push(status);
    where.push(`status = $${params.length}`);
  }

  const sql = `
    SELECT * FROM bookings
    ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
    ORDER BY check_in ASC, created_at DESC`;
  const { rows } = await query(sql, params);
  return res.json({ bookings: rows.map(mapBooking), total: rows.length });
});

bookingsRouter.get('/:id', async (req, res) => {
  const cfg = config();
  if (cfg.allowSimulatedFailures && req.headers['x-ref-simulate'] === 'timeout') {
    await new Promise((r) => setTimeout(r, cfg.simulatedTimeoutMs));
  }

  const { rows } = await query(`SELECT * FROM bookings WHERE id = $1`, [req.params.id]);
  const row = rows[0];
  if (!row) {
    return res.status(404).json({ error: 'not_found', message: 'Booking not found.' });
  }
  if (req.user.role !== 'admin' && row.created_by !== req.user.id) {
    return res.status(403).json({ error: 'forbidden', message: 'Insufficient permissions.' });
  }
  return res.json({ booking: mapBooking(row) });
});

bookingsRouter.post('/', async (req, res) => {
  const parsed = validateBookingPayload(req.body || {});
  if (!parsed.ok) {
    return res.status(422).json({
      error: 'validation_error',
      message: 'Invalid booking payload.',
      details: parsed.errors,
    });
  }

  const id = randomUUID();
  const v = parsed.value;
  try {
    const { rows } = await query(
      `INSERT INTO bookings (
         id, guest_name, guest_email, room_type, check_in, check_out, status, notes, created_by, guests
       ) VALUES ($1,$2,$3,$4,$5,$6,'confirmed',$7,$8,$9)
       RETURNING *`,
      [id, v.guestName, v.guestEmail, v.roomType, v.checkIn, v.checkOut, v.notes || '', req.user.id, v.guests],
    );
    return res.status(201).json({ booking: mapBooking(rows[0]) });
  } catch (err) {
    if (err && err.code === '23514') {
      return res.status(422).json({
        error: 'constraint_violation',
        message: 'Booking violates database constraints.',
      });
    }
    throw err;
  }
});

bookingsRouter.patch('/:id', async (req, res) => {
  const { rows: existingRows } = await query(`SELECT * FROM bookings WHERE id = $1`, [req.params.id]);
  const existing = existingRows[0];
  if (!existing) {
    return res.status(404).json({ error: 'not_found', message: 'Booking not found.' });
  }
  if (req.user.role !== 'admin' && existing.created_by !== req.user.id) {
    return res.status(403).json({ error: 'forbidden', message: 'Insufficient permissions.' });
  }
  if (existing.status === 'cancelled' && req.body?.status !== 'confirmed') {
    // allow reading cancelled; updates other than re-confirm by admin handled below
  }

  const parsed = validateBookingPayload(req.body || {}, { partial: true });
  if (!parsed.ok) {
    return res.status(422).json({
      error: 'validation_error',
      message: 'Invalid booking payload.',
      details: parsed.errors,
    });
  }

  const v = parsed.value;
  const next = {
    guest_name: v.guestName ?? existing.guest_name,
    guest_email: v.guestEmail ?? existing.guest_email,
    room_type: v.roomType ?? existing.room_type,
    check_in: v.checkIn ?? isoDate(existing.check_in),
    check_out: v.checkOut ?? isoDate(existing.check_out),
    notes: v.notes ?? existing.notes,
    status: v.status ?? existing.status,
    guests: v.guests ?? existing.guests,
  };

  const problem = guestsProblem(next.room_type, next.guests);
  if (problem) {
    return res.status(422).json({
      error: 'validation_error',
      message: 'Invalid booking payload.',
      details: [problem],
    });
  }

  if (next.check_out <= next.check_in) {
    return res.status(422).json({
      error: 'validation_error',
      message: 'Invalid booking payload.',
      details: [{ field: 'checkOut', message: 'checkOut must be after checkIn.' }],
    });
  }

  try {
    const { rows } = await query(
      `UPDATE bookings SET
         guest_name = $2,
         guest_email = $3,
         room_type = $4,
         check_in = $5,
         check_out = $6,
         notes = $7,
         status = $8,
         guests = $9,
         updated_at = NOW()
       WHERE id = $1
       RETURNING *`,
      [
        req.params.id,
        next.guest_name,
        next.guest_email,
        next.room_type,
        next.check_in,
        next.check_out,
        next.notes,
        next.status,
        next.guests,
      ],
    );
    return res.json({ booking: mapBooking(rows[0]) });
  } catch (err) {
    if (err && err.code === '23514') {
      return res.status(422).json({
        error: 'constraint_violation',
        message: 'Booking violates database constraints.',
      });
    }
    throw err;
  }
});

bookingsRouter.post('/:id/cancel', async (req, res) => {
  const { rows: existingRows } = await query(`SELECT * FROM bookings WHERE id = $1`, [req.params.id]);
  const existing = existingRows[0];
  if (!existing) {
    return res.status(404).json({ error: 'not_found', message: 'Booking not found.' });
  }
  if (req.user.role !== 'admin' && existing.created_by !== req.user.id) {
    return res.status(403).json({ error: 'forbidden', message: 'Insufficient permissions.' });
  }
  if (existing.status === 'cancelled') {
    return res.json({ booking: mapBooking(existing) });
  }
  const { rows } = await query(
    `UPDATE bookings SET status = 'cancelled', updated_at = NOW() WHERE id = $1 RETURNING *`,
    [req.params.id],
  );
  return res.json({ booking: mapBooking(rows[0]) });
});

/** Admin-only: hard delete (authorization exercise). */
bookingsRouter.delete('/:id', requireRole('admin'), async (req, res) => {
  const { rowCount } = await query(`DELETE FROM bookings WHERE id = $1`, [req.params.id]);
  if (!rowCount) {
    return res.status(404).json({ error: 'not_found', message: 'Booking not found.' });
  }
  return res.status(204).send();
});

function isoDate(value) {
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return String(value).slice(0, 10);
}
