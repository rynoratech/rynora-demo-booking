import { Router } from 'express';
import { query } from '../lib/db.js';
import { requireAuth, requireRole, attachUser } from '../middleware/auth.js';
import { publicUser } from '../lib/auth.js';

export const adminRouter = Router();

adminRouter.use(requireAuth, attachUser, requireRole('admin'));

adminRouter.get('/users', async (_req, res) => {
  const { rows } = await query(
    `SELECT id, email, full_name, role, created_at FROM users ORDER BY email ASC`,
  );
  return res.json({
    users: rows.map((r) => ({
      ...publicUser(r),
      createdAt: new Date(r.created_at).toISOString(),
    })),
  });
});

adminRouter.get('/stats', async (_req, res) => {
  const { rows } = await query(
    `SELECT
       COUNT(*)::int AS total,
       COUNT(*) FILTER (WHERE status = 'confirmed')::int AS confirmed,
       COUNT(*) FILTER (WHERE status = 'cancelled')::int AS cancelled,
       COUNT(*) FILTER (WHERE status = 'confirmed' AND check_out >= CURRENT_DATE)::int AS active
     FROM bookings`,
  );
  return res.json({ stats: rows[0] });
});
