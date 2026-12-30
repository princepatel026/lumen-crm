import { Router } from 'express';
import { z } from 'zod';
import { getDb, all, get, run } from '../db.js';
import { hashPassword, requireRole } from '../auth.js';
import { parseBody, HttpError, newId, nowIso } from '../util.js';
import { AVATAR_COLORS, type Role } from '../types.js';
import { avatarColorSchema, emailSchema, nameSchema, titleSchema } from '../validation.js';

export const teamRouter = Router();

const TEAM_SELECT = `
  SELECT u.id, u.name, u.email, u.role, u.title, u.avatar_color, u.created_at,
         (SELECT COUNT(*) FROM deals d WHERE d.owner_id = u.id AND d.stage NOT IN ('won', 'lost')) AS open_deals,
         (SELECT COALESCE(SUM(d.value), 0) FROM deals d WHERE d.owner_id = u.id AND d.stage = 'won') AS won_value
    FROM users u
`;

function getTeamRow(id: string) {
  return get<Record<string, unknown>>(`${TEAM_SELECT} WHERE u.id = ?`, id);
}

function listTeam() {
  return all<Record<string, unknown>>(
    `${TEAM_SELECT} ORDER BY CASE u.role WHEN 'owner' THEN 0 WHEN 'admin' THEN 1 ELSE 2 END, u.name COLLATE NOCASE ASC`,
  );
}

teamRouter.get('/', (_req, res) => {
  res.json({ items: listTeam() });
});

const createMemberSchema = z.object({
  name: nameSchema,
  email: emailSchema,
  password: z.string().min(8, 'Password must be at least 8 characters.').max(200, 'Password is too long.'),
  role: z.enum(['admin', 'member']).optional().default('member'),
  title: titleSchema.optional().default(''),
});

teamRouter.post('/', requireRole('owner', 'admin'), (req, res) => {
  const body = parseBody(createMemberSchema, req.body);
  if (get<{ id: string }>('SELECT id FROM users WHERE email = ?', body.email)) {
    throw new HttpError(409, 'A team member with this email already exists.', { email: 'A team member with this email already exists.' });
  }
  const count = get<{ count: number }>('SELECT COUNT(*) AS count FROM users')?.count ?? 0;
  const id = newId('usr');
  const avatarColor = AVATAR_COLORS[(count + 2) % AVATAR_COLORS.length] ?? 'emerald';
  run(
    'INSERT INTO users (id, name, email, password_hash, role, title, avatar_color, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    id,
    body.name,
    body.email,
    hashPassword(body.password),
    body.role,
    body.title,
    avatarColor,
    nowIso(),
  );
  res.status(201).json({ member: getTeamRow(id) });
});

const updateMemberSchema = z.object({
  name: nameSchema.optional(),
  title: titleSchema.optional(),
  role: z.enum(['admin', 'member']).optional(),
  avatar_color: avatarColorSchema.optional(),
});

teamRouter.patch('/:id', requireRole('owner'), (req, res) => {
  const memberId = String(req.params.id);
  const target = getTeamRow(memberId);
  if (!target) throw new HttpError(404, 'Team member not found.');
  const body = parseBody(updateMemberSchema, req.body);
  const isOwner = target.role === 'owner';
  if (isOwner && body.role !== undefined) {
    throw new HttpError(422, 'The workspace owner role cannot be changed.', { role: 'The owner role cannot be changed.' });
  }
  const role: Role = isOwner ? 'owner' : (body.role ?? (target.role as Role));
  run(
    'UPDATE users SET name = ?, title = ?, role = ?, avatar_color = ? WHERE id = ?',
    body.name ?? (target.name as string),
    body.title ?? (target.title as string),
    role,
    body.avatar_color ?? (target.avatar_color as string),
    memberId,
  );
  res.json({ member: getTeamRow(memberId) });
});

teamRouter.delete('/:id', requireRole('owner'), (req, res) => {
  const memberId = String(req.params.id);
  const target = getTeamRow(memberId);
  if (!target) throw new HttpError(404, 'Team member not found.');
  if (target.id === req.user!.id) {
    throw new HttpError(422, 'You cannot remove your own account from the team.');
  }
  if (target.role === 'owner') {
    throw new HttpError(403, 'The workspace owner cannot be removed.');
  }

  // Reassign everything the teammate owned so no pipeline is orphaned.
  const db = getDb();
  const ownerId = req.user!.id;
  db.exec('BEGIN');
  try {
    run('UPDATE companies SET owner_id = ?, updated_at = ? WHERE owner_id = ?', ownerId, nowIso(), memberId);
    run('UPDATE contacts SET owner_id = ?, updated_at = ? WHERE owner_id = ?', ownerId, nowIso(), memberId);
    run('UPDATE deals SET owner_id = ?, updated_at = ? WHERE owner_id = ?', ownerId, nowIso(), memberId);
    run('UPDATE tasks SET assignee_id = ? WHERE assignee_id = ?', ownerId, memberId);
    run('UPDATE activities SET user_id = ? WHERE user_id = ?', ownerId, memberId);
    run('DELETE FROM users WHERE id = ?', memberId);
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
  res.json({ ok: true, reassigned_to: ownerId });
});
