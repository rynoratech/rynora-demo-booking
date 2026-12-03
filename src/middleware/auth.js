import { verifyToken, findUserById, publicUser } from '../lib/auth.js';

export function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const match = /^Bearer\s+(.+)$/i.exec(header);
  if (!match) {
    return res.status(401).json({ error: 'unauthorized', message: 'Authentication required.' });
  }
  try {
    const payload = verifyToken(match[1]);
    req.auth = payload;
    return next();
  } catch {
    return res.status(401).json({ error: 'unauthorized', message: 'Invalid or expired token.' });
  }
}

export function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.auth) {
      return res.status(401).json({ error: 'unauthorized', message: 'Authentication required.' });
    }
    if (!roles.includes(req.auth.role)) {
      return res.status(403).json({ error: 'forbidden', message: 'Insufficient permissions.' });
    }
    return next();
  };
}

export async function attachUser(req, res, next) {
  if (!req.auth?.sub) return next();
  const user = await findUserById(req.auth.sub);
  if (!user) {
    return res.status(401).json({ error: 'unauthorized', message: 'User no longer exists.' });
  }
  req.user = publicUser(user);
  return next();
}
