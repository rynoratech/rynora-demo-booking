/** Longest stay one booking can hold. */
const MAX_NIGHTS = 30;
const ROOM_TYPES = new Set(['standard', 'deluxe', 'suite']);
/** Most guests each room can hold. */
const ROOM_CAPACITY = { standard: 2, deluxe: 3, suite: 4 };
const STATUSES = new Set(['confirmed', 'cancelled']);

export function mapBooking(row) {
  return {
    id: row.id,
    guestName: row.guest_name,
    guestEmail: row.guest_email,
    roomType: row.room_type,
    checkIn: isoDate(row.check_in),
    checkOut: isoDate(row.check_out),
    guests: row.guests,
    status: row.status,
    notes: row.notes || '',
    createdBy: row.created_by,
    createdAt: new Date(row.created_at).toISOString(),
    updatedAt: new Date(row.updated_at).toISOString(),
  };
}

/** True for a real calendar day in YYYY-MM-DD form (2026-02-30 is not one). */
function isRealDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

function isoDate(value) {
  // Postgres DATE arrives as local midnight; toISOString() would shift it to the day before east of UTC.
  if (value instanceof Date) {
    const pad = (n) => String(n).padStart(2, '0');
    return `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}`;
  }
  return String(value).slice(0, 10);
}

/** Why this many guests cannot stay in this room, or null when they can. */
export function guestsProblem(roomType, guests) {
  const most = ROOM_CAPACITY[roomType];
  if (guests <= most) return null;
  return { field: 'guests', message: `A ${roomType} room takes at most ${most} guests.` };
}

export function validateBookingPayload(body, { partial = false } = {}) {
  const errors = [];
  const out = {};

  if (!partial || body.guestName !== undefined) {
    const guestName = String(body.guestName ?? '').trim();
    if (!guestName) errors.push({ field: 'guestName', message: 'Guest name is required.' });
    else if (guestName.length > 120) errors.push({ field: 'guestName', message: 'Guest name is too long.' });
    else out.guestName = guestName;
  }

  if (!partial || body.guestEmail !== undefined) {
    const guestEmail = String(body.guestEmail ?? '').trim().toLowerCase();
    if (!guestEmail) errors.push({ field: 'guestEmail', message: 'Guest email is required.' });
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(guestEmail)) {
      errors.push({ field: 'guestEmail', message: 'Guest email is invalid.' });
    } else out.guestEmail = guestEmail;
  }

  if (!partial || body.roomType !== undefined) {
    const roomType = String(body.roomType ?? '').trim().toLowerCase();
    if (!ROOM_TYPES.has(roomType)) {
      errors.push({ field: 'roomType', message: 'Room type must be standard, deluxe, or suite.' });
    } else out.roomType = roomType;
  }

  if (!partial || body.checkIn !== undefined) {
    const checkIn = String(body.checkIn ?? '').trim();
    if (!isRealDate(checkIn)) {
      errors.push({ field: 'checkIn', message: 'checkIn must be a real date in YYYY-MM-DD form.' });
    } else out.checkIn = checkIn;
  }

  if (!partial || body.checkOut !== undefined) {
    const checkOut = String(body.checkOut ?? '').trim();
    if (!isRealDate(checkOut)) {
      errors.push({ field: 'checkOut', message: 'checkOut must be a real date in YYYY-MM-DD form.' });
    } else out.checkOut = checkOut;
  }

  if (body.guests !== undefined) {
    const guests = Number(body.guests);
    if (!Number.isInteger(guests) || guests < 1) {
      errors.push({ field: 'guests', message: 'Number of guests must be 1 or more.' });
    } else out.guests = guests;
  } else if (!partial) out.guests = 1;

  if (out.roomType && out.guests) {
    const problem = guestsProblem(out.roomType, out.guests);
    if (problem) errors.push(problem);
  }

  if (!partial || body.notes !== undefined) {
    const notes = String(body.notes ?? '');
    if (notes.length > 2000) errors.push({ field: 'notes', message: 'Notes are too long.' });
    else out.notes = notes;
  }

  if (!partial || body.status !== undefined) {
    if (body.status !== undefined) {
      const status = String(body.status ?? '').trim().toLowerCase();
      if (!STATUSES.has(status)) {
        errors.push({ field: 'status', message: 'Status must be confirmed or cancelled.' });
      } else out.status = status;
    }
  }

  const checkIn = out.checkIn ?? (partial ? undefined : null);
  const checkOut = out.checkOut ?? (partial ? undefined : null);
  if (checkIn && checkOut && checkOut <= checkIn) {
    errors.push({ field: 'checkOut', message: 'checkOut must be after checkIn.' });
  } else if (checkIn && checkOut) {
    const nights = (Date.parse(`${checkOut}T00:00:00Z`) - Date.parse(`${checkIn}T00:00:00Z`)) / 86_400_000;
    if (nights > MAX_NIGHTS) {
      errors.push({ field: 'checkOut', message: `A stay can be at most ${MAX_NIGHTS} nights.` });
    }
  }

  return { ok: errors.length === 0, errors, value: out };
}
