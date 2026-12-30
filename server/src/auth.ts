import { createHash, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { get, run } from './db.js';
import { DAY_MS, nowIso } from './util.js';
import type { AuthUser, Role } from './types.js';

export const SESSION_COOKIE = 'lumen_session';
export const SESSION_TTL_MS = 7 * DAY_MS;

interface SessionRow {
  session_id: string;
  expires_at: string;
  id: string;
  name: string;
  email: string;
  role: Role;
  title: string;
  avatar_color: string;
  created_at: string;
}

// ---------------------------------------------------------------------------
// Passwords (scrypt, per-user random salt)
// ---------------------------------------------------------------------------

const SCRYPT_N = 16384;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const SCRYPT_KEYLEN = 64;
const SCRYPT_MAXMEM = 64 * 1024 * 1024;

export function hashPassword(password: string): string {
  const salt = randomBytes(16);
  const derived = scryptSync(password, salt, SCRYPT_KEYLEN, {
    N: SCRYPT_N,
    r: SCRYPT_R,
    p: SCRYPT_P,
    maxmem: SCRYPT_MAXMEM,
  });
  return `scrypt$${SCRYPT_N}$${SCRYPT_R}$${SCRYPT_P}$${salt.toString('hex')}$${derived.toString('hex')}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const parts = stored.split('$');
  if (parts.length !== 6 || parts[0] !== 'scrypt') return false;
  const n = Number(parts[1]);
  const r = Number(parts[2]);
  const p = Number(parts[3]);
  const salt = Buffer.from(parts[4], 'hex');
  const expected = Buffer.from(parts[5], 'hex');
  if (!Number.isFinite(n) || !Number.isFinite(r) || !Number.isFinite(p) || expected.length === 0) return false;
  try {
    const actual = scryptSync(password, salt, expected.length, {
      N: n,
      r,
      p,
      maxmem: Math.max(SCRYPT_MAXMEM, n * r * 128 * 2),
    });
    return actual.length === expected.length && timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------------------
// Sessions (opaque random token in an HttpOnly cookie, hashed at rest)
// ---------------------------------------------------------------------------

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export function createSession(userId: string, ttlMs = SESSION_TTL_MS): { token: string; expiresAt: string } {
  const token = randomBytes(32).toString('base64url');
  const expiresAt = new Date(Date.now() + ttlMs).toISOString();
  run('DELETE FROM sessions WHERE expires_at <= ?', nowIso());
  run(
    'INSERT INTO sessions (id, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)',
    hashToken(token),
    userId,
    expiresAt,
    nowIso(),
  );
  return { token, expiresAt };
}

export function setSessionCookie(res: Response, token: string, expiresAt: string): void {
  res.cookie(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.COOKIE_SECURE === 'true',
    path: '/',
    expires: new Date(expiresAt),
  });
}

export function clearSessionCookie(res: Response): void {
  res.clearCookie(SESSION_COOKIE, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.COOKIE_SECURE === 'true',
    path: '/',
  });
}

/** Attaches req.user when a valid session cookie is present. Never rejects. */
export function attachUser(req: Request, _res: Response, next: NextFunction): void {
  const token = (req.cookies as Record<string, string> | undefined)?.[SESSION_COOKIE];
  if (!token) return next();
  const sessionId = hashToken(token);
  const row = get<SessionRow>(
    `SELECT s.id AS session_id, s.expires_at, u.id, u.name, u.email, u.role, u.title, u.avatar_color, u.created_at
       FROM sessions s JOIN users u ON u.id = s.user_id
      WHERE s.id = ?`,
    sessionId,
  );
  if (!row) return next();
  if (new Date(row.expires_at).getTime() <= Date.now()) {
    run('DELETE FROM sessions WHERE id = ?', sessionId);
    return next();
  }
  req.user = {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role,
    title: row.title,
    avatar_color: row.avatar_color,
    created_at: row.created_at,
  };
  req.sessionId = row.session_id;
  next();
}

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  if (!req.user) {
    res.status(401).json({ error: 'Sign in to continue.' });
    return;
  }
  next();
}

export function requireRole(...roles: Role[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: 'Sign in to continue.' });
      return;
    }
    if (!roles.includes(req.user.role)) {
      res.status(403).json({ error: 'You do not have permission to perform this action.' });
      return;
    }
    next();
  };
}

export function destroyCurrentSession(req: Request): void {
  if (req.sessionId) run('DELETE FROM sessions WHERE id = ?', req.sessionId);
}

// ---------------------------------------------------------------------------
// Login throttling (in-memory, per IP + email)
// ---------------------------------------------------------------------------

const MAX_ATTEMPTS = 8;
const WINDOW_MS = 10 * 60 * 1000;
const attempts = new Map<string, { count: number; resetAt: number }>();

export function loginKey(req: Request, email: string): string {
  return `${req.ip ?? 'unknown'}|${email.toLowerCase()}`;
}

export function assertLoginAllowed(key: string): void {
  const entry = attempts.get(key);
  if (!entry) return;
  if (entry.resetAt <= Date.now()) {
    attempts.delete(key);
    return;
  }
  if (entry.count >= MAX_ATTEMPTS) {
    const mins = Math.max(1, Math.ceil((entry.resetAt - Date.now()) / 60000));
    const error = new Error(`Too many sign-in attempts. Try again in ${mins} minute${mins === 1 ? '' : 's'}.`);
    (error as Error & { status?: number }).status = 429;
    throw error;
  }
}

export function recordFailedLogin(key: string): void {
  const existing = attempts.get(key);
  if (!existing || existing.resetAt <= Date.now()) {
    attempts.set(key, { count: 1, resetAt: Date.now() + WINDOW_MS });
  } else {
    existing.count += 1;
  }
}

export function clearLoginAttempts(key: string): void {
  attempts.delete(key);
}

export function resetLoginAttempts(): void {
  attempts.clear();
}
