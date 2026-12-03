import { Router } from 'express';
import {
  findUserByEmail,
  verifyPassword,
  signToken,
  publicUser,
} from '../lib/auth.js';
import { requireAuth, attachUser } from '../middleware/auth.js';

export const authRouter = Router();

authRouter.post('/login', async (req, res) => {
  const email = String(req.body?.email ?? '').trim();
  const password = String(req.body?.password ?? '');
  if (!email || !password) {
    return res.status(422).json({
      error: 'validation_error',
      message: 'Email and password are required.',
      details: [
        ...(!email ? [{ field: 'email', message: 'Email is required.' }] : []),
        ...(!password ? [{ field: 'password', message: 'Password is required.' }] : []),
      ],
    });
  }

  const user = await findUserByEmail(email);
  if (!user || !(await verifyPassword(password, user.password_hash))) {
    return res.status(401).json({ error: 'unauthorized', message: 'Invalid email or password.' });
  }

  const token = signToken(user);
  return res.json({ token, user: publicUser(user) });
});

authRouter.get('/me', requireAuth, attachUser, (req, res) => {
  return res.json({ user: req.user });
});
