import { Router } from 'express';
import { z } from 'zod';
import {
  assertLoginAllowed,
  clearLoginAttempts,
  clearSessionCookie,
  createSession,
  destroyCurrentSession,
  hashPassword,
  loginKey,
  recordFailedLogin,
  requireAuth,
  setSessionCookie,
  verifyPassword,
} from '../auth.js';
import { get, run } from '../db.js';
import { HttpError, newId, nowIso, parseBody } from '../util.js';
import { AVATAR_COLORS, type AuthUser, type Role } from '../types.js';
import { avatarColorSchema, emailSchema, nameSchema, titleSchema } from '../validation.js';
import { getWorkspace } from '../workspace.js';

export const authRouter = Router();

interface UserWithHash extends AuthUser {
  password_hash: string;
}

const publicUserColumns = 'id, name, email, role, title, avatar_color, created_at';

function findUserByEmail(email: string): UserWithHash | undefined {
  return get<UserWithHash>(`SELECT ${publicUserColumns}, password_hash FROM users WHERE email = ?`, email);
}

function findUserById(id: string): UserWithHash | undefined {
  return get<UserWithHash>(`SELECT ${publicUserColumns}, password_hash FROM users WHERE id = ?`, id);
}

function stripHash(user: UserWithHash): AuthUser {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    title: user.title,
    avatar_color: user.avatar_color,
    created_at: user.created_at,
  };
}

const loginSchema = z.object({
  email: emailSchema,
  // Trim so copy/paste and autofill padding never cause a spurious mismatch.
  password: z.string().trim().min(1, 'Password is required.').max(300, 'Password is too long.'),
});

authRouter.post('/login', async (req, res) => {
  const body = parseBody(loginSchema, req.body);
  const key = loginKey(req, body.email);
  try {
    assertLoginAllowed(key);
  } catch (error) {
    const status = (error as { status?: number }).status ?? 429;
    throw new HttpError(status, (error as Error).message);
  }

  const user = findUserByEmail(body.email);
  const valid = user ? verifyPassword(body.password, user.password_hash) : false;
  if (!user || !valid) {
    recordFailedLogin(key);
    await new Promise((resolve) => setTimeout(resolve, 350));
    throw new HttpError(401, 'Incorrect email or password.');
  }

  clearLoginAttempts(key);
  const session = createSession(user.id);
  setSessionCookie(res, session.token, session.expiresAt);
  res.json({ user: stripHash(user), workspace: getWorkspace() });
});

const registerSchema = z.object({
  name: nameSchema,
  email: emailSchema,
  password: z
    .string()
    .trim()
    .min(8, 'Password must be at least 8 characters.')
    .max(200, 'Password is too long.'),
  title: titleSchema.optional().default(''),
});

authRouter.post('/register', (req, res) => {
  if (process.env.ALLOW_SIGNUP === 'false') {
    throw new HttpError(403, 'New account registration is disabled for this workspace.');
  }
  const body = parseBody(registerSchema, req.body);
  if (findUserByEmail(body.email)) {
    throw new HttpError(409, 'An account with this email already exists.', { email: 'An account with this email already exists.' });
  }

  const count = get<{ count: number }>('SELECT COUNT(*) AS count FROM users')?.count ?? 0;
  const role: Role = count === 0 ? 'owner' : 'member';
  const id = newId('usr');
  const avatarColor = AVATAR_COLORS[count % AVATAR_COLORS.length] ?? 'emerald';

  run(
    'INSERT INTO users (id, name, email, password_hash, role, title, avatar_color, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    id,
    body.name,
    body.email,
    hashPassword(body.password),
    role,
    body.title || (role === 'owner' ? 'Workspace Owner' : 'Team Member'),
    avatarColor,
    nowIso(),
  );

  const created = findUserById(id);
  if (!created) throw new HttpError(500, 'Could not create the account.');
  const session = createSession(created.id);
  setSessionCookie(res, session.token, session.expiresAt);
  res.status(201).json({ user: stripHash(created), workspace: getWorkspace() });
});

authRouter.post('/logout', (req, res) => {
  destroyCurrentSession(req);
  clearSessionCookie(res);
  res.json({ ok: true });
});

authRouter.get('/me', requireAuth, (req, res) => {
  const user = findUserById(req.user!.id);
  if (!user) {
    clearSessionCookie(res);
    throw new HttpError(401, 'Your session is no longer valid.');
  }
  res.json({ user: stripHash(user), workspace: getWorkspace() });
});

const profileSchema = z.object({
  name: nameSchema.optional(),
  title: titleSchema.optional(),
  avatar_color: avatarColorSchema.optional(),
});

authRouter.patch('/profile', requireAuth, (req, res) => {
  const body = parseBody(profileSchema, req.body);
  const current = findUserById(req.user!.id);
  if (!current) throw new HttpError(404, 'Account not found.');
  const name = body.name ?? current.name;
  const title = body.title ?? current.title;
  const avatarColor = body.avatar_color ?? current.avatar_color;
  run('UPDATE users SET name = ?, title = ?, avatar_color = ? WHERE id = ?', name, title, avatarColor, current.id);
  const updated = findUserById(current.id)!;
  res.json({ user: stripHash(updated), workspace: getWorkspace() });
});

const passwordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required.').max(300),
  newPassword: z
    .string()
    .min(8, 'New password must be at least 8 characters.')
    .max(200, 'New password is too long.'),
});

authRouter.post('/password', requireAuth, (req, res) => {
  const body = parseBody(passwordSchema, req.body);
  const current = findUserById(req.user!.id);
  if (!current) throw new HttpError(404, 'Account not found.');
  if (!verifyPassword(body.currentPassword, current.password_hash)) {
    throw new HttpError(400, 'Current password is incorrect.', { currentPassword: 'Current password is incorrect.' });
  }
  if (body.currentPassword === body.newPassword) {
    throw new HttpError(422, 'Choose a password you have not used before.', { newPassword: 'Choose a different password.' });
  }
  run('UPDATE users SET password_hash = ? WHERE id = ?', hashPassword(body.newPassword), current.id);
  if (req.sessionId) {
    run('DELETE FROM sessions WHERE user_id = ? AND id <> ?', current.id, req.sessionId);
  }
  res.json({ ok: true, message: 'Password updated. Other sessions have been signed out.' });
});
