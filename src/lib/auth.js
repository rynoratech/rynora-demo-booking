import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { config } from './config.js';
import { query } from './db.js';

const SALT_ROUNDS = 10;

export async function hashPassword(plain) {
  return bcrypt.hash(plain, SALT_ROUNDS);
}

export async function verifyPassword(plain, hash) {
  return bcrypt.compare(plain, hash);
}

export function signToken(user) {
  const cfg = config();
  return jwt.sign(
    { sub: user.id, email: user.email, role: user.role, name: user.full_name },
    cfg.jwtSecret,
    { expiresIn: '8h' },
  );
}

export function verifyToken(token) {
  const cfg = config();
  return jwt.verify(token, cfg.jwtSecret);
}

export async function findUserByEmail(email) {
  const { rows } = await query(
    `SELECT id, email, password_hash, full_name, role, created_at
       FROM users WHERE LOWER(email) = LOWER($1)`,
    [email],
  );
  return rows[0] || null;
}

export async function findUserById(id) {
  const { rows } = await query(
    `SELECT id, email, full_name, role, created_at FROM users WHERE id = $1`,
    [id],
  );
  return rows[0] || null;
}

export function publicUser(row) {
  return {
    id: row.id,
    email: row.email,
    fullName: row.full_name,
    role: row.role,
  };
}
