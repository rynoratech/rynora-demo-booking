-- 002_guests.sql — how many guests stay on a booking.
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS guests INTEGER NOT NULL DEFAULT 1 CHECK (guests >= 1);
